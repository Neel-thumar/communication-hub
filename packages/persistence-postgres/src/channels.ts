import type {
  ChannelPatch,
  ChannelReader,
  ChannelRepository,
  MessageRepository,
  NewChannel,
  NewMessage,
  ReceiptRepository,
} from "@hub/application";
import type { Channel, Message } from "@hub/domain";
import type { Pool } from "pg";

interface ChannelRow {
  id: string;
  type: Channel["type"];
  name: string;
  status: Channel["status"];
  retention_count: number;
  max_payload_bytes: number;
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
}

const channelColumns = `id, type, name, status, retention_count,
  max_payload_bytes, created_at`;
const messageColumns = `seq, id, channel_id, sender_device_id, message_type,
  payload, created_at`;

function toChannel(row: ChannelRow): Channel {
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    status: row.status,
    retentionCount: row.retention_count,
    maxPayloadBytes: row.max_payload_bytes,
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
  };
}

export class PostgresChannelRepository implements ChannelRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async create(input: NewChannel): Promise<Channel | null> {
    const {
      rows: [row],
    } = await this.client.query<ChannelRow>(
      `INSERT INTO public.channels
         (type, name, retention_count, max_payload_bytes)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (lower(name)) DO NOTHING
       RETURNING ${channelColumns}`,
      [input.type, input.name, input.retentionCount, input.maxPayloadBytes],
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

  async list(limit: number): Promise<Channel[]> {
    const { rows } = await this.client.query<ChannelRow>(
      `SELECT ${channelColumns} FROM public.channels
       ORDER BY created_at DESC, id DESC LIMIT $1`,
      [limit],
    );
    return rows.map(toChannel);
  }

  async disable(id: string): Promise<Channel | null> {
    const {
      rows: [row],
    } = await this.client.query<ChannelRow>(
      `UPDATE public.channels SET status = 'disabled' WHERE id = $1
       RETURNING ${channelColumns}`,
      [id],
    );
    return row ? toChannel(row) : null;
  }

  async update(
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
           status = COALESCE($5, status)
         WHERE id = $1
         RETURNING ${channelColumns}`,
        [
          id,
          patch.name ?? null,
          patch.retentionCount ?? null,
          patch.maxPayloadBytes ?? null,
          patch.status ?? null,
        ],
      );
      return row ? toChannel(row) : null;
    } catch (error) {
      // 23505: the case-insensitive unique name index.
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
           (channel_id, sender_device_id, message_type, payload)
         VALUES ($1, $2, $3, $4::jsonb)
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
      ],
    );
    if (!row) throw new Error("Message insert did not return a row");
    return toMessage(row);
  }

  async recent(
    channelId: string,
    limit: number,
    before?: string,
  ): Promise<Message[]> {
    const { rows } = await this.client.query<MessageRow>(
      `SELECT ${messageColumns} FROM public.messages
       WHERE channel_id = $1 AND ($3::bigint IS NULL OR seq < $3::bigint)
       ORDER BY seq DESC LIMIT $2`,
      [channelId, limit, before ?? null],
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
}

export class PostgresReceiptRepository implements ReceiptRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  // The WHERE clause skips the write when nothing advanced, so repeated
  // polls of an unchanged channel cost a read, not a row update.
  async markRead(
    channelId: string,
    deviceId: string,
    cursor: string,
  ): Promise<void> {
    await this.client.query(
      `INSERT INTO public.channel_reads
         (channel_id, device_id, last_read_seq)
       VALUES ($1, $2, $3::bigint)
       ON CONFLICT (channel_id, device_id) DO UPDATE
         SET last_read_seq = EXCLUDED.last_read_seq, last_read_at = now()
         WHERE public.channel_reads.last_read_seq < EXCLUDED.last_read_seq`,
      [channelId, deviceId, cursor],
    );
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
