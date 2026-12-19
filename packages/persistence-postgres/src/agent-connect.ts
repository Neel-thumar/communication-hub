import type {
  AgentAuth,
  AgentSeatKind,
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
  expires_at: Date;
  closed_at: Date | null;
  bytes_used: string;
  message_count: number;
  slots: {
    slot: AgentSlot;
    kind: AgentSeatKind | null;
    name: string | null;
    claimed_at: string | null;
    claim_expires_at: string;
  }[];
}

interface MessageRow {
  seq: string;
  id: string;
  slot: AgentSlot;
  body: string;
  created_at: Date;
}

// A side's claim deadline. Rows made by the first release have no per-side
// deadline; they use the room's.
const slotDeadline = "COALESCE(s.claim_expires_at, r.claim_expires_at)";

// The room with its sides as one row (sides ordered a, b).
const roomColumns = `r.id, r.purpose, r.created_at, r.expires_at, r.closed_at,
  r.bytes_used::text AS bytes_used, r.message_count,
  (SELECT json_agg(json_build_object('slot', s.slot, 'kind', s.kind, 'name', s.name,
                     'claimed_at', s.claimed_at,
                     'claim_expires_at', ${slotDeadline}) ORDER BY s.slot)
   FROM public.agent_room_slots s WHERE s.room_id = r.id) AS slots`;

const messageColumns = "m.seq::text AS seq, m.id, m.slot, m.body, m.created_at";

function toRoom(row: RoomRow): AgentRoomView {
  return {
    id: row.id,
    purpose: row.purpose,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    closedAt: row.closed_at,
    bytesUsed: Number(row.bytes_used),
    messageCount: row.message_count,
    slots: (row.slots ?? []).map((s) => ({
      slot: s.slot,
      kind: s.kind ?? "agent",
      name: s.name,
      claimedAt: s.claimed_at ? new Date(s.claimed_at) : null,
      claimExpiresAt: new Date(s.claim_expires_at),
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
    // A room nobody joined whose links all expired holds no place.
    const { rows } = await this.client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM public.agent_rooms r
       WHERE r.expires_at > $1 AND r.closed_at IS NULL
         AND EXISTS (SELECT 1 FROM public.agent_room_slots s
                     WHERE s.room_id = r.id
                       AND (s.claimed_at IS NOT NULL OR ${slotDeadline} > $1))`,
      [at],
    );
    return rows[0]?.n ?? 0;
  }

  async create(
    input: Parameters<AgentRoomRepository["create"]>[0],
  ): Promise<string> {
    const slots = input.slots.map((s) => ({
      slot: s.slot,
      kind: s.kind,
      claim_hash: Buffer.from(s.claimHash).toString("hex"),
      claim_expires_at: s.claimExpiresAt.toISOString(),
      token_hash: s.claimed
        ? Buffer.from(s.claimed.tokenHash).toString("hex")
        : null,
      name: s.claimed?.name ?? null,
      claimed: Boolean(s.claimed),
    }));
    // One statement: the room and both sides, or nothing. The room keeps the
    // latest claim deadline too, so the previous release can still read rows
    // made by this one during a rolling deploy.
    const { rows } = await this.client.query<{ id: string }>(
      `WITH r AS (
         INSERT INTO public.agent_rooms
           (purpose, watch_hash, created_at, claim_expires_at, expires_at)
         VALUES ($1, $2, $3, $4, $5) RETURNING id),
       s AS (
         INSERT INTO public.agent_room_slots
           (room_id, slot, kind, claim_hash, claim_expires_at, token_hash, name, claimed_at)
         SELECT r.id, v.slot, COALESCE(v.kind, 'agent'), decode(v.claim_hash, 'hex'), v.claim_expires_at,
                decode(v.token_hash, 'hex'), v.name,
                CASE WHEN v.claimed THEN $3::timestamptz END
         FROM r, json_to_recordset($6::json) AS v (
           slot text, kind text, claim_hash text, claim_expires_at timestamptz,
           token_hash text, name text, claimed boolean))
       SELECT id FROM r`,
      [
        input.purpose,
        Buffer.from(input.watchHash),
        input.at,
        new Date(
          Math.max(...input.slots.map((s) => s.claimExpiresAt.getTime())),
        ),
        input.expiresAt,
        JSON.stringify(slots),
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

  async findByClaim(
    claimHash: Uint8Array,
    at: Date,
  ): Promise<AgentAuth | null> {
    const { rows } = await this.client.query<RoomRow & { my_slot: AgentSlot }>(
      `SELECT ${roomColumns}, me.slot AS my_slot
       FROM public.agent_room_slots me
       JOIN public.agent_rooms r ON r.id = me.room_id
       WHERE me.claim_hash = $1 AND me.claimed_at IS NULL
         AND r.closed_at IS NULL AND r.expires_at > $2
         AND COALESCE(me.claim_expires_at, r.claim_expires_at) > $2`,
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
  ): Promise<AgentAuth | null> {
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
         AND r.closed_at IS NULL AND r.expires_at > $4
         AND COALESCE(s.claim_expires_at, r.claim_expires_at) > $4
       RETURNING s.room_id, s.slot`,
      [Buffer.from(claimHash), Buffer.from(tokenHash), name, at],
    );
    const row = rows[0];
    if (!row) return null;
    const room = await this.load(row.room_id);
    return room ? { room, slot: row.slot } : null;
  }

  async findByToken(
    tokenHash: Uint8Array,
    at: Date,
  ): Promise<AgentAuth | null> {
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

  async renewLink(
    input: Parameters<AgentRoomRepository["renewLink"]>[0],
  ): Promise<"ok" | "claimed" | "closed"> {
    // Replacing a joined agent also clears its token, so it is cut off at once.
    const { rowCount } = await this.client.query(
      `UPDATE public.agent_room_slots s
       SET claim_hash = $3, claim_expires_at = $4, token_hash = NULL,
           name = NULL, claimed_at = NULL
       FROM public.agent_rooms r
       WHERE s.room_id = $1 AND s.slot = $2 AND r.id = s.room_id
         AND r.closed_at IS NULL AND r.expires_at > $6
         AND ($5 OR s.claimed_at IS NULL)`,
      [
        input.roomId,
        input.slot,
        Buffer.from(input.claimHash),
        input.claimExpiresAt,
        input.replace,
        input.at,
      ],
    );
    if (rowCount === 1) return "ok";
    const { rowCount: open } = await this.client.query(
      `SELECT 1 FROM public.agent_rooms
       WHERE id = $1 AND closed_at IS NULL AND expires_at > $2`,
      [input.roomId, input.at],
    );
    return open === 1 ? "claimed" : "closed";
  }

  async append(
    input: Parameters<AgentRoomRepository["append"]>[0],
  ): Promise<
    { message: AgentMessage; duplicate: boolean } | "full" | "closed"
  > {
    // The room row is locked and checked (open, under both caps) in the same
    // statement that inserts, so concurrent sends can't overshoot a cap. The
    // counters move only when a row was really inserted; a client key that
    // was already used inserts nothing.
    const { rows } = await this.client.query<MessageRow>(
      `WITH gate AS (
         SELECT id FROM public.agent_rooms
         WHERE id = $1 AND closed_at IS NULL AND expires_at > $8
           AND bytes_used + $4 <= $6 AND message_count < $7
         FOR UPDATE),
       m AS (
         INSERT INTO public.agent_room_messages
           (room_id, slot, body, client_key, created_at)
         SELECT gate.id, $2, $3, $5, $8 FROM gate
         ON CONFLICT (room_id, slot, client_key) WHERE client_key IS NOT NULL
           DO NOTHING
         RETURNING seq, id, slot, body, created_at),
       counted AS (
         UPDATE public.agent_rooms
         SET bytes_used = bytes_used + $4, message_count = message_count + 1
         WHERE id = $1 AND EXISTS (SELECT 1 FROM m))
       SELECT ${messageColumns} FROM m`,
      [
        input.roomId,
        input.slot,
        input.text,
        input.bytes,
        input.clientKey,
        input.maxRoomBytes,
        input.maxMessages,
        input.at,
      ],
    );
    if (rows[0]) return { message: toMessage(rows[0]), duplicate: false };
    if (input.clientKey !== null) {
      const { rows: earlier } = await this.client.query<MessageRow>(
        `SELECT ${messageColumns} FROM public.agent_room_messages m
         WHERE m.room_id = $1 AND m.slot = $2 AND m.client_key = $3`,
        [input.roomId, input.slot, input.clientKey],
      );
      if (earlier[0])
        return { message: toMessage(earlier[0]), duplicate: true };
    }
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
    // Order by the bigint column: the selected seq is text ("10" < "9").
    const { rows } = await this.client.query<MessageRow>(
      `SELECT ${messageColumns} FROM public.agent_room_messages m
       WHERE m.room_id = $1 AND ($2::bigint IS NULL OR m.seq > $2::bigint)
       ORDER BY m.seq LIMIT $3`,
      [roomId, cursor, limit],
    );
    return rows.map(toMessage);
  }

  async findMessage(
    roomId: string,
    messageId: string,
  ): Promise<AgentMessage | null> {
    const { rows } = await this.client.query<MessageRow>(
      `SELECT ${messageColumns} FROM public.agent_room_messages m
       WHERE m.room_id = $1 AND m.id = $2`,
      [roomId, messageId],
    );
    return rows[0] ? toMessage(rows[0]) : null;
  }

  async close(roomId: string, at: Date): Promise<boolean> {
    const { rowCount } = await this.client.query(
      `UPDATE public.agent_rooms SET closed_at = $2
       WHERE id = $1 AND closed_at IS NULL AND expires_at > $2`,
      [roomId, at],
    );
    return rowCount === 1;
  }

  async extend(roomId: string, expiresAt: Date, at: Date): Promise<boolean> {
    const { rowCount } = await this.client.query(
      `UPDATE public.agent_rooms SET expires_at = GREATEST(expires_at, $2)
       WHERE id = $1 AND closed_at IS NULL AND expires_at > $3`,
      [roomId, expiresAt, at],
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
