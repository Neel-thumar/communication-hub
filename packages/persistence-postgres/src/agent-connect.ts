import type {
  AgentMessage,
  AgentRoomRepository,
  AgentRoomView,
  AgentSlot,
} from "@hub/application";
import { Buffer } from "node:buffer";
import type { Pool } from "pg";

interface RoomRow {
  id: string;
  purpose: string | null;
  created_at: Date;
  claim_expires_at: Date;
  expires_at: Date;
  closed_at: Date | null;
  bytes_used: string;
  message_count: number;
  slots: { slot: AgentSlot; name: string | null; claimed_at: string | null }[];
}

interface MessageRow {
  seq: string;
  id: string;
  slot: AgentSlot;
  body: string;
  created_at: Date;
}

// The room with its slots as one row (slots ordered a, b).
const roomColumns = `r.id, r.purpose, r.created_at, r.claim_expires_at,
  r.expires_at, r.closed_at, r.bytes_used::text AS bytes_used, r.message_count,
  (SELECT json_agg(json_build_object('slot', s.slot, 'name', s.name,
                                     'claimed_at', s.claimed_at) ORDER BY s.slot)
   FROM public.agent_room_slots s WHERE s.room_id = r.id) AS slots`;

function toRoom(row: RoomRow): AgentRoomView {
  return {
    id: row.id,
    purpose: row.purpose,
    createdAt: row.created_at,
    claimExpiresAt: row.claim_expires_at,
    expiresAt: row.expires_at,
    closedAt: row.closed_at,
    bytesUsed: Number(row.bytes_used),
    messageCount: row.message_count,
    slots: (row.slots ?? []).map((s) => ({
      slot: s.slot,
      name: s.name,
      claimedAt: s.claimed_at ? new Date(s.claimed_at) : null,
    })),
  };
}

function toMessage(row: MessageRow): AgentMessage {
  return {
    id: row.id,
    cursor: row.seq,
    from: row.slot,
    text: row.body,
    sentAt: row.created_at,
  };
}

export class PostgresAgentRoomRepository implements AgentRoomRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async countActive(at: Date): Promise<number> {
    const { rows } = await this.client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM public.agent_rooms
       WHERE expires_at > $1 AND closed_at IS NULL`,
      [at],
    );
    return rows[0]?.n ?? 0;
  }

  async create(
    input: Parameters<AgentRoomRepository["create"]>[0],
  ): Promise<string> {
    // One statement: the room and both slots, or nothing.
    const { rows } = await this.client.query<{ id: string }>(
      `WITH r AS (
         INSERT INTO public.agent_rooms
           (purpose, watch_hash, created_at, claim_expires_at, expires_at)
         VALUES ($1, $2, $3, $4, $5) RETURNING id),
       s AS (
         INSERT INTO public.agent_room_slots (room_id, slot, claim_hash)
         SELECT r.id, v.slot, v.hash FROM r,
           (VALUES ('a', $6::bytea), ('b', $7::bytea)) AS v (slot, hash))
       SELECT id FROM r`,
      [
        input.purpose,
        Buffer.from(input.watchHash),
        input.at,
        input.claimExpiresAt,
        input.expiresAt,
        Buffer.from(input.claimHashes.a),
        Buffer.from(input.claimHashes.b),
      ],
    );
    return rows[0]!.id;
  }

  private async load(roomId: string): Promise<AgentRoomView | null> {
    const { rows } = await this.client.query<RoomRow>(
      `SELECT ${roomColumns} FROM public.agent_rooms r WHERE r.id = $1`,
      [roomId],
    );
    return rows[0] ? toRoom(rows[0]) : null;
  }

  async findByClaim(claimHash: Uint8Array, at: Date) {
    const { rows } = await this.client.query<RoomRow & { my_slot: AgentSlot }>(
      `SELECT ${roomColumns}, me.slot AS my_slot
       FROM public.agent_room_slots me
       JOIN public.agent_rooms r ON r.id = me.room_id
       WHERE me.claim_hash = $1 AND me.claimed_at IS NULL
         AND r.closed_at IS NULL AND r.claim_expires_at > $2
         AND r.expires_at > $2`,
      [Buffer.from(claimHash), at],
    );
    const row = rows[0];
    return row ? { room: toRoom(row), slot: row.my_slot } : null;
  }

  async claim(
    claimHash: Uint8Array,
    tokenHash: Uint8Array,
    name: string | null,
    at: Date,
  ) {
    // Spends the link only if it is still claimable; a second claim finds
    // claimed_at set and changes nothing.
    const { rows } = await this.client.query<{
      room_id: string;
      slot: AgentSlot;
    }>(
      `UPDATE public.agent_room_slots s
       SET token_hash = $2, name = $3, claimed_at = $4
       FROM public.agent_rooms r
       WHERE s.claim_hash = $1 AND s.claimed_at IS NULL AND r.id = s.room_id
         AND r.closed_at IS NULL AND r.claim_expires_at > $4
         AND r.expires_at > $4
       RETURNING s.room_id, s.slot`,
      [Buffer.from(claimHash), Buffer.from(tokenHash), name, at],
    );
    const row = rows[0];
    if (!row) return null;
    const room = await this.load(row.room_id);
    return room ? { room, slot: row.slot } : null;
  }

  async findByToken(tokenHash: Uint8Array, at: Date) {
    const { rows } = await this.client.query<RoomRow & { my_slot: AgentSlot }>(
      `SELECT ${roomColumns}, me.slot AS my_slot
       FROM public.agent_room_slots me
       JOIN public.agent_rooms r ON r.id = me.room_id
       WHERE me.token_hash = $1 AND r.expires_at > $2`,
      [Buffer.from(tokenHash), at],
    );
    const row = rows[0];
    return row ? { room: toRoom(row), slot: row.my_slot } : null;
  }

  async findByWatch(watchHash: Uint8Array, at: Date) {
    const { rows } = await this.client.query<RoomRow>(
      `SELECT ${roomColumns} FROM public.agent_rooms r
       WHERE r.watch_hash = $1 AND r.expires_at > $2`,
      [Buffer.from(watchHash), at],
    );
    return rows[0] ? toRoom(rows[0]) : null;
  }

  async append(
    input: Parameters<AgentRoomRepository["append"]>[0],
  ): Promise<AgentMessage | "full" | "closed"> {
    // The room row is the gate: it is updated (and locked) only while open
    // and under both caps, and the message is inserted only if it was.
    const { rows } = await this.client.query<MessageRow>(
      `WITH r AS (
         UPDATE public.agent_rooms
         SET bytes_used = bytes_used + $4, message_count = message_count + 1
         WHERE id = $1 AND closed_at IS NULL AND expires_at > $7
           AND bytes_used + $4 <= $5 AND message_count < $6
         RETURNING id)
       INSERT INTO public.agent_room_messages (room_id, slot, body, created_at)
       SELECT r.id, $2, $3, $7 FROM r
       RETURNING seq::text AS seq, id, slot, body, created_at`,
      [
        input.roomId,
        input.slot,
        input.text,
        input.bytes,
        input.maxRoomBytes,
        input.maxMessages,
        input.at,
      ],
    );
    if (rows[0]) return toMessage(rows[0]);
    const { rowCount } = await this.client.query(
      `SELECT 1 FROM public.agent_rooms
       WHERE id = $1 AND closed_at IS NULL AND expires_at > $2`,
      [input.roomId, input.at],
    );
    return rowCount === 1 ? "full" : "closed";
  }

  async after(
    roomId: string,
    cursor: string | null,
    limit: number,
  ): Promise<AgentMessage[]> {
    const { rows } = await this.client.query<MessageRow>(
      `SELECT seq::text AS seq, id, slot, body, created_at
       FROM public.agent_room_messages
       WHERE room_id = $1 AND ($2::bigint IS NULL OR seq > $2::bigint)
       ORDER BY agent_room_messages.seq LIMIT $3`,
      [roomId, cursor, limit],
    );
    return rows.map(toMessage);
  }

  async close(roomId: string, at: Date): Promise<boolean> {
    const { rowCount } = await this.client.query(
      `UPDATE public.agent_rooms SET closed_at = $2
       WHERE id = $1 AND closed_at IS NULL AND expires_at > $2`,
      [roomId, at],
    );
    return rowCount === 1;
  }

  async sweep(before: Date, batchSize: number): Promise<number> {
    const { rowCount } = await this.client.query(
      `DELETE FROM public.agent_rooms WHERE id IN (
         SELECT id FROM public.agent_rooms WHERE expires_at < $1 LIMIT $2)`,
      [before, batchSize],
    );
    return rowCount ?? 0;
  }
}
