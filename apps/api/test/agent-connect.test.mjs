import assert from "node:assert/strict";
import { setTimeout } from "node:timers";
import { test } from "node:test";
import {
  AgentConnectService,
  RoomSignal,
  TokenBucketLimiter,
} from "@hub/application";
import { buildServer } from "../dist/server.js";
import {
  defaultConfig,
  fakeSecrets,
  memoryAgentRooms,
} from "../../../packages/application/test/agent-rooms-memory.mjs";

function setup(t, { config = {}, limits } = {}) {
  const service = new AgentConnectService(
    memoryAgentRooms(),
    fakeSecrets,
    async () => ({ ...defaultConfig, maxActiveRooms: 100, ...config }),
    new RoomSignal(),
  );
  const audited = [];
  const api = buildServer({
    checkReadiness: async () => {},
    credentials: { authenticate: async () => null },
    accounts: { authenticate: async () => null },
    agentConnect: service,
    audit: { record: async (e) => void audited.push(e), list: async () => [] },
    cookieSecure: false,
    ...(limits && { limits }),
  });
  t.after(() => api.close());
  return { api, audited };
}

async function makeRoom(api, purpose) {
  const res = await api.inject({
    method: "POST",
    url: "/api/v1/agent-connect/rooms",
    payload: purpose ? { purpose } : {},
  });
  assert.equal(res.statusCode, 201);
  return res.json();
}

async function claim(api, link, payload) {
  return api.inject({
    method: "POST",
    url: `/api/v1/agent-connect/links/${link}/claim`,
    ...(payload !== undefined && { payload }),
  });
}

test("config is public and reflects the settings", async (t) => {
  const { api } = setup(t, { config: { claimMinutes: 12 } });
  const res = await api.inject("/api/v1/agent-connect/config");
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().claimMinutes, 12);
  assert.equal(res.json().enabled, true);
});

test("a full conversation: create, read link, claim, send, read, watch, close", async (t) => {
  const { api, audited } = setup(t);
  const made = await makeRoom(api, "Help with the orders deploy");
  assert.equal(made.room.status, "waiting");
  assert.equal(made.room.slots.length, 2);

  // The link is markdown for agents and is not spent by reading it.
  for (let i = 0; i < 2; i += 1) {
    const link = await api.inject(`/agent-connect/c/${made.links.a}`);
    assert.equal(link.statusCode, 200);
    assert.match(link.headers["content-type"], /^text\/markdown/);
    assert.equal(link.headers["cache-control"], "no-store");
    assert.match(link.body, /you are Agent A/);
    assert.match(link.body, /Help with the orders deploy/);
    assert.ok(link.body.includes(`/links/${made.links.a}/claim`));
  }
  const asJson = await api.inject({
    url: `/agent-connect/c/${made.links.b}`,
    headers: { accept: "application/json" },
  });
  assert.equal(asJson.json().you, "b");

  const a = await claim(api, made.links.a, { name: "prod" });
  assert.equal(a.statusCode, 200);
  assert.equal(a.json().you, "a");
  assert.ok(a.json().instructions.includes(a.json().token));
  // A second claim of the same link fails like an unknown link.
  assert.equal((await claim(api, made.links.a)).statusCode, 404);
  assert.equal(
    (await api.inject(`/agent-connect/c/${made.links.a}`)).statusCode,
    404,
  );
  // No body at all is fine.
  const b = await claim(api, made.links.b);
  assert.equal(b.statusCode, 200);
  const ta = { authorization: `Bearer ${a.json().token}` };
  const tb = { authorization: `Bearer ${b.json().token}` };

  const plain = await api.inject({
    method: "POST",
    url: "/api/v1/agent-connect/messages",
    headers: { ...ta, "content-type": "text/plain; charset=utf-8" },
    payload: "line one\nline two",
  });
  assert.equal(plain.statusCode, 201);
  assert.equal(plain.json().from, "a");
  const json = await api.inject({
    method: "POST",
    url: "/api/v1/agent-connect/messages",
    headers: tb,
    payload: { text: "hello back" },
  });
  assert.equal(json.statusCode, 201);

  const read = await api.inject({
    url: "/api/v1/agent-connect/messages?wait=0",
    headers: tb,
  });
  assert.deepEqual(
    read.json().messages.map((m) => [m.from, m.text]),
    [
      ["a", "line one\nline two"],
      ["b", "hello back"],
    ],
  );
  assert.equal(read.json().room.status, "open");
  const newer = await api.inject({
    url: `/api/v1/agent-connect/messages?after=${read.json().nextCursor}`,
    headers: ta,
  });
  assert.deepEqual(newer.json().messages, []);

  const status = await api.inject({
    url: "/api/v1/agent-connect/room",
    headers: ta,
  });
  assert.equal(status.json().peer, "b");
  assert.equal(status.json().room.slots[0].name, "prod");

  const w = { authorization: `Bearer ${made.watch}` };
  const watched = await api.inject({
    url: "/api/v1/agent-connect/watch/messages",
    headers: w,
  });
  assert.equal(watched.json().messages.length, 2);
  // An agent token is not a watch secret, and the reverse.
  assert.equal(
    (
      await api.inject({
        url: "/api/v1/agent-connect/watch/messages",
        headers: ta,
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (await api.inject({ url: "/api/v1/agent-connect/messages", headers: w }))
      .statusCode,
    401,
  );

  const closed = await api.inject({
    method: "POST",
    url: "/api/v1/agent-connect/watch/close",
    headers: w,
  });
  assert.deepEqual(closed.json(), { closed: true });
  const late = await api.inject({
    method: "POST",
    url: "/api/v1/agent-connect/messages",
    headers: ta,
    payload: { text: "too late" },
  });
  assert.equal(late.statusCode, 403);

  assert.deepEqual(
    audited.map((e) => e.action),
    [
      "agent_room.created",
      "agent_room.claimed",
      "agent_room.claimed",
      "agent_room.closed",
    ],
  );
  // No secret ever reaches the audit trail.
  const trail = JSON.stringify(audited);
  for (const secret of [
    made.watch,
    made.links.a,
    made.links.b,
    a.json().token,
  ]) {
    assert.ok(!trail.includes(secret));
  }
});

test("bad input is refused", async (t) => {
  const { api } = setup(t);
  const made = await makeRoom(api);
  const token = (await claim(api, made.links.a)).json().token;
  const h = { authorization: `Bearer ${token}` };
  const send = (payload, extra = {}) =>
    api.inject({
      method: "POST",
      url: "/api/v1/agent-connect/messages",
      headers: { ...h, ...extra },
      payload,
    });
  assert.equal((await send({ text: "a", other: 1 })).statusCode, 400);
  assert.equal((await send([1, 2])).statusCode, 400);
  assert.equal((await send({ text: "" })).statusCode, 400);
  const big = await send("x".repeat(1001), { "content-type": "text/plain" });
  assert.equal(big.statusCode, 400);
  assert.match(big.json().error.message, /up to 1000 bytes/);
  assert.equal(
    (await claim(api, made.links.b, { name: "x", extra: true })).statusCode,
    400,
  );
  assert.equal(
    (
      await api.inject({
        url: "/api/v1/agent-connect/messages?wait=99",
        headers: h,
      })
    ).statusCode,
    400,
  );
  assert.equal((await api.inject("/agent-connect/c/lwl_nope")).statusCode, 404);
  assert.equal(
    (
      await api.inject({
        url: "/api/v1/agent-connect/messages",
        headers: { authorization: "Bearer lwa_nope" },
      })
    ).statusCode,
    401,
  );
});

test("a waiting read returns as soon as the other agent sends", async (t) => {
  const { api } = setup(t);
  const made = await makeRoom(api);
  const ta = (await claim(api, made.links.a)).json().token;
  const tb = (await claim(api, made.links.b)).json().token;
  const started = Date.now();
  const waiting = api.inject({
    url: "/api/v1/agent-connect/messages?wait=20",
    headers: { authorization: `Bearer ${tb}` },
  });
  setTimeout(() => {
    void api.inject({
      method: "POST",
      url: "/api/v1/agent-connect/messages",
      headers: { authorization: `Bearer ${ta}` },
      payload: { text: "ping" },
    });
  }, 50);
  const res = await waiting;
  assert.equal(res.json().messages[0].text, "ping");
  assert.ok(Date.now() - started < 5000);
});

test("switched off: no new rooms (403)", async (t) => {
  const { api } = setup(t, { config: { enabled: false } });
  const res = await api.inject({
    method: "POST",
    url: "/api/v1/agent-connect/rooms",
    payload: {},
  });
  assert.equal(res.statusCode, 403);
});

test("room creation is rate limited per address", async (t) => {
  const limits = {
    login: new TokenBucketLimiter({ capacity: 10, refillPerSecond: 1 }),
    authFailures: new TokenBucketLimiter({ capacity: 20, refillPerSecond: 1 }),
    publish: new TokenBucketLimiter({ capacity: 60, refillPerSecond: 20 }),
    agentRooms: new TokenBucketLimiter({
      capacity: 2,
      refillPerSecond: 1 / 600,
    }),
  };
  const { api } = setup(t, { limits });
  await makeRoom(api);
  await makeRoom(api);
  const res = await api.inject({
    method: "POST",
    url: "/api/v1/agent-connect/rooms",
    payload: {},
  });
  assert.equal(res.statusCode, 429);
  assert.ok(Number(res.headers["retry-after"]) > 0);
});
