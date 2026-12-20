import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  createPostgresPool,
  PostgresAccountRepository,
  PostgresAssignmentRepository,
  PostgresChannelRepository,
  PostgresCredentialRepository,
  PostgresDeviceRepository,
  PostgresMessageRepository,
  PostgresReceiptRepository,
  readPostgresStorage,
} from "../dist/index.js";

async function inRolledBackTransaction(run) {
  assert.ok(
    process.env.DATABASE_URL,
    "DATABASE_URL is required for integration tests",
  );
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

async function makeOwner(client) {
  const account = await new PostgresAccountRepository(client).createAccount(
    unique(),
    "hash",
    "user",
  );
  assert.ok(account);
  return account.id;
}

test("the storage snapshot reports retained messages and limits for disabled channels", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeOwner(client);
    const channels = new PostgresChannelRepository(client);
    const messages = new PostgresMessageRepository(client);
    const device = await new PostgresDeviceRepository(client).create(
      owner,
      unique(),
    );
    const channel = await channels.create({
      ownerId: owner,
      name: unique(),
      type: "chat",
      retentionCount: 1,
      maxPayloadBytes: 1024,
    });
    for (const text of ["old", "new"]) {
      await messages.append({
        channelId: channel.id,
        senderDeviceId: device.id,
        type: "chat.message",
        payload: { text },
        retentionCount: 1,
      });
    }
    await channels.disable(owner, channel.id);
    const {
      rows: [{ username }],
    } = await client.query(
      "SELECT username FROM public.accounts WHERE id = $1",
      [owner],
    );
    const storage = await readPostgresStorage(client);
    assert.ok(storage.messagesBytes > 0);
    assert.ok(storage.auditBytes > 0);
    assert.deepEqual(
      storage.channels.find(({ id }) => id === channel.id),
      {
        id: channel.id,
        owner: username,
        status: "disabled",
        retainedMessages: 1,
        retentionCount: 1,
        maxPayloadBytes: 1024,
      },
    );
  }));

test("channels enforce unique names case-insensitively and can be disabled", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeOwner(client);
    const channels = new PostgresChannelRepository(client);
    const name = unique();
    const input = {
      ownerId: owner,
      type: "chat",
      name,
      retentionCount: 5,
      maxPayloadBytes: 1024,
    };

    const created = await channels.create(input);
    assert.equal(created.name, name);
    assert.equal(created.status, "active");
    assert.equal(created.retentionCount, 5);
    assert.equal(created.maxPayloadBytes, 1024);
    assert.equal(
      await channels.create({ ...input, name: name.toUpperCase() }),
      null,
      "duplicate ignoring case",
    );
    assert.deepEqual(await channels.findById(created.id), created);
    assert.deepEqual(await channels.findForMember(owner, created.id), {
      channel: created,
      role: "owner",
      historyFrom: null,
    });
    assert.equal(created.ownerId, owner);
    assert.equal(await channels.findById(randomUUID()), null);

    const listed = await channels.listForMember(owner, 100);
    assert.ok(listed.some((c) => c.channel.id === created.id));
    assert.equal((await channels.listForMember(owner, 1)).length, 1);

    const disabled = await channels.disable(owner, created.id);
    assert.equal(disabled.status, "disabled");
    assert.equal(
      (await channels.disable(owner, created.id)).status,
      "disabled",
    );
    assert.equal(await channels.disable(owner, randomUUID()), null);
  }));

test("channel constraints reject out-of-range settings at the database", async () => {
  await inRolledBackTransaction(async (client) => {
    const owner = await makeOwner(client);
    const channels = new PostgresChannelRepository(client);
    await client.query("SAVEPOINT s");
    await assert.rejects(
      channels.create({
        ownerId: owner,
        type: "chat",
        name: unique(),
        retentionCount: 1001,
        maxPayloadBytes: 10,
      }),
      /retention_count/,
    );
    await client.query("ROLLBACK TO SAVEPOINT s");
    await assert.rejects(
      channels.create({
        ownerId: owner,
        type: "video",
        name: unique(),
        retentionCount: 5,
        maxPayloadBytes: 10,
      }),
      /type/,
    );
  });
});

test("appending trims to the retention count and paging walks newest to oldest", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeOwner(client);
    const devices = new PostgresDeviceRepository(client);
    const channels = new PostgresChannelRepository(client);
    const messages = new PostgresMessageRepository(client);
    const device = await devices.create(owner, "Message test device");
    const chat = await channels.create({
      ownerId: owner,
      type: "chat",
      name: unique(),
      retentionCount: 3,
      maxPayloadBytes: 65536,
    });
    const other = await channels.create({
      ownerId: owner,
      type: "chat",
      name: unique(),
      retentionCount: 3,
      maxPayloadBytes: 65536,
    });
    const append = (channelId, text, retentionCount = 3) =>
      messages.append({
        channelId,
        senderDeviceId: device.id,
        type: "chat.message",
        payload: { text },
        retentionCount,
      });

    const bystander = await append(other.id, "other channel");
    const sent = [];
    for (let i = 1; i <= 5; i += 1) sent.push(await append(chat.id, `m${i}`));

    assert.equal(sent[0].channelId, chat.id);
    assert.equal(sent[0].senderDeviceId, device.id);
    assert.equal(sent[0].type, "chat.message");
    assert.deepEqual(sent[0].payload, { text: "m1" });
    assert.ok(sent[0].createdAt instanceof Date);
    assert.ok(BigInt(sent[4].cursor) > BigInt(sent[0].cursor));

    const kept = await messages.recent(chat.id, 10);
    assert.deepEqual(
      kept.map((m) => m.payload.text),
      ["m5", "m4", "m3"],
      "only the newest three remain, newest first",
    );
    assert.deepEqual(
      (await messages.recent(other.id, 10)).map((m) => m.id),
      [bystander.id],
      "other channels are untouched",
    );

    const firstPage = await messages.recent(chat.id, 2);
    assert.deepEqual(
      firstPage.map((m) => m.payload.text),
      ["m5", "m4"],
    );
    const secondPage = await messages.recent(chat.id, 2, firstPage[1].cursor);
    assert.deepEqual(
      secondPage.map((m) => m.payload.text),
      ["m3"],
    );
    assert.deepEqual(
      await messages.recent(chat.id, 2, secondPage[0].cursor),
      [],
    );
    assert.deepEqual(await messages.recent(randomUUID(), 5), []);

    const single = await append(chat.id, "only", 1);
    assert.deepEqual(
      (await messages.recent(chat.id, 10)).map((m) => m.id),
      [single.id],
      "retention of one keeps just the new message",
    );
  }));

test("JSON payloads of every kind round-trip through jsonb", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeOwner(client);
    const devices = new PostgresDeviceRepository(client);
    const channels = new PostgresChannelRepository(client);
    const messages = new PostgresMessageRepository(client);
    const device = await devices.create(owner, "Payload test device");
    const channel = await channels.create({
      ownerId: owner,
      type: "json",
      name: unique(),
      retentionCount: 50,
      maxPayloadBytes: 65536,
    });

    const payloads = [
      { a: 1, nested: { list: [1, "two", null, true], pi: 3.5 } },
      [1, 2, 3],
      "just a string",
      42,
      false,
      { text: "naïve 😀", quote: 'it\'s "quoted" \\ done' },
    ];
    for (const payload of payloads) {
      const stored = await messages.append({
        channelId: channel.id,
        senderDeviceId: device.id,
        type: "json.message",
        payload,
        retentionCount: 50,
      });
      assert.deepEqual(stored.payload, payload);
      assert.equal(stored.replyTo, null);
    }
    const listed = await messages.recent(channel.id, 50);
    assert.deepEqual(listed.map((m) => m.payload).reverse(), payloads);
  }));

test("after() returns only newer messages, oldest first, for one channel", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeOwner(client);
    const devices = new PostgresDeviceRepository(client);
    const channels = new PostgresChannelRepository(client);
    const messages = new PostgresMessageRepository(client);
    const device = await devices.create(owner, "Replay test device");
    const make = () =>
      channels.create({
        ownerId: owner,
        type: "chat",
        name: unique(),
        retentionCount: 50,
        maxPayloadBytes: 65536,
      });
    const chat = await make();
    const other = await make();
    const append = (channelId, text) =>
      messages.append({
        channelId,
        senderDeviceId: device.id,
        type: "chat.message",
        payload: { text },
        retentionCount: 50,
      });

    const sent = [];
    for (let i = 1; i <= 5; i += 1) sent.push(await append(chat.id, `m${i}`));
    await append(other.id, "elsewhere");

    const texts = (rows) => rows.map((m) => m.payload.text);
    assert.deepEqual(texts(await messages.after(chat.id, sent[1].cursor, 10)), [
      "m3",
      "m4",
      "m5",
    ]);
    assert.deepEqual(texts(await messages.after(chat.id, "0", 2)), [
      "m1",
      "m2",
    ]);
    assert.deepEqual(await messages.after(chat.id, sent[4].cursor, 10), []);
    assert.deepEqual(await messages.after(randomUUID(), "0", 10), []);
  }));

test("read positions only move forward and are listed with device names", () =>
  inRolledBackTransaction(async (client) => {
    const channels = new PostgresChannelRepository(client);
    const messages = new PostgresMessageRepository(client);
    const receipts = new PostgresReceiptRepository(client);
    const devices = new PostgresDeviceRepository(client);
    const owner = await makeOwner(client);
    const sender = await devices.create(owner, unique());
    const reader = await devices.create(owner, unique());
    const channel = await channels.create({
      ownerId: owner,
      name: unique(),
      type: "chat",
      retentionCount: 10,
      maxPayloadBytes: 1024,
    });
    const sent = [];
    for (const text of ["a", "b"]) {
      sent.push(
        await messages.append({
          channelId: channel.id,
          senderDeviceId: sender.id,
          type: "chat.message",
          payload: { text },
          retentionCount: 10,
        }),
      );
    }
    await receipts.markRead(channel.id, reader.id, sent[1].cursor);
    await receipts.markRead(channel.id, reader.id, sent[0].cursor);
    const readers = await receipts.readers(channel.id);
    assert.equal(readers.length, 1);
    assert.equal(readers[0].deviceId, reader.id);
    assert.equal(readers[0].lastReadCursor, sent[1].cursor);
    const names = await receipts.deviceNames([sender.id, reader.id]);
    assert.equal(names.get(sender.id), sender.name);
    assert.equal((await receipts.deviceNames([])).size, 0);
  }));

test("assignments drive a token's channels; channels, devices and tokens can be edited", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeOwner(client);
    const channels = new PostgresChannelRepository(client);
    const assignments = new PostgresAssignmentRepository(client);
    const devices = new PostgresDeviceRepository(client);
    const credentials = new PostgresCredentialRepository(client);
    const device = await devices.create(owner, unique());
    const a = await channels.create({
      ownerId: owner,
      name: unique(),
      type: "chat",
      retentionCount: 5,
      maxPayloadBytes: 1024,
    });
    const b = await channels.create({
      ownerId: owner,
      name: unique(),
      type: "chat",
      retentionCount: 5,
      maxPayloadBytes: 1024,
    });

    assert.equal(await assignments.assign(owner, device.id, a.id), true);
    assert.equal(
      await assignments.assign(owner, device.id, a.id),
      true,
      "repeat is a no-op",
    );
    assert.equal(
      await assignments.assign(owner, device.id, randomUUID()),
      false,
    );
    assert.equal(await assignments.assign(owner, randomUUID(), a.id), false);
    await assignments.assign(owner, device.id, b.id);
    assert.equal(
      (await assignments.list(owner, { deviceId: device.id })).length,
      2,
    );
    assert.equal(
      (await assignments.list(owner, { channelId: a.id })).length,
      1,
    );

    const token = await credentials.create({
      ownerId: owner,
      deviceId: device.id,
      verifier: Buffer.alloc(32, 1),
      scopes: ["channel:read"],
      allowedChannelIds: [],
      label: "Kitchen Pi",
      expiresAt: new Date(Date.now() + 864e5),
    });
    assert.equal(token.label, "Kitchen Pi");
    let record = await credentials.findForAuthentication(token.id);
    assert.deepEqual(
      [...record.assignedChannelIds].sort(),
      [a.id, b.id].sort(),
    );
    assert.equal(await assignments.unassign(owner, device.id, b.id), true);
    assert.equal(await assignments.unassign(owner, device.id, b.id), false);
    record = await credentials.findForAuthentication(token.id);
    assert.deepEqual(record.assignedChannelIds, [a.id]);

    const edited = await credentials.update(owner, token.id, {
      label: null,
      scopes: ["channel:read", "channel:publish"],
    });
    assert.equal(edited.label, null);
    assert.deepEqual(edited.scopes, ["channel:read", "channel:publish"]);
    await credentials.revoke(owner, token.id, new Date());
    assert.equal(
      await credentials.update(owner, token.id, { label: "x" }),
      null,
    );

    assert.equal(
      (
        await channels.update(owner, a.id, {
          name: "Renamed",
          retentionCount: 9,
        })
      ).retentionCount,
      9,
    );
    // A unique violation aborts a transaction, so isolate it in a savepoint.
    await client.query("SAVEPOINT conflict");
    assert.equal(
      await channels.update(owner, a.id, { name: b.name.toUpperCase() }),
      "name_taken",
    );
    await client.query("ROLLBACK TO SAVEPOINT conflict");
    assert.equal(
      await channels.update(owner, randomUUID(), { name: "x" }),
      null,
    );
    assert.equal(
      (await channels.update(owner, a.id, { status: "disabled" })).status,
      "disabled",
    );
    assert.deepEqual((await channels.findByIds([a.id, b.id])).length, 2);
    assert.equal(
      (
        await devices.update(owner, device.id, {
          name: "New name",
          status: "disabled",
        })
      ).status,
      "disabled",
    );
  }));

const newChannel = (ownerId, name = unique()) => ({
  ownerId,
  name,
  type: "chat",
  retentionCount: 5,
  maxPayloadBytes: 1024,
});

test("another owner cannot see, rename, update, or disable a channel", () =>
  inRolledBackTransaction(async (client) => {
    const a = await makeOwner(client);
    const b = await makeOwner(client);
    const channels = new PostgresChannelRepository(client);
    const mine = await channels.create(newChannel(a));
    const theirs = await channels.create(newChannel(b));

    assert.equal(await channels.findForMember(b, mine.id), null);
    assert.deepEqual(await channels.findForMember(a, mine.id), {
      channel: mine,
      role: "owner",
      historyFrom: null,
    });
    // findById is unscoped on purpose (device access path).
    assert.deepEqual(await channels.findById(mine.id), mine);
    assert.deepEqual(
      (await channels.listForMember(b, 100)).map((c) => c.channel.id),
      [theirs.id],
    );
    assert.deepEqual(
      (await channels.listForMember(a, 100)).map((c) => c.channel.id),
      [mine.id],
    );
    assert.equal(await channels.update(b, mine.id, { name: "Hijack" }), null);
    assert.equal(
      await channels.update(b, mine.id, { status: "disabled" }),
      null,
    );
    assert.equal(await channels.disable(b, mine.id), null);
    assert.deepEqual((await channels.findForMember(a, mine.id)).channel, mine);
  }));

test("a channel name is unique per owner, not across owners", () =>
  inRolledBackTransaction(async (client) => {
    const a = await makeOwner(client);
    const b = await makeOwner(client);
    const channels = new PostgresChannelRepository(client);
    const name = unique();
    assert.ok(await channels.create(newChannel(a, name)));
    assert.ok(
      await channels.create(newChannel(b, name.toUpperCase())),
      "same name under another owner is fine",
    );
    assert.equal(
      await channels.create(newChannel(a, name.toUpperCase())),
      null,
      "twice under one owner is not",
    );

    // Renaming into the other owner's name is allowed; into your own is not.
    const other = await channels.create(newChannel(a));
    await client.query("SAVEPOINT conflict");
    assert.equal(
      await channels.update(a, other.id, { name: name.toUpperCase() }),
      "name_taken",
    );
    await client.query("ROLLBACK TO SAVEPOINT conflict");
    const bOwn = await channels.create(newChannel(b));
    assert.equal(
      (await channels.update(b, bOwn.id, { name: `${name}-2` }))?.name,
      `${name}-2`,
    );
  }));

test("assignment needs the device and the channel to share the owner", () =>
  inRolledBackTransaction(async (client) => {
    const a = await makeOwner(client);
    const b = await makeOwner(client);
    const devices = new PostgresDeviceRepository(client);
    const channels = new PostgresChannelRepository(client);
    const assignments = new PostgresAssignmentRepository(client);
    const deviceA = await devices.create(a, unique());
    const deviceB = await devices.create(b, unique());
    const channelA = await channels.create(newChannel(a));
    const channelB = await channels.create(newChannel(b));

    // Mixed owners fail in both directions, whoever asks.
    for (const owner of [a, b]) {
      assert.equal(
        await assignments.assign(owner, deviceA.id, channelB.id),
        false,
      );
      assert.equal(
        await assignments.assign(owner, deviceB.id, channelA.id),
        false,
      );
    }
    // Owner B cannot assign A's pair even though both belong to A.
    assert.equal(await assignments.assign(b, deviceA.id, channelA.id), false);
    assert.deepEqual(await assignments.list(a, {}), []);
    assert.deepEqual(await assignments.list(b, {}), []);

    assert.equal(await assignments.assign(a, deviceA.id, channelA.id), true);
    assert.equal(await assignments.assign(b, deviceB.id, channelB.id), true);
    assert.deepEqual(
      (await assignments.list(a, {})).map((x) => [x.deviceId, x.channelId]),
      [[deviceA.id, channelA.id]],
    );
    assert.deepEqual(
      (await assignments.list(b, {})).map((x) => [x.deviceId, x.channelId]),
      [[deviceB.id, channelB.id]],
    );
    assert.deepEqual(
      await assignments.list(b, { deviceId: deviceA.id }),
      [],
      "filtering by another owner's device reveals nothing",
    );
    assert.deepEqual(await assignments.list(b, { channelId: channelA.id }), []);

    // A repeat by the wrong owner is not a "no-op success", and they
    // cannot remove it either.
    assert.equal(await assignments.assign(b, deviceA.id, channelA.id), false);
    assert.equal(await assignments.unassign(b, deviceA.id, channelA.id), false);
    assert.equal((await assignments.list(a, {})).length, 1);
    assert.equal(await assignments.unassign(a, deviceA.id, channelA.id), true);
  }));

test("a reply keeps its target id, is checked per channel, and outlives trimming", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeOwner(client);
    const devices = new PostgresDeviceRepository(client);
    const channels = new PostgresChannelRepository(client);
    const messages = new PostgresMessageRepository(client);
    const device = await devices.create(owner, "Reply test device");
    const make = () =>
      channels.create({
        ownerId: owner,
        type: "chat",
        name: unique(),
        retentionCount: 2,
        maxPayloadBytes: 65536,
      });
    const chat = await make();
    const other = await make();
    const append = (channelId, text, replyTo) =>
      messages.append({
        channelId,
        senderDeviceId: device.id,
        type: "chat.message",
        payload: { text },
        replyTo,
        retentionCount: 2,
      });

    const original = await append(chat.id, "original");
    const reply = await append(chat.id, "reply", original.id);
    assert.equal(reply.replyTo, original.id);
    assert.equal(original.replyTo, null);
    assert.equal(await messages.existsInChannel(chat.id, original.id), true);
    assert.equal(await messages.existsInChannel(other.id, original.id), false);

    // Retention (2) trims the original; the reply keeps pointing at it.
    await append(chat.id, "newest");
    assert.equal(await messages.existsInChannel(chat.id, original.id), false);
    const [kept] = (await messages.recent(chat.id, 10)).reverse();
    assert.equal(kept.replyTo, original.id);
  }));

test("the encrypted flag defaults to false and only the owner can change it", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeOwner(client);
    const stranger = await makeOwner(client);
    const channels = new PostgresChannelRepository(client);
    const channel = await channels.create({
      ownerId: owner,
      type: "chat",
      name: unique(),
      retentionCount: 5,
      maxPayloadBytes: 65536,
    });
    assert.equal(channel.encrypted, false);
    assert.equal(
      await channels.update(stranger, channel.id, { encrypted: true }),
      null,
    );
    const on = await channels.update(owner, channel.id, { encrypted: true });
    assert.equal(on.encrypted, true);
    const off = await channels.update(owner, channel.id, { name: unique() });
    assert.equal(off.encrypted, true, "other edits leave it alone");
  }));

test("key id is null by default, owner-only, set and cleared explicitly", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeOwner(client);
    const stranger = await makeOwner(client);
    const channels = new PostgresChannelRepository(client);
    const channel = await channels.create({
      ownerId: owner,
      type: "json",
      name: unique(),
      retentionCount: 5,
      maxPayloadBytes: 65536,
    });
    assert.equal(channel.keyId, null);
    assert.equal(
      await channels.update(stranger, channel.id, { keyId: "0a1b2c3d" }),
      null,
    );
    const set = await channels.update(owner, channel.id, { keyId: "0a1b2c3d" });
    assert.equal(set.keyId, "0a1b2c3d");
    const kept = await channels.update(owner, channel.id, { name: unique() });
    assert.equal(kept.keyId, "0a1b2c3d", "other edits leave it alone");
    const cleared = await channels.update(owner, channel.id, { keyId: null });
    assert.equal(cleared.keyId, null);
    await assert.rejects(
      channels.update(owner, channel.id, { keyId: "NOT-HEX!" }),
    );
  }));

test("latest() reports each channel's newest message above its own cursor", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeOwner(client);
    const devices = new PostgresDeviceRepository(client);
    const channels = new PostgresChannelRepository(client);
    const messages = new PostgresMessageRepository(client);
    const device = await devices.create(owner, "Changes test device");
    const make = () =>
      channels.create({
        ownerId: owner,
        type: "chat",
        name: unique(),
        retentionCount: 50,
        maxPayloadBytes: 65536,
      });
    const a = await make();
    const b = await make();
    const quiet = await make();
    const append = (channelId, text) =>
      messages.append({
        channelId,
        senderDeviceId: device.id,
        type: "chat.message",
        payload: { text },
        retentionCount: 50,
      });
    const a1 = await append(a.id, "a1");
    const b1 = await append(b.id, "b1");
    const a2 = await append(a.id, "a2");

    assert.deepEqual(await messages.latest([]), []);
    const all = await messages.latest([
      { channelId: a.id, after: null },
      { channelId: b.id, after: null },
      { channelId: quiet.id, after: null },
    ]);
    assert.deepEqual(
      all.map((r) => [r.channelId, r.cursor]),
      [
        [a.id, a2.cursor],
        [b.id, b1.cursor],
      ],
      "newest first; empty channels left out",
    );
    assert.equal(typeof all[0].cursor, "string");
    assert.ok(all[0].createdAt instanceof Date);

    const since = await messages.latest([
      { channelId: a.id, after: a1.cursor },
      { channelId: b.id, after: b1.cursor },
    ]);
    assert.deepEqual(
      since.map((r) => r.channelId),
      [a.id],
    );
    assert.deepEqual(
      await messages.latest([{ channelId: a.id, after: a2.cursor }]),
      [],
    );
    assert.deepEqual(
      await messages.latest([{ channelId: randomUUID(), after: null }]),
      [],
    );
  }));
