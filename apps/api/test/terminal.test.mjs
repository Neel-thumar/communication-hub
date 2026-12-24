import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { test } from "node:test";
import { TokenBucketLimiter } from "@hub/application";
import { LiveHub } from "@hub/transport-websocket";
import WebSocket from "ws";
import { buildServer } from "../dist/server.js";
import { TerminalLinks, TerminalRelay } from "../dist/terminal.js";
import { attachLiveServer } from "../dist/websocket.js";

const laptop = "11111111-1111-4111-8111-111111111111";
const phone = "22222222-2222-4222-8222-222222222222";
const stranger = "33333333-3333-4333-8333-333333333333";
const normal = ["device:read", "channel:read", "channel:publish"];

const principal = (id, ownerId, scopes) => ({
  device: { id, ownerId, name: id.slice(0, 1), status: "active" },
  credential: {
    id: `cred-${id}-${scopes.length}`,
    deviceId: id,
    scopes,
    allowedChannelIds: [],
    expiresAt: new Date(Date.now() + 3_600_000),
  },
});

async function start(t, overrides = {}) {
  const tokens = new Map([
    ["computer", principal(laptop, "me", ["terminal:host"])],
    ["phone", principal(phone, "me", normal)],
    ["reader", principal(phone, "me", ["channel:read"])],
    ["stranger", principal(stranger, "other", normal)],
    ["thief", principal(stranger, "other", ["terminal:host"])],
  ]);
  const state = { enabled: true, monthlyBytes: 1e9, used: 0 };
  const events = [];
  const authenticate = async (token) => tokens.get(token) ?? null;
  const terminal = new TerminalRelay({
    authenticate,
    findDevice: async (owner, id) =>
      owner === "me" && id === laptop
        ? { id, name: "laptop", status: "active" }
        : null,
    settings: async () => state,
    usedSince: async () => state.used,
    record: async (event) => void events.push(event),
    hostWaitMs: 300,
    streamWaitMs: 200,
    ...overrides,
  });
  const credentials = {
    authenticate,
    refresh: async () => ({
      credential: {
        ...tokens.get("computer").credential,
        createdAt: new Date(),
        revokedAt: null,
        lastUsedAt: null,
        label: null,
      },
      token: "hubt_new",
    }),
  };
  const server = buildServer({
    credentials,
    accounts: { authenticate: async () => null },
    terminal,
    limits: {
      login: new TokenBucketLimiter({ capacity: 50, refillPerSecond: 1 }),
      authFailures: new TokenBucketLimiter({
        capacity: 50,
        refillPerSecond: 1,
      }),
      publish: new TokenBucketLimiter({ capacity: 50, refillPerSecond: 1 }),
      terminalLinks: new TokenBucketLimiter({
        capacity: 3,
        refillPerSecond: 0.001,
      }),
    },
  });
  const hub = new LiveHub({ authenticate, messages: {} });
  attachLiveServer(server, { hub, terminal, authenticate });
  await server.listen({ host: "127.0.0.1", port: 0 });
  t.after(() => server.close());
  const base = `127.0.0.1:${server.server.address().port}/api/v1`;
  const open = (path, token) => {
    const ws = new WebSocket(`ws://${base}/terminal/${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      perMessageDeflate: false,
    });
    ws.frames = [];
    ws.on("message", (data, binary) => ws.frames.push([data, binary]));
    ws.on("error", () => {});
    ws.closed = new Promise((resolve) => ws.on("close", resolve));
    ws.status = new Promise((resolve) => {
      ws.on("open", () => resolve(101));
      ws.on("unexpected-response", (_req, res) => {
        resolve(res.statusCode);
        ws.terminate();
      });
    });
    return ws;
  };
  const until = async (check) => {
    for (let i = 0; i < 300 && !check(); i += 1) await sleep(10);
    assert.ok(check(), check.toString());
  };
  /** A computer that fetches every phone it is told about. */
  const host = async () => {
    const line = open("host", "computer");
    line.streams = [];
    line.on("message", (data) => {
      const { type, id } = JSON.parse(data.toString());
      assert.equal(type, "open");
      line.streams.push(open(`stream/${id}`, "computer"));
    });
    assert.equal(await line.status, 101);
    return line;
  };
  const pair = async () => {
    const line = await host();
    const mobile = open(`connect/${laptop}`, "phone");
    await until(() => line.streams.length === 1);
    const stream = line.streams[0];
    assert.equal(await stream.status, 101);
    return { line, mobile, stream };
  };
  const http = (method, path, token, body) =>
    server.inject({
      method,
      url: `/api/v1${path}`,
      ...(token && { headers: { authorization: `Bearer ${token}` } }),
      ...(body && { payload: body }),
    });
  return {
    server,
    terminal,
    tokens,
    state,
    events,
    open,
    until,
    host,
    pair,
    http,
  };
}

test("a pairing link hands its payload over once, to the secret's holder", async (t) => {
  const { http } = await start(t);
  const made = await http("POST", "/terminal/links");
  assert.equal(made.statusCode, 201);
  const { id, secret, expiresInSeconds } = made.json();
  assert.equal(expiresInSeconds, 600);
  const path = `/terminal/links/${id}`;
  assert.deepEqual((await http("GET", path, secret)).json(), {
    status: "waiting",
  });
  assert.equal((await http("GET", path, "wrong")).statusCode, 404);
  assert.equal((await http("GET", path)).statusCode, 404);

  const waiting = http("GET", `${path}?wait=25`, secret);
  const payload = "abc_-123";
  assert.equal((await http("PUT", path, null, { payload })).statusCode, 401);
  assert.equal(
    (await http("PUT", path, "computer", { payload })).statusCode,
    403,
  );
  assert.equal(
    (await http("PUT", path, "phone", { payload: "a b" })).statusCode,
    400,
  );
  assert.equal(
    (await http("PUT", path, "phone", { payload: "a".repeat(4097) }))
      .statusCode,
    400,
  );
  assert.equal((await http("PUT", path, "phone", { payload })).statusCode, 204);
  assert.deepEqual((await waiting).json(), { status: "ready", payload });
  assert.equal((await http("PUT", path, "phone", { payload })).statusCode, 404);
  assert.equal((await http("GET", path, secret)).statusCode, 404);
});

test("links expire, and making them is limited per address", async (t) => {
  let now = 0;
  const links = new TerminalLinks(() => now);
  const { id, secret } = links.create();
  now = 600_000;
  assert.equal(links.answer(id, "x"), false);
  assert.equal(await links.read(id, secret, 0), null);

  const { http } = await start(t);
  for (let i = 0; i < 3; i += 1)
    assert.equal((await http("POST", "/terminal/links")).statusCode, 201);
  assert.equal((await http("POST", "/terminal/links")).statusCode, 429);
});

test("frames pass both ways unchanged and in order, early ones too", async (t) => {
  const { host, open, until, events } = await start(t);
  const line = await host();
  const mobile = open(`connect/${laptop}`, "phone");
  await mobile.status;
  mobile.send(Buffer.from("SSH-2.0-early"));
  await until(() => line.streams[0]?.frames.length === 1);
  const stream = line.streams[0];
  assert.equal(stream.frames[0][0].toString(), "SSH-2.0-early");
  assert.equal(stream.frames[0][1], true);

  const chunk = Buffer.alloc(32_768, 7);
  for (let i = 0; i < 200; i += 1) {
    chunk.writeUInt32BE(i);
    stream.send(Buffer.from(chunk));
  }
  await until(() => mobile.frames.length === 200);
  mobile.frames.forEach(([data], i) => {
    assert.equal(data.length, 32_768);
    assert.equal(data.readUInt32BE(), i);
  });

  mobile.close();
  assert.equal(await stream.closed, 1000);
  await until(() => events.length === 2);
  assert.deepEqual(
    events.map((e) => e.action),
    ["terminal.opened", "terminal.closed"],
  );
  assert.equal(events[1].details.bytes, 200 * 32_768 + 13);
  assert.equal(events[1].details.account, "me");
  assert.equal(line.readyState, WebSocket.OPEN);
});

test("a slow phone makes the computer wait instead of filling the hub", async (t) => {
  const { pair, until } = await start(t);
  const { mobile, stream } = await pair();
  mobile.pause();
  const total = 1500;
  for (let i = 0; i < total; i += 1) stream.send(Buffer.alloc(32_768));
  await sleep(500);
  // 48 MB were sent; what the hub and the sockets don't hold is still here.
  assert.ok(stream.bufferedAmount > 25_000_000, `${stream.bufferedAmount}`);
  mobile.resume();
  await until(() => mobile.frames.length === total);
});

test("the last output arrives before the computer's goodbye", async (t) => {
  const { pair } = await start(t);
  const { mobile, stream } = await pair();
  stream.send(Buffer.from("logout"));
  stream.close();
  assert.equal(await mobile.closed, 1000);
  assert.equal(mobile.frames.at(-1)[0].toString(), "logout");
});

test("who may open what", async (t) => {
  const { open, state, host, until } = await start(t);
  const status = (path, token) => open(path, token).status;
  assert.equal(await status("host", "nobody"), 401);
  assert.equal(await status("host", "phone"), 403);
  assert.equal(await status(`connect/${laptop}`, "computer"), 403);
  assert.equal(await status(`connect/${laptop}`, "reader"), 403);
  assert.equal(await status(`connect/${laptop}`, "stranger"), 404);
  assert.equal(await status(`connect/${phone}`, "phone"), 404);
  assert.equal(await status("stream/unknown", "computer"), 404);
  assert.equal(await status("other", "computer"), 404);

  // Another account's computer can't fetch a phone, even with its stream id.
  const line = open("host", "computer");
  await line.status;
  const mobile = open(`connect/${laptop}`, "phone");
  await until(() => line.frames.length === 1);
  const { id } = JSON.parse(line.frames[0][0].toString());
  assert.equal(await status(`stream/${id}`, "thief"), 404);
  const first = open(`stream/${id}`, "computer");
  assert.equal(await first.status, 101);
  assert.equal(await status(`stream/${id}`, "computer"), 404);
  mobile.terminate();
  assert.equal(await first.closed, 1000);

  state.enabled = false;
  assert.equal(await status("host", "computer"), 404);
  state.enabled = true;
  await host();
});

test("a computer that wakes up late, never comes, or never fetches", async (t) => {
  const { open, host, until } = await start(t);
  const early = open(`connect/${laptop}`, "phone");
  await early.status;
  await sleep(100);
  const line = await host();
  await until(() => line.streams[0]?.readyState === WebSocket.OPEN);
  assert.equal(early.readyState, WebSocket.OPEN);

  // A new line takes the place of the old one.
  const lazy = open("host", "computer");
  assert.equal(await line.closed, 4409);
  await lazy.status;
  assert.equal(await open(`connect/${laptop}`, "phone").closed, 4404);
  lazy.close();
  await lazy.closed;
  assert.equal(await open(`connect/${laptop}`, "phone").closed, 4404);
});

test("limits: four terminals, data per month, size of a frame", async (t) => {
  const { open, host, until, state, pair, terminal } = await start(t);
  const line = await host();
  const four = [1, 2, 3, 4].map(() => open(`connect/${laptop}`, "phone"));
  await until(() => line.streams.length === 4);
  assert.equal(await open(`connect/${laptop}`, "phone").closed, 4429);
  for (const ws of four) ws.close();
  await Promise.all(four.map((ws) => ws.closed));

  const { mobile, stream } = await pair();
  state.monthlyBytes = 1000;
  stream.send(Buffer.alloc(2000));
  await until(() => mobile.frames.length === 1);
  await terminal.heartbeat();
  assert.equal(await mobile.closed, 4429);
  assert.equal(await open(`connect/${laptop}`, "phone").closed, 4429);

  state.monthlyBytes = 1e9;
  const big = open(`connect/${laptop}`, "phone");
  await big.status;
  big.send(Buffer.alloc(200_000));
  assert.equal(await big.closed, 1009);
});

test("losing access cuts open terminals at once", async (t) => {
  const { pair, terminal, tokens, state } = await start(t);
  const one = await pair();
  terminal.deviceDisabled(phone);
  assert.equal(await one.mobile.closed, 4401);
  assert.equal(await one.stream.closed, 1000);

  const two = await pair();
  terminal.credentialRevoked(tokens.get("computer").credential.id);
  assert.equal(await two.line.closed, 4401);
  assert.equal(await two.stream.closed, 4401);
  assert.equal(await two.mobile.closed, 1000);

  const three = await pair();
  await terminal.revalidate();
  assert.equal(three.mobile.readyState, WebSocket.OPEN);
  const saved = tokens.get("phone");
  tokens.delete("phone");
  await terminal.revalidate();
  assert.equal(await three.mobile.closed, 4401);
  tokens.set("phone", saved);

  const four = await pair();
  state.enabled = false;
  await terminal.revalidate();
  assert.equal(await four.mobile.closed, 4401);
  assert.equal(await four.line.closed, 4401);
});

test("a terminal token renews itself and opens nothing else", async (t) => {
  const { http, server } = await start(t);
  assert.equal(
    (await http("POST", "/devices/me/token/refresh", "computer")).statusCode,
    201,
  );
  for (const [method, url] of [
    ["GET", "/devices/me"],
    ["GET", "/devices/me/channels"],
    ["GET", "/devices/me/changes"],
    ["PATCH", "/devices/me", { name: "x" }],
    ["POST", "/devices/me/sign-out"],
    ["GET", `/channels/${laptop}/messages`],
    ["POST", `/channels/${laptop}/messages`, { text: "x" }],
  ]) {
    const { statusCode } = await http(
      method,
      url,
      "computer",
      method === "PATCH" ? { name: "x" } : undefined,
    );
    assert.ok(
      [400, 403].includes(statusCode),
      `${method} ${url} ${statusCode}`,
    );
  }
  const { port } = server.server.address();
  const live = new WebSocket(`ws://127.0.0.1:${port}/api/v1/live`, {
    headers: { Authorization: "Bearer computer" },
  });
  live.on("error", () => {});
  const [, res] = await once(live, "unexpected-response");
  assert.equal(res.statusCode, 403);
  live.terminate();
});
