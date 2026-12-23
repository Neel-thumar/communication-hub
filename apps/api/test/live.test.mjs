import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { clearTimeout, setTimeout } from "node:timers";
import { setTimeout as sleep } from "node:timers/promises";
import { test } from "node:test";
import { MessageService, TokenBucketLimiter } from "@hub/application";
import { LiveHub } from "@hub/transport-websocket";
import WebSocket from "ws";
import { buildServer } from "../dist/server.js";
import { attachLiveServer } from "../dist/websocket.js";

const createdAt = new Date("2026-12-12T10:00:00Z");
const chat = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const other = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const credA = "33333333-3333-4333-8333-333333333331";
const credB = "33333333-3333-4333-8333-333333333332";
const credRead = "33333333-3333-4333-8333-333333333333";
const credNone = "33333333-3333-4333-8333-333333333334";

const device = (id) => ({ id, name: id, status: "active", createdAt });
const principal = (credentialId, deviceId, scopes, channels = [chat]) => ({
  device: device(deviceId),
  credential: {
    id: credentialId,
    deviceId,
    scopes,
    allowedChannelIds: channels,
    createdAt,
    expiresAt: new Date("2027-01-01T00:00:00Z"),
    revokedAt: null,
    lastUsedAt: null,
  },
});

async function start(
  t,
  { hubOptions, authFailures, trustedProxyHops, enabled } = {},
) {
  const tokens = new Map([
    ["hubt_a", principal(credA, "dev-a", ["channel:read", "channel:publish"])],
    ["hubt_b", principal(credB, "dev-b", ["channel:read", "channel:publish"])],
    ["hubt_read", principal(credRead, "dev-r", ["channel:read"])],
    ["hubt_none", principal(credNone, "dev-n", ["device:read"])],
  ]);
  const authenticate = t.mock.fn(async (token) => tokens.get(token) ?? null);

  const rows = [];
  let seq = 0;
  const channels = {
    findById: async (id) =>
      [chat, other].includes(id)
        ? {
            id,
            type: "chat",
            name: id === chat ? "general" : "side",
            status: "active",
            retentionCount: 50,
            maxPayloadBytes: 65536,
            createdAt,
          }
        : null,
  };
  const store = {
    append: async (input) => {
      const row = {
        id: `msg-${(seq += 1)}`,
        channelId: input.channelId,
        senderDeviceId: input.senderDeviceId,
        type: input.type,
        payload: input.payload,
        createdAt,
        cursor: String(seq),
      };
      rows.push(row);
      return row;
    },
    recent: async () => [],
    after: async (channelId, after, limit) =>
      rows
        .filter(
          (r) => r.channelId === channelId && BigInt(r.cursor) > BigInt(after),
        )
        .slice(0, limit),
  };

  const accessChecks = { count: 0 };
  const notified = [];
  const hubRef = {};
  const messages = new MessageService(channels, store, {
    messagePublished: (m, notify) => {
      notified.push(notify);
      hubRef.current?.messagePublished(m, notify);
    },
  });
  const publish = new TokenBucketLimiter({
    capacity: 100,
    refillPerSecond: 100,
  });
  const hub = new LiveHub({
    authenticate,
    messages,
    publishLimiter: publish,
    options: { heartbeatSeconds: 30, ...hubOptions },
  });
  hubRef.current = hub;

  const api = buildServer({
    checkReadiness: async () => {},
    credentials: {
      authenticate,
      issue: async () => null,
      revoke: async () => true,
      list: async () => [],
    },
    devices: {
      register: async () => null,
      list: async () => [],
      disable: async () => null,
    },
    channels: {
      create: async () => null,
      list: async () => [],
      disable: async () => null,
    },
    messages,
    accounts: {
      login: async () => null,
      authenticate: async (token) =>
        token === "hubs_token"
          ? {
              account: {
                id: "a",
                username: "root",
                role: "user",
                status: "active",
                createdAt,
              },
              session: { id: "s", csrfToken: "csrf" },
            }
          : null,
      logout: async () => {},
      signUp: async () => null,
      list: async () => [],
      createSignupLink: async () => null,
      listSignupLinks: async () => [],
      revokeSignupLink: async () => false,
    },
    cookieSecure: false,
    trustedProxyHops,
    ...(authFailures && {
      limits: { authFailures, publish, login: publish },
    }),
    live: {
      credentialRevoked: (id) => hub.closeCredential(id),
      deviceDisabled: (id) => hub.closeDevice(id),
      channelDisabled: (id) => hub.channelUnavailable(id),
      accessChanged: () => {
        accessChecks.count += 1;
        void hub.revalidate();
      },
    },
  });
  attachLiveServer(api, {
    enabled,
    hub,
    authenticate,
    ...(authFailures && { authFailures }),
    trustedProxyHops,
    revalidateMs: 3_600_000,
  });
  await api.listen({ host: "127.0.0.1", port: 0 });
  t.after(() => api.close());
  const { port } = api.server.address();
  return {
    api,
    hub,
    accessChecks,
    notified,
    authenticate,
    tokens,
    rows,
    url: `ws://127.0.0.1:${port}/api/v1/live`,
    port,
  };
}

/** A client that records every JSON frame and lets a test wait for one. */
function connect(url, token, options = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      ...options,
    });
    const frames = [];
    const waiters = [];
    const closed = new Promise((done) =>
      ws.on("close", (code, reason) =>
        done({ code, reason: reason.toString() }),
      ),
    );
    const client = {
      ws,
      frames,
      closed,
      send: (frame) =>
        ws.send(typeof frame === "string" ? frame : JSON.stringify(frame)),
      next: (predicate, ms = 3000) =>
        new Promise((ok, fail) => {
          const hit = frames.find(predicate);
          if (hit) return ok(hit);
          const timer = setTimeout(
            () => fail(new Error("timed out waiting for a frame")),
            ms,
          );
          waiters.push({ predicate, ok: (f) => (clearTimeout(timer), ok(f)) });
        }),
    };
    ws.on("message", (data) => {
      const frame = JSON.parse(data.toString());
      frames.push(frame);
      for (const w of [...waiters]) {
        if (w.predicate(frame)) {
          waiters.splice(waiters.indexOf(w), 1);
          w.ok(frame);
        }
      }
    });
    ws.once("open", () => resolve(client));
    ws.once("unexpected-response", (_req, res) =>
      reject(
        Object.assign(new Error(`HTTP ${res.statusCode}`), {
          status: res.statusCode,
          headers: res.headers,
        }),
      ),
    );
    ws.once(
      "error",
      (err) => !/Unexpected server response/.test(err.message) && reject(err),
    );
  });
}

const rejectedWith = (url, token, options) =>
  connect(url, token, options).then(
    (c) => {
      c.ws.terminate();
      return { status: 101 };
    },
    (err) => ({ status: err.status, headers: err.headers }),
  );

const sub = (channelId, requestId = "s1", extra = {}) => ({
  version: 1,
  type: "subscribe",
  requestId,
  channelId,
  ...extra,
});
const pub = (channelId, text, requestId = "p1") => ({
  version: 1,
  type: "publish",
  requestId,
  channelId,
  payload: { text },
});
const isType = (type) => (f) => f.type === type;

test("REST-only mode rejects upgrades without authenticating and still accepts REST publishes", async (t) => {
  const { api, url, authenticate } = await start(t, { enabled: false });
  assert.equal((await rejectedWith(url, "hubt_a")).status, 404);
  assert.equal(authenticate.mock.callCount(), 0);

  const response = await api.inject({
    method: "POST",
    url: `/api/v1/channels/${chat}/messages`,
    headers: { authorization: "Bearer hubt_a" },
    payload: { payload: { text: "REST is still available" } },
  });
  assert.equal(response.statusCode, 201);
  assert.deepEqual(response.json().payload, {
    text: "REST is still available",
  });
});

test("an authorized device connects, subscribes, and receives what another device publishes", async (t) => {
  const { url, hub } = await start(t);
  const listener = await connect(url, "hubt_a");
  const hello = await listener.next(isType("hello"));
  assert.equal(hello.deviceId, "dev-a");
  assert.equal(hello.credentialId, credA);

  listener.send(sub(chat));
  assert.deepEqual(await listener.next(isType("subscribed")), {
    version: 1,
    type: "subscribed",
    requestId: "s1",
    channelId: chat,
    replayed: 0,
    truncated: false,
  });

  const sender = await connect(url, "hubt_b");
  sender.send(pub(chat, "  hello over the wire  "));
  const ack = await sender.next(isType("published"));
  assert.equal(ack.requestId, "p1");
  assert.equal(ack.channelId, chat);

  const delivered = await listener.next(isType("message"));
  assert.equal(delivered.channelId, chat);
  assert.deepEqual(delivered.message.payload, { text: "hello over the wire" });
  assert.equal(delivered.message.senderDeviceId, "dev-b");
  assert.equal(delivered.message.id, ack.messageId);
  assert.equal(delivered.message.cursor, ack.cursor);
  assert.deepEqual(hub.snapshot(), {
    connectionLimit: 1000,
    subscriptions: 1,
    devices: [
      { id: "dev-a", name: "dev-a", connections: 1, subscriptions: 1 },
      { id: "dev-b", name: "dev-b", connections: 1, subscriptions: 0 },
    ],
  });

  listener.ws.close();
  sender.ws.close();
});

test("WebSocket and REST share the address budget behind one trusted proxy", async (t) => {
  const authFailures = new TokenBucketLimiter({
    capacity: 1,
    refillPerSecond: 1,
    now: () => 0,
  });
  const { api, url } = await start(t, { authFailures, trustedProxyHops: 1 });
  const headers = { "x-forwarded-for": "1.1.1.1, 10.1.2.3" };
  assert.equal(
    (await api.inject({ url: "/api/v1/auth/me", headers })).statusCode,
    401,
  );
  assert.equal(
    (
      await rejectedWith(url, null, {
        headers: { "x-forwarded-for": "2.2.2.2, 10.1.2.3" },
      })
    ).status,
    429,
  );
  assert.equal(
    (
      await rejectedWith(url, null, {
        headers: { "x-forwarded-for": "2.2.2.2, 10.1.2.4" },
      })
    ).status,
    401,
  );
});

test("a device only hears the channels it subscribed to", async (t) => {
  const { url } = await start(t);
  const a = await connect(url, "hubt_a");
  a.send(sub(chat));
  await a.next(isType("subscribed"));

  const b = await connect(url, "hubt_b");
  b.send(pub(chat, "one"));
  await a.next(isType("message"));
  assert.equal(a.frames.filter(isType("message")).length, 1);

  // dev-a isn't allowed on `other`, so it can't even ask.
  a.send(sub(other, "nope"));
  const denied = await a.next(
    (f) => f.type === "error" && f.requestId === "nope",
  );
  assert.equal(denied.code, "not_found");
  a.ws.close();
  b.ws.close();
});

test("reconnecting with a cursor replays what was missed, then continues live", async (t) => {
  const { url } = await start(t);
  const publisher = await connect(url, "hubt_b");
  for (const text of ["m1", "m2", "m3"]) {
    publisher.send(pub(chat, text, `p-${text}`));
    await publisher.next(
      (f) => f.type === "published" && f.requestId === `p-${text}`,
    );
  }

  const late = await connect(url, "hubt_a");
  late.send(sub(chat, "resume", { after: "1" }));
  const subscribed = await late.next(isType("subscribed"));
  assert.equal(subscribed.replayed, 2);
  assert.deepEqual(
    late.frames.filter(isType("message")).map((f) => f.message.payload.text),
    ["m2", "m3"],
  );
  const order = late.frames.map((f) => f.type);
  assert.ok(
    order.indexOf("message") < order.indexOf("subscribed"),
    "replay comes before the ack",
  );

  publisher.send(pub(chat, "m4", "p-m4"));
  await late.next(
    (f) => f.type === "message" && f.message.payload.text === "m4",
  );
  late.ws.close();
  publisher.ws.close();
});

test("connections without valid credentials never get a socket", async (t) => {
  const { url } = await start(t);
  const none = await rejectedWith(url);
  assert.equal(none.status, 401);
  assert.equal(none.headers["www-authenticate"], "Bearer");
  assert.equal((await rejectedWith(url, "hubt_wrong")).status, 401);
  assert.equal(
    (await rejectedWith(url, "hubt_none")).status,
    403,
    "valid token, but no channel scope",
  );
});

test("browsers and unknown paths are refused", async (t) => {
  const { url, port } = await start(t);
  const browser = await rejectedWith(url, "hubt_a", {
    origin: "https://evil.example",
  });
  assert.equal(browser.status, 403);
  const wrongPath = await rejectedWith(
    `ws://127.0.0.1:${port}/api/v1/other`,
    "hubt_a",
  );
  assert.equal(wrongPath.status, 404);
  const root = await rejectedWith(`ws://127.0.0.1:${port}/`, "hubt_a");
  assert.equal(root.status, 404);
});

test("repeated bad credentials from one address are blocked with 429", async (t) => {
  const authFailures = new TokenBucketLimiter({
    capacity: 2,
    refillPerSecond: 0.001,
  });
  const { url } = await start(t, { authFailures });
  assert.equal((await rejectedWith(url, "hubt_bad1")).status, 401);
  assert.equal((await rejectedWith(url, "hubt_bad2")).status, 401);
  const blocked = await rejectedWith(url, "hubt_bad3");
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers["retry-after"]) >= 1);
  assert.equal(
    (await rejectedWith(url, "hubt_a")).status,
    429,
    "blocked regardless of the token",
  );
});

test("each credential may hold only a limited number of connections", async (t) => {
  const { url, hub } = await start(t, {
    hubOptions: { maxConnectionsPerCredential: 2 },
  });
  const one = await connect(url, "hubt_a");
  const two = await connect(url, "hubt_a");
  const third = await rejectedWith(url, "hubt_a");
  assert.equal(third.status, 429);
  assert.equal(
    (await connect(url, "hubt_b")).ws.readyState,
    WebSocket.OPEN,
    "other credentials are unaffected",
  );
  one.ws.close();
  await one.closed;
  await sleep(20);
  assert.equal(hub.canAccept(credA), true, "closing frees a slot");
  two.ws.close();
});

test("binary frames and oversized frames are rejected by the transport", async (t) => {
  const { url } = await start(t, { hubOptions: { maxFrameBytes: 2_000 } });
  const binary = await connect(url, "hubt_a");
  binary.ws.send(Buffer.from([1, 2, 3]));
  assert.equal((await binary.closed).code, 1003);

  const big = await connect(url, "hubt_a");
  big.ws.send(JSON.stringify(pub(chat, "x".repeat(5_000))));
  assert.equal((await big.closed).code, 1009);
});

test("malformed frames get errors and persistent abuse is disconnected", async (t) => {
  const { url } = await start(t, { hubOptions: { maxViolations: 3 } });
  const c = await connect(url, "hubt_a");
  c.send("this is not json");
  const first = await c.next(isType("error"));
  assert.equal(first.code, "bad_frame");
  c.send({ version: 9, type: "ping", requestId: "x" });
  assert.equal(
    (await c.next((f) => f.code === "unsupported_version")).requestId,
    "x",
  );
  c.send("{}");
  assert.equal((await c.closed).code, 1008);
});

test("revoking a credential over REST cuts its live connection at once", async (t) => {
  const { url, api } = await start(t);
  const victim = await connect(url, "hubt_a");
  const bystander = await connect(url, "hubt_b");

  const response = await api.inject({
    method: "DELETE",
    url: `/api/v1/credentials/${credA}`,
    headers: { cookie: "hub_session=hubs_token", "x-csrf-token": "csrf" },
  });
  assert.equal(response.statusCode, 204);

  const closed = await victim.closed;
  assert.equal(closed.code, 4401);
  assert.equal(bystander.ws.readyState, WebSocket.OPEN);
  bystander.ws.close();
});

test("a credential that stops validating is dropped on the next revalidation", async (t) => {
  const { url, hub, tokens } = await start(t);
  const c = await connect(url, "hubt_a");
  tokens.delete("hubt_a");
  await hub.revalidate();
  assert.equal((await c.closed).code, 4401);
});

test("shutting the server down closes every connection with 1001", async (t) => {
  const { url, api } = await start(t);
  const c = await connect(url, "hubt_a");
  await api.close();
  assert.equal((await c.closed).code, 1001);
});

test("REST publishing reaches live subscribers too", async (t) => {
  const { url, api } = await start(t);
  const c = await connect(url, "hubt_a");
  c.send(sub(chat));
  await c.next(isType("subscribed"));

  const response = await api.inject({
    method: "POST",
    url: `/api/v1/channels/${chat}/messages`,
    headers: { authorization: "Bearer hubt_b" },
    payload: { payload: { text: "from REST" } },
  });
  assert.equal(response.statusCode, 201);
  const live = await c.next(isType("message"));
  assert.equal(live.message.payload.text, "from REST");
  assert.equal(live.message.id, response.json().id);
  c.ws.close();
});

test("a request that can change access re-checks open connections; messages and failures do not", async (t) => {
  const { url, api, tokens, accessChecks } = await start(t);
  const c = await connect(url, "hubt_a");
  await api.inject({
    method: "POST",
    url: `/api/v1/channels/${chat}/messages`,
    headers: { authorization: "Bearer hubt_b" },
    payload: { payload: { text: "hi" } },
  });
  await api.inject({ method: "DELETE", url: `/api/v1/credentials/${credB}` });
  assert.equal(accessChecks.count, 0);

  tokens.delete("hubt_a");
  const response = await api.inject({
    method: "DELETE",
    url: `/api/v1/credentials/${credB}`,
    headers: { cookie: "hub_session=hubs_token", "x-csrf-token": "csrf" },
  });
  assert.equal(response.statusCode, 204);
  assert.equal((await c.closed).code, 4401);
  assert.equal(accessChecks.count, 1);
});

test("the sender's notify choice reaches the events over REST and WebSocket", async (t) => {
  const { url, api, notified } = await start(t);
  const post = (extra) =>
    api.inject({
      method: "POST",
      url: `/api/v1/channels/${chat}/messages`,
      headers: { authorization: "Bearer hubt_b" },
      payload: { payload: { text: "x" }, ...extra },
    });
  assert.equal((await post({})).statusCode, 201);
  assert.equal((await post({ notify: false })).statusCode, 201);
  assert.equal((await post({ notify: "yes" })).statusCode, 400);
  const c = await connect(url, "hubt_a");
  const publish = { version: 1, type: "publish", channelId: chat };
  const text = { payload: { text: "y" } };
  c.send({ ...publish, ...text, requestId: "p1", notify: false });
  await c.next((f) => f.requestId === "p1" && f.type === "published");
  c.send({ ...publish, ...text, requestId: "p2", notify: 1 });
  assert.equal((await c.next((f) => f.requestId === "p2")).code, "bad_frame");
  assert.deepEqual(notified, [true, false, false]);
  c.ws.close();
});
