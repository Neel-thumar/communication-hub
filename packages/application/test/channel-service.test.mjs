import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ChannelService,
  ForbiddenError,
  InputError,
  MessageService,
  NotFoundError,
} from "../dist/index.js";

const ownerId = "99999999-9999-4999-8999-999999999999";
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
  encrypted: false,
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
    findForMember: async (account, id) => {
      state.member = [account, id];
      return account === ownerId && id === channelId
        ? {
            channel: channel(channelOverrides),
            role: "owner",
            historyFrom: state.historyFrom ?? null,
          }
        : null;
    },
  };
  const messages = {
    append: async (input) => {
      state.appended.push(input);
      return { id: "m", cursor: "1", ...input };
    },
    recent: async (id, limit, before, floor) => {
      state.recentArgs = [id, limit, before];
      state.recentFloor = floor;
      return state.stored.slice(0, limit);
    },
    after: async (id, after, limit) => {
      state.afterArgs = [id, after, limit];
      return state.stored.slice(0, limit);
    },
    existsInChannel: async (id, messageId) =>
      id === channelId && (state.knownIds ?? []).includes(messageId),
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
      service.create(ownerId, input),
      InputError,
      JSON.stringify(input),
    );
  }
  assert.equal(created.length, 0);

  await service.create(ownerId, { type: "chat", name: "  Lobby  " });
  assert.deepEqual(created[0], {
    ownerId,
    type: "chat",
    name: "Lobby",
    retentionCount: 30,
    maxPayloadBytes: 65536,
  });
  await service.create(ownerId, {
    type: "json",
    name: "sensors",
    retentionCount: 1000,
    maxPayloadBytes: 1024,
  });
  assert.equal(created[1].retentionCount, 1000);
  await assert.rejects(
    service.create(ownerId, { type: "chat", name: "taken" }),
    /already exists/,
  );
});

test("disabling an unknown or malformed channel is a not-found error", async () => {
  const service = new ChannelService({
    disable: async (owner, id) =>
      owner === ownerId && id === channelId
        ? channel({ status: "disabled" })
        : null,
  });
  assert.equal(
    (await service.disable(ownerId, channelId.toUpperCase())).status,
    "disabled",
  );
  await assert.rejects(service.disable(ownerId, otherId), NotFoundError);
  await assert.rejects(service.disable(ownerId, "nope"), NotFoundError);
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

test("members read their channels, including disabled ones, but not unknown or foreign ones", async () => {
  const disabled = messageSetup({ status: "disabled" });
  disabled.state.stored = [{ id: "m", cursor: "9" }];
  const page = await disabled.service.readAsMember(
    ownerId.toUpperCase(),
    channelId,
  );
  assert.equal(page.messages.length, 1);
  assert.deepEqual(disabled.state.member, [ownerId, channelId]);
  await assert.rejects(
    disabled.service.readAsMember(ownerId, otherId),
    NotFoundError,
  );
  await assert.rejects(
    disabled.service.readAsMember(ownerId, "nope"),
    NotFoundError,
  );
  // Another account's id: findForMember returns null, so it looks missing.
  await assert.rejects(
    disabled.service.readAsMember(otherId, channelId),
    NotFoundError,
  );
  await assert.rejects(
    disabled.service.readAsMember("nope", channelId),
    InputError,
  );
});

test("every channel owner argument must be a UUID and is forwarded to storage", async () => {
  const seen = [];
  const record = (name) => async (arg) => {
    seen.push([name, name === "create" ? arg.ownerId : arg]);
    return name === "list" ? [] : channel();
  };
  // list is called with (accountId, limit); the first argument is what matters.
  const service = new ChannelService({
    create: record("create"),
    listForMember: record("list"),
    update: record("update"),
    disable: record("disable"),
  });
  const calls = {
    create: (o) => service.create(o, { type: "chat", name: "x" }),
    list: (o) => service.list(o),
    update: (o) => service.update(o, channelId, { name: "y" }),
    disable: (o) => service.disable(o, channelId),
  };
  for (const [name, call] of Object.entries(calls)) {
    for (const bad of ["", "nope"]) {
      await assert.rejects(call(bad), InputError, `${name} ${bad}`);
    }
  }
  assert.deepEqual(seen, []);
  for (const call of Object.values(calls)) await call(ownerId.toUpperCase());
  assert.deepEqual(
    seen.map(([, owner]) => owner),
    [ownerId, ownerId, ownerId, ownerId],
  );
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

test("a read-only channel refuses publishing but still allows reads", async () => {
  const { service, state } = messageSetup();
  state.stored = [{ id: "m", cursor: "3" }];
  const auth = {
    ...principal(["channel:publish", "channel:read"]),
    readOnlyChannelIds: [channelId],
  };
  await assert.rejects(
    service.publish(auth, channelId, { text: "hi" }),
    ForbiddenError,
  );
  assert.equal(state.appended.length, 0);
  const page = await service.readAsDevice(auth, channelId);
  assert.equal(page.messages.length, 1);

  // Read-only on another channel doesn't block this one.
  const elsewhere = { ...auth, readOnlyChannelIds: [otherId] };
  await service.publish(elsewhere, channelId, { text: "hi" });
  assert.equal(state.appended.length, 1);
});

test("history floors: members and devices read only above their floor", async () => {
  const { service, state } = messageSetup();
  state.stored = [{ id: "m", cursor: "9" }];

  // No floor: unchanged behaviour.
  await service.readAsMember(ownerId, channelId);
  assert.equal(state.recentFloor, undefined);
  await service.readAsDevice(principal(["channel:read"]), channelId);
  assert.equal(state.recentFloor, undefined);

  // A member's floor goes to the repository as the floor.
  state.historyFrom = "40";
  await service.readAsMember(ownerId, channelId, { limit: 3, before: "90" });
  assert.equal(state.recentFloor, "40");
  assert.deepEqual(state.recentArgs, [channelId, 4, "90"]);

  // A device uses the floor for the channel it reads, not another's.
  const auth = {
    ...principal(["channel:read"]),
    historyFloors: { [channelId]: "25", [otherId]: "99" },
  };
  await service.readAsDevice(auth, channelId);
  assert.equal(state.recentFloor, "25");
  const unfloored = {
    ...principal(["channel:read"]),
    historyFloors: { [otherId]: "99" },
  };
  await service.readAsDevice(unfloored, channelId);
  assert.equal(state.recentFloor, undefined);
});

test("history floors: after cursors and replay use the later of cursor and floor", async () => {
  const { service, state } = messageSetup();
  state.historyFrom = "40";
  const auth = (floor) => ({
    ...principal(["channel:read"]),
    historyFloors: floor === undefined ? {} : { [channelId]: floor },
  });

  // Cursor below the floor is lifted to it; above the floor it is kept.
  await service.readAsMember(ownerId, channelId, { after: "10" });
  assert.equal(state.afterArgs[1], "40");
  await service.readAsMember(ownerId, channelId, { after: "55" });
  assert.equal(state.afterArgs[1], "55");
  await service.readAsDevice(auth("30"), channelId, { after: "5" });
  assert.equal(state.afterArgs[1], "30");
  await service.readAsDevice(auth("30"), channelId, { after: "31" });
  assert.equal(state.afterArgs[1], "31");
  // Numeric, not lexical, comparison.
  await service.readAsDevice(auth("100"), channelId, { after: "9" });
  assert.equal(state.afterArgs[1], "100");

  await service.replayAsDevice(auth("30"), channelId, "5");
  assert.deepEqual(state.afterArgs, [channelId, "30", 101]);
  await service.replayAsDevice(auth("30"), channelId, "50");
  assert.equal(state.afterArgs[1], "50");
  await service.replayAsDevice(auth(), channelId, "5");
  assert.equal(state.afterArgs[1], "5", "no floor leaves the cursor alone");
  // A floor on another channel does not apply here.
  await service.replayAsDevice(
    { ...principal(["channel:read"]), historyFloors: { [otherId]: "99" } },
    channelId,
    "5",
  );
  assert.equal(state.afterArgs[1], "5");
});

test("a reply must point at a message that exists in the same channel", async () => {
  const { service, state } = messageSetup();
  state.knownIds = ["known"];
  const auth = principal(["channel:publish"]);

  await assert.rejects(
    service.publish(auth, channelId, { text: "re" }, "missing"),
    InputError,
  );
  assert.equal(state.appended.length, 0);

  await service.publish(auth, channelId, { text: "re" }, "known");
  assert.equal(state.appended[0].replyTo, "known");
});

test("an encrypted chat channel only accepts the enc1 envelope", async () => {
  const { service, state } = messageSetup({ encrypted: true });
  const auth = principal(["channel:publish"]);
  for (const text of [
    "plain hello",
    "enc1.zzzzzzzz.abc",
    "enc1.0123abcd.",
    "enc1.0123abcd.has space",
    "enc1.0123abcd." + "a".repeat(11_000),
  ]) {
    await assert.rejects(
      service.publish(auth, channelId, { text }),
      InputError,
      text.slice(0, 30),
    );
  }
  assert.equal(state.appended.length, 0);
  const ok = "enc1.0123abcd.AAAA_-bb";
  await service.publish(auth, channelId, { text: ok });
  assert.equal(state.appended[0].payload.text, ok);
});

test("an encrypted json channel only accepts {enc, kid, ct}", async () => {
  const { service, state } = messageSetup({ encrypted: true, type: "json" });
  const auth = principal(["channel:publish"]);
  for (const payload of [
    { a: 1 },
    [1],
    { enc: "2", kid: "0123abcd", ct: "AAAA" },
    { enc: "1", kid: "short", ct: "AAAA" },
    { enc: "1", kid: "0123abcd", ct: "no spaces" },
    { enc: "1", kid: "0123abcd", ct: "AAAA", extra: 1 },
  ]) {
    await assert.rejects(
      service.publish(auth, channelId, payload),
      InputError,
      JSON.stringify(payload),
    );
  }
  await service.publish(auth, channelId, {
    enc: "1",
    kid: "0123abcd",
    ct: "AAAA",
  });
  assert.equal(state.appended.length, 1);
});
