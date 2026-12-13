import type { GrantableRole, MemberRepository } from "@hub/application";
import { isMemberRole, type ChannelMember, type MemberRole } from "@hub/domain";
import type { Pool } from "pg";

interface MemberRow {
  channel_id: string;
  account_id: string;
  username: string;
  role: string;
  joined_at: Date;
}

// A role this build doesn't know about is treated as the least privileged.
const toRole = (value: string): MemberRole =>
  isMemberRole(value) ? value : "readonly";

function toMember(row: MemberRow): ChannelMember {
  return {
    channelId: row.channel_id,
    accountId: row.account_id,
    username: row.username,
    role: toRole(row.role),
    joinedAt: row.joined_at,
  };
}

const selectMember = `SELECT cm.channel_id, cm.account_id, a.username, cm.role, cm.joined_at
  FROM public.channel_members cm
  JOIN public.accounts a ON a.id = cm.account_id`;

export class PostgresMemberRepository implements MemberRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async add(
    channelId: string,
    accountId: string,
    role: GrantableRole,
  ): Promise<ChannelMember | null> {
    // Only real channels and active accounts; an existing member is left as is.
    await this.client.query(
      `INSERT INTO public.channel_members (channel_id, account_id, role)
       SELECT c.id, a.id, $3 FROM public.channels c, public.accounts a
       WHERE c.id = $1 AND a.id = $2 AND a.status = 'active'
       ON CONFLICT (channel_id, account_id) DO NOTHING`,
      [channelId, accountId, role],
    );
    const {
      rows: [row],
    } = await this.client.query<MemberRow>(
      `${selectMember} WHERE cm.channel_id = $1 AND cm.account_id = $2`,
      [channelId, accountId],
    );
    return row ? toMember(row) : null;
  }

  async list(channelId: string, limit: number): Promise<ChannelMember[]> {
    const { rows } = await this.client.query<MemberRow>(
      `${selectMember} WHERE cm.channel_id = $1
       ORDER BY (cm.role = 'owner') DESC, cm.joined_at, a.username LIMIT $2`,
      [channelId, limit],
    );
    return rows.map(toMember);
  }

  async setRole(
    channelId: string,
    accountId: string,
    role: GrantableRole,
  ): Promise<ChannelMember | null> {
    const { rowCount } = await this.client.query(
      `UPDATE public.channel_members SET role = $3
       WHERE channel_id = $1 AND account_id = $2 AND role <> 'owner'`,
      [channelId, accountId, role],
    );
    if (rowCount !== 1) return null;
    const {
      rows: [row],
    } = await this.client.query<MemberRow>(
      `${selectMember} WHERE cm.channel_id = $1 AND cm.account_id = $2`,
      [channelId, accountId],
    );
    return row ? toMember(row) : null;
  }

  async remove(channelId: string, accountId: string): Promise<boolean> {
    // One statement: the membership and the person's device attachments go
    // together, so no device keeps a way in.
    const { rowCount } = await this.client.query(
      `WITH removed AS (
         DELETE FROM public.channel_members
         WHERE channel_id = $1 AND account_id = $2 AND role <> 'owner'
         RETURNING 1
       ), detached AS (
         DELETE FROM public.device_channels dc
         USING public.devices d
         WHERE dc.channel_id = $1 AND d.id = dc.device_id AND d.owner_id = $2
           AND EXISTS (SELECT 1 FROM removed)
       )
       SELECT 1 FROM removed`,
      [channelId, accountId],
    );
    return rowCount === 1;
  }
}
