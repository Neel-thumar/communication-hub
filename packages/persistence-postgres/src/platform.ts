import type {
  AccountOverview,
  PlatformRepository,
  PlatformStats,
  QuotaUsage,
  ReportView,
} from "@hub/application";
import { isAccountRole, type Account } from "@hub/domain";
import type { Pool } from "pg";

interface OverviewRow {
  id: string;
  username: string;
  role: string;
  status: Account["status"];
  created_at: Date;
  max_devices: number | null;
  max_channels: number | null;
  device_count: number;
  channel_count: number;
}

// Counts of what an account owns. Guest devices are not the person's devices,
// and disabled (signed-out) devices don't count toward the limit.
const overviewSelect = `
  SELECT a.id, a.username, a.role, a.status, a.created_at,
         a.max_devices, a.max_channels,
         (SELECT count(*) FROM public.devices d
           WHERE d.owner_id = a.id AND d.kind <> 'guest'
             AND d.status = 'active')::int AS device_count,
         (SELECT count(*) FROM public.channels c
           WHERE c.owner_id = a.id)::int AS channel_count
  FROM public.accounts a`;

function toOverview(row: OverviewRow): AccountOverview {
  return {
    account: {
      id: row.id,
      username: row.username,
      // Unknown roles read as the least privileged.
      role: isAccountRole(row.role) ? row.role : "user",
      status: row.status,
      createdAt: row.created_at,
    },
    maxDevices: row.max_devices,
    maxChannels: row.max_channels,
    deviceCount: row.device_count,
    channelCount: row.channel_count,
  };
}

interface ReportRow {
  id: string;
  channel_id: string;
  owner_username: string;
  member_count: number;
  message_count: number;
  reporter_username: string;
  reason: string;
  status: ReportView["status"];
  created_at: Date;
  resolved_at: Date | null;
}

// Deliberately no channel name and no message content: metadata only.
const reportSelect = `
  SELECT r.id, r.channel_id, o.username AS owner_username,
         (SELECT count(*) FROM public.channel_members m
           WHERE m.channel_id = r.channel_id)::int AS member_count,
         (SELECT count(*) FROM public.messages m
           WHERE m.channel_id = r.channel_id)::int AS message_count,
         rep.username AS reporter_username, r.reason, r.status,
         r.created_at, r.resolved_at
  FROM public.channel_reports r
  JOIN public.channels c ON c.id = r.channel_id
  JOIN public.accounts o ON o.id = c.owner_id
  JOIN public.accounts rep ON rep.id = r.reporter_id`;

function toReport(row: ReportRow): ReportView {
  return {
    id: row.id,
    channelId: row.channel_id,
    ownerUsername: row.owner_username,
    memberCount: row.member_count,
    messageCount: row.message_count,
    reporterUsername: row.reporter_username,
    reason: row.reason,
    status: row.status,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
  };
}

export class PostgresPlatformRepository implements PlatformRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async listAccounts(limit: number): Promise<AccountOverview[]> {
    const { rows } = await this.client.query<OverviewRow>(
      `${overviewSelect} ORDER BY a.created_at DESC, a.id LIMIT $1`,
      [limit],
    );
    return rows.map(toOverview);
  }

  async findOverview(id: string): Promise<AccountOverview | null> {
    const {
      rows: [row],
    } = await this.client.query<OverviewRow>(
      `${overviewSelect} WHERE a.id = $1`,
      [id],
    );
    return row ? toOverview(row) : null;
  }

  async setStatus(
    id: string,
    status: Account["status"],
    at: Date,
  ): Promise<Account | null> {
    // Suspending ends every session in the same statement.
    const { rowCount } = await this.client.query(
      `WITH updated AS (
         UPDATE public.accounts SET status = $2 WHERE id = $1 RETURNING id
       ), revoked AS (
         UPDATE public.account_sessions SET revoked_at = $3::timestamptz
         WHERE revoked_at IS NULL AND $2 = 'disabled'
           AND account_id IN (SELECT id FROM updated)
       )
       SELECT id FROM updated`,
      [id, status, at],
    );
    return rowCount === 1
      ? ((await this.findOverview(id))?.account ?? null)
      : null;
  }

  async setQuotas(
    id: string,
    quotas: { maxDevices?: number | null; maxChannels?: number | null },
  ): Promise<AccountOverview | null> {
    const { rowCount } = await this.client.query(
      `UPDATE public.accounts SET
         max_devices = CASE WHEN $2::boolean THEN $3::int ELSE max_devices END,
         max_channels = CASE WHEN $4::boolean THEN $5::int ELSE max_channels END
       WHERE id = $1`,
      [
        id,
        quotas.maxDevices !== undefined,
        quotas.maxDevices ?? null,
        quotas.maxChannels !== undefined,
        quotas.maxChannels ?? null,
      ],
    );
    return rowCount === 1 ? this.findOverview(id) : null;
  }

  async deleteAccount(id: string): Promise<{ channelIds: string[] } | null> {
    // One statement. Foreign keys are checked when it finishes, so parents and
    // children can go together. Messages the account's devices sent into other
    // people's channels go too (they reference the devices).
    const {
      rows: [row],
    } = await this.client.query<{ channel_ids: string[] | null; n: number }>(
      `WITH acct AS (
         SELECT id FROM public.accounts WHERE id = $1 AND role = 'user'
       ), own_channels AS (
         SELECT id FROM public.channels WHERE owner_id IN (SELECT id FROM acct)
       ), own_devices AS (
         SELECT id FROM public.devices WHERE owner_id IN (SELECT id FROM acct)
       ), del_messages AS (
         DELETE FROM public.messages
         WHERE channel_id IN (SELECT id FROM own_channels)
            OR sender_device_id IN (SELECT id FROM own_devices)
       ), del_reads AS (
         DELETE FROM public.channel_reads
         WHERE channel_id IN (SELECT id FROM own_channels)
            OR device_id IN (SELECT id FROM own_devices)
       ), del_assignments AS (
         DELETE FROM public.device_channels
         WHERE channel_id IN (SELECT id FROM own_channels)
            OR device_id IN (SELECT id FROM own_devices)
       ), del_guests AS (
         DELETE FROM public.channel_guests
         WHERE channel_id IN (SELECT id FROM own_channels)
            OR device_id IN (SELECT id FROM own_devices)
       ), del_requests AS (
         DELETE FROM public.channel_join_requests
         WHERE channel_id IN (SELECT id FROM own_channels)
            OR account_id IN (SELECT id FROM acct)
       ), del_blocks AS (
         DELETE FROM public.channel_blocks
         WHERE channel_id IN (SELECT id FROM own_channels)
            OR account_id IN (SELECT id FROM acct)
            OR blocked_by IN (SELECT id FROM acct)
       ), hand_over_invites AS (
         UPDATE public.channel_invites i
         SET created_by = c.owner_id, revoked_at = COALESCE(i.revoked_at, now())
         FROM public.channels c
         WHERE c.id = i.channel_id AND i.created_by IN (SELECT id FROM acct)
           AND i.channel_id NOT IN (SELECT id FROM own_channels)
       ), del_invites AS (
         DELETE FROM public.channel_invites
         WHERE channel_id IN (SELECT id FROM own_channels)
       ), del_members AS (
         DELETE FROM public.channel_members
         WHERE channel_id IN (SELECT id FROM own_channels)
            OR account_id IN (SELECT id FROM acct)
       ), del_credentials AS (
         DELETE FROM public.credentials
         WHERE device_id IN (SELECT id FROM own_devices)
       ), del_sessions AS (
         DELETE FROM public.account_sessions
         WHERE account_id IN (SELECT id FROM acct)
       ), orphan_signup_links AS (
         -- Kept, not deleted: people who joined with one still point at it.
         UPDATE public.signup_links
         SET created_by = NULL, revoked_at = COALESCE(revoked_at, now())
         WHERE created_by IN (SELECT id FROM acct)
       ), del_devices AS (
         DELETE FROM public.devices WHERE id IN (SELECT id FROM own_devices)
       ), del_channels AS (
         DELETE FROM public.channels
         WHERE id IN (SELECT id FROM own_channels) RETURNING id
       ), del_account AS (
         DELETE FROM public.accounts WHERE id IN (SELECT id FROM acct)
         RETURNING id
       )
       SELECT (SELECT array_agg(id) FROM del_channels) AS channel_ids,
              (SELECT count(*) FROM del_account)::int AS n`,
      [id],
    );
    if (!row || row.n !== 1) return null;
    return { channelIds: row.channel_ids ?? [] };
  }

  async usage(accountId: string): Promise<QuotaUsage | null> {
    const found = await this.findOverview(accountId);
    return found
      ? {
          maxDevices: found.maxDevices,
          maxChannels: found.maxChannels,
          deviceCount: found.deviceCount,
          channelCount: found.channelCount,
        }
      : null;
  }

  async stats(now: Date): Promise<PlatformStats> {
    const {
      rows: [c],
    } = await this.client.query<Record<string, number>>(
      `SELECT
         (SELECT count(*) FROM public.accounts)::int AS accounts_total,
         (SELECT count(*) FROM public.accounts WHERE status = 'active')::int AS accounts_active,
         (SELECT count(*) FROM public.accounts WHERE status <> 'active')::int AS accounts_suspended,
         (SELECT count(*) FROM public.accounts WHERE role = 'admin')::int AS accounts_admins,
         (SELECT count(*) FROM public.accounts
           WHERE created_at > $1::timestamptz - interval '7 days')::int AS signups_7d,
         (SELECT count(*) FROM public.accounts
           WHERE created_at > $1::timestamptz - interval '30 days')::int AS signups_30d,
         (SELECT count(DISTINCT account_id) FROM public.account_sessions
           WHERE created_at > $1::timestamptz - interval '7 days')::int AS active_7d,
         (SELECT count(*) FROM public.channels WHERE type = 'chat')::int AS channels_chat,
         (SELECT count(*) FROM public.channels WHERE type = 'json')::int AS channels_json,
         (SELECT count(*) FROM public.messages
           WHERE created_at > $1::timestamptz - interval '24 hours')::int AS messages_24h,
         (SELECT count(*) FROM public.signup_links
           WHERE revoked_at IS NULL AND expires_at > $1::timestamptz
             AND use_count < max_uses)::int AS open_invitations,
         (SELECT count(*) FROM public.devices WHERE kind <> 'guest')::int AS devices_total,
         (SELECT count(*) FROM public.devices
           WHERE kind <> 'guest' AND status = 'active')::int AS devices_active,
         (SELECT count(*) FROM public.channels)::int AS channels_total,
         (SELECT count(*) FROM public.channels WHERE status = 'active')::int AS channels_active,
         (SELECT count(*) FROM public.channels WHERE encrypted)::int AS channels_encrypted,
         (SELECT count(*) FROM public.devices WHERE kind = 'guest')::int AS guests,
         (SELECT count(*) FROM public.messages)::int AS messages,
         (SELECT count(*) FROM public.channel_reports WHERE status = 'open')::int AS open_reports`,
      [now],
    );
    const { rows: events } = await this.client.query<{
      action: string;
      count: number;
    }>(
      `SELECT action, count(*)::int AS count FROM public.audit_events
       WHERE occurred_at > $1::timestamptz - interval '24 hours'
       GROUP BY action ORDER BY count DESC, action LIMIT 20`,
      [now],
    );
    const { rows: days } = await this.client.query<{
      day: string;
      signups: number;
      messages: number;
      sign_ins: number;
    }>(
      `SELECT to_char(d, 'YYYY-MM-DD') AS day,
              (SELECT count(*) FROM public.accounts
                WHERE (created_at AT TIME ZONE 'UTC')::date = d)::int AS signups,
              (SELECT count(*) FROM public.messages
                WHERE (created_at AT TIME ZONE 'UTC')::date = d)::int AS messages,
              (SELECT count(*) FROM public.audit_events
                WHERE action = 'account.login.succeeded'
                  AND (occurred_at AT TIME ZONE 'UTC')::date = d)::int AS sign_ins
       FROM generate_series(
              ($1::timestamptz AT TIME ZONE 'UTC')::date - 13,
              ($1::timestamptz AT TIME ZONE 'UTC')::date, interval '1 day') AS g(d)
       ORDER BY d`,
      [now],
    );
    const n = (key: string) => c?.[key] ?? 0;
    return {
      accounts: {
        total: n("accounts_total"),
        active: n("accounts_active"),
        suspended: n("accounts_suspended"),
        admins: n("accounts_admins"),
        signupsLast7Days: n("signups_7d"),
        signupsLast30Days: n("signups_30d"),
        activeLast7Days: n("active_7d"),
      },
      devices: { total: n("devices_total"), active: n("devices_active") },
      channels: {
        total: n("channels_total"),
        active: n("channels_active"),
        encrypted: n("channels_encrypted"),
        chat: n("channels_chat"),
        json: n("channels_json"),
      },
      guests: n("guests"),
      messages: n("messages"),
      messagesLast24h: n("messages_24h"),
      openReports: n("open_reports"),
      openInvitations: n("open_invitations"),
      daily: days.map((r) => ({
        date: r.day,
        signups: r.signups,
        messages: r.messages,
        signIns: r.sign_ins,
      })),
      events24h: events,
    };
  }

  async createReport(input: {
    channelId: string;
    reporterId: string;
    reason: string;
  }): Promise<"ok" | "duplicate" | "not_member"> {
    const member = await this.client.query(
      `SELECT 1 FROM public.channel_members
       WHERE channel_id = $1 AND account_id = $2`,
      [input.channelId, input.reporterId],
    );
    if (member.rowCount !== 1) return "not_member";
    const result = await this.client.query(
      `INSERT INTO public.channel_reports (channel_id, reporter_id, reason)
       VALUES ($1, $2, $3)
       ON CONFLICT (channel_id, reporter_id) WHERE status = 'open' DO NOTHING`,
      [input.channelId, input.reporterId, input.reason],
    );
    return result.rowCount === 1 ? "ok" : "duplicate";
  }

  async listReports(limit: number): Promise<ReportView[]> {
    const { rows } = await this.client.query<ReportRow>(
      `${reportSelect}
       ORDER BY (r.status = 'open') DESC, r.created_at DESC, r.id LIMIT $1`,
      [limit],
    );
    return rows.map(toReport);
  }

  async resolveReport(
    id: string,
    adminId: string,
    status: "dismissed" | "actioned",
    at: Date,
  ): Promise<ReportView | null> {
    const result = await this.client.query(
      `UPDATE public.channel_reports
       SET status = $3, resolved_at = $4::timestamptz, resolved_by = $2
       WHERE id = $1 AND status = 'open'`,
      [id, adminId, status, at],
    );
    if (result.rowCount !== 1) return null;
    const {
      rows: [row],
    } = await this.client.query<ReportRow>(`${reportSelect} WHERE r.id = $1`, [
      id,
    ]);
    return row ? toReport(row) : null;
  }

  async disableChannel(channelId: string): Promise<boolean> {
    const result = await this.client.query(
      `UPDATE public.channels SET status = 'disabled' WHERE id = $1`,
      [channelId],
    );
    return result.rowCount === 1;
  }
}
