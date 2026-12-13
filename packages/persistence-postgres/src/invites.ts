import {
  inviteLimits,
  type AccountJoin,
  type GuestCollect,
  type GuestJoin,
  type GuestRequestRecord,
  type InviteRecord,
  type InviteRepository,
  type NewInvite,
} from "@hub/application";
import type {
  ChannelBlock,
  ChannelGuest,
  ChannelInvite,
  JoinRequest,
} from "@hub/domain";
import type { Pool } from "pg";

interface InviteRow {
  id: string;
  channel_id: string;
  label: string | null;
  created_by: string;
  created_by_name: string;
  audience: ChannelInvite["audience"];
  role: ChannelInvite["role"];
  max_uses: number | null;
  use_count: number;
  require_approval: boolean;
  history: ChannelInvite["history"];
  created_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
}

const inviteColumns = `i.id, i.channel_id, i.label, i.created_by,
  a.username AS created_by_name, i.audience, i.role, i.max_uses, i.use_count,
  i.require_approval, i.history, i.created_at, i.expires_at, i.revoked_at`;
const inviteFrom = `FROM public.channel_invites i
  JOIN public.accounts a ON a.id = i.created_by`;

function toInvite(row: InviteRow): ChannelInvite {
  return {
    id: row.id,
    channelId: row.channel_id,
    label: row.label,
    createdBy: row.created_by,
    createdByName: row.created_by_name,
    audience: row.audience,
    role: row.role,
    maxUses: row.max_uses,
    useCount: row.use_count,
    requireApproval: row.require_approval,
    history: row.history,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
  };
}

// A link can be used at $at: not revoked, not expired, not used up, and its
// channel still active. `i` is the invite and `ch` the channel.
const usableAt = (at: string) => `i.revoked_at IS NULL
  AND i.expires_at > ${at}::timestamptz
  AND (i.max_uses IS NULL OR i.use_count < i.max_uses)
  AND ch.status = 'active'`;

// The cursor below which a "from now on" joiner sees nothing.
const historyFloor = (
  history: string,
  channelId: string,
) => `CASE WHEN ${history} = 'from_join'
  THEN (SELECT COALESCE(max(seq), 0) FROM public.messages WHERE channel_id = ${channelId})
  END`;

const guestScopes = ["device:read", "channel:read", "channel:publish"];

interface GuestRow {
  request_id: string | null;
  credential_id: string | null;
  device_id: string | null;
  guest_id: string | null;
  channel_id: string | null;
  display_name: string | null;
}

function toGuestJoin(row: GuestRow | undefined): GuestJoin {
  if (!row?.channel_id) return { status: "invalid" };
  if (row.request_id) return { status: "pending", requestId: row.request_id };
  if (row.credential_id && row.device_id && row.guest_id) {
    return {
      status: "joined",
      channelId: row.channel_id,
      guestId: row.guest_id,
      deviceId: row.device_id,
      credentialId: row.credential_id,
      displayName: row.display_name ?? "",
    };
  }
  return { status: "invalid" };
}

export class PostgresInviteRepository implements InviteRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async create(input: NewInvite): Promise<ChannelInvite | null> {
    // The cap on live links is part of the insert, so it can't be raced past
    // by more than a request or two.
    const {
      rows: [row],
    } = await this.client.query<{ id: string }>(
      `INSERT INTO public.channel_invites
         (channel_id, token_verifier, label, created_by, audience, role,
          max_uses, require_approval, history, expires_at)
       SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10
       WHERE (SELECT count(*) FROM public.channel_invites
              WHERE channel_id = $1 AND revoked_at IS NULL
                AND expires_at > now()) < $11
       RETURNING id`,
      [
        input.channelId,
        Buffer.from(input.verifier),
        input.label,
        input.createdBy,
        input.audience,
        input.role,
        input.maxUses,
        input.requireApproval,
        input.history,
        input.expiresAt,
        inviteLimits.maxActiveInvites,
      ],
    );
    if (!row) return null;
    const {
      rows: [full],
    } = await this.client.query<InviteRow>(
      `SELECT ${inviteColumns} ${inviteFrom} WHERE i.id = $1`,
      [row.id],
    );
    return full ? toInvite(full) : null;
  }

  async list(channelId: string, createdBy?: string): Promise<ChannelInvite[]> {
    const { rows } = await this.client.query<InviteRow>(
      `SELECT ${inviteColumns} ${inviteFrom}
       WHERE i.channel_id = $1 AND ($2::uuid IS NULL OR i.created_by = $2::uuid)
       ORDER BY i.created_at DESC, i.id DESC LIMIT 200`,
      [channelId, createdBy ?? null],
    );
    return rows.map(toInvite);
  }

  async find(id: string): Promise<InviteRecord | null> {
    const {
      rows: [row],
    } = await this.client.query<
      InviteRow & {
        token_verifier: Buffer;
        channel_name: string;
        channel_type: "chat" | "json";
        channel_status: "active" | "disabled";
      }
    >(
      `SELECT ${inviteColumns}, i.token_verifier, ch.name AS channel_name,
              ch.type AS channel_type, ch.status AS channel_status
       ${inviteFrom} JOIN public.channels ch ON ch.id = i.channel_id
       WHERE i.id = $1`,
      [id],
    );
    if (!row) return null;
    return {
      invite: toInvite(row),
      verifier: row.token_verifier,
      channel: {
        id: row.channel_id,
        name: row.channel_name,
        type: row.channel_type,
        status: row.channel_status,
      },
    };
  }

  async revoke(
    channelId: string,
    id: string,
    at: Date,
    createdBy?: string,
  ): Promise<boolean> {
    const { rowCount } = await this.client.query(
      `UPDATE public.channel_invites
       SET revoked_at = COALESCE(revoked_at, $3::timestamptz)
       WHERE id = $1 AND channel_id = $2
         AND ($4::uuid IS NULL OR created_by = $4::uuid)`,
      [id, channelId, at, createdBy ?? null],
    );
    return rowCount === 1;
  }

  async joinAsAccount(input: {
    inviteId: string;
    accountId: string;
    at: Date;
  }): Promise<AccountJoin> {
    // One statement: the link is used up only if the person really joins or
    // files a request, and a blocked, full or duplicate attempt does nothing.
    const {
      rows: [row],
    } = await this.client.query<{
      channel_id: string | null;
      joined: boolean;
      pending: boolean;
    }>(
      `WITH inv AS (
         SELECT i.id, i.channel_id, i.role, i.history, i.require_approval
         FROM public.channel_invites i
         JOIN public.channels ch ON ch.id = i.channel_id
         WHERE i.id = $1 AND ${usableAt("$3")}
           AND NOT EXISTS (SELECT 1 FROM public.channel_blocks b
                           WHERE b.channel_id = i.channel_id AND b.account_id = $2)
           AND NOT EXISTS (SELECT 1 FROM public.channel_members m
                           WHERE m.channel_id = i.channel_id AND m.account_id = $2)
           AND NOT EXISTS (SELECT 1 FROM public.channel_join_requests r
                           WHERE r.channel_id = i.channel_id AND r.account_id = $2
                             AND r.status = 'pending')
           AND (SELECT count(*) FROM public.channel_members m
                WHERE m.channel_id = i.channel_id) < $4
           AND (NOT i.require_approval OR
                (SELECT count(*) FROM public.channel_join_requests r
                 WHERE r.channel_id = i.channel_id AND r.status = 'pending') < $5)
       ), used AS (
         UPDATE public.channel_invites SET use_count = use_count + 1
         WHERE id IN (SELECT id FROM inv)
       ), joined AS (
         INSERT INTO public.channel_members
           (channel_id, account_id, role, history_from_seq)
         SELECT channel_id, $2, role, ${historyFloor("inv.history", "inv.channel_id")}
         FROM inv WHERE NOT require_approval
         RETURNING channel_id
       ), req AS (
         INSERT INTO public.channel_join_requests
           (channel_id, invite_id, kind, account_id, display_name)
         SELECT inv.channel_id, inv.id, 'account', $2,
                (SELECT username FROM public.accounts WHERE id = $2)
         FROM inv WHERE inv.require_approval
         RETURNING channel_id
       )
       SELECT (SELECT channel_id FROM inv) AS channel_id,
              EXISTS (SELECT 1 FROM joined) AS joined,
              EXISTS (SELECT 1 FROM req) AS pending`,
      [
        input.inviteId,
        input.accountId,
        input.at,
        inviteLimits.maxMembers,
        inviteLimits.maxPendingRequests,
      ],
    );
    if (row?.channel_id) {
      return {
        status: row.joined ? "joined" : "pending",
        channelId: row.channel_id,
      };
    }
    // Nothing happened. Say "already a member" or "already waiting" if that is
    // why; every other cause (blocked, full, used up, ...) is simply invalid.
    const {
      rows: [state],
    } = await this.client.query<{ channel_id: string; kind: string }>(
      `SELECT i.channel_id,
              CASE WHEN EXISTS (SELECT 1 FROM public.channel_members m
                                WHERE m.channel_id = i.channel_id
                                  AND m.account_id = $2) THEN 'member'
                   WHEN EXISTS (SELECT 1 FROM public.channel_join_requests r
                                WHERE r.channel_id = i.channel_id
                                  AND r.account_id = $2
                                  AND r.status = 'pending') THEN 'pending'
              END AS kind
       FROM public.channel_invites i WHERE i.id = $1`,
      [input.inviteId, input.accountId],
    );
    if (state?.kind === "member") {
      return { status: "already_member", channelId: state.channel_id };
    }
    if (state?.kind === "pending") {
      return { status: "pending", channelId: state.channel_id };
    }
    return { status: "invalid" };
  }

  async joinAsGuest(input: {
    inviteId: string;
    displayName: string;
    requestVerifier: Uint8Array | null;
    credentialVerifier: Uint8Array;
    credentialExpiresAt: Date;
    at: Date;
  }): Promise<GuestJoin> {
    const {
      rows: [row],
    } = await this.client.query<GuestRow>(
      `WITH inv AS (
         SELECT i.id, i.channel_id, i.role, i.history, i.require_approval,
                ch.owner_id
         FROM public.channel_invites i
         JOIN public.channels ch ON ch.id = i.channel_id
         WHERE i.id = $1 AND i.audience = 'anyone' AND ${usableAt("$7")}
           AND (SELECT count(*) FROM public.channel_guests g
                WHERE g.channel_id = i.channel_id) < $8
           AND (NOT i.require_approval OR
                (SELECT count(*) FROM public.channel_join_requests r
                 WHERE r.channel_id = i.channel_id AND r.status = 'pending') < $9)
       ), used AS (
         UPDATE public.channel_invites SET use_count = use_count + 1
         WHERE id IN (SELECT id FROM inv)
       ), pend AS (
         INSERT INTO public.channel_join_requests
           (channel_id, invite_id, kind, display_name, request_verifier)
         SELECT channel_id, id, 'guest', $2, $3 FROM inv
         WHERE require_approval AND $3::bytea IS NOT NULL
         RETURNING id
       ), dev AS (
         INSERT INTO public.devices (owner_id, name, kind)
         SELECT owner_id, $2, 'guest' FROM inv WHERE NOT require_approval
         RETURNING id
       ), cred AS (
         INSERT INTO public.credentials
           (device_id, token_verifier, scopes, allowed_channel_ids, expires_at, label)
         SELECT dev.id, $4, $5::text[], ARRAY[inv.channel_id], $6, 'guest'
         FROM dev, inv
         RETURNING id, device_id
       ), guest AS (
         INSERT INTO public.channel_guests
           (channel_id, device_id, display_name, role, invite_id, history_from_seq)
         SELECT inv.channel_id, dev.id, $2, inv.role, inv.id,
                ${historyFloor("inv.history", "inv.channel_id")}
         FROM inv, dev
         RETURNING id
       ), attached AS (
         INSERT INTO public.device_channels (device_id, channel_id)
         SELECT dev.id, inv.channel_id FROM dev, inv
       )
       SELECT (SELECT id FROM pend) AS request_id,
              (SELECT id FROM cred) AS credential_id,
              (SELECT device_id FROM cred) AS device_id,
              (SELECT id FROM guest) AS guest_id,
              (SELECT channel_id FROM inv) AS channel_id,
              $2::text AS display_name`,
      [
        input.inviteId,
        input.displayName,
        input.requestVerifier ? Buffer.from(input.requestVerifier) : null,
        Buffer.from(input.credentialVerifier),
        guestScopes,
        input.credentialExpiresAt,
        input.at,
        inviteLimits.maxGuests,
        inviteLimits.maxPendingRequests,
      ],
    );
    return toGuestJoin(row);
  }

  async findGuestRequest(id: string): Promise<GuestRequestRecord | null> {
    const {
      rows: [row],
    } = await this.client.query<{
      id: string;
      status: GuestRequestRecord["status"];
      request_verifier: Buffer;
    }>(
      `SELECT id, status, request_verifier FROM public.channel_join_requests
       WHERE id = $1 AND kind = 'guest'`,
      [id],
    );
    return row
      ? { id: row.id, status: row.status, verifier: row.request_verifier }
      : null;
  }

  async collectGuest(input: {
    requestId: string;
    credentialVerifier: Uint8Array;
    credentialExpiresAt: Date;
    at: Date;
  }): Promise<GuestCollect> {
    const {
      rows: [row],
    } = await this.client.query<GuestRow>(
      `WITH req AS (
         UPDATE public.channel_join_requests r
         SET status = 'collected', decided_at = COALESCE(r.decided_at, $4::timestamptz)
         FROM public.channels ch
         WHERE r.id = $1 AND r.kind = 'guest' AND r.status = 'approved'
           AND ch.id = r.channel_id AND ch.status = 'active'
         RETURNING r.channel_id, r.invite_id, r.display_name, ch.owner_id
       ), inv AS (
         SELECT req.channel_id, req.display_name, req.owner_id, i.id AS invite_id,
                i.role, i.history
         FROM req JOIN public.channel_invites i ON i.id = req.invite_id
       ), dev AS (
         INSERT INTO public.devices (owner_id, name, kind)
         SELECT owner_id, display_name, 'guest' FROM inv
         RETURNING id
       ), cred AS (
         INSERT INTO public.credentials
           (device_id, token_verifier, scopes, allowed_channel_ids, expires_at, label)
         SELECT dev.id, $2, $3::text[], ARRAY[inv.channel_id], $5, 'guest'
         FROM dev, inv
         RETURNING id, device_id
       ), guest AS (
         INSERT INTO public.channel_guests
           (channel_id, device_id, display_name, role, invite_id, history_from_seq)
         SELECT inv.channel_id, dev.id, inv.display_name, inv.role, inv.invite_id,
                ${historyFloor("inv.history", "inv.channel_id")}
         FROM inv, dev
         RETURNING id
       ), attached AS (
         INSERT INTO public.device_channels (device_id, channel_id)
         SELECT dev.id, inv.channel_id FROM dev, inv
       )
       SELECT NULL::uuid AS request_id,
              (SELECT id FROM cred) AS credential_id,
              (SELECT device_id FROM cred) AS device_id,
              (SELECT id FROM guest) AS guest_id,
              (SELECT channel_id FROM inv) AS channel_id,
              (SELECT display_name FROM inv) AS display_name`,
      [
        input.requestId,
        Buffer.from(input.credentialVerifier),
        guestScopes,
        input.at,
        input.credentialExpiresAt,
      ],
    );
    const joined = toGuestJoin(row);
    if (joined.status === "joined") return joined;
    // Lost a race or the channel went away: report where the request stands.
    const request = await this.findGuestRequest(input.requestId);
    if (request?.status === "denied") return { status: "denied" };
    if (request?.status === "pending") return { status: "pending" };
    return { status: "gone" };
  }

  async listRequests(channelId: string): Promise<JoinRequest[]> {
    const { rows } = await this.client.query<{
      id: string;
      channel_id: string;
      kind: JoinRequest["kind"];
      display_name: string;
      created_at: Date;
    }>(
      `SELECT id, channel_id, kind, display_name, created_at
       FROM public.channel_join_requests
       WHERE channel_id = $1 AND status = 'pending'
       ORDER BY created_at, id LIMIT 200`,
      [channelId],
    );
    return rows.map((row) => ({
      id: row.id,
      channelId: row.channel_id,
      kind: row.kind,
      displayName: row.display_name,
      createdAt: row.created_at,
    }));
  }

  async decideRequest(
    channelId: string,
    requestId: string,
    approve: boolean,
    at: Date,
  ): Promise<JoinRequest | null> {
    // Approving an account request makes them a member in the same statement
    // (unless they have been blocked or the channel is full); approving a
    // guest only marks it, and the guest collects their token on their next
    // check-in.
    const {
      rows: [row],
    } = await this.client.query<{
      id: string;
      channel_id: string;
      kind: JoinRequest["kind"];
      display_name: string;
      created_at: Date;
    }>(
      `WITH decided AS (
         UPDATE public.channel_join_requests
         SET status = $3, decided_at = $4::timestamptz
         WHERE id = $1 AND channel_id = $2 AND status = 'pending'
         RETURNING id, channel_id, kind, display_name, created_at, invite_id,
                   account_id
       ), member AS (
         INSERT INTO public.channel_members
           (channel_id, account_id, role, history_from_seq)
         SELECT d.channel_id, d.account_id, i.role,
                ${historyFloor("i.history", "d.channel_id")}
         FROM decided d JOIN public.channel_invites i ON i.id = d.invite_id
         WHERE $3 = 'approved' AND d.kind = 'account'
           AND NOT EXISTS (SELECT 1 FROM public.channel_blocks b
                           WHERE b.channel_id = d.channel_id
                             AND b.account_id = d.account_id)
           AND (SELECT count(*) FROM public.channel_members m
                WHERE m.channel_id = d.channel_id) < $5
         ON CONFLICT (channel_id, account_id) DO NOTHING
       )
       SELECT id, channel_id, kind, display_name, created_at FROM decided`,
      [
        requestId,
        channelId,
        approve ? "approved" : "denied",
        at,
        inviteLimits.maxMembers,
      ],
    );
    return row
      ? {
          id: row.id,
          channelId: row.channel_id,
          kind: row.kind,
          displayName: row.display_name,
          createdAt: row.created_at,
        }
      : null;
  }

  async listGuests(channelId: string): Promise<ChannelGuest[]> {
    const { rows } = await this.client.query<{
      id: string;
      channel_id: string;
      device_id: string;
      display_name: string;
      role: ChannelGuest["role"];
      created_at: Date;
    }>(
      `SELECT id, channel_id, device_id, display_name, role, created_at
       FROM public.channel_guests WHERE channel_id = $1
       ORDER BY created_at DESC, id LIMIT 200`,
      [channelId],
    );
    return rows.map((row) => ({
      id: row.id,
      channelId: row.channel_id,
      deviceId: row.device_id,
      displayName: row.display_name,
      role: row.role,
      createdAt: row.created_at,
    }));
  }

  async removeGuest(
    channelId: string,
    guestId: string,
  ): Promise<string | null> {
    // The guest's device is disabled and its credentials revoked in the same
    // statement; deleting only the guest row would leave a device that the
    // owner's own membership would let back in.
    const {
      rows: [row],
    } = await this.client.query<{ device_id: string }>(
      `WITH g AS (
         DELETE FROM public.channel_guests WHERE id = $2 AND channel_id = $1
         RETURNING device_id
       ), detached AS (
         DELETE FROM public.device_channels
         WHERE device_id IN (SELECT device_id FROM g)
       ), revoked AS (
         UPDATE public.credentials SET revoked_at = now()
         WHERE device_id IN (SELECT device_id FROM g) AND revoked_at IS NULL
       ), disabled AS (
         UPDATE public.devices SET status = 'disabled'
         WHERE id IN (SELECT device_id FROM g)
       )
       SELECT device_id FROM g`,
      [channelId, guestId],
    );
    return row?.device_id ?? null;
  }

  async block(
    channelId: string,
    accountId: string,
    blockedBy: string,
  ): Promise<boolean> {
    const { rowCount } = await this.client.query(
      `WITH target AS (
         SELECT account_id FROM public.channel_members
         WHERE channel_id = $1 AND account_id = $2 AND role <> 'owner'
       ), blocked AS (
         INSERT INTO public.channel_blocks (channel_id, account_id, blocked_by)
         SELECT $1, account_id, $3 FROM target
         ON CONFLICT DO NOTHING
       ), removed AS (
         DELETE FROM public.channel_members
         WHERE channel_id = $1 AND account_id IN (SELECT account_id FROM target)
       ), detached AS (
         DELETE FROM public.device_channels dc
         USING public.devices d
         WHERE dc.channel_id = $1 AND d.id = dc.device_id
           AND d.owner_id IN (SELECT account_id FROM target)
       ), denied AS (
         UPDATE public.channel_join_requests SET status = 'denied', decided_at = now()
         WHERE channel_id = $1 AND status = 'pending'
           AND account_id IN (SELECT account_id FROM target)
       )
       SELECT account_id FROM target`,
      [channelId, accountId, blockedBy],
    );
    return rowCount === 1;
  }

  async unblock(channelId: string, accountId: string): Promise<boolean> {
    const { rowCount } = await this.client.query(
      `DELETE FROM public.channel_blocks WHERE channel_id = $1 AND account_id = $2`,
      [channelId, accountId],
    );
    return rowCount === 1;
  }

  async listBlocks(channelId: string): Promise<ChannelBlock[]> {
    const { rows } = await this.client.query<{
      channel_id: string;
      account_id: string;
      username: string;
      blocked_at: Date;
    }>(
      `SELECT b.channel_id, b.account_id, a.username, b.blocked_at
       FROM public.channel_blocks b JOIN public.accounts a ON a.id = b.account_id
       WHERE b.channel_id = $1 ORDER BY b.blocked_at DESC LIMIT 200`,
      [channelId],
    );
    return rows.map((row) => ({
      channelId: row.channel_id,
      accountId: row.account_id,
      username: row.username,
      blockedAt: row.blocked_at,
    }));
  }
}
