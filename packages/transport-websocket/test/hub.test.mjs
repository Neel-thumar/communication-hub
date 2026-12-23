import assert from "node:assert/strict";
import { setImmediate, setTimeout } from "node:timers";
import { test } from "node:test";
import {
  ForbiddenError,
  InputError,
  NotFoundError,
  TokenBucketLimiter,
} from "@hub/application";
import { LiveHub } from "../dist/index.js";

const chA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const chB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const createdAt = new Date("2026-12-12T10:00:00Z");

const principal = (credentialId = "cred-1", deviceId = "dev-1") => ({
  device: { id: deviceId, name: "d", status: "active", createdAt },
  credential: {
    id: credentialId,
    deviceId,
    scopes: ["channel:read", "channel:publish"],
    allowedChannelIds: [chA, chB],
  },
});

const message = (channelId, cursor, text = `m${cursor}`) => ({
  id: `id-${cursor}`,
  channelId,
  senderDeviceId: "dev-1",
  type: "chat.message",
  payload: { text },
  createdAt,
  cursor: String(cursor),
});

function fakeSocket() {
  const socket = {
    sent: [],
    closedWith: null,
    bufferedAmount: 0,
    failSend: false,
    send(data) {
      if (this.failSend) throw new Error("socket gone");
      this.sent.push(JSON.parse(data));
    },
    close(code, reason) {
      this.closedWith = { code, reason };
    },
    frames(type) {
      return this.sent.filter((f) => f.type === type);
    },
  };
  return socket;
}

function setup({
  options,
  publishLimiter,
  authenticate,
  presence,
  undelivered,
} = {}) {
  const calls = { publish: [], replay: [], authorize: [], read: [] };
  const state = {
    authorize: async (_auth, channelId) => {
      if (![chA, chB].includes(channelId))
        throw new NotFoundError("Channel not found.");
      return { id: channelId };
    },
    publish: async (_auth, channelId, payload) =>
      message(channelId, 100, payload.text ?? "p"),
    replay: async () => ({ messages: [], truncated: false }),
  };
  const messages = {
    authorizeChannel: async (auth, channelId, scope) => {
      calls.authorize.push([channelId, scope]);
      return state.authorize(auth, channelId, scope);
    },
    publish: async (auth, channelId, payload) => {
      calls.publish.push([auth, channelId, payload]);
      return state.publish(auth, channelId, payload);
    },
    replayAsDevice: async (auth, channelId, after) => {
      calls.replay.push([channelId, after]);
      return state.replay(auth, channelId, after);
    },
    markReadAsDevice: async (_auth, channelId, cursor) => {
      calls.read.push([channelId, cursor]);
      return { channelId, cursor };
    },
  };
  const hub = new LiveHub({
    authenticate: authenticate ?? (async () => principal()),
    messages,
    ...(publishLimiter && { publishLimiter }),
    ...(options && { options }),
    ...(presence && { presence }),
    ...(undelivered && { undelivered }),
  });
  const connect = (auth = principal(), token = "hubt_x") => {
    const socket = fakeSocket();
    const connection = hub.attach(socket, auth, token);
    const send = (frame) =>
      connection.receive(
        typeof frame === "string" ? frame : JSON.stringify(frame),
      );
    return { socket, connection, send };
  };
  return { hub, state, calls, connect };
}

const subscribe = (channelId, requestId = "s1", extra = {}) => ({
  version: 1,
  type: "subscribe",
  requestId,
  channelId,
  ...extra,
});

test("a new connection is greeted with its identity and the protocol limits", () => {
  const { connect, hub } = setup();
  const { socket } = connect(principal("cred-9", "dev-9"));
  assert.deepEqual(socket.sent, [
    {
      version: 1,
      type: "hello",
      deviceId: "dev-9",
      credentialId: "cred-9",
      heartbeatSeconds: 30,
      maxFrameBytes: 80_000,
    },
  ]);
  assert.equal(hub.connectionCount, 1);
});

test("messages reach only the devices subscribed to that channel", async () => {
  const { connect, hub } = setup();
  const one = connect();
  const two = connect();
  const idle = connect();
  await one.send(subscribe(chA));
  await two.send(subscribe(chB));

  assert.deepEqual(one.socket.frames("subscribed")[0], {
    version: 1,
    type: "subscribed",
    requestId: "s1",
    channelId: chA,
    replayed: 0,
    truncated: false,
  });

  hub.messagePublished(message(chA, 1, "for A"), true);
  assert.equal(one.socket.frames("message").length, 1);
  assert.deepEqual(one.socket.frames("message")[0], {
    version: 1,
    type: "message",
    channelId: chA,
    message: {
      id: "id-1",
      channelId: chA,
      senderDeviceId: "dev-1",
      type: "chat.message",
      payload: { text: "for A" },
      createdAt: createdAt.toISOString(),
      cursor: "1",
    },
  });
  assert.equal(two.socket.frames("message").length, 0);
  assert.equal(idle.socket.frames("message").length, 0);
});

test("subscribing needs read access and reports why it failed", async () => {
  const { connect, state, calls } = setup();
  const { socket, send } = connect();

  await send(subscribe("not-a-channel", "r1"));
  state.authorize = async () => {
    throw new ForbiddenError("The credential lacks the required scope.");
  };
  await send(subscribe(chA, "r2"));
  state.authorize = async () => {
    throw new Error("connection to db:5432 refused");
  };
  await send(subscribe(chB, "r3"));

  const errors = socket
    .frames("error")
    .map((e) => [e.requestId, e.code, e.message]);
  assert.deepEqual(errors, [
    ["r1", "not_found", "Channel not found."],
    ["r2", "forbidden", "The credential lacks the required scope."],
    ["r3", "internal_error", "Internal error."],
  ]);
  assert.ok(
    JSON.stringify(socket.sent).includes("db:5432") === false,
    "no internals leak",
  );
  assert.deepEqual(
    calls.authorize.map((c) => c[0]),
    ["not-a-channel", chA, chB],
  );
  assert.ok(calls.authorize.every((c) => c[1] === "channel:read"));
});

test("a second subscription to the same channel is rejected, and the cap is enforced", async () => {
  const { connect } = setup({ options: { maxSubscriptions: 1 } });
  const { socket, send } = connect();
  await send(subscribe(chA, "a"));
  await send(subscribe(chA.toUpperCase(), "dup"));
  await send(subscribe(chB, "b"));

  const errors = socket.frames("error");
  assert.equal(
    errors[0].code,
    "too_many_subscriptions",
    "the cap applies before anything else",
  );
  assert.equal(errors[0].requestId, "dup");
  assert.equal(errors[1].requestId, "b");
});

test("duplicate subscriptions are refused", async () => {
  const { connect } = setup();
  const { socket, send } = connect();
  await send(subscribe(chA, "a"));
  await send(subscribe(chA, "again"));
  assert.deepEqual(
    socket.frames("error").map((e) => [e.requestId, e.code]),
    [["again", "bad_request"]],
  );
});

test("replay sends missed messages first, then goes live without gaps or repeats", async () => {
  const { connect, hub, state } = setup();
  const { socket, send } = connect();

  let releaseReplay;
  state.replay = () =>
    new Promise((resolve) => {
      releaseReplay = () =>
        resolve({
          messages: [message(chA, 5), message(chA, 6)],
          truncated: false,
        });
    });

  const pending = send(subscribe(chA, "sub", { after: "4" }));
  await new Promise((r) => setImmediate(r));

  // While the replay is being read: 6 was already stored (a duplicate), 7 is new.
  hub.messagePublished(message(chA, 6), true);
  hub.messagePublished(message(chA, 7), true);
  assert.equal(
    socket.frames("message").length,
    0,
    "held back until the replay is sent",
  );

  releaseReplay();
  await pending;

  const order = socket.sent
    .filter((f) => f.type === "message" || f.type === "subscribed")
    .map((f) =>
      f.type === "message"
        ? `m${f.message.cursor}`
        : `subscribed:${f.replayed}`,
    );
  assert.deepEqual(order, ["m5", "m6", "subscribed:2", "m7"]);

  hub.messagePublished(message(chA, 8), true);
  assert.equal(
    socket.frames("message").at(-1).message.cursor,
    "8",
    "live after the replay",
  );
});

test("without a replay, messages published during the check are not lost", async () => {
  const { connect, hub, state } = setup();
  const { socket, send } = connect();
  let release;
  state.authorize = () =>
    new Promise((resolve) => (release = () => resolve({ id: chA })));
  const pending = send(subscribe(chA));
  await new Promise((r) => setImmediate(r));
  release();
  await pending;
  hub.messagePublished(message(chA, 1), true);
  assert.equal(socket.frames("message").length, 1);
});

test("a replay failure ends the attempt cleanly and leaves no subscription", async () => {
  const { connect, hub, state } = setup();
  const { socket, send } = connect();
  state.replay = async () => {
    throw new InputError("Cursor is not valid.");
  };
  await send(subscribe(chA, "bad", { after: "zzz" }));
  assert.equal(socket.frames("error")[0].code, "bad_request");

  hub.messagePublished(message(chA, 1), true);
  assert.equal(socket.frames("message").length, 0);
  state.replay = async () => ({ messages: [], truncated: true });
  await send(subscribe(chA, "retry", { after: "1" }));
  assert.equal(socket.frames("subscribed")[0].truncated, true);
});

test("a flood of messages during a replay closes the connection instead of growing without bound", async () => {
  const { connect, hub, state } = setup({ options: { maxPendingMessages: 3 } });
  const { socket, send } = connect();
  let release;
  state.replay = () =>
    new Promise(
      (resolve) =>
        (release = () => resolve({ messages: [], truncated: false })),
    );
  const pending = send(subscribe(chA, "s", { after: "0" }));
  await new Promise((r) => setImmediate(r));
  for (let i = 1; i <= 4; i += 1) hub.messagePublished(message(chA, i), true);
  assert.equal(socket.closedWith.code, 1013);
  release();
  await pending;
  assert.equal(socket.frames("subscribed").length, 0);
});

test("publishing goes through the service as the connection's device and is acknowledged", async () => {
  const { connect, calls, hub } = setup();
  const auth = principal("cred-7", "dev-7");
  const { socket, send } = connect(auth);
  await send(subscribe(chA, "s"));
  await send({
    version: 1,
    type: "publish",
    requestId: "p1",
    channelId: chA,
    payload: { text: "yo" },
  });

  assert.equal(calls.publish.length, 1);
  assert.equal(calls.publish[0][0], auth);
  assert.deepEqual(calls.publish[0].slice(1), [chA, { text: "yo" }]);
  assert.deepEqual(socket.frames("published")[0], {
    version: 1,
    type: "published",
    requestId: "p1",
    channelId: chA,
    messageId: "id-100",
    cursor: "100",
  });
  assert.equal(hub.connectionCount, 1);
});

test("publish rejections from the service become correlated errors", async () => {
  const { connect, state } = setup();
  const { socket, send } = connect();
  state.publish = async () => {
    throw new InputError('A chat message must be exactly {"text": "..."}.');
  };
  await send({
    version: 1,
    type: "publish",
    requestId: "p1",
    channelId: chA,
    payload: 1,
  });
  state.publish = async () => {
    throw new ForbiddenError("The credential lacks the required scope.");
  };
  await send({
    version: 1,
    type: "publish",
    requestId: "p2",
    channelId: chA,
    payload: 1,
  });
  assert.deepEqual(
    socket.frames("error").map((e) => [e.requestId, e.code]),
    [
      ["p1", "bad_request"],
      ["p2", "forbidden"],
    ],
  );
});

test("publishing is limited per credential, shared across connections", async () => {
  let now = 0;
  const publishLimiter = new TokenBucketLimiter({
    capacity: 2,
    refillPerSecond: 1,
    now: () => now,
  });
  const { connect, calls } = setup({ publishLimiter });
  const one = connect(principal("shared"));
  const two = connect(principal("shared"));
  const other = connect(principal("someone-else"));
  const publish = (c, id) =>
    c.send({
      version: 1,
      type: "publish",
      requestId: id,
      channelId: chA,
      payload: { text: "x" },
    });

  await publish(one, "a");
  await publish(two, "b");
  await publish(one, "c");
  const limited = one.socket.frames("error")[0];
  assert.equal(limited.code, "rate_limited");
  assert.equal(limited.requestId, "c");
  assert.equal(limited.retryAfterMs, 1000);
  assert.equal(
    calls.publish.length,
    2,
    "the limited publish never reached the service",
  );

  await publish(other, "d");
  assert.equal(
    calls.publish.length,
    3,
    "other credentials have their own budget",
  );

  now += 1000;
  await publish(one, "e");
  assert.equal(calls.publish.length, 4);
});

test("frames are handled strictly in order even when sent back to back", async () => {
  const { connect, state } = setup();
  const { socket, connection } = connect();
  const order = [];
  state.authorize = async () => {
    await new Promise((r) => setTimeout(r, 15));
    order.push("authorized");
    return { id: chA };
  };
  state.publish = async () => {
    order.push("published");
    return message(chA, 1);
  };
  void connection.receive(JSON.stringify(subscribe(chA, "s")));
  const last = connection.receive(
    JSON.stringify({
      version: 1,
      type: "publish",
      requestId: "p",
      channelId: chA,
      payload: { text: "x" },
    }),
  );
  await last;
  assert.deepEqual(order, ["authorized", "published"]);
  assert.deepEqual(
    socket.sent
      .filter((f) => ["subscribed", "published"].includes(f.type))
      .map((f) => f.type),
    ["subscribed", "published"],
  );
});

test("bad frames get a correlated error; repeated abuse closes the connection", async () => {
  const { connect } = setup({ options: { maxViolations: 3 } });
  const { socket, send } = connect();
  await send("not json");
  await send({ version: 1, type: "nope", requestId: "q" });
  assert.deepEqual(
    socket.frames("error").map((e) => [e.code, e.requestId]),
    [
      ["bad_frame", undefined],
      ["unknown_type", "q"],
    ],
  );
  assert.equal(socket.closedWith, null);
  await send("{}");
  assert.deepEqual(socket.closedWith, {
    code: 1008,
    reason: "Too many invalid or excessive frames.",
  });
  await send({ version: 1, type: "ping", requestId: "late" });
  assert.equal(
    socket.frames("pong").length,
    0,
    "a closed connection ignores further frames",
  );
});

test("sending faster than allowed is answered with a retry hint, then cut off", async () => {
  const { connect } = setup({
    options: { frameBurst: 2, framesPerSecond: 1, maxViolations: 3 },
  });
  const { socket, send } = connect();
  const ping = (id) => send({ version: 1, type: "ping", requestId: id });
  await ping("1");
  await ping("2");
  await ping("3");
  await ping("4");

  assert.equal(socket.frames("pong").length, 2);
  const limited = socket.frames("error");
  assert.equal(limited.length, 2, "the 3rd and 4th frames are over the limit");
  assert.ok(
    limited.every((e) => e.code === "rate_limited" && e.retryAfterMs > 0),
  );
  assert.equal(socket.closedWith, null);
  await ping("5");
  assert.equal(
    socket.closedWith.code,
    1008,
    "the third violation closes the connection",
  );
});

test("ping is answered with the same request ID", async () => {
  const { connect } = setup();
  const { socket, send } = connect();
  await send({ version: 1, type: "ping", requestId: "hb-1" });
  assert.deepEqual(socket.frames("pong")[0], {
    version: 1,
    type: "pong",
    requestId: "hb-1",
  });
});

test("unsubscribing stops delivery, and unsubscribing twice is an error", async () => {
  const { connect, hub } = setup();
  const { socket, send } = connect();
  await send(subscribe(chA, "s"));
  await send({
    version: 1,
    type: "unsubscribe",
    requestId: "u1",
    channelId: chA,
  });
  assert.deepEqual(socket.frames("unsubscribed")[0], {
    version: 1,
    type: "unsubscribed",
    requestId: "u1",
    channelId: chA,
  });
  hub.messagePublished(message(chA, 1), true);
  assert.equal(socket.frames("message").length, 0);

  await send({
    version: 1,
    type: "unsubscribe",
    requestId: "u2",
    channelId: chA,
  });
  assert.equal(socket.frames("error")[0].code, "not_found");
});

test("a closed connection receives nothing and is forgotten", async () => {
  const { connect, hub } = setup();
  const { socket, send, connection } = connect();
  await send(subscribe(chA, "s"));
  connection.closed();
  assert.equal(hub.connectionCount, 0);
  const before = socket.sent.length;
  hub.messagePublished(message(chA, 1), true);
  assert.equal(socket.sent.length, before);
});

test("a client too far behind is disconnected rather than buffered forever", async () => {
  const { connect, hub } = setup({ options: { maxBufferedBytes: 1000 } });
  const { socket, send } = connect();
  await send(subscribe(chA, "s"));
  socket.bufferedAmount = 5000;
  hub.messagePublished(message(chA, 1), true);
  assert.deepEqual(socket.closedWith, {
    code: 1008,
    reason: "Client is too slow.",
  });
  assert.equal(hub.connectionCount, 0);
});

test("a socket that throws on send is treated as closed", async () => {
  const { connect, hub } = setup();
  const { socket, send } = connect();
  await send(subscribe(chA, "s"));
  socket.failSend = true;
  assert.doesNotThrow(() => hub.messagePublished(message(chA, 1), true));
  assert.equal(hub.connectionCount, 0);
});

test("one slow or broken subscriber doesn't stop delivery to the others", async () => {
  const { connect, hub } = setup({ options: { maxBufferedBytes: 10 } });
  const slow = connect();
  const healthy = connect();
  await slow.send(subscribe(chA, "s"));
  await healthy.send(subscribe(chA, "s"));
  slow.socket.bufferedAmount = 99;
  hub.messagePublished(message(chA, 1), true);
  assert.equal(healthy.socket.frames("message").length, 1);
  assert.equal(slow.socket.closedWith.code, 1008);
});

test("connection limits are per credential and overall", () => {
  const { connect, hub } = setup({
    options: { maxConnectionsPerCredential: 2, maxConnections: 3 },
  });
  connect(principal("c1"));
  assert.equal(hub.canAccept("c1"), true);
  connect(principal("c1"));
  assert.equal(hub.canAccept("c1"), false);
  assert.equal(hub.canAccept("c2"), true);
  connect(principal("c2"));
  assert.equal(hub.canAccept("c3"), false, "the overall cap is reached");
});

test("revoking a credential or disabling a device closes its connections at once", async () => {
  const { connect, hub } = setup();
  const target = connect(principal("cred-A", "dev-A"));
  const sameDevice = connect(principal("cred-A2", "dev-A"));
  const bystander = connect(principal("cred-B", "dev-B"));

  hub.closeCredential("cred-A");
  assert.deepEqual(target.socket.closedWith, {
    code: 4401,
    reason: "Credential was revoked.",
  });
  assert.equal(sameDevice.socket.closedWith, null);

  hub.closeDevice("dev-A");
  assert.deepEqual(sameDevice.socket.closedWith, {
    code: 4401,
    reason: "Device was disabled.",
  });
  assert.equal(bystander.socket.closedWith, null);
  assert.equal(hub.connectionCount, 1);
});

test("disabling a channel ends its subscriptions but keeps the connections", async () => {
  const { connect, hub } = setup();
  const one = connect();
  const two = connect();
  await one.send(subscribe(chA, "s"));
  await one.send(subscribe(chB, "t"));
  await two.send(subscribe(chB, "s"));

  hub.channelUnavailable(chA);
  assert.deepEqual(one.socket.frames("subscription.ended")[0], {
    version: 1,
    type: "subscription.ended",
    channelId: chA,
    reason: "channel_unavailable",
  });
  assert.equal(one.socket.closedWith, null);
  hub.messagePublished(message(chA, 1), true);
  hub.messagePublished(message(chB, 2), true);
  assert.equal(
    one.socket.frames("message").length,
    1,
    "only channel B remains",
  );
  assert.equal(two.socket.frames("subscription.ended").length, 0);
});

test("revalidation closes invalid credentials and trims subscriptions that lost access", async () => {
  const validTokens = new Set(["hubt_keep"]);
  const { connect, hub, state } = setup({
    authenticate: async (token) =>
      validTokens.has(token) ? principal() : null,
  });
  const keep = connect(principal(), "hubt_keep");
  const gone = connect(principal("gone"), "hubt_gone");
  await keep.send(subscribe(chA, "a"));
  await keep.send(subscribe(chB, "b"));
  await gone.send(subscribe(chA, "a"));

  state.authorize = async (_auth, channelId) => {
    if (channelId === chA) throw new NotFoundError("Channel not found.");
    throw new ForbiddenError("The credential lacks the required scope.");
  };
  await hub.revalidate();

  assert.deepEqual(gone.socket.closedWith, {
    code: 4401,
    reason: "Credential is no longer valid.",
  });
  assert.deepEqual(
    keep.socket
      .frames("subscription.ended")
      .map((f) => [f.channelId, f.reason]),
    [
      [chA, "channel_unavailable"],
      [chB, "access_revoked"],
    ],
  );
  assert.equal(
    keep.socket.closedWith,
    null,
    "the connection itself stays open",
  );
  assert.equal(hub.connectionCount, 1);
});

test("revalidation of a healthy connection changes nothing", async () => {
  const { connect, hub } = setup();
  const { socket, send } = connect();
  await send(subscribe(chA, "a"));
  await hub.revalidate();
  assert.equal(socket.closedWith, null);
  assert.equal(socket.frames("subscription.ended").length, 0);
  hub.messagePublished(message(chA, 1), true);
  assert.equal(socket.frames("message").length, 1);
});

test("a failing revalidation lookup (database down) leaves connections alone", async () => {
  const warnings = [];
  const hub = new LiveHub({
    authenticate: async () => {
      throw new Error("database unavailable");
    },
    messages: {},
    logger: { warn: (details, text) => warnings.push(text) },
  });
  const socket = fakeSocket();
  hub.attach(socket, principal(), "hubt_x");
  await hub.revalidate();
  assert.equal(socket.closedWith, null);
  assert.equal(warnings.length, 1);
});

test("closeAll shuts every connection with the given code", () => {
  const { connect, hub } = setup();
  const a = connect();
  const b = connect();
  hub.closeAll(1001, "Server is shutting down.");
  assert.deepEqual(a.socket.closedWith, {
    code: 1001,
    reason: "Server is shutting down.",
  });
  assert.deepEqual(b.socket.closedWith, {
    code: 1001,
    reason: "Server is shutting down.",
  });
  assert.equal(hub.connectionCount, 0);
});

const watch = (...events) => ({
  version: 1,
  type: "watch",
  requestId: "w",
  events,
});
const frame = (type, extra) => ({ version: 1, type, requestId: "f", ...extra });

test("extra events are opt-in and never echo to the device they are about", async () => {
  const { connect, hub } = setup();
  const quiet = connect(principal("c1", "dev-1"));
  const one = connect(principal("c2", "dev-2"));
  const two = connect(principal("c3", "dev-3"));
  await one.send(watch("reads", "presence"));
  await two.send(watch("reads", "presence"));
  assert.deepEqual(one.socket.frames("watching")[0].events, [
    "reads",
    "presence",
  ]);
  hub.readMoved(chA, "dev-2", "7");
  hub.readMoved("not-mine", "dev-9", "8");
  hub.presenceChanged({
    deviceId: "dev-2",
    online: true,
    channelIds: [chB],
    at: createdAt,
  });
  assert.equal(quiet.socket.sent.length, 1);
  assert.equal(one.socket.frames("read").length, 0);
  assert.equal(one.socket.frames("presence").length, 0);
  assert.equal(two.socket.frames("read").length, 1);
  assert.equal(two.socket.frames("read")[0].latestReadCursor, "7");
  assert.equal(two.socket.frames("presence")[0].online, true);

  await two.send(watch());
  hub.readMoved(chA, "dev-2", "9");
  assert.equal(two.socket.frames("read").length, 1);
});

test("typing reaches subscribed watchers only, and needs a subscription and write access", async () => {
  const { connect } = setup();
  const writer = connect(principal("c1", "dev-1"));
  const reader = connect({
    ...principal("c2", "dev-2"),
    readOnlyChannelIds: [chA],
  });
  const elsewhere = connect(principal("c3", "dev-3"));
  const typing = frame("typing", { channelId: chA, active: true });
  await writer.send(typing);
  assert.equal(writer.socket.frames("error")[0].code, "not_found");
  for (const c of [reader, elsewhere]) await c.send(watch("typing"));
  await writer.send(subscribe(chA));
  await reader.send(subscribe(chA));
  await writer.send(typing);
  assert.deepEqual(reader.socket.frames("typing"), [
    {
      version: 1,
      type: "typing",
      channelId: chA,
      deviceId: "dev-1",
      active: true,
    },
  ]);
  assert.equal(elsewhere.socket.frames("typing").length, 0);
  await reader.send(typing);
  assert.equal(reader.socket.frames("error")[0].code, "forbidden");
});

test("read saves the position and call events reach only their device", async () => {
  const { connect, hub, calls } = setup();
  const one = connect(principal("c1", "dev-1"));
  const two = connect(principal("c2", "dev-2"));
  await one.send(frame("read", { channelId: chA, cursor: "12" }));
  assert.deepEqual(calls.read, [[chA, "12"]]);
  assert.equal(one.socket.frames("read.saved")[0].cursor, "12");
  await one.send(watch("calls"));
  await two.send(watch("calls"));
  assert.equal(hub.isWatching("dev-1", "calls"), true);
  assert.equal(hub.isWatching("dev-1", "reads"), false);
  hub.callChanged("dev-1", "ringing", { id: "x" });
  assert.equal(one.socket.frames("call")[0].event, "ringing");
  assert.equal(two.socket.frames("call").length, 0);
});

test("a connection holds presence until it closes", () => {
  const log = [];
  const { connect } = setup({
    presence: {
      hold: (id) => {
        log.push(`hold ${id}`);
        return () => log.push(`release ${id}`);
      },
      seen: () => {},
    },
  });
  connect().connection.closed();
  assert.deepEqual(log, ["hold dev-1", "release dev-1"]);
});

test("messages a dead connection never confirmed are reported; confirmed ones are not", async () => {
  const lost = [];
  const { connect, hub } = setup({
    undelivered: (id, m) => lost.push([id, m.cursor]),
  });
  const open = async (id) => {
    const c = connect(principal(id, id));
    await c.send(subscribe(chA));
    return c;
  };
  const a = await open("dev-2");
  hub.messagePublished(message(chA, 1), true);
  a.connection.pinging();
  hub.messagePublished(message(chA, 2), true);
  a.connection.ponged();
  a.connection.closed(false);
  assert.deepEqual(lost, [["dev-2", "2"]]);

  // All confirmed: nothing to report.
  const b = await open("dev-3");
  hub.messagePublished(message(chA, 3), true);
  b.connection.pinging();
  b.connection.ponged();
  b.connection.closed(false);
  assert.equal(lost.length, 1);

  // Another connection of the device still gets the chat.
  const c = await open("dev-4");
  await open("dev-4");
  hub.messagePublished(message(chA, 4), true);
  c.connection.closed(false);
  assert.equal(lost.length, 1);

  // Messages that don't notify are not reported and don't hide one that does.
  const e = await open("dev-5");
  hub.messagePublished(message(chA, 6), true);
  hub.messagePublished(message(chA, 7), false);
  e.connection.closed(false);
  assert.deepEqual(lost.at(-1), ["dev-5", "6"]);
  lost.pop();

  // A sender's own message is never "missed".
  const d = await open("dev-1");
  hub.messagePublished(message(chA, 5), true);
  d.connection.closed(false);
  assert.equal(lost.length, 1);
});

test("expired credentials are dropped without a lookup", () => {
  let lookups = 0;
  const { connect, hub } = setup({
    authenticate: async () => {
      lookups += 1;
      return principal();
    },
  });
  const auth = principal();
  auth.credential.expiresAt = new Date(1000);
  const { socket } = connect(auth);
  hub.dropExpired(999);
  assert.equal(socket.closedWith, null);
  hub.dropExpired(1000);
  assert.equal(socket.closedWith.code, 4401);
  assert.equal(lookups, 0);
});

test("a changed chat list is announced, and overlapping re-checks share one more run", async () => {
  let runs = 0;
  let ids = [chA, chB];
  const { connect, hub } = setup({
    authenticate: async () => {
      runs += 1;
      const auth = principal();
      auth.credential.allowedChannelIds = ids;
      return auth;
    },
  });
  const { socket, send } = connect();
  await send(watch("channels"));
  const first = hub.revalidate();
  ids = [chA];
  await Promise.all([first, hub.revalidate(), hub.revalidate()]);
  assert.equal(runs, 2);
  assert.deepEqual(socket.frames("channels.changed").at(-1).channelIds, [chA]);
});
