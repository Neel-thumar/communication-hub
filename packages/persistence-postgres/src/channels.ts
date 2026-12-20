import type {
  ChannelAccess,
  ChannelLatest,
  ChannelPatch,
  ChannelReader,
  ChannelRepository,
  MessageRepository,
  NewChannel,
  NewMessage,
  ReadEvents,
  ReceiptRepository,
} from "@hub/application";
import {
  isMemberRole,
  type Channel,
  type MemberRole,
  type Message,
} from "@hub/domain";
import type { Pool } from "pg";

interface ChannelRow {
  id: string;
  owner_id: string;
  type: Channel["type"];
  name: string;
  status: Channel["status"];
  retention_count: number;
  max_payload_bytes: number;
  encrypted: boolean;
  key_id: string | null;
  created_at: Date;
}

interface MessageRow {
  seq: string;
  id: string;
  channel_id: string;
  sender_device_id: string;
  message_type: string;
  payload: unknown;
  created_at: Date;
  reply_to: string | null;
}

const channelColumns = `id, owner_id, type, name, status, retention_count,
  max_payload_bytes, encrypted, key_id, created_at`;
const messageColumns = `seq, id, channel_id, sender_device_id, message_type,
  payload, created_at, reply_to`;

const prefixed = (alias: string) =>
  channelColumns
    .split(",")
    .map((column) => `${alias}.${column.trim()}`)
    .join(", ");

// A role this build doesn't know about is treated as the least privileged.
function toRole(value: string): MemberRole {
  return isMemberRole(value) ? value : "readonly";
}

function toChannel(row: ChannelRow): Channel {
  return {
    id: row.id,
    ownerId: row.owner_id,
    type: row.type,
    name: row.name,
    status: row.status,
    retentionCount: row.retention_count,
    maxPayloadBytes: row.max_payload_bytes,
    encrypted: row.encrypted,
    keyId: row.key_id,
    createdAt: row.created_at,
  };
}

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    channelId: row.channel_id,
    senderDeviceId: row.sender_device_id,
    type: row.message_type,
    payload: row.payload,
    createdAt: row.created_at,
    cursor: row.seq,
    replyTo: row.reply_to,
  };
}

export class PostgresChannelRepository implements ChannelRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async create(input: NewChannel): Promise<Channel | null> {
    // One statement: the channel and its owner's membership appear together.
    const {
      rows: [row],
    } = await this.client.query<ChannelRow>(
      `WITH created AS (
         INSERT INTO public.channels
           (owner_id, type, name, retention_count, max_payload_bytes)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (owner_id, lower(name)) DO NOTHING
         RETURNING ${channelColumns}
       ), member AS (
         INSERT INTO public.channel_members (channel_id, account_id, role)
         SELECT id, owner_id, 'owner' FROM created
       )
       SELECT ${channelColumns} FROM created`,
      [
        input.ownerId,
        input.type,
        input.name,
        input.retentionCount,
        input.maxPayloadBytes,
      ],
    );
    return row ? toChannel(row) : null;
  }

  async findById(id: string): Promise<Channel | null> {
    const {
      rows: [row],
    } = await this.client.query<ChannelRow>(
      `SELECT ${channelColumns} FROM public.channels WHERE id = $1`,
      [id],
    );
    return row ? toChannel(row) : null;
  }

  async findForMember(
    accountId: string,
    id: string,
  ): Promise<ChannelAccess | null> {
    const {
      rows: [row],
    } = await this.client.query<
      ChannelRow & { member_role: string; history_from: string | null }
    >(
      `SELECT ${prefixed("c")}, cm.role AS member_role,
              cm.history_from_seq::text AS history_from
       FROM public.channels c
       JOIN public.channel_members cm
         ON cm.channel_id = c.id AND cm.account_id = $2
       WHERE c.id = $1`,
      [id, accountId],
    );
    return row
      ? {
          channel: toChannel(row),
          role: toRole(row.member_role),
          historyFrom: row.history_from,
        }
      : null;
  }

  async listForMember(
    accountId: string,
    limit: number,
  ): Promise<ChannelAccess[]> {
    const { rows } = await this.client.query<
      ChannelRow & { member_role: string; history_from: string | null }
    >(
      `SELECT ${prefixed("c")}, cm.role AS member_role,
              cm.history_from_seq::text AS history_from
       FROM public.channels c
       JOIN public.channel_members cm
         ON cm.channel_id = c.id AND cm.account_id = $1
       ORDER BY c.created_at DESC, c.id DESC LIMIT $2`,
      [accountId, limit],
    );
    return rows.map((row) => ({
      channel: toChannel(row),
      role: toRole(row.member_role),
      historyFrom: row.history_from,
    }));
  }

  async disable(ownerId: string, id: string): Promise<Channel | null> {
    const {
      rows: [row],
    } = await this.client.query<ChannelRow>(
      `UPDATE public.channels SET status = 'disabled'
       WHERE id = $1 AND owner_id = $2
       RETURNING ${channelColumns}`,
      [id, ownerId],
    );
    return row ? toChannel(row) : null;
  }

  async update(
    ownerId: string,
    id: string,
    patch: ChannelPatch,
  ): Promise<Channel | null | "name_taken"> {
    try {
      const {
        rows: [row],
      } = await this.client.query<ChannelRow>(
        `UPDATE public.channels SET
           name = COALESCE($2, name),
           retention_count = COALESCE($3, retention_count),
           max_payload_bytes = COALESCE($4, max_payload_bytes),
           status = COALESCE($5, status),
           encrypted = COALESCE($7, encrypted),
           key_id = CASE WHEN $8::boolean THEN $9 ELSE key_id END
         WHERE id = $1 AND owner_id = $6
         RETURNING ${channelColumns}`,
        [
          id,
          patch.name ?? null,
          patch.retentionCount ?? null,
          patch.maxPayloadBytes ?? null,
          patch.status ?? null,
          ownerId,
          patch.encrypted ?? null,
          patch.keyId !== undefined,
          patch.keyId ?? null,
        ],
      );
      return row ? toChannel(row) : null;
    } catch (error) {
      // 23505: the per-owner case-insensitive unique name index.
      if ((error as { code?: string }).code === "23505") return "name_taken";
      throw error;
    }
  }

  async findByIds(ids: readonly string[]): Promise<Channel[]> {
    if (ids.length === 0) return [];
    const { rows } = await this.client.query<ChannelRow>(
      `SELECT ${channelColumns} FROM public.channels
       WHERE id = ANY($1::uuid[]) ORDER BY lower(name), id`,
      [ids],
    );
    return rows.map(toChannel);
  }
}

export class PostgresMessageRepository implements MessageRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  // One statement, so retention can't be skipped. Concurrent publishes may
  // briefly leave a message over the limit; the next publish trims it.
  async append(input: NewMessage): Promise<Message> {
    const {
      rows: [row],
    } = await this.client.query<MessageRow>(
      `WITH inserted AS (
         INSERT INTO public.messages
           (channel_id, sender_device_id, message_type, payload, reply_to)
         VALUES ($1, $2, $3, $4::jsonb, $6::uuid)
         RETURNING ${messageColumns}
       ), trimmed AS (
         DELETE FROM public.messages
         WHERE channel_id = $1 AND seq <= (
           SELECT seq FROM public.messages WHERE channel_id = $1
           ORDER BY seq DESC OFFSET ($5::int - 1) LIMIT 1
         )
       )
       SELECT ${messageColumns} FROM inserted`,
      [
        input.channelId,
        input.senderDeviceId,
        input.type,
        JSON.stringify(input.payload),
        input.retentionCount,
        input.replyTo ?? null,
      ],
    );
    if (!row) throw new Error("Message insert did not return a row");
    return toMessage(row);
  }

  async existsInChannel(
    channelId: string,
    messageId: string,
  ): Promise<boolean> {
    const { rows } = await this.client.query(
      `SELECT 1 FROM public.messages WHERE channel_id = $1 AND id = $2::uuid`,
      [channelId, messageId],
    );
    return rows.length > 0;
  }

  async recent(
    channelId: string,
    limit: number,
    before?: string,
    floor?: string,
  ): Promise<Message[]> {
    const { rows } = await this.client.query<MessageRow>(
      `SELECT ${messageColumns} FROM public.messages
       WHERE channel_id = $1 AND ($3::bigint IS NULL OR seq < $3::bigint)
         AND ($4::bigint IS NULL OR seq > $4::bigint)
       ORDER BY seq DESC LIMIT $2`,
      [channelId, limit, before ?? null, floor ?? null],
    );
    return rows.map(toMessage);
  }

  async after(
    channelId: string,
    after: string,
    limit: number,
  ): Promise<Message[]> {
    const { rows } = await this.client.query<MessageRow>(
      `SELECT ${messageColumns} FROM public.messages
       WHERE channel_id = $1 AND seq > $3::bigint
       ORDER BY seq ASC LIMIT $2`,
      [channelId, limit, after],
    );
    return rows.map(toMessage);
  }

  // One index probe per channel (messages_channel_seq_idx), newest first.
  async latest(
    channels: readonly { channelId: string; after: string | null }[],
  ): Promise<ChannelLatest[]> {
    if (channels.length === 0) return [];
    const { rows } = await this.client.query<{
      channel_id: string;
      seq: string;
      created_at: Date;
    }>(
      `SELECT c.channel_id, m.seq, m.created_at
       FROM unnest($1::uuid[], $2::bigint[]) AS c(channel_id, after_seq)
       CROSS JOIN LATERAL (
         SELECT seq, created_at FROM public.messages
         WHERE channel_id = c.channel_id AND seq > c.after_seq
         ORDER BY seq DESC LIMIT 1
       ) m
       ORDER BY m.seq DESC`,
      [channels.map((c) => c.channelId), channels.map((c) => c.after ?? "0")],
    );
    return rows.map((row) => ({
      channelId: row.channel_id,
      cursor: String(row.seq),
      createdAt: row.created_at,
    }));
  }
}

export class PostgresReceiptRepository implements ReceiptRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  // The WHERE clause skips the write when nothing advanced, so repeated
  // polls of an unchanged channel cost a read, not a row update.
  // Every real move takes a new read-event number (the changes feed's
  // reads cursor); a skipped write takes none.
  async markRead(
    channelId: string,
    deviceId: string,
    cursor: string,
  ): Promise<boolean> {
    const { rowCount } = await this.client.query(
      `INSERT INTO public.channel_reads
         (channel_id, device_id, last_read_seq, event_seq)
       VALUES ($1, $2, $3::bigint, nextval('public.channel_read_event_seq'))
       ON CONFLICT (channel_id, device_id) DO UPDATE
         SET last_read_seq = EXCLUDED.last_read_seq, last_read_at = now(),
             event_seq = EXCLUDED.event_seq
         WHERE public.channel_reads.last_read_seq < EXCLUDED.last_read_seq`,
      [channelId, deviceId, cursor],
    );
    return rowCount === 1;
  }

  async readEvents(
    channelIds: readonly string[],
    after: string | null,
    exceptDeviceId: string,
    limit: number,
  ): Promise<ReadEvents> {
    if (channelIds.length === 0) {
      return { events: [], cursor: after, more: false };
    }
    if (after === null) {
      const { rows } = await this.client.query<{ max: string | null }>(
        `SELECT max(event_seq)::text AS max FROM public.channel_reads
         WHERE channel_id = ANY($1::uuid[])`,
        [channelIds],
      );
      return { events: [], cursor: rows[0]?.max ?? "0", more: false };
    }
    const { rows } = await this.client.query<{
      channel_id: string;
      device_id: string;
      last_read_seq: string;
      last_read_at: Date;
      event_seq: string;
    }>(
      `SELECT channel_id, device_id, last_read_seq::text AS last_read_seq,
              last_read_at, event_seq::text AS event_seq
       FROM public.channel_reads
       WHERE channel_id = ANY($1::uuid[]) AND event_seq > $2::bigint
       ORDER BY event_seq LIMIT $3`,
      [channelIds, after, limit + 1],
    );
    const page = rows.slice(0, limit);
    return {
      events: page
        .filter((row) => row.device_id !== exceptDeviceId)
        .map((row) => ({
          channelId: row.channel_id,
          deviceId: row.device_id,
          cursor: row.last_read_seq,
          readAt: row.last_read_at,
        })),
      cursor: page.at(-1)?.event_seq ?? after,
      more: rows.length > limit,
    };
  }

  async readers(channelId: string): Promise<ChannelReader[]> {
    const { rows } = await this.client.query<{
      device_id: string;
      last_read_seq: string;
      last_read_at: Date;
    }>(
      `SELECT device_id, last_read_seq, last_read_at
       FROM public.channel_reads WHERE channel_id = $1
       ORDER BY last_read_at DESC LIMIT 100`,
      [channelId],
    );
    return rows.map((row) => ({
      deviceId: row.device_id,
      lastReadCursor: row.last_read_seq,
      lastReadAt: row.last_read_at,
    }));
  }

  async deviceNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const { rows } = await this.client.query<{ id: string; name: string }>(
      `SELECT id, name FROM public.devices WHERE id = ANY($1::uuid[])`,
      [ids],
    );
    return new Map(rows.map((row) => [row.id, row.name]));
  }
}
