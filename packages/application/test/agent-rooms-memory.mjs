// Shared by the application and API tests: an in-memory agent room
// repository with the same contract as PostgresAgentRoomRepository.
import { Buffer } from "node:buffer";

/** A stored message without the client key (as the repository returns it). */
const publicMessage = (m) => ({
  id: m.id,
  cursor: m.cursor,
  from: m.from,
  text: m.text,
  sentAt: m.sentAt,
});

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
    expiresAt: r.expiresAt,
    closedAt: r.closedAt,
    bytesUsed: r.bytesUsed,
    messageCount: r.messages.length,
    slots: r.slots.map((s) => ({
      slot: s.slot,
      kind: s.kind,
      name: s.name,
      claimedAt: s.claimedAt,
      claimExpiresAt: s.claimExpiresAt,
    })),
  });
  const bySlot = (pred) => {
    for (const r of rooms.values()) {
      for (const s of r.slots) if (pred(s)) return { r, s };
    }
    return null;
  };
  const claimable = (hit, at) =>
    hit &&
    !hit.s.claimedAt &&
    !hit.r.closedAt &&
    hit.r.expiresAt > at &&
    hit.s.claimExpiresAt > at;
  const open = (r, at) => r && !r.closedAt && r.expiresAt > at;
  return {
    rooms,
    countActive: async (at) =>
      [...rooms.values()].filter(
        (r) =>
          open(r, at) &&
          r.slots.some((s) => s.claimedAt || s.claimExpiresAt > at),
      ).length,
    create: async (input) => {
      const id = `00000000-0000-4000-8000-${String(++nextId).padStart(12, "0")}`;
      rooms.set(id, {
        id,
        purpose: input.purpose,
        watch: key(input.watchHash),
        createdAt: input.at,
        expiresAt: input.expiresAt,
        closedAt: null,
        bytesUsed: 0,
        messages: [],
        slots: input.slots.map((s) => ({
          slot: s.slot,
          kind: s.kind,
          claim: key(s.claimHash),
          claimExpiresAt: s.claimExpiresAt,
          token: s.claimed ? key(s.claimed.tokenHash) : null,
          name: s.claimed ? s.claimed.name : null,
          claimedAt: s.claimed ? input.at : null,
        })),
      });
      return id;
    },
    findByClaim: async (hash, at) => {
      const hit = bySlot((s) => s.claim === key(hash));
      if (!claimable(hit, at)) return null;
      return { room: view(hit.r), slot: hit.s.slot };
    },
    claim: async (hash, tokenHash, name, at) => {
      const hit = bySlot((s) => s.claim === key(hash));
      if (!claimable(hit, at)) return null;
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
    renewLink: async (input) => {
      const r = rooms.get(input.roomId);
      if (!open(r, input.at)) return "closed";
      const s = r.slots.find((x) => x.slot === input.slot);
      if (s.claimedAt && !input.replace) return "claimed";
      Object.assign(s, {
        claim: key(input.claimHash),
        claimExpiresAt: input.claimExpiresAt,
        token: null,
        name: null,
        claimedAt: null,
      });
      return "ok";
    },
    append: async (input) => {
      const r = rooms.get(input.roomId);
      if (!open(r, input.at)) return "closed";
      if (input.clientKey !== null) {
        const earlier = r.messages.find(
          (m) => m.from === input.slot && m.clientKey === input.clientKey,
        );
        if (earlier) return { message: earlier, duplicate: true };
      }
      if (
        r.bytesUsed + input.bytes > input.maxRoomBytes ||
        r.messages.length >= input.maxMessages
      ) {
        return "full";
      }
      r.bytesUsed += input.bytes;
      seq += 1;
      const message = {
        id: `00000000-0000-4000-9000-${String(seq).padStart(12, "0")}`,
        cursor: String(seq),
        from: input.slot,
        text: input.text,
        sentAt: input.at,
      };
      r.messages.push({ ...message, clientKey: input.clientKey });
      return { message, duplicate: false };
    },
    after: async (roomId, cursor, limit) =>
      (rooms.get(roomId)?.messages ?? [])
        .filter((m) => cursor === null || Number(m.cursor) > Number(cursor))
        .slice(0, limit)
        .map(publicMessage),
    findMessage: async (roomId, id) => {
      const m = rooms.get(roomId)?.messages.find((x) => x.id === id);
      if (!m) return null;
      return publicMessage(m);
    },
    close: async (roomId, at) => {
      const r = rooms.get(roomId);
      if (!open(r, at)) return false;
      r.closedAt = at;
      return true;
    },
    extend: async (roomId, expiresAt, at) => {
      const r = rooms.get(roomId);
      if (!open(r, at)) return false;
      if (expiresAt > r.expiresAt) r.expiresAt = expiresAt;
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
  phoneLifetimeMinutes: 1440,
  maxMessageBytes: 1000,
  maxRoomBytes: 2500,
  maxActiveRooms: 3,
};
