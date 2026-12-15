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
  const hashes = { watch: h(), a: h(), b: h() };
  const id = await repo.create({
    purpose: "test",
    watchHash: hashes.watch,
    claimHashes: { a: hashes.a, b: hashes.b },
    at,
    claimExpiresAt: later(30 * 60_000),
    expiresAt: later(4 * 3600_000),
    ...extra,
  });
  return { id, hashes };
}

const msg = (roomId, slot, text, extra = {}) => ({
  roomId,
  slot,
  text,
  bytes: Buffer.byteLength(text),
  maxRoomBytes: 1000,
  maxMessages: 100,
  at,
  ...extra,
});

test("create makes a room with two open slots", () =>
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
    assert.ok((await repo.countActive(at)) >= 1);
    assert.equal((await repo.findByWatch(hashes.watch, at)).id, id);
  }));

test("claim spends a link once and the token finds the room", () =>
  inRolledBackTransaction(async (repo) => {
    const { id, hashes } = await makeRoom(repo);
    const token = h();
    const claimed = await repo.claim(hashes.b, token, "dev", at);
    assert.equal(claimed.slot, "b");
    assert.equal(claimed.room.slots[1].name, "dev");
    assert.ok(claimed.room.slots[1].claimedAt);
    assert.equal(await repo.claim(hashes.b, h(), null, at), null);
    assert.equal(await repo.findByClaim(hashes.b, at), null);
    const auth = await repo.findByToken(token, at);
    assert.equal(auth.room.id, id);
    assert.equal(auth.slot, "b");
  }));

test("links past the claim window, closed rooms and expired rooms are refused", () =>
  inRolledBackTransaction(async (repo) => {
    const { hashes } = await makeRoom(repo, {
      claimExpiresAt: later(-1000),
    });
    assert.equal(await repo.findByClaim(hashes.a, at), null);
    assert.equal(await repo.claim(hashes.a, h(), null, at), null);

    const open = await makeRoom(repo);
    const token = h();
    await repo.claim(open.hashes.a, token, null, at);
    assert.equal(await repo.close(open.id, at), true);
    assert.equal(await repo.close(open.id, at), false);
    assert.equal(await repo.claim(open.hashes.b, h(), null, at), null);
    // A closed room can still be read until it expires.
    assert.ok(await repo.findByToken(token, at));
    assert.equal(await repo.append(msg(open.id, "a", "hi")), "closed");
    assert.equal(await repo.findByToken(token, later(5 * 3600_000)), null);
    assert.equal(
      await repo.findByWatch(open.hashes.watch, later(5 * 3600_000)),
      null,
    );
  }));

test("append keeps the size and count caps in one statement", () =>
  inRolledBackTransaction(async (repo) => {
    const { id, hashes } = await makeRoom(repo);
    const first = await repo.append(msg(id, "a", "x".repeat(600)));
    assert.equal(first.from, "a");
    assert.equal(await repo.append(msg(id, "b", "y".repeat(500))), "full");
    const second = await repo.append(msg(id, "b", "é".repeat(200)));
    assert.equal(second.text, "é".repeat(200));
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
    assert.ok(BigInt(all[1].cursor) > BigInt(all[0].cursor));
    assert.deepEqual(
      (await repo.after(id, all[0].cursor, 10)).map((m) => m.id),
      [all[1].id],
    );
    assert.deepEqual(await repo.after(id, all[1].cursor, 10), []);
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
