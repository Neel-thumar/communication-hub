import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { Buffer } from "node:buffer";
import { URLSearchParams } from "node:url";
import { test } from "node:test";
import { CallService, NotFoundError } from "@hub/application";
import { createFcmSender } from "../dist/fcm.js";
import { buildServer } from "../dist/server.js";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const config = { projectId: "proj", clientEmail: "svc@proj", privateKey };
const note = { token: "phone", ttlSeconds: 45, data: { type: "test" } };

function google(replies) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    if (url.includes("oauth2")) {
      return globalThis.Response.json({ access_token: "at", expires_in: 3600 });
    }
    const [status, code, headers] = replies.shift();
    return globalThis.Response.json(
      code ? { error: { details: [{ errorCode: code }] } } : { name: "x" },
      { status, ...(headers && { headers }) },
    );
  };
  const sleeps = [];
  const sender = createFcmSender(config, {
    fetch,
    sleep: async (ms) => sleeps.push(ms),
  });
  const count = (part) => calls.filter((c) => c.url.includes(part)).length;
  return { sender, calls, sleeps, count };
}

test("signs in with a valid JWT once and sends a high-priority data message", async () => {
  const g = google([[200], [200]]);
  assert.equal(await g.sender.send(note), "sent");
  assert.equal(await g.sender.send(note), "sent");
  assert.equal(g.count("oauth2"), 1);
  const jwt = new URLSearchParams(g.calls[0].init.body).get("assertion");
  const [head, claims, signature] = jwt.split(".");
  assert.ok(
    createVerify("RSA-SHA256")
      .update(`${head}.${claims}`)
      .verify(publicKey, signature, "base64url"),
  );
  assert.equal(
    JSON.parse(Buffer.from(claims, "base64url")).scope,
    "https://www.googleapis.com/auth/firebase.messaging",
  );
  assert.match(g.calls[1].url, /projects\/proj\/messages:send$/);
  assert.deepEqual(JSON.parse(g.calls[1].init.body), {
    message: {
      token: "phone",
      data: { type: "test" },
      android: { priority: "HIGH", ttl: "45s" },
    },
  });
});

test("dead tokens are gone, server errors retry once, refusals do not", async () => {
  assert.equal(await google([[404, "UNREGISTERED"]]).sender.send(note), "gone");
  const garbage = createFcmSender(config, {
    fetch: async (url) =>
      url.includes("oauth2")
        ? globalThis.Response.json({ access_token: "at", expires_in: 3600 })
        : globalThis.Response.json(
            {
              error: {
                details: [
                  { errorCode: "INVALID_ARGUMENT" },
                  { fieldViolations: [{ field: "message.token" }] },
                ],
              },
            },
            { status: 400 },
          ),
  });
  assert.equal(await garbage.send(note), "gone");
  const busy = google([[503, "UNAVAILABLE", { "retry-after": "2" }], [200]]);
  assert.equal(await busy.sender.send(note), "sent");
  assert.deepEqual(busy.sleeps, [2000]);
  const bad = google([[400, "INVALID_ARGUMENT"]]);
  assert.equal(await bad.sender.send(note), "failed");
  assert.equal(bad.count("fcm"), 1);
  const stale = google([[401], [200]]);
  assert.equal(await stale.sender.send(note), "sent");
  assert.equal(stale.count("oauth2"), 2);
});

const chat = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function api(t, { scopes, push = {}, live, people = 2, peers = [] } = {}) {
  const log = [];
  const server = buildServer({
    checkReadiness: async () => {},
    credentials: {
      authenticate: async (token) =>
        token === "hubt_a"
          ? {
              device: { id: "dev-a", name: "A", ownerId: "acc-a" },
              credential: {
                id: "cred-a",
                scopes: scopes ?? [
                  "device:read",
                  "device:write",
                  "channel:read",
                  "channel:publish",
                ],
                allowedChannelIds: [chat],
              },
            }
          : null,
    },
    devices: {},
    channels: {},
    accounts: {},
    messages: {
      authorizeChannel: async (_a, id) => {
        if (id !== chat) throw new NotFoundError("Channel not found.");
        return { id };
      },
    },
    members: { listForChannel: async () => Array(people).fill({}) },
    peers: { list: async () => peers },
    calls: new CallService(() => {}),
    cookieSecure: false,
    ...(live && { live }),
    ...(push && {
      push: {
        isEnabled: async () => true,
        register: async (_a, token) => log.push(["register", token]),
        unregister: async () => log.push(["unregister"]),
        status: async () => ({
          enabled: true,
          registered: true,
          mutes: [{ channelId: chat, until: null }],
        }),
        mute: async (_a, id, until) => log.push(["mute", id, until]),
        unmute: async (_a, id) => log.push(["unmute", id]),
        test: async () => "sent",
        callTarget: async () => null,
        ...push,
      },
    }),
  });
  t.after(() => server.close());
  const call = (method, url, payload) =>
    server.inject({
      method,
      url: `/api/v1${url}`,
      headers: { authorization: "Bearer hubt_a" },
      ...(payload !== undefined && { payload }),
    });
  return { call, log };
}

test("push routes register, report, mute and test", async (t) => {
  const { call, log } = api(t);
  const token = "x".repeat(150);
  assert.equal(
    (await call("PUT", "/devices/me/push", { token })).statusCode,
    204,
  );
  assert.equal(
    (await call("PUT", "/devices/me/push", { token: "x" })).statusCode,
    400,
  );
  assert.deepEqual((await call("GET", "/devices/me/push")).json(), {
    enabled: true,
    registered: true,
    mutes: [{ channelId: chat, until: null }],
  });
  const mute = `/devices/me/channels/${chat}/mute`;
  const until = "2099-01-01T00:00:00.000Z";
  assert.equal((await call("PUT", mute)).statusCode, 204);
  assert.equal((await call("PUT", mute, { until })).statusCode, 204);
  assert.equal((await call("PUT", mute, { until: "soon" })).statusCode, 400);
  assert.equal(
    (await call("PUT", `/devices/me/channels/${credless}/mute`)).statusCode,
    404,
  );
  assert.equal((await call("DELETE", mute)).statusCode, 204);
  assert.deepEqual((await call("POST", "/devices/me/push/test")).json(), {
    result: "sent",
  });
  assert.equal((await call("DELETE", "/devices/me/push")).statusCode, 204);
  assert.deepEqual(log, [
    ["register", token],
    ["mute", chat, null],
    ["mute", chat, new Date(until)],
    ["unmute", chat],
    ["unregister"],
  ]);
});
const credless = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

test("registering needs device:write, and without a key there are no push routes", async (t) => {
  const readOnly = api(t, { scopes: ["device:read"] });
  const body = { token: "x".repeat(50) };
  assert.equal(
    (await readOnly.call("PUT", "/devices/me/push", body)).statusCode,
    403,
  );
  const off = api(t, { push: null });
  assert.equal(
    (await off.call("PUT", "/devices/me/push", body)).statusCode,
    404,
  );
  const features = (await off.call("GET", "/capabilities")).json().features;
  assert.equal(features.includes("push"), false);
});

test("a call rings a closed phone through push, else it is offline", async (t) => {
  const url = `/channels/${chat}/calls`;
  const offline = await api(t).call("POST", url, {});
  assert.equal(offline.statusCode, 409);
  const woken = await api(t, {
    push: { callTarget: async () => ({ deviceId: "dev-b", name: "B" }) },
  }).call("POST", url, {});
  assert.equal(woken.statusCode, 201);
  assert.equal(woken.json().peer.deviceId, "dev-b");
});

test("a person alone in a chat can call their own other device", async (t) => {
  const url = `/channels/${chat}/calls`;
  const peer = (n, relation) => ({
    deviceId: `cccccccc-cccc-4ccc-8ccc-cccccccccc0${n}`,
    name: `D${n}`,
    relation,
    channelIds: [chat],
    online: true,
  });
  const [pc, tablet, guest, friend] = [
    peer(1, "own"),
    peer(2, "own"),
    peer(3, "guest"),
    peer(4, "other"),
  ];
  const live = { takesCalls: () => true };
  const ring = (options, body = {}) =>
    api(t, { live, ...options }).call("POST", url, body);

  const alone = { people: 1, peers: [guest, pc, tablet] };
  assert.equal((await ring(alone)).json().peer.deviceId, pc.deviceId);
  const picked = await ring(alone, { deviceId: tablet.deviceId });
  assert.equal(picked.statusCode, 201);
  assert.equal(picked.json().peer.deviceId, tablet.deviceId);
  const no = await ring(alone, { deviceId: guest.deviceId });
  assert.equal(no.statusCode, 404);
  assert.equal((await ring(alone, { deviceId: "x" })).statusCode, 400);
  // Only a guest here, or three people: still no calls.
  assert.equal((await ring({ people: 1, peers: [guest] })).statusCode, 409);
  assert.equal((await ring({ people: 3, peers: [pc] })).statusCode, 409);

  // With two people the other person is meant, unless a device is named.
  const two = { people: 2, peers: [pc, friend] };
  assert.equal((await ring(two)).json().peer.deviceId, friend.deviceId);
  const mine = await ring(two, { deviceId: pc.deviceId });
  assert.equal(mine.json().peer.deviceId, pc.deviceId);

  // A closed phone is asked for by push with the same rules.
  const asked = [];
  const push = {
    callTarget: async (...args) => {
      asked.push(args);
      return { deviceId: pc.deviceId, name: "D1" };
    },
  };
  const woken = await ring({ ...alone, live: undefined, push });
  assert.equal(woken.statusCode, 201);
  assert.deepEqual(asked, [[chat, "dev-a", { own: true }]]);
});
