import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  createPostgresPool,
  PostgresChannelRepository,
  PostgresDeviceRepository,
  PostgresMessageRepository,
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

test("the storage snapshot reports retained messages and limits for disabled channels", () =>
  inRolledBackTransaction(async (client) => {
    const channels = new PostgresChannelRepository(client);
    const messages = new PostgresMessageRepository(client);
    const device = await new PostgresDeviceRepository(client).create(unique());
    const channel = await channels.create({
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
    await channels.disable(channel.id);
    const storage = await readPostgresStorage(client);
    assert.ok(storage.messagesBytes > 0);
    assert.ok(storage.auditBytes > 0);
    assert.deepEqual(
      storage.channels.find(({ id }) => id === channel.id),
      {
        id: channel.id,
        name: channel.name,
        status: "disabled",
        retainedMessages: 1,
        retentionCount: 1,
        maxPayloadBytes: 1024,
      },
    );
  }));

test("channels enforce unique names case-insensitively and can be disabled", () =>
  inRolledBackTransaction(async (client) => {
    const channels = new PostgresChannelRepository(client);
    const name = unique();
    const input = {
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
    assert.equal(await channels.findById(randomUUID()), null);

    const listed = await channels.list(100);
    assert.ok(listed.some((c) => c.id === created.id));
    assert.equal((await channels.list(1)).length, 1);

    const disabled = await channels.disable(created.id);
    assert.equal(disabled.status, "disabled");
    assert.equal((await channels.disable(created.id)).status, "disabled");
    assert.equal(await channels.disable(randomUUID()), null);
  }));

test("channel constraints reject out-of-range settings at the database", async () => {
  await inRolledBackTransaction(async (client) => {
    const channels = new PostgresChannelRepository(client);
    await client.query("SAVEPOINT s");
    await assert.rejects(
      channels.create({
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
    const devices = new PostgresDeviceRepository(client);
    const channels = new PostgresChannelRepository(client);
    const messages = new PostgresMessageRepository(client);
    const device = await devices.create("Message test device");
    const chat = await channels.create({
      type: "chat",
      name: unique(),
      retentionCount: 3,
      maxPayloadBytes: 65536,
    });
    const other = await channels.create({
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
    const devices = new PostgresDeviceRepository(client);
    const channels = new PostgresChannelRepository(client);
    const messages = new PostgresMessageRepository(client);
    const device = await devices.create("Payload test device");
    const channel = await channels.create({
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
    }
    const listed = await messages.recent(channel.id, 50);
    assert.deepEqual(listed.map((m) => m.payload).reverse(), payloads);
  }));

test("after() returns only newer messages, oldest first, for one channel", () =>
  inRolledBackTransaction(async (client) => {
    const devices = new PostgresDeviceRepository(client);
    const channels = new PostgresChannelRepository(client);
    const messages = new PostgresMessageRepository(client);
    const device = await devices.create("Replay test device");
    const make = () =>
      channels.create({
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
