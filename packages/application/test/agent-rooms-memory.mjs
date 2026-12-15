// Shared by the application and API tests: an in-memory agent room
// repository with the same contract as PostgresAgentRoomRepository.
import { Buffer } from "node:buffer";

const key = (h) => Buffer.from(h).toString("hex");

/** In-memory repository with the same contract as the Postgres one. */
export function memoryAgentRooms() {
  const rooms = new Map();
  let seq = 0;
  let nextId = 0;
  const view = (r) => ({
    id: r.id,
    purpose: r.purpose,
    createdAt: r.createdAt,
    claimExpiresAt: r.claimExpiresAt,
    expiresAt: r.expiresAt,
    closedAt: r.closedAt,
    bytesUsed: r.bytesUsed,
    messageCount: r.messages.length,
    slots: r.slots.map((s) => ({
      slot: s.slot,
      name: s.name,
      claimedAt: s.claimedAt,
    })),
  });
  const bySlot = (pred) => {
    for (const r of rooms.values()) {
      for (const s of r.slots) if (pred(s)) return { r, s };
    }
    return null;
  };
  return {
    rooms,
    countActive: async (at) =>
      [...rooms.values()].filter((r) => r.expiresAt > at && !r.closedAt).length,
    create: async (input) => {
      const id = `room-${++nextId}`;
      rooms.set(id, {
        id,
        purpose: input.purpose,
        watch: key(input.watchHash),
        createdAt: input.at,
        claimExpiresAt: input.claimExpiresAt,
        expiresAt: input.expiresAt,
        closedAt: null,
        bytesUsed: 0,
        messages: [],
        slots: ["a", "b"].map((slot) => ({
          slot,
          claim: key(input.claimHashes[slot]),
          token: null,
          name: null,
          claimedAt: null,
        })),
      });
      return id;
    },
    findByClaim: async (hash, at) => {
      const hit = bySlot((s) => s.claim === key(hash) && !s.claimedAt);
      if (!hit || hit.r.closedAt || hit.r.claimExpiresAt <= at) return null;
      if (hit.r.expiresAt <= at) return null;
      return { room: view(hit.r), slot: hit.s.slot };
    },
    claim: async (hash, tokenHash, name, at) => {
      const hit = bySlot((s) => s.claim === key(hash) && !s.claimedAt);
      if (!hit || hit.r.closedAt || hit.r.claimExpiresAt <= at) return null;
      if (hit.r.expiresAt <= at) return null;
      Object.assign(hit.s, { token: key(tokenHash), name, claimedAt: at });
      return { room: view(hit.r), slot: hit.s.slot };
    },
    findByToken: async (hash, at) => {
      const hit = bySlot((s) => s.token === key(hash));
      if (!hit || hit.r.expiresAt <= at) return null;
      return { room: view(hit.r), slot: hit.s.slot };
    },
    findByWatch: async (hash, at) => {
      const r = [...rooms.values()].find((x) => x.watch === key(hash));
      return r && r.expiresAt > at ? view(r) : null;
    },
    append: async (input) => {
      const r = rooms.get(input.roomId);
      if (!r || r.closedAt || r.expiresAt <= input.at) return "closed";
      if (
        r.bytesUsed + input.bytes > input.maxRoomBytes ||
        r.messages.length >= input.maxMessages
      ) {
        return "full";
      }
      r.bytesUsed += input.bytes;
      const message = {
        id: `m${seq + 1}`,
        cursor: String(++seq),
        from: input.slot,
        text: input.text,
        sentAt: input.at,
      };
      r.messages.push(message);
      return message;
    },
    after: async (roomId, cursor, limit) =>
      (rooms.get(roomId)?.messages ?? [])
        .filter((m) => cursor === null || Number(m.cursor) > Number(cursor))
        .slice(0, limit),
    close: async (roomId, at) => {
      const r = rooms.get(roomId);
      if (!r || r.closedAt || r.expiresAt <= at) return false;
      r.closedAt = at;
      return true;
    },
    sweep: async (before) => {
      let n = 0;
      for (const [id, r] of rooms) {
        if (r.expiresAt < before) {
          rooms.delete(id);
          n += 1;
        }
      }
      return n;
    },
  };
}

let counter = 0;
export const fakeSecrets = {
  generateSecret: () => String(++counter).padStart(43, "x"),
  createVerifier: (s) => Buffer.from(`v:${s}`),
};

export const defaultConfig = {
  enabled: true,
  claimMinutes: 30,
  lifetimeMinutes: 240,
  maxMessageBytes: 1000,
  maxRoomBytes: 2500,
  maxActiveRooms: 3,
};
