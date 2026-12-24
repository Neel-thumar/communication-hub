import type {
  AccountLoginRecord,
  AccountRepository,
  AccountSessionRecord,
  AuthenticationRecord,
  CredentialPatch,
  CredentialRepository,
  DeviceRepository,
  LockoutPolicy,
  NewAccountSession,
  NewCredential,
  NewPersonalInvite,
  NewSignupLink,
  ResetLinkRecord,
  SignUpResult,
  IdentitySignUpResult,
  SignupLinkRecord,
  SignupLinkView,
} from "@hub/application";
import {
  isAccountRole,
  isCredentialScope,
  type Account,
  type AccountRole,
  type AccountSession,
  type Credential,
  type Device,
  type SignupLink,
} from "@hub/domain";
import { Pool } from "pg";

export * from "./access.js";
export * from "./agent-connect.js";
export * from "./audit.js";
export * from "./channels.js";
export * from "./files.js";
export * from "./invites.js";
export * from "./members.js";
export * from "./pairing.js";
export * from "./platform.js";
export * from "./push.js";
export * from "./settings.js";

export { readPostgresStorage } from "./operations.js";

export function createPostgresPool(
  databaseUrl: string,
  connectionTimeoutMillis = 2_000,
): Pool {
  return new Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis,
    query_timeout: 2_000,
    statement_timeout: 2_000,
  });
}

export async function checkPostgres(pool: Pool): Promise<void> {
  await Promise.all([
    pool.query("SELECT id FROM public.devices LIMIT 0"),
    pool.query("SELECT id FROM public.credentials LIMIT 0"),
    pool.query("SELECT id, role FROM public.accounts LIMIT 0"),
    pool.query("SELECT id FROM public.account_sessions LIMIT 0"),
    pool.query("SELECT id FROM public.signup_links LIMIT 0"),
    pool.query("SELECT id FROM public.channels LIMIT 0"),
    pool.query("SELECT id FROM public.messages LIMIT 0"),
    pool.query("SELECT device_id FROM public.device_channels LIMIT 0"),
    pool.query("SELECT channel_id FROM public.channel_members LIMIT 0"),
    pool.query("SELECT id FROM public.channel_invites LIMIT 0"),
    pool.query("SELECT id FROM public.channel_guests LIMIT 0"),
    pool.query("SELECT id FROM public.audit_events LIMIT 0"),
  ]);
}

interface DeviceRow {
  id: string;
  owner_id: string;
  name: string;
  status: Device["status"];
  created_at: Date;
}

const deviceColumns = "id, owner_id, name, status, created_at";

function toDevice(row: DeviceRow): Device {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    status: row.status,
    createdAt: row.created_at,
  };
}

/** A disabled device takes the app sessions that run on it with it. */
const endDeviceSessions = (changed: string) => `ended AS (
         UPDATE public.account_sessions s SET revoked_at = now()
         FROM ${changed} d
         WHERE s.device_id = d.id AND d.status = 'disabled'
           AND s.revoked_at IS NULL
       )`;

export class PostgresDeviceRepository implements DeviceRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async create(ownerId: string, name: string): Promise<Device> {
    const {
      rows: [row],
    } = await this.client.query<DeviceRow>(
      `INSERT INTO public.devices (owner_id, name) VALUES ($1, $2)
       RETURNING ${deviceColumns}`,
      [ownerId, name],
    );
    if (!row) throw new Error("Device insert did not return a row");
    return toDevice(row);
  }

  async findOwned(ownerId: string, id: string): Promise<Device | null> {
    const { rows } = await this.client.query<DeviceRow>(
      `SELECT ${deviceColumns} FROM public.devices
       WHERE id = $1 AND owner_id = $2`,
      [id, ownerId],
    );
    const row = rows[0];
    return row ? toDevice(row) : null;
  }

  async list(ownerId: string, limit: number): Promise<Device[]> {
    const { rows } = await this.client.query<DeviceRow>(
      `SELECT ${deviceColumns} FROM public.devices
       WHERE owner_id = $1 AND kind = 'device'
       ORDER BY created_at DESC, id DESC LIMIT $2`,
      [ownerId, limit],
    );
    return rows.map(toDevice);
  }

  async disable(ownerId: string, id: string): Promise<Device | null> {
    const {
      rows: [row],
    } = await this.client.query<DeviceRow>(
      `WITH disabled AS (
         UPDATE public.devices SET status = 'disabled'
         WHERE id = $1 AND owner_id = $2
         RETURNING ${deviceColumns}
       ), ${endDeviceSessions("disabled")}
       SELECT * FROM disabled`,
      [id, ownerId],
    );
    return row ? toDevice(row) : null;
  }

  async update(
    ownerId: string,
    id: string,
    patch: { name?: string; status?: Device["status"] },
  ): Promise<Device | null> {
    const {
      rows: [row],
    } = await this.client.query<DeviceRow>(
      `WITH updated AS (
         UPDATE public.devices
         SET name = COALESCE($3, name), status = COALESCE($4, status)
         WHERE id = $1 AND owner_id = $2
         RETURNING ${deviceColumns}
       ), ${endDeviceSessions("updated")}
       SELECT * FROM updated`,
      [id, ownerId, patch.name ?? null, patch.status ?? null],
    );
    return row ? toDevice(row) : null;
  }
}

interface CredentialRow {
  id: string;
  device_id: string;
  scopes: string[];
  allowed_channel_ids: string[];
  label: string | null;
  created_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
  last_used_at: Date | null;
}

interface AuthenticationRow extends CredentialRow {
  token_verifier: Buffer;
  device_name: string;
  device_status: Device["status"];
  device_created_at: Date;
  device_owner_id: string;
  assigned_channel_ids: string[];
  read_only_channel_ids: string[];
  history_floors: Record<string, string>;
}

const credentialColumns = `id, device_id, scopes, allowed_channel_ids, label, created_at,
  expires_at, revoked_at, last_used_at`;

function toCredential(row: CredentialRow): Credential {
  return {
    id: row.id,
    deviceId: row.device_id,
    // A scope this build doesn't know about grants nothing.
    scopes: row.scopes.filter(isCredentialScope),
    allowedChannelIds: row.allowed_channel_ids,
    label: row.label,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    lastUsedAt: row.last_used_at,
  };
}

// Writes to last_used_at at most this often per credential.
const lastUsedGranularity = "5 minutes";

export class PostgresCredentialRepository implements CredentialRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async create(input: NewCredential): Promise<Credential | null> {
    const {
      rows: [row],
    } = await this.client.query<CredentialRow>(
      `INSERT INTO public.credentials
         (device_id, token_verifier, scopes, allowed_channel_ids, expires_at, label)
       SELECT d.id, $2::bytea, $3::text[], $4::uuid[], $5::timestamptz, $6
       FROM public.devices d
       WHERE d.id = $1 AND d.owner_id = $7 AND d.status = 'active'
       RETURNING ${credentialColumns}`,
      [
        input.deviceId,
        Buffer.from(input.verifier),
        input.scopes,
        input.allowedChannelIds,
        input.expiresAt,
        input.label,
        input.ownerId,
      ],
    );
    return row ? toCredential(row) : null;
  }

  async findForAuthentication(
    id: string,
  ): Promise<AuthenticationRecord | null> {
    const {
      rows: [row],
    } = await this.client.query<AuthenticationRow>(
      `SELECT c.id, c.device_id, c.token_verifier, c.scopes,
              c.allowed_channel_ids, c.label, c.created_at, c.expires_at,
              c.revoked_at, c.last_used_at,
              d.name AS device_name, d.status AS device_status,
              d.created_at AS device_created_at, d.owner_id AS device_owner_id,
              COALESCE(
                (SELECT array_agg(dc.channel_id)
                 FROM public.device_channels dc
                 JOIN public.channel_members cm
                   ON cm.channel_id = dc.channel_id AND cm.account_id = d.owner_id
                 WHERE dc.device_id = c.device_id),
                '{}') AS assigned_channel_ids,
              COALESCE(
                (SELECT array_agg(dc.channel_id)
                 FROM public.device_channels dc
                 JOIN public.channel_members cm
                   ON cm.channel_id = dc.channel_id AND cm.account_id = d.owner_id
                 LEFT JOIN public.channel_guests g
                   ON g.device_id = dc.device_id AND g.channel_id = dc.channel_id
                 WHERE dc.device_id = c.device_id
                   AND (CASE WHEN g.id IS NOT NULL THEN g.role ELSE cm.role END)
                       = 'readonly'),
                '{}') AS read_only_channel_ids,
              COALESCE(
                (SELECT jsonb_object_agg(dc.channel_id,
                          (CASE WHEN g.id IS NOT NULL THEN g.history_from_seq
                                ELSE cm.history_from_seq END)::text)
                 FROM public.device_channels dc
                 JOIN public.channel_members cm
                   ON cm.channel_id = dc.channel_id AND cm.account_id = d.owner_id
                 LEFT JOIN public.channel_guests g
                   ON g.device_id = dc.device_id AND g.channel_id = dc.channel_id
                 WHERE dc.device_id = c.device_id
                   AND (CASE WHEN g.id IS NOT NULL THEN g.history_from_seq
                             ELSE cm.history_from_seq END) IS NOT NULL),
                '{}'::jsonb) AS history_floors
       FROM public.credentials c
       JOIN public.devices d ON d.id = c.device_id
       -- A suspended owner's tokens stop working at once.
       JOIN public.accounts oa ON oa.id = d.owner_id AND oa.status = 'active'
       WHERE c.id = $1`,
      [id],
    );
    if (!row) return null;
    return {
      credential: toCredential(row),
      verifier: row.token_verifier,
      device: {
        id: row.device_id,
        ownerId: row.device_owner_id,
        name: row.device_name,
        status: row.device_status,
        createdAt: row.device_created_at,
      },
      assignedChannelIds: row.assigned_channel_ids,
      readOnlyChannelIds: row.read_only_channel_ids,
      historyFloors: row.history_floors,
    };
  }

  async revoke(ownerId: string, id: string, at: Date): Promise<boolean> {
    const result = await this.client.query(
      `UPDATE public.credentials c SET revoked_at = COALESCE(c.revoked_at, $3)
       FROM public.devices d
       WHERE c.id = $1 AND d.id = c.device_id AND d.owner_id = $2`,
      [id, ownerId, at],
    );
    return result.rowCount === 1;
  }

  async update(
    ownerId: string,
    id: string,
    patch: CredentialPatch,
  ): Promise<Credential | null> {
    const {
      rows: [row],
    } = await this.client.query<CredentialRow>(
      `UPDATE public.credentials SET
         scopes = COALESCE($2::text[], scopes),
         allowed_channel_ids = COALESCE($3::uuid[], allowed_channel_ids),
         label = CASE WHEN $4::boolean THEN $5 ELSE label END,
         expires_at = COALESCE($6::timestamptz, expires_at)
       WHERE id = $1 AND revoked_at IS NULL
         AND device_id IN (SELECT id FROM public.devices WHERE owner_id = $7)
       RETURNING ${credentialColumns}`,
      [
        id,
        patch.scopes ?? null,
        patch.allowedChannelIds ?? null,
        patch.label !== undefined,
        patch.label ?? null,
        patch.expiresAt ?? null,
        ownerId,
      ],
    );
    return row ? toCredential(row) : null;
  }

  async list(
    ownerId: string,
    filter: { deviceId?: string },
    limit: number,
  ): Promise<Credential[]> {
    const { rows } = await this.client.query<CredentialRow>(
      `SELECT ${credentialColumns} FROM public.credentials
       WHERE device_id IN (
           SELECT id FROM public.devices WHERE owner_id = $3 AND kind = 'device')
         AND ($1::uuid IS NULL OR device_id = $1::uuid)
       ORDER BY created_at DESC, id DESC LIMIT $2`,
      [filter.deviceId ?? null, limit, ownerId],
    );
    return rows.map(toCredential);
  }

  async recordUse(id: string, at: Date): Promise<void> {
    await this.client.query(
      `UPDATE public.credentials SET last_used_at = $2::timestamptz
       WHERE id = $1 AND (last_used_at IS NULL
         OR last_used_at < $2::timestamptz - interval '${lastUsedGranularity}')`,
      [id, at],
    );
  }
}

interface AccountRow {
  id: string;
  username: string;
  role: string;
  status: Account["status"];
  created_at: Date;
}

interface AccountLoginRow extends AccountRow {
  password_hash: string;
  locked_until: Date | null;
}

interface AccountSessionRow {
  id: string;
  account_id: string;
  csrf_token: string;
  created_at: Date;
  expires_at: Date;
  last_seen_at: Date;
  revoked_at: Date | null;
  kind: AccountSession["kind"];
  label: string | null;
  device_id: string | null;
}

interface AccountSessionLookupRow extends AccountSessionRow {
  token_verifier: Buffer;
  account_username: string;
  account_role: string;
  account_status: Account["status"];
  account_created_at: Date;
}

interface SignupLinkRow {
  id: string;
  label: string | null;
  created_by: string | null;
  personal: boolean;
  max_uses: number;
  use_count: number;
  created_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
}

const accountColumns = "id, username, role, status, created_at";
const sessionColumns = `id, account_id, csrf_token, created_at, expires_at,
  last_seen_at, revoked_at, kind, label, device_id`;
const signupLinkColumns = `id, label, created_by, personal, max_uses, use_count,
  created_at, expires_at, revoked_at`;

// A role this build doesn't know about is treated as the least privileged.
function toRole(value: string): AccountRole {
  return isAccountRole(value) ? value : "user";
}

function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    username: row.username,
    role: toRole(row.role),
    status: row.status,
    createdAt: row.created_at,
  };
}

function toAccountSession(row: AccountSessionRow): AccountSession {
  return {
    id: row.id,
    accountId: row.account_id,
    csrfToken: row.csrf_token,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    lastSeenAt: row.last_seen_at,
    revokedAt: row.revoked_at,
    // A kind this build doesn't know is treated as the short browser kind.
    kind: row.kind === "app" ? "app" : "browser",
    label: row.label,
    deviceId: row.device_id,
  };
}

function toSignupLink(row: SignupLinkRow): SignupLink {
  return {
    id: row.id,
    label: row.label,
    createdBy: row.created_by,
    personal: row.personal,
    maxUses: row.max_uses,
    useCount: row.use_count,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
  };
}

// Writes last_seen_at at most this often per session.
const lastSeenGranularity = "1 minute";

export class PostgresAccountRepository implements AccountRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async createAccount(
    username: string,
    passwordHash: string,
    role: AccountRole,
  ): Promise<Account | null> {
    const {
      rows: [row],
    } = await this.client.query<AccountRow>(
      `INSERT INTO public.accounts (username, password_hash, role)
       VALUES ($1, $2, $3) ON CONFLICT (username) DO NOTHING
       RETURNING ${accountColumns}`,
      [username, passwordHash, role],
    );
    return row ? toAccount(row) : null;
  }

  async findByUsername(username: string): Promise<Account | null> {
    const {
      rows: [row],
    } = await this.client.query<AccountRow>(
      `SELECT ${accountColumns} FROM public.accounts WHERE username = $1`,
      [username],
    );
    return row ? toAccount(row) : null;
  }

  async findById(id: string): Promise<Account | null> {
    const {
      rows: [row],
    } = await this.client.query<AccountRow>(
      `SELECT ${accountColumns} FROM public.accounts WHERE id = $1`,
      [id],
    );
    return row ? toAccount(row) : null;
  }

  async createResetLink(input: {
    accountId: string;
    verifier: Uint8Array;
    createdBy: string;
    expiresAt: Date;
  }): Promise<{ id: string; expiresAt: Date }> {
    const {
      rows: [row],
    } = await this.client.query<{ id: string; expires_at: Date }>(
      `INSERT INTO public.password_reset_links
         (account_id, token_verifier, created_by, expires_at)
       VALUES ($1, $2, $3, $4) RETURNING id, expires_at`,
      [
        input.accountId,
        Buffer.from(input.verifier),
        input.createdBy,
        input.expiresAt,
      ],
    );
    if (!row) throw new Error("Reset link insert did not return a row");
    return { id: row.id, expiresAt: row.expires_at };
  }

  async findResetLink(id: string): Promise<ResetLinkRecord | null> {
    const {
      rows: [row],
    } = await this.client.query<{
      id: string;
      account_id: string;
      token_verifier: Buffer;
      expires_at: Date;
      used_at: Date | null;
    }>(
      `SELECT id, account_id, token_verifier, expires_at, used_at
       FROM public.password_reset_links WHERE id = $1`,
      [id],
    );
    return row
      ? {
          id: row.id,
          accountId: row.account_id,
          verifier: row.token_verifier,
          expiresAt: row.expires_at,
          usedAt: row.used_at,
        }
      : null;
  }

  async useResetLink(input: {
    linkId: string;
    passwordHash: string;
    at: Date;
  }): Promise<Account | null> {
    const {
      rows: [row],
    } = await this.client.query<AccountRow>(
      `WITH link AS (
         UPDATE public.password_reset_links l SET used_at = $3::timestamptz
         FROM public.accounts a
         WHERE l.id = $1 AND l.used_at IS NULL AND l.expires_at > $3::timestamptz
           AND a.id = l.account_id AND a.status = 'active'
         RETURNING l.account_id
       ), updated AS (
         UPDATE public.accounts
         SET password_hash = $2, failed_attempts = 0, locked_until = NULL
         WHERE id IN (SELECT account_id FROM link)
         RETURNING ${accountColumns}
       ), revoked AS (
         UPDATE public.account_sessions SET revoked_at = $3::timestamptz
         WHERE revoked_at IS NULL AND account_id IN (SELECT id FROM updated)
       )
       SELECT * FROM updated`,
      [input.linkId, input.passwordHash, input.at],
    );
    return row ? toAccount(row) : null;
  }

  async list(limit: number): Promise<Account[]> {
    const { rows } = await this.client.query<AccountRow>(
      `SELECT ${accountColumns} FROM public.accounts
       ORDER BY created_at DESC, id DESC LIMIT $1`,
      [limit],
    );
    return rows.map(toAccount);
  }

  async setRole(username: string, role: AccountRole): Promise<Account | null> {
    const {
      rows: [row],
    } = await this.client.query<AccountRow>(
      `UPDATE public.accounts SET role = $2 WHERE username = $1
       RETURNING ${accountColumns}`,
      [username, role],
    );
    return row ? toAccount(row) : null;
  }

  async findForLogin(username: string): Promise<AccountLoginRecord | null> {
    const {
      rows: [row],
    } = await this.client.query<AccountLoginRow>(
      `SELECT ${accountColumns}, password_hash, locked_until
       FROM public.accounts WHERE username = $1`,
      [username],
    );
    if (!row) return null;
    return {
      account: toAccount(row),
      passwordHash: row.password_hash,
      lockedUntil: row.locked_until,
    };
  }

  async recordLoginFailure(
    id: string,
    at: Date,
    policy: LockoutPolicy,
  ): Promise<void> {
    // SET expressions see the old row, so "+ 1" compares the new count.
    await this.client.query(
      `UPDATE public.accounts SET
         failed_attempts = CASE WHEN failed_attempts + 1 >= $3
                                THEN 0 ELSE failed_attempts + 1 END,
         locked_until = CASE WHEN failed_attempts + 1 >= $3
                             THEN $2::timestamptz + $4 * interval '1 millisecond'
                             ELSE locked_until END
       WHERE id = $1 AND (locked_until IS NULL OR locked_until <= $2::timestamptz)`,
      [id, at, policy.maxAttempts, policy.lockMs],
    );
  }

  async recordLoginSuccess(id: string): Promise<void> {
    await this.client.query(
      `UPDATE public.accounts SET failed_attempts = 0, locked_until = NULL
       WHERE id = $1 AND (failed_attempts > 0 OR locked_until IS NOT NULL)`,
      [id],
    );
  }

  async setPassword(
    username: string,
    passwordHash: string,
    at: Date,
  ): Promise<boolean> {
    const { rowCount } = await this.client.query(
      `WITH updated AS (
         UPDATE public.accounts
         SET password_hash = $2, failed_attempts = 0, locked_until = NULL
         WHERE username = $1 RETURNING id
       ), revoked AS (
         UPDATE public.account_sessions SET revoked_at = $3::timestamptz
         WHERE revoked_at IS NULL AND account_id IN (SELECT id FROM updated)
       )
       SELECT id FROM updated`,
      [username, passwordHash, at],
    );
    return rowCount === 1;
  }

  async createSession(input: NewAccountSession): Promise<AccountSession> {
    const {
      rows: [row],
    } = await this.client.query<AccountSessionRow>(
      `INSERT INTO public.account_sessions
         (account_id, token_verifier, csrf_token, created_at, last_seen_at,
          expires_at, kind, label)
       VALUES ($1, $2, $3, $4, $4, $5, $6, $7)
       RETURNING ${sessionColumns}`,
      [
        input.accountId,
        Buffer.from(input.verifier),
        input.csrfToken,
        input.createdAt,
        input.expiresAt,
        input.kind ?? "browser",
        input.label ?? null,
      ],
    );
    if (!row) throw new Error("Session insert did not return a row");
    return toAccountSession(row);
  }

  async findSession(id: string): Promise<AccountSessionRecord | null> {
    const {
      rows: [row],
    } = await this.client.query<AccountSessionLookupRow>(
      `SELECT s.id, s.account_id, s.csrf_token, s.created_at, s.expires_at,
              s.last_seen_at, s.revoked_at, s.kind, s.label, s.device_id,
              s.token_verifier,
              a.username AS account_username, a.role AS account_role,
              a.status AS account_status, a.created_at AS account_created_at
       FROM public.account_sessions s
       JOIN public.accounts a ON a.id = s.account_id
       WHERE s.id = $1`,
      [id],
    );
    if (!row) return null;
    return {
      session: toAccountSession(row),
      verifier: row.token_verifier,
      account: {
        id: row.account_id,
        username: row.account_username,
        role: toRole(row.account_role),
        status: row.account_status,
        createdAt: row.account_created_at,
      },
    };
  }

  async touchSession(id: string, at: Date): Promise<void> {
    await this.client.query(
      `UPDATE public.account_sessions SET last_seen_at = $2::timestamptz
       WHERE id = $1
         AND last_seen_at < $2::timestamptz - interval '${lastSeenGranularity}'`,
      [id, at],
    );
  }

  async revokeSession(id: string, at: Date): Promise<boolean> {
    const result = await this.client.query(
      `UPDATE public.account_sessions
       SET revoked_at = COALESCE(revoked_at, $2::timestamptz) WHERE id = $1`,
      [id, at],
    );
    return result.rowCount === 1;
  }

  async listSessions(
    accountId: string,
    kind: AccountSession["kind"],
    at: Date,
    limit: number,
  ): Promise<AccountSession[]> {
    const { rows } = await this.client.query<AccountSessionRow>(
      `SELECT ${sessionColumns} FROM public.account_sessions
       WHERE account_id = $1 AND kind = $2 AND revoked_at IS NULL
         AND expires_at > $3::timestamptz
       ORDER BY created_at DESC, id DESC LIMIT $4`,
      [accountId, kind, at, limit],
    );
    return rows.map(toAccountSession);
  }

  async revokeOwnedSession(
    accountId: string,
    id: string,
    kind: AccountSession["kind"],
    at: Date,
  ): Promise<boolean> {
    const result = await this.client.query(
      `UPDATE public.account_sessions
       SET revoked_at = COALESCE(revoked_at, $4::timestamptz)
       WHERE id = $1 AND account_id = $2 AND kind = $3`,
      [id, accountId, kind, at],
    );
    return result.rowCount === 1;
  }

  async linkSessionDevice(
    accountId: string,
    sessionId: string,
    deviceId: string,
  ): Promise<boolean> {
    const result = await this.client.query(
      `UPDATE public.account_sessions s SET device_id = d.id
       FROM public.devices d
       WHERE s.id = $2 AND s.account_id = $1 AND s.kind = 'app'
         AND s.revoked_at IS NULL
         AND d.id = $3 AND d.owner_id = $1 AND d.kind = 'device'
         AND d.status = 'active'`,
      [accountId, sessionId, deviceId],
    );
    return result.rowCount === 1;
  }

  async createPersonalInvite(
    input: NewPersonalInvite,
  ): Promise<SignupLink | null> {
    const {
      rows: [row],
    } = await this.client.query<SignupLinkRow>(
      `WITH dropped AS (
         DELETE FROM public.signup_links
         WHERE created_by = $1 AND personal AND use_count = 0
           AND (revoked_at IS NOT NULL OR expires_at <= $4::timestamptz)
       )
       INSERT INTO public.signup_links
         (token_verifier, label, created_by, personal, max_uses, created_at,
          expires_at)
       SELECT $2::bytea, $3::text, $1::uuid, true, 1, $4::timestamptz,
              $5::timestamptz
       WHERE (SELECT count(*) FROM public.signup_links
              WHERE created_by = $1 AND personal
                AND (use_count > 0 OR (revoked_at IS NULL
                                       AND expires_at > $4::timestamptz))
             ) < $6::int
       RETURNING ${signupLinkColumns}`,
      [
        input.accountId,
        Buffer.from(input.verifier),
        input.label,
        input.at,
        input.expiresAt,
        input.limit,
      ],
    );
    return row ? toSignupLink(row) : null;
  }

  async listPersonalInvites(accountId: string): Promise<SignupLink[]> {
    const { rows } = await this.client.query<SignupLinkRow>(
      `SELECT ${signupLinkColumns} FROM public.signup_links
       WHERE created_by = $1 AND personal
       ORDER BY created_at DESC, id DESC`,
      [accountId],
    );
    return rows.map(toSignupLink);
  }

  async revokePersonalInvite(
    accountId: string,
    id: string,
    at: Date,
  ): Promise<boolean> {
    const result = await this.client.query(
      `UPDATE public.signup_links
       SET revoked_at = COALESCE(revoked_at, $3::timestamptz)
       WHERE id = $2 AND created_by = $1 AND personal`,
      [accountId, id, at],
    );
    return result.rowCount === 1;
  }

  async createSignupLink(input: NewSignupLink): Promise<SignupLink> {
    const {
      rows: [row],
    } = await this.client.query<SignupLinkRow>(
      `INSERT INTO public.signup_links
         (token_verifier, label, created_by, max_uses, expires_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${signupLinkColumns}`,
      [
        Buffer.from(input.verifier),
        input.label,
        input.createdBy,
        input.maxUses,
        input.expiresAt,
      ],
    );
    if (!row) throw new Error("Signup link insert did not return a row");
    return toSignupLink(row);
  }

  async listSignupLinks(limit: number): Promise<SignupLinkView[]> {
    const { rows } = await this.client.query<
      SignupLinkRow & { created_by_name: string | null }
    >(
      `SELECT ${signupLinkColumns},
              (SELECT a.username FROM public.accounts a
               WHERE a.id = created_by) AS created_by_name
       FROM public.signup_links
       ORDER BY created_at DESC, id DESC LIMIT $1`,
      [limit],
    );
    return rows.map((row) => ({
      ...toSignupLink(row),
      createdByName: row.created_by_name,
    }));
  }

  async findSignupLink(id: string): Promise<SignupLinkRecord | null> {
    const {
      rows: [row],
    } = await this.client.query<SignupLinkRow & { token_verifier: Buffer }>(
      `SELECT ${signupLinkColumns}, token_verifier
       FROM public.signup_links WHERE id = $1`,
      [id],
    );
    return row
      ? { link: toSignupLink(row), verifier: row.token_verifier }
      : null;
  }

  async revokeSignupLink(id: string, at: Date): Promise<boolean> {
    const result = await this.client.query(
      `UPDATE public.signup_links
       SET revoked_at = COALESCE(revoked_at, $2::timestamptz) WHERE id = $1`,
      [id, at],
    );
    return result.rowCount === 1;
  }

  async signUp(input: {
    linkId: string;
    username: string;
    passwordHash: string;
    at: Date;
  }): Promise<SignUpResult> {
    // One statement: the invitation is used up only if the account is created.
    // The NOT EXISTS keeps a taken username from burning an invitation; a rare
    // race on the same new username is caught by ON CONFLICT instead.
    const {
      rows: [row],
    } = await this.client.query<AccountRow>(
      `WITH link AS (
         UPDATE public.signup_links SET use_count = use_count + 1
         WHERE id = $1 AND revoked_at IS NULL
           AND expires_at > $4::timestamptz AND use_count < max_uses
           AND NOT EXISTS (SELECT 1 FROM public.accounts WHERE username = $2)
           AND (NOT personal OR EXISTS (
             SELECT 1 FROM public.accounts c
             WHERE c.id = created_by AND c.status = 'active'))
         RETURNING id
       )
       INSERT INTO public.accounts (username, password_hash, role, invited_via)
       SELECT $2, $3, 'user', id FROM link
       ON CONFLICT (username) DO NOTHING
       RETURNING ${accountColumns}`,
      [input.linkId, input.username, input.passwordHash, input.at],
    );
    if (row) return { status: "ok", account: toAccount(row) };
    // Nothing was created: say whether the name or the invitation was at fault.
    const taken = await this.findByUsername(input.username);
    return { status: taken ? "username_taken" : "link_invalid" };
  }

  async findByIdentity(
    provider: "google",
    subject: string,
  ): Promise<Account | null> {
    const {
      rows: [row],
    } = await this.client.query<AccountRow>(
      `SELECT ${accountColumns} FROM public.accounts
       WHERE id = (SELECT account_id FROM public.account_identities
                   WHERE provider = $1 AND subject = $2)`,
      [provider, subject],
    );
    return row ? toAccount(row) : null;
  }

  async signUpWithIdentity(input: {
    provider: "google";
    subject: string;
    username: string;
    passwordHash: string;
  }): Promise<IdentitySignUpResult> {
    // One statement: no account without its identity. Two requests racing for
    // the same new identity: the loser waits on the username or fails on the
    // identity's primary key, and its account is rolled back with it.
    try {
      const {
        rows: [row],
      } = await this.client.query<AccountRow>(
        `WITH account AS (
           INSERT INTO public.accounts (username, password_hash, role)
           SELECT $3, $4, 'user'
           WHERE NOT EXISTS (SELECT 1 FROM public.account_identities
                             WHERE provider = $1 AND subject = $2)
           ON CONFLICT (username) DO NOTHING
           RETURNING ${accountColumns}
         ), identity AS (
           INSERT INTO public.account_identities (provider, subject, account_id)
           SELECT $1, $2, id FROM account
         )
         SELECT * FROM account`,
        [input.provider, input.subject, input.username, input.passwordHash],
      );
      if (row) return { status: "ok", account: toAccount(row) };
    } catch (err) {
      if (
        (err as { constraint?: string }).constraint !==
        "account_identities_pkey"
      ) {
        throw err;
      }
      return { status: "identity_taken" };
    }
    const known = await this.findByIdentity(input.provider, input.subject);
    return { status: known ? "identity_taken" : "username_taken" };
  }
}
