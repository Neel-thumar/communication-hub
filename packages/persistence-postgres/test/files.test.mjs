import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  createPostgresPool,
  PostgresAccountRepository,
  PostgresAssignmentRepository,
  PostgresAvatarRepository,
  PostgresBlobRepository,
  PostgresChannelRepository,
  PostgresDeviceRepository,
  PostgresMemberRepository,
  PostgresPeerRepository,
  PostgresReceiptRepository,
} from "../dist/index.js";

async function inRolledBackTransaction(run) {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is required");
  const pool = createPostgresPool(process.env.DATABASE_URL);
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await run(client);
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

const unique = () => `it-${randomUUID().slice(0, 8)}`;

/** Alice owns a chat with her phone in it; Bob is a member with his phone; Carol is outside. */
async function world(client) {
  const accounts = new PostgresAccountRepository(client);
  const devices = new PostgresDeviceRepository(client);
  const channels = new PostgresChannelRepository(client);
  const members = new PostgresMemberRepository(client);
  const assignments = new PostgresAssignmentRepository(client);
  const alice = await accounts.createAccount(unique(), "h", "user");
  const bob = await accounts.createAccount(unique(), "h", "user");
  const carol = await accounts.createAccount(unique(), "h", "user");
  const chat = await channels.create({
    ownerId: alice.id,
    name: unique(),
    type: "chat",
    retentionCount: 50,
    maxPayloadBytes: 1024,
  });
  await members.add(chat.id, bob.id, "member");
  const alicePhone = await devices.create(alice.id, "Alice phone");
  const bobPhone = await devices.create(bob.id, "Bob phone");
  const bobOld = await devices.create(bob.id, "Bob old");
  const carolPhone = await devices.create(carol.id, "Carol phone");
  await assignments.assign(alice.id, alicePhone.id, chat.id);
  await assignments.assign(bob.id, bobPhone.id, chat.id);
  await assignments.assign(bob.id, bobOld.id, chat.id);
  await devices.disable(bob.id, bobOld.id);
  return { alice, bob, carol, chat, alicePhone, bobPhone, bobOld, carolPhone };
}

test("read events: each real move gets a new number; own events are counted but not reported", () =>
  inRolledBackTransaction(async (client) => {
    const w = await world(client);
    const receipts = new PostgresReceiptRepository(client);
    const start = await receipts.readEvents(
      [w.chat.id],
      null,
      w.alicePhone.id,
      10,
    );
    assert.deepEqual(start.events, []);

    assert.equal(await receipts.markRead(w.chat.id, w.bobPhone.id, "5"), true);
    assert.equal(await receipts.markRead(w.chat.id, w.bobPhone.id, "5"), false);
    assert.equal(await receipts.markRead(w.chat.id, w.bobPhone.id, "3"), false);
    assert.equal(
      await receipts.markRead(w.chat.id, w.alicePhone.id, "5"),
      true,
    );

    const page = await receipts.readEvents(
      [w.chat.id],
      start.cursor,
      w.alicePhone.id,
      10,
    );
    assert.deepEqual(
      page.events.map((e) => [e.deviceId, e.cursor]),
      [[w.bobPhone.id, "5"]],
    );
    assert.ok(BigInt(page.cursor) > BigInt(start.cursor));
    assert.equal(page.more, false);

    assert.equal(await receipts.markRead(w.chat.id, w.bobPhone.id, "7"), true);
    const next = await receipts.readEvents(
      [w.chat.id],
      page.cursor,
      w.alicePhone.id,
      10,
    );
    assert.deepEqual(
      next.events.map((e) => e.cursor),
      ["7"],
    );
    const small = await receipts.readEvents(
      [w.chat.id],
      start.cursor,
      w.alicePhone.id,
      1,
    );
    assert.equal(small.more, true);
  }));

test("peers: active devices in my chats, with last seen and photo time", () =>
  inRolledBackTransaction(async (client) => {
    const w = await world(client);
    const peers = new PostgresPeerRepository(client);
    const list = await peers.peers(w.alicePhone.id, [w.chat.id], 50);
    assert.deepEqual(
      list.map((p) => p.name),
      ["Bob phone"],
    );
    assert.deepEqual(list[0].channelIds, [w.chat.id]);
    assert.equal(list[0].relation, "other");
    const relation = async (from, to) =>
      (await peers.peers(from.id, [w.chat.id], 50)).find(
        (p) => p.deviceId === to.id,
      )?.relation;
    await client.query("SAVEPOINT own");
    await client.query(
      "UPDATE public.devices SET owner_id = $2 WHERE id = $1",
      [w.bobPhone.id, w.alicePhone.ownerId],
    );
    assert.equal(await relation(w.alicePhone, w.bobPhone), "own");
    await client.query(
      "UPDATE public.devices SET kind = 'guest' WHERE id = $1",
      [w.bobPhone.id],
    );
    assert.equal(await relation(w.alicePhone, w.bobPhone), "guest");
    assert.equal(await relation(w.bobPhone, w.alicePhone), "guest");
    await client.query("ROLLBACK TO SAVEPOINT own");
    assert.equal(list[0].lastSeenAt, null);

    const at = new Date("2026-12-19T10:00:00Z");
    await peers.saveLastSeen(w.bobPhone.id, at);
    await peers.saveLastSeen(w.bobPhone.id, new Date("2026-12-19T09:00:00Z"));
    const seen = await peers.peers(w.alicePhone.id, [w.chat.id], 50);
    assert.equal(seen[0].lastSeenAt.getTime(), at.getTime());
    assert.deepEqual(await peers.peers(w.carolPhone.id, [], 50), []);
  }));

test("photos: set returns the old one; only chat peers reach a device", () =>
  inRolledBackTransaction(async (client) => {
    const w = await world(client);
    const avatars = new PostgresAvatarRepository(client);
    const first = {
      key: "avatars/a/1",
      type: "image/png",
      bytes: 10,
      updatedAt: new Date(),
    };
    assert.equal(await avatars.set(w.bobPhone.id, first), null);
    const second = { ...first, key: "avatars/a/2", type: "image/jpeg" };
    const old = await avatars.set(w.bobPhone.id, second);
    assert.equal(old.key, "avatars/a/1");
    assert.equal((await avatars.find(w.bobPhone.id)).key, "avatars/a/2");
    const peers = await new PostgresPeerRepository(client).peers(
      w.alicePhone.id,
      [w.chat.id],
      50,
    );
    assert.ok(peers[0].avatarUpdatedAt);

    assert.equal(await avatars.reaches(w.bobPhone.id, [w.chat.id]), true);
    assert.equal(await avatars.reaches(w.carolPhone.id, [w.chat.id]), false);
    assert.equal(await avatars.reaches(w.bobOld.id, [w.chat.id]), false);
    assert.equal((await avatars.set(w.bobPhone.id, null)).key, "avatars/a/2");
    assert.equal(await avatars.find(w.bobPhone.id), null);
  }));

test("files: recipients snapshot, quota, acks, expiry and tombstones", () =>
  inRolledBackTransaction(async (client) => {
    const w = await world(client);
    const blobs = new PostgresBlobRepository(client);
    const at = new Date("2026-12-19T10:00:00Z");
    const base = {
      channelId: w.chat.id,
      uploaderDeviceId: w.alicePhone.id,
      ownerId: w.alice.id,
      size: 100,
      at,
      uploadExpiresAt: new Date(at.getTime() + 15 * 60_000),
      expiresAt: new Date(at.getTime() + 14 * 86_400_000),
      quotaBytes: 150,
    };
    const made = await blobs.create({
      ...base,
      objectKey: `blobs/${unique()}`,
    });
    // Bob's active phone only: not the uploader, not the disabled device.
    assert.equal(made.recipients, 1);
    assert.equal(made.blob.status, "pending");
    assert.equal(made.blob.size, 100);
    assert.equal(
      await blobs.create({ ...base, objectKey: `blobs/${unique()}` }),
      "quota",
    );

    assert.equal(await blobs.markReady(made.blob.id), true);
    assert.equal((await blobs.find(made.blob.id)).status, "ready");
    assert.deepEqual(await blobs.ack(made.blob.id, w.carolPhone.id, at), {
      allDone: false,
    });
    assert.deepEqual(await blobs.ack(made.blob.id, w.bobPhone.id, at), {
      allDone: true,
    });

    assert.deepEqual(await blobs.expired(at, 10), []);
    const later = new Date(at.getTime() + 15 * 86_400_000);
    assert.deepEqual(
      (await blobs.expired(later, 10)).map((b) => b.id),
      [made.blob.id],
    );
    assert.equal(await blobs.markDeleted(made.blob.id, later), true);
    assert.equal(await blobs.markDeleted(made.blob.id, later), false);
    // Deleted files no longer count toward the quota.
    assert.notEqual(
      await blobs.create({ ...base, objectKey: `blobs/${unique()}` }),
      "quota",
    );
    // Other rows of the shared local database may be purged too.
    assert.ok(
      (await blobs.purgeDeleted(new Date(later.getTime() + 1), 1000)) >= 1,
    );
    assert.equal(await blobs.find(made.blob.id), null);
  }));
