import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ChannelService,
  ForbiddenError,
  InputError,
  MessageService,
  NotFoundError,
} from "../dist/index.js";

const channelId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const otherId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const deviceId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const now = new Date("2026-12-12T00:00:00Z");

const channel = (overrides = {}) => ({
  id: channelId,
  type: "chat",
  name: "general",
  status: "active",
  retentionCount: 30,
  maxPayloadBytes: 65536,
  createdAt: now,
  ...overrides,
});

const principal = (scopes, allowedChannelIds = [channelId]) => ({
  device: { id: deviceId, name: "d", status: "active", createdAt: now },
  credential: { id: "c", deviceId, scopes, allowedChannelIds },
});

function messageSetup(channelOverrides = {}, events) {
  const state = { appended: [], stored: [], lookups: 0, afterArgs: null };
  const channels = {
    findById: async (id) => {
      state.lookups += 1;
      return id === channelId ? channel(channelOverrides) : null;
    },
  };
  const messages = {
    append: async (input) => {
      state.appended.push(input);
      return { id: "m", cursor: "1", ...input };
    },
    recent: async (id, limit, before) => {
      state.recentArgs = [id, limit, before];
      return state.stored.slice(0, limit);
    },
    after: async (id, after, limit) => {
      state.afterArgs = [id, after, limit];
      return state.stored.slice(0, limit);
    },
  };
  return {
    service: new MessageService(channels, messages, events),
    state,
  };
}

test("channel creation validates input and applies defaults", async () => {
  const created = [];
  const service = new ChannelService({
    create: async (input) => {
      if (input.name === "taken") return null;
      created.push(input);
      return channel(input);
    },
  });

  for (const input of [
    { type: "video", name: "x" },
    { type: "chat", name: "   " },
    { type: "chat", name: "bad\nname" },
    { type: "chat", name: "n".repeat(101) },
    { type: "chat", name: "x", retentionCount: 0 },
    { type: "chat", name: "x", retentionCount: 1001 },
    { type: "chat", name: "x", retentionCount: 1.5 },
    { type: "json", name: "x", maxPayloadBytes: 65537 },
    { type: "json", name: "x", maxPayloadBytes: 0 },
  ]) {
    await assert.rejects(
      service.create(input),
      InputError,
      JSON.stringify(input),
    );
  }
  assert.equal(created.length, 0);

  await service.create({ type: "chat", name: "  Lobby  " });
  assert.deepEqual(created[0], {
    type: "chat",
    name: "Lobby",
    retentionCount: 30,
    maxPayloadBytes: 65536,
  });
  await service.create({
    type: "json",
    name: "sensors",
    retentionCount: 1000,
    maxPayloadBytes: 1024,
  });
  assert.equal(created[1].retentionCount, 1000);
  await assert.rejects(
    service.create({ type: "chat", name: "taken" }),
    /already exists/,
  );
});

test("disabling an unknown or malformed channel is a not-found error", async () => {
  const service = new ChannelService({
    disable: async (id) =>
      id === channelId ? channel({ status: "disabled" }) : null,
  });
  assert.equal(
    (await service.disable(channelId.toUpperCase())).status,
    "disabled",
  );
  await assert.rejects(service.disable(otherId), NotFoundError);
  await assert.rejects(service.disable("nope"), NotFoundError);
});

test("a device needs the scope and an allowed, active channel; anything else looks missing", async () => {
  const { service, state } = messageSetup();
  const payload = { text: "hi" };

  await assert.rejects(
    service.publish(principal(["channel:read"]), channelId, payload),
    ForbiddenError,
  );
  await assert.rejects(
    service.readAsDevice(principal(["channel:publish"]), channelId),
    ForbiddenError,
  );
  assert.equal(state.lookups, 0, "scope is checked before touching storage");

  for (const allowed of [[], [otherId]]) {
    await assert.rejects(
      service.publish(
        principal(["channel:publish"], allowed),
        channelId,
        payload,
      ),
      NotFoundError,
    );
  }
  await assert.rejects(
    service.publish(principal(["channel:publish"]), "not-a-uuid", payload),
    NotFoundError,
  );
  assert.equal(state.lookups, 0, "disallowed channels never reach storage");

  const disabled = messageSetup({ status: "disabled" });
  await assert.rejects(
    disabled.service.publish(
      principal(["channel:publish"]),
      channelId,
      payload,
    ),
    NotFoundError,
  );
  const missing = messageSetup();
  await assert.rejects(
    missing.service.publish(
      principal(["channel:publish"], [otherId]),
      otherId,
      payload,
    ),
    NotFoundError,
  );
  assert.equal(state.appended.length, 0);
});

test("publishing to a chat channel enforces the {text} shape and normalizes", async () => {
  const { service, state } = messageSetup({ retentionCount: 7 });
  const auth = principal(["channel:publish"]);

  for (const payload of [
    "hello",
    null,
    [],
    { text: 5 },
    { text: "ok", extra: 1 },
    {},
    { text: "   " },
    { text: "bell\u0007" },
    { text: "x".repeat(2001) },
  ]) {
    await assert.rejects(
      service.publish(auth, channelId, payload),
      InputError,
      JSON.stringify(payload),
    );
  }
  assert.equal(state.appended.length, 0);

  const message = await service.publish(auth, channelId, {
    text: "  line one\n\tline two  ",
  });
  assert.deepEqual(message.payload, { text: "line one\n\tline two" });
  assert.deepEqual(state.appended[0], {
    channelId,
    senderDeviceId: deviceId,
    type: "chat.message",
    payload: { text: "line one\n\tline two" },
    retentionCount: 7,
  });
  await service.publish(auth, channelId, { text: "😀".repeat(2000) });
  assert.equal(state.appended.length, 2);
});

test("publishing to a JSON channel enforces size, depth, and non-null payloads", async () => {
  const { service, state } = messageSetup({
    type: "json",
    maxPayloadBytes: 40,
  });
  const auth = principal(["channel:publish"]);

  for (const payload of [undefined, null]) {
    await assert.rejects(service.publish(auth, channelId, payload), InputError);
  }
  await assert.rejects(
    service.publish(auth, channelId, { data: "x".repeat(40) }),
    /allows 40/,
  );
  await assert.rejects(
    service.publish(auth, channelId, { text: "é".repeat(21) }),
    /bytes/,
    "size counts UTF-8 bytes, not characters",
  );

  const nest = (levels) => {
    let value = 1;
    for (let i = 0; i < levels; i += 1) value = [value];
    return value;
  };
  const roomy = messageSetup({ type: "json" });
  await roomy.service.publish(auth, channelId, nest(32));
  await assert.rejects(
    roomy.service.publish(auth, channelId, nest(33)),
    /nesting/,
  );
  await assert.rejects(
    service.publish(auth, channelId, nest(100_000)),
    /nesting/,
    "extreme nesting is rejected without a stack overflow",
  );
  assert.equal(state.appended.length, 0);

  for (const payload of [{ t: 21.5 }, [1, 2, 3], "text", 0, false]) {
    const m = await service.publish(auth, channelId, payload);
    assert.equal(m.type, "json.message");
    assert.deepEqual(m.payload, payload);
  }
});

test("reading pages newest-first, reports the next cursor, and validates options", async () => {
  const { service, state } = messageSetup();
  const auth = principal(["channel:read"]);
  state.stored = Array.from({ length: 5 }, (_, i) => ({
    id: `m${i}`,
    cursor: String(50 - i),
  }));

  const first = await service.readAsDevice(auth, channelId, { limit: 2 });
  assert.deepEqual(
    first.messages.map((m) => m.cursor),
    ["50", "49"],
  );
  assert.equal(first.nextCursor, "49");
  assert.deepEqual(
    state.recentArgs,
    [channelId, 3, undefined],
    "fetches one extra",
  );

  state.stored = state.stored.slice(3);
  const last = await service.readAsDevice(auth, channelId, {
    limit: 2,
    before: "47",
  });
  assert.deepEqual(
    last.messages.map((m) => m.cursor),
    ["47", "46"],
  );
  assert.equal(last.nextCursor, null, "no older rows");
  assert.equal(state.recentArgs[2], "47");

  for (const options of [
    { limit: 0 },
    { limit: 101 },
    { limit: 1.5 },
    { before: "abc" },
    { before: "-1" },
    { before: "1".repeat(19) },
  ]) {
    await assert.rejects(
      service.readAsDevice(auth, channelId, options),
      InputError,
      JSON.stringify(options),
    );
  }
});

test("admins read any channel, including disabled ones, but not unknown ones", async () => {
  const disabled = messageSetup({ status: "disabled" });
  disabled.state.stored = [{ id: "m", cursor: "9" }];
  const page = await disabled.service.readAsAdmin(channelId);
  assert.equal(page.messages.length, 1);
  await assert.rejects(disabled.service.readAsAdmin(otherId), NotFoundError);
  await assert.rejects(disabled.service.readAsAdmin("nope"), NotFoundError);
});

test("a stored message is announced to live listeners, and a failing listener can't fail the publish", async () => {
  const seen = [];
  const good = messageSetup({}, { messagePublished: (m) => seen.push(m) });
  const stored = await good.service.publish(
    principal(["channel:publish"]),
    channelId,
    {
      text: "hi",
    },
  );
  assert.deepEqual(seen, [stored]);

  const failing = messageSetup(
    {},
    {
      messagePublished: () => {
        throw new Error("listener exploded");
      },
    },
  );
  const result = await failing.service.publish(
    principal(["channel:publish"]),
    channelId,
    {
      text: "hi",
    },
  );
  assert.equal(result.payload.text, "hi", "the publish still succeeds");
  assert.equal(failing.state.appended.length, 1);
});

test("nothing is announced when the publish is rejected", async () => {
  const seen = [];
  const { service } = messageSetup(
    {},
    { messagePublished: (m) => seen.push(m) },
  );
  await assert.rejects(
    service.publish(principal(["channel:publish"]), channelId, { text: "" }),
    InputError,
  );
  await assert.rejects(
    service.publish(principal(["channel:read"]), channelId, { text: "x" }),
    ForbiddenError,
  );
  assert.deepEqual(seen, []);
});

test("replay needs read access, a valid cursor, and reports truncation", async () => {
  const { service, state } = messageSetup();
  const reader = principal(["channel:read"]);
  const row = (n) => ({ id: `m${n}`, cursor: String(n) });

  await assert.rejects(
    service.replayAsDevice(principal(["channel:publish"]), channelId, "5"),
    ForbiddenError,
  );
  await assert.rejects(
    service.replayAsDevice(principal(["channel:read"], []), channelId, "5"),
    NotFoundError,
  );
  for (const bad of ["abc", "-1", "", "1".repeat(19), "1.5"]) {
    await assert.rejects(
      service.replayAsDevice(reader, channelId, bad),
      InputError,
      bad,
    );
  }

  state.stored = [row(6), row(7)];
  const few = await service.replayAsDevice(reader, channelId, "5");
  assert.deepEqual(
    few.messages.map((m) => m.cursor),
    ["6", "7"],
  );
  assert.equal(few.truncated, false);
  assert.deepEqual(
    state.afterArgs,
    [channelId, "5", 101],
    "asks for one extra row",
  );

  state.stored = Array.from({ length: 101 }, (_, i) => row(i + 6));
  const many = await service.replayAsDevice(reader, channelId, "5");
  assert.equal(many.messages.length, 100);
  assert.equal(many.truncated, true);
});

function receiptSetup(stored) {
  const marks = [];
  const receipts = {
    markRead: async (...args) => marks.push(args),
    readers: async () => [
      { deviceId: otherId, lastReadCursor: "7", lastReadAt: now },
    ],
    deviceNames: async (ids) => new Map(ids.map((id) => [id, `name-${id[0]}`])),
  };
  const state = { stored };
  const service = new MessageService(
    { findById: async () => channel() },
    {
      recent: async (_id, limit) => state.stored.slice(0, limit),
      after: async (_id, _after, limit) => state.stored.slice(0, limit),
    },
    undefined,
    receipts,
  );
  return { service, marks };
}

test("a device read records the newest fetched message and returns receipts", async () => {
  const stored = [
    { cursor: "9", senderDeviceId: deviceId },
    { cursor: "8", senderDeviceId: otherId },
  ];
  const { service, marks } = receiptSetup(stored);
  const page = await service.readAsDevice(
    principal(["channel:read"]),
    channelId,
  );
  assert.deepEqual(marks, [[channelId, deviceId, "9"]]);
  assert.equal(page.readers[0].deviceId, otherId);
  assert.deepEqual(
    page.devices.map((d) => d.id).sort(),
    [deviceId, otherId].sort(),
  );
});

test("peek, older pages and empty pages don't mark anything read", async () => {
  const { service, marks } = receiptSetup([
    { cursor: "9", senderDeviceId: deviceId },
  ]);
  const auth = principal(["channel:read"]);
  await service.readAsDevice(auth, channelId, { peek: true });
  await service.readAsDevice(auth, channelId, { before: "50" });
  const empty = receiptSetup([]);
  await empty.service.readAsDevice(auth, channelId);
  assert.deepEqual([...marks, ...empty.marks], []);
});

test("after returns the oldest newer messages newest first and rejects before+after", async () => {
  const { service, marks } = receiptSetup([
    { cursor: "10", senderDeviceId: otherId },
    { cursor: "11", senderDeviceId: otherId },
  ]);
  const auth = principal(["channel:read"]);
  const page = await service.readAsDevice(auth, channelId, { after: "9" });
  assert.deepEqual(
    page.messages.map((m) => m.cursor),
    ["11", "10"],
  );
  assert.equal(page.nextCursor, null);
  assert.deepEqual(marks, [[channelId, deviceId, "11"]]);
  await assert.rejects(
    service.readAsDevice(auth, channelId, { after: "9", before: "20" }),
    InputError,
  );
  await assert.rejects(
    service.readAsDevice(auth, channelId, { after: "x" }),
    InputError,
  );
});

test("a failing receipt store never fails the read", async () => {
  const service = new MessageService(
    { findById: async () => channel() },
    { recent: async () => [{ cursor: "1", senderDeviceId: deviceId }] },
    undefined,
    {
      markRead: async () => {
        throw new Error("down");
      },
    },
  );
  const page = await service.readAsDevice(
    principal(["channel:read"]),
    channelId,
  );
  assert.equal(page.messages.length, 1);
  assert.equal(page.readers, undefined);
});
