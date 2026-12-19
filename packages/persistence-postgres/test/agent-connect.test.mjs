import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomBytes } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  createPostgresPool,
  PostgresAgentRoomRepository,
} from "../dist/index.js";

async function inRolledBackTransaction(run) {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is required");
  const pool = createPostgresPool(process.env.DATABASE_URL);
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await run(new PostgresAgentRoomRepository(client), client);
    } finally {
      try {
        await client.query("ROLLBACK");
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.end();
  }
}

const h = () => randomBytes(32);
const at = new Date();
const later = (ms) => new Date(at.getTime() + ms);

async function makeRoom(repo, extra = {}) {
  const hashes = { watch: h(), a: h(), b: h(), tokenA: h() };
  const claimExpiresAt = extra.claimExpiresAt ?? later(30 * 60_000);
  const id = await repo.create({
    purpose: "test",
    watchHash: hashes.watch,
    slots: [
      {
        slot: "a",
        claimHash: hashes.a,
        claimExpiresAt,
        ...(extra.joinA && {
          claimed: { tokenHash: hashes.tokenA, name: "maker" },
        }),
      },
      { slot: "b", claimHash: hashes.b, claimExpiresAt },
    ],
    at,
    expiresAt: extra.expiresAt ?? later(4 * 3600_000),
  });
  return { id, hashes };
}

const msg = (roomId, slot, text, extra = {}) => ({
  roomId,
  slot,
  text,
  bytes: Buffer.byteLength(text),
  clientKey: null,
  maxRoomBytes: 1000,
  maxMessages: 100,
  at,
  ...extra,
});

test("create makes a room with two open sides, each with its claim deadline", () =>
  inRolledBackTransaction(async (repo) => {
    const { id, hashes } = await makeRoom(repo);
    const found = await repo.findByClaim(hashes.a, at);
    assert.equal(found.room.id, id);
    assert.equal(found.slot, "a");
    assert.deepEqual(
      found.room.slots.map((s) => [s.slot, s.claimedAt]),
      [
        ["a", null],
        ["b", null],
      ],
    );
    for (const s of found.room.slots) {
      assert.equal(s.claimExpiresAt.getTime(), later(30 * 60_000).getTime());
    }
    assert.ok((await repo.countActive(at)) >= 1);
    assert.equal((await repo.findByWatch(hashes.watch, at)).id, id);
  }));

test("create can join the maker as A in the same statement", () =>
  inRolledBackTransaction(async (repo) => {
    const { id, hashes } = await makeRoom(repo, { joinA: true });
    const auth = await repo.findByToken(hashes.tokenA, at);
    assert.equal(auth.room.id, id);
    assert.equal(auth.slot, "a");
    assert.equal(auth.room.slots[0].name, "maker");
    assert.ok(auth.room.slots[0].claimedAt);
    // A's own link is not claimable any more; B's is.
    assert.equal(await repo.findByClaim(hashes.a, at), null);
    assert.equal((await repo.findByClaim(hashes.b, at)).slot, "b");
  }));

test("claim spends a link once and the token finds the room", () =>
  inRolledBackTransaction(async (repo) => {
    const { id, hashes } = await makeRoom(repo);
    const token = h();
    const claimed = await repo.claim(hashes.b, token, "dev", at);
    assert.equal(claimed.slot, "b");
    assert.equal(claimed.room.slots[1].name, "dev");
    assert.equal(await repo.claim(hashes.b, h(), null, at), null);
    assert.equal(await repo.findByClaim(hashes.b, at), null);
    const auth = await repo.findByToken(token, at);
    assert.equal(auth.room.id, id);
    assert.equal(auth.slot, "b");
  }));

test("expired links, closed rooms and expired rooms are refused", () =>
  inRolledBackTransaction(async (repo) => {
    const { hashes } = await makeRoom(repo, { claimExpiresAt: later(-1000) });
    assert.equal(await repo.findByClaim(hashes.a, at), null);
    assert.equal(await repo.claim(hashes.a, h(), null, at), null);

    const open = await makeRoom(repo);
    const token = h();
    await repo.claim(open.hashes.a, token, null, at);
    assert.equal(await repo.close(open.id, at), true);
    assert.equal(await repo.close(open.id, at), false);
    assert.equal(await repo.claim(open.hashes.b, h(), null, at), null);
    assert.ok(await repo.findByToken(token, at));
    assert.equal(await repo.append(msg(open.id, "a", "hi")), "closed");
    const after = later(5 * 3600_000);
    assert.equal(await repo.findByToken(token, after), null);
    assert.equal(await repo.findByWatch(open.hashes.watch, after), null);
  }));

test("renewLink: a new link for an unclaimed side; replace cuts a joined agent off", () =>
  inRolledBackTransaction(async (repo) => {
    const { id, hashes } = await makeRoom(repo, {
      claimExpiresAt: later(-1000),
    });
    const fresh = h();
    assert.equal(
      await repo.renewLink({
        roomId: id,
        slot: "b",
        claimHash: fresh,
        claimExpiresAt: later(30 * 60_000),
        replace: false,
        at,
      }),
      "ok",
    );
    assert.equal(await repo.findByClaim(hashes.b, at), null);
    const tokenB = h();
    assert.equal((await repo.claim(fresh, tokenB, "b1", at)).slot, "b");
    // Claimed: refused without replace, done with it.
    const next = {
      roomId: id,
      slot: "b",
      claimHash: h(),
      claimExpiresAt: later(30 * 60_000),
      at,
    };
    assert.equal(await repo.renewLink({ ...next, replace: false }), "claimed");
    assert.ok(await repo.findByToken(tokenB, at));
    assert.equal(await repo.renewLink({ ...next, replace: true }), "ok");
    assert.equal(await repo.findByToken(tokenB, at), null);
    const room = await repo.findByWatch(hashes.watch, at);
    assert.equal(room.slots[1].claimedAt, null);
    assert.equal(room.slots[1].name, null);
    // Not on a closed room.
    await repo.close(id, at);
    assert.equal(
      await repo.renewLink({ ...next, claimHash: h(), replace: true }),
      "closed",
    );
  }));

test("countActive skips rooms nobody joined whose links all expired", () =>
  inRolledBackTransaction(async (repo) => {
    const before = await repo.countActive(at);
    await makeRoom(repo, { claimExpiresAt: later(-1000) });
    assert.equal(await repo.countActive(at), before);
    await makeRoom(repo, { claimExpiresAt: later(-1000), joinA: true });
    assert.equal(await repo.countActive(at), before + 1);
    await makeRoom(repo);
    assert.equal(await repo.countActive(at), before + 2);
  }));

test("append keeps the size and count caps", () =>
  inRolledBackTransaction(async (repo) => {
    const { id, hashes } = await makeRoom(repo);
    const first = await repo.append(msg(id, "a", "x".repeat(600)));
    assert.equal(first.message.from, "a");
    assert.equal(first.duplicate, false);
    assert.equal(await repo.append(msg(id, "b", "y".repeat(500))), "full");
    const second = await repo.append(msg(id, "b", "é".repeat(200)));
    assert.equal(second.message.text, "é".repeat(200));
    assert.equal(
      await repo.append(msg(id, "a", "z", { maxMessages: 2 })),
      "full",
    );
    const room = await repo.findByWatch(hashes.watch, at);
    assert.equal(room.bytesUsed, 1000);
    assert.equal(room.messageCount, 2);

    const all = await repo.after(id, null, 10);
    assert.deepEqual(
      all.map((m) => m.from),
      ["a", "b"],
    );
    assert.deepEqual(
      (await repo.after(id, all[0].cursor, 10)).map((m) => m.id),
      [all[1].id],
    );
    assert.equal((await repo.findMessage(id, all[1].id)).text, "é".repeat(200));
    assert.equal(
      await repo.findMessage(id, "00000000-0000-4000-8000-000000000000"),
      null,
    );
  }));

test("a client key already used by this side returns the first message, counted once", () =>
  inRolledBackTransaction(async (repo) => {
    const { id, hashes } = await makeRoom(repo);
    const first = await repo.append(msg(id, "a", "hi", { clientKey: "k:1" }));
    const retry = await repo.append(msg(id, "a", "hi", { clientKey: "k:1" }));
    assert.equal(retry.duplicate, true);
    assert.equal(retry.message.id, first.message.id);
    // The other side may use the same key.
    const other = await repo.append(msg(id, "b", "hi", { clientKey: "k:1" }));
    assert.equal(other.duplicate, false);
    const room = await repo.findByWatch(hashes.watch, at);
    assert.equal(room.messageCount, 2);
    assert.equal(room.bytesUsed, 4);
  }));

test("after orders by the numeric cursor, not its text", () =>
  inRolledBackTransaction(async (repo, client) => {
    const { id } = await makeRoom(repo);
    // "10..." sorts before "9..." as text; force cursors across that edge.
    await client.query(
      `INSERT INTO public.agent_room_messages (seq, room_id, slot, body)
       OVERRIDING SYSTEM VALUE
       VALUES (9999999999999, $1, 'a', 'first'), (10000000000000, $1, 'b', 'second')`,
      [id],
    );
    assert.deepEqual(
      (await repo.after(id, null, 10)).map((m) => m.text),
      ["first", "second"],
    );
    assert.deepEqual(
      (await repo.after(id, "9999999999999", 10)).map((m) => m.text),
      ["second"],
    );
  }));

test("rows written by the previous release (no per-side deadline) still work", () =>
  inRolledBackTransaction(async (repo, client) => {
    const linkA = h();
    const {
      rows: [room],
    } = await client.query(
      `INSERT INTO public.agent_rooms (watch_hash, claim_expires_at, expires_at)
       VALUES ($1, $2, $3) RETURNING id`,
      [h(), later(30 * 60_000), later(4 * 3600_000)],
    );
    await client.query(
      `INSERT INTO public.agent_room_slots (room_id, slot, claim_hash)
       VALUES ($1, 'a', $2), ($1, 'b', $3)`,
      [room.id, linkA, h()],
    );
    const found = await repo.findByClaim(linkA, at);
    assert.equal(
      found.room.slots[0].claimExpiresAt.getTime(),
      later(30 * 60_000).getTime(),
    );
    assert.equal((await repo.claim(linkA, h(), null, at)).slot, "a");
    assert.equal(await repo.findByClaim(linkA, later(31 * 60_000)), null);
  }));

test("sweep deletes ended rooms with their messages", () =>
  inRolledBackTransaction(async (repo, client) => {
    const old = await makeRoom(repo, {
      claimExpiresAt: later(-3600_000),
      expiresAt: later(-3600_000),
    });
    await client.query(
      `INSERT INTO public.agent_room_messages (room_id, slot, body) VALUES ($1, 'a', 'x')`,
      [old.id],
    );
    const live = await makeRoom(repo);
    assert.ok((await repo.sweep(later(-60_000), 1000)) >= 1);
    const { rowCount } = await client.query(
      "SELECT 1 FROM public.agent_room_messages WHERE room_id = $1",
      [old.id],
    );
    assert.equal(rowCount, 0);
    assert.ok(await repo.findByWatch(live.hashes.watch, at));
  }));

// Concurrency needs separate connections, so these commit and clean up.
test("concurrent sends never overshoot the room cap, and a raced retry stores once", async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is required");
  const pool = createPostgresPool(process.env.DATABASE_URL);
  const repo = new PostgresAgentRoomRepository(pool);
  const { id } = await makeRoom(repo);
  try {
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        repo.append(msg(id, i % 2 ? "a" : "b", "x".repeat(100))),
      ),
    );
    const stored = results.filter((r) => typeof r === "object").length;
    assert.equal(stored, 10);
    assert.equal(results.filter((r) => r === "full").length, 2);
    const {
      rows: [room],
    } = await pool.query(
      "SELECT bytes_used::int AS b, message_count AS n FROM public.agent_rooms WHERE id = $1",
      [id],
    );
    assert.deepEqual(room, { b: 1000, n: 10 });

    // The same key and text sent at once from two connections: one message.
    const { id: id2 } = await makeRoom(repo);
    const twins = await Promise.all([
      repo.append(msg(id2, "a", "once", { clientKey: "race" })),
      repo.append(msg(id2, "a", "once", { clientKey: "race" })),
    ]);
    assert.deepEqual(twins.map((r) => r.duplicate).sort(), [false, true]);
    assert.equal(twins[0].message.id, twins[1].message.id);
    const { rows } = await pool.query(
      "SELECT message_count AS n FROM public.agent_rooms WHERE id = $1",
      [id2],
    );
    assert.equal(rows[0].n, 1);
    await pool.query("DELETE FROM public.agent_rooms WHERE id = $1", [id2]);
  } finally {
    await pool.query("DELETE FROM public.agent_rooms WHERE id = $1", [id]);
    await pool.end();
  }
});

test("seat kinds are stored (agent by default) and extend only moves an open room's end later", () =>
  inRolledBackTransaction(async (repo) => {
    const watch = h();
    const id = await repo.create({
      purpose: null,
      watchHash: watch,
      slots: [
        {
          slot: "a",
          kind: "agent",
          claimHash: h(),
          claimExpiresAt: later(60_000),
        },
        {
          slot: "b",
          kind: "phone",
          claimHash: h(),
          claimExpiresAt: later(60_000),
        },
      ],
      at,
      expiresAt: later(3600_000),
    });
    const room = await repo.findByWatch(watch, at);
    assert.deepEqual(
      room.slots.map((s) => s.kind),
      ["agent", "phone"],
    );
    const plain = await makeRoom(repo);
    const plainRoom = await repo.findByWatch(plain.hashes.watch, at);
    assert.deepEqual(
      plainRoom.slots.map((s) => s.kind),
      ["agent", "agent"],
    );

    assert.equal(await repo.extend(id, later(24 * 3600_000), at), true);
    assert.equal(
      (await repo.findByWatch(watch, at)).expiresAt.getTime(),
      later(24 * 3600_000).getTime(),
    );
    // Never earlier than it is.
    assert.equal(await repo.extend(id, later(60_000), at), true);
    assert.equal(
      (await repo.findByWatch(watch, at)).expiresAt.getTime(),
      later(24 * 3600_000).getTime(),
    );
    assert.equal(await repo.close(id, at), true);
    assert.equal(await repo.extend(id, later(48 * 3600_000), at), false);
  }));
