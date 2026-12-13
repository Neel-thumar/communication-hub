import type {
  AdminLoginRecord,
  AdminRepository,
  AdminSessionRecord,
  AuthenticationRecord,
  CredentialPatch,
  CredentialRepository,
  DeviceRepository,
  LockoutPolicy,
  NewAdminSession,
  NewCredential,
} from "@hub/application";
import {
  isCredentialScope,
  type AdminAccount,
  type AdminSession,
  type Credential,
  type Device,
} from "@hub/domain";
import { Pool } from "pg";

export * from "./access.js";
export * from "./audit.js";
export * from "./channels.js";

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
    pool.query("SELECT id FROM public.admin_accounts LIMIT 0"),
    pool.query("SELECT id FROM public.admin_sessions LIMIT 0"),
    pool.query("SELECT id FROM public.channels LIMIT 0"),
    pool.query("SELECT id FROM public.messages LIMIT 0"),
    pool.query("SELECT device_id FROM public.device_channels LIMIT 0"),
    pool.query("SELECT id FROM public.audit_events LIMIT 0"),
  ]);
}

interface DeviceRow {
  id: string;
  name: string;
  status: Device["status"];
  created_at: Date;
}

function toDevice(row: DeviceRow): Device {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    createdAt: row.created_at,
  };
}

export class PostgresDeviceRepository implements DeviceRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async create(name: string): Promise<Device> {
    const {
      rows: [row],
    } = await this.client.query<DeviceRow>(
      `INSERT INTO public.devices (name) VALUES ($1)
       RETURNING id, name, status, created_at`,
      [name],
    );
    if (!row) throw new Error("Device insert did not return a row");
    return toDevice(row);
  }

  async findById(id: string): Promise<Device | null> {
    const { rows } = await this.client.query<DeviceRow>(
      "SELECT id, name, status, created_at FROM public.devices WHERE id = $1",
      [id],
    );
    const row = rows[0];
    return row ? toDevice(row) : null;
  }

  async list(limit: number): Promise<Device[]> {
    const { rows } = await this.client.query<DeviceRow>(
      `SELECT id, name, status, created_at FROM public.devices
       ORDER BY created_at DESC, id DESC LIMIT $1`,
      [limit],
    );
    return rows.map(toDevice);
  }

  async disable(id: string): Promise<Device | null> {
    const {
      rows: [row],
    } = await this.client.query<DeviceRow>(
      `UPDATE public.devices SET status = 'disabled' WHERE id = $1
       RETURNING id, name, status, created_at`,
      [id],
    );
    return row ? toDevice(row) : null;
  }

  async update(
    id: string,
    patch: { name?: string; status?: Device["status"] },
  ): Promise<Device | null> {
    const {
      rows: [row],
    } = await this.client.query<DeviceRow>(
      `UPDATE public.devices
       SET name = COALESCE($2, name), status = COALESCE($3, status)
       WHERE id = $1
       RETURNING id, name, status, created_at`,
      [id, patch.name ?? null, patch.status ?? null],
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
  assigned_channel_ids: string[];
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
       WHERE d.id = $1 AND d.status = 'active'
       RETURNING ${credentialColumns}`,
      [
        input.deviceId,
        Buffer.from(input.verifier),
        input.scopes,
        input.allowedChannelIds,
        input.expiresAt,
        input.label,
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
              d.created_at AS device_created_at,
              COALESCE(
                (SELECT array_agg(dc.channel_id) FROM public.device_channels dc
                 WHERE dc.device_id = c.device_id),
                '{}') AS assigned_channel_ids
       FROM public.credentials c
       JOIN public.devices d ON d.id = c.device_id
       WHERE c.id = $1`,
      [id],
    );
    if (!row) return null;
    return {
      credential: toCredential(row),
      verifier: row.token_verifier,
      device: {
        id: row.device_id,
        name: row.device_name,
        status: row.device_status,
        createdAt: row.device_created_at,
      },
      assignedChannelIds: row.assigned_channel_ids,
    };
  }

  async revoke(id: string, at: Date): Promise<boolean> {
    const result = await this.client.query(
      `UPDATE public.credentials SET revoked_at = COALESCE(revoked_at, $2)
       WHERE id = $1`,
      [id, at],
    );
    return result.rowCount === 1;
  }

  async update(id: string, patch: CredentialPatch): Promise<Credential | null> {
    const {
      rows: [row],
    } = await this.client.query<CredentialRow>(
      `UPDATE public.credentials SET
         scopes = COALESCE($2::text[], scopes),
         allowed_channel_ids = COALESCE($3::uuid[], allowed_channel_ids),
         label = CASE WHEN $4::boolean THEN $5 ELSE label END,
         expires_at = COALESCE($6::timestamptz, expires_at)
       WHERE id = $1 AND revoked_at IS NULL
       RETURNING ${credentialColumns}`,
      [
        id,
        patch.scopes ?? null,
        patch.allowedChannelIds ?? null,
        patch.label !== undefined,
        patch.label ?? null,
        patch.expiresAt ?? null,
      ],
    );
    return row ? toCredential(row) : null;
  }

  async list(
    filter: { deviceId?: string },
    limit: number,
  ): Promise<Credential[]> {
    const { rows } = await this.client.query<CredentialRow>(
      `SELECT ${credentialColumns} FROM public.credentials
       WHERE ($1::uuid IS NULL OR device_id = $1::uuid)
       ORDER BY created_at DESC, id DESC LIMIT $2`,
      [filter.deviceId ?? null, limit],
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

interface AdminRow {
  id: string;
  username: string;
  status: AdminAccount["status"];
  created_at: Date;
}

interface AdminLoginRow extends AdminRow {
  password_hash: string;
  locked_until: Date | null;
}

interface AdminSessionRow {
  id: string;
  admin_id: string;
  csrf_token: string;
  created_at: Date;
  expires_at: Date;
  last_seen_at: Date;
  revoked_at: Date | null;
}

interface AdminSessionLookupRow extends AdminSessionRow {
  token_verifier: Buffer;
  admin_username: string;
  admin_status: AdminAccount["status"];
  admin_created_at: Date;
}

const adminColumns = "id, username, status, created_at";
const sessionColumns = `id, admin_id, csrf_token, created_at, expires_at,
  last_seen_at, revoked_at`;

function toAdmin(row: AdminRow): AdminAccount {
  return {
    id: row.id,
    username: row.username,
    status: row.status,
    createdAt: row.created_at,
  };
}

function toAdminSession(row: AdminSessionRow): AdminSession {
  return {
    id: row.id,
    adminId: row.admin_id,
    csrfToken: row.csrf_token,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    lastSeenAt: row.last_seen_at,
    revokedAt: row.revoked_at,
  };
}

// Writes last_seen_at at most this often per session.
const lastSeenGranularity = "1 minute";

export class PostgresAdminRepository implements AdminRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async createAccount(
    username: string,
    passwordHash: string,
  ): Promise<AdminAccount | null> {
    const {
      rows: [row],
    } = await this.client.query<AdminRow>(
      `INSERT INTO public.admin_accounts (username, password_hash)
       VALUES ($1, $2) ON CONFLICT (username) DO NOTHING
       RETURNING ${adminColumns}`,
      [username, passwordHash],
    );
    return row ? toAdmin(row) : null;
  }

  async findForLogin(username: string): Promise<AdminLoginRecord | null> {
    const {
      rows: [row],
    } = await this.client.query<AdminLoginRow>(
      `SELECT ${adminColumns}, password_hash, locked_until
       FROM public.admin_accounts WHERE username = $1`,
      [username],
    );
    if (!row) return null;
    return {
      account: toAdmin(row),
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
      `UPDATE public.admin_accounts SET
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
      `UPDATE public.admin_accounts SET failed_attempts = 0, locked_until = NULL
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
         UPDATE public.admin_accounts
         SET password_hash = $2, failed_attempts = 0, locked_until = NULL
         WHERE username = $1 RETURNING id
       ), revoked AS (
         UPDATE public.admin_sessions SET revoked_at = $3::timestamptz
         WHERE revoked_at IS NULL AND admin_id IN (SELECT id FROM updated)
       )
       SELECT id FROM updated`,
      [username, passwordHash, at],
    );
    return rowCount === 1;
  }

  async createSession(input: NewAdminSession): Promise<AdminSession> {
    const {
      rows: [row],
    } = await this.client.query<AdminSessionRow>(
      `INSERT INTO public.admin_sessions
         (admin_id, token_verifier, csrf_token, created_at, last_seen_at, expires_at)
       VALUES ($1, $2, $3, $4, $4, $5)
       RETURNING ${sessionColumns}`,
      [
        input.adminId,
        Buffer.from(input.verifier),
        input.csrfToken,
        input.createdAt,
        input.expiresAt,
      ],
    );
    if (!row) throw new Error("Session insert did not return a row");
    return toAdminSession(row);
  }

  async findSession(id: string): Promise<AdminSessionRecord | null> {
    const {
      rows: [row],
    } = await this.client.query<AdminSessionLookupRow>(
      `SELECT s.id, s.admin_id, s.csrf_token, s.created_at, s.expires_at,
              s.last_seen_at, s.revoked_at, s.token_verifier,
              a.username AS admin_username, a.status AS admin_status,
              a.created_at AS admin_created_at
       FROM public.admin_sessions s
       JOIN public.admin_accounts a ON a.id = s.admin_id
       WHERE s.id = $1`,
      [id],
    );
    if (!row) return null;
    return {
      session: toAdminSession(row),
      verifier: row.token_verifier,
      admin: {
        id: row.admin_id,
        username: row.admin_username,
        status: row.admin_status,
        createdAt: row.admin_created_at,
      },
    };
  }

  async touchSession(id: string, at: Date): Promise<void> {
    await this.client.query(
      `UPDATE public.admin_sessions SET last_seen_at = $2::timestamptz
       WHERE id = $1
         AND last_seen_at < $2::timestamptz - interval '${lastSeenGranularity}'`,
      [id, at],
    );
  }

  async revokeSession(id: string, at: Date): Promise<boolean> {
    const result = await this.client.query(
      `UPDATE public.admin_sessions
       SET revoked_at = COALESCE(revoked_at, $2::timestamptz) WHERE id = $1`,
      [id, at],
    );
    return result.rowCount === 1;
  }
}
