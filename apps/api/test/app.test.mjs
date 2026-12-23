import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { setTimeout } from "node:timers";
import { test } from "node:test";
import { ChannelSignal } from "@hub/application";
import { buildServer } from "../dist/server.js";

// Routes for native apps: app sessions (bearer, no CSRF), changes with an
// optional wait, device sign-out, and capabilities.

const createdAt = new Date("2026-12-18T00:00:00Z");
const userId = "a1000000-0000-4000-8000-000000000001";
const deviceId = "11111111-1111-4111-8111-111111111111";
const channelId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const sessionId = "5e550000-0000-4000-8000-000000000001";
const csrf = "csrf-token-value";

const account = {
  id: userId,
  username: "alice",
  role: "user",
  status: "active",
  createdAt,
};
const session = (kind, id = sessionId) => ({
  id,
  accountId: userId,
  csrfToken: csrf,
  createdAt,
  expiresAt: new Date("2027-12-18T00:00:00Z"),
  lastSeenAt: createdAt,
  revokedAt: null,
  kind,
  label: kind === "app" ? "Pixel" : null,
  deviceId: null,
});
// hubs_browser is a cookie session; hubs_app an app session.
const principals = {
  hubs_browser: { account, session: session("browser") },
  hubs_app: { account, session: session("app") },
};
const device = {
  id: deviceId,
  ownerId: userId,
  name: "Phone",
  status: "active",
  createdAt,
};
const devicePrincipal = (scopes) => ({
  device,
  credential: {
    id: "cred-1",
    deviceId,
    scopes,
    allowedChannelIds: [channelId],
    createdAt,
    expiresAt: new Date("2027-01-01T00:00:00Z"),
    revokedAt: null,
    lastUsedAt: null,
  },
});
const tokens = {
  hubt_full: devicePrincipal([
    "device:read",
    "device:write",
    "channel:read",
    "channel:publish",
  ]),
  hubt_read: devicePrincipal(["channel:read"]),
  hubt_manage: devicePrincipal(["channel:read", "channel:manage"]),
};

function build(t, overrides = {}) {
  const calls = { audit: [], disabled: [], live: [], changes: [], reads: [] };
  const api = buildServer({
    checkReadiness: async () => {},
    cookieSecure: false,
    credentials: { authenticate: async (token) => tokens[token] ?? null },
    devices: {
      register: async () => device,
      list: async () => [device],
      disable: async (owner, id) => {
        calls.disabled.push([owner, id]);
        return { ...device, status: "disabled" };
      },
      get: async () => device,
      update: async () => device,
    },
    access: { list: async () => [], channelsFor: async () => [] },
    channels: { list: async () => [] },
    messages: {
      readAsMember: async (accountId, id) => {
        calls.reads.push(["member", accountId, id]);
        return { messages: [], nextCursor: null };
      },
      readAsDevice: async (auth, id) => {
        calls.reads.push(["device", auth.device.id, id]);
        return { messages: [], nextCursor: null };
      },
      changesAsDevice: async (auth, after, wait) => {
        calls.changes.push({ auth, after, wait });
        return {
          cursor: "7",
          channels: [{ channelId, cursor: "7", createdAt }],
          channelIds: [channelId],
        };
      },
    },
    accounts: {
      authenticate: async (token) => principals[token] ?? null,
      logout: async (id) => calls.audit.push({ logout: id }),
      login: async (username, password, context) => {
        calls.login = { username, password, context };
        if (password !== "right password") return null;
        const kind = context.app ? "app" : "browser";
        return { account, session: session(kind), token: "hubs_new" };
      },
      listAppSessions: async (id) => {
        calls.listed = id;
        return [
          session("app"),
          session("app", "5e550000-0000-4000-8000-000000000002"),
        ];
      },
      revokeAppSession: async (owner, id) => {
        calls.revoked = [owner, id];
        return id.toLowerCase() === sessionId;
      },
    },
    audit: { record: async (e) => calls.audit.push(e), list: async () => [] },
    live: {
      deviceDisabled: (id) => calls.live.push(id),
      credentialRevoked: () => {},
      channelDisabled: () => {},
    },
    ...overrides,
  });
  t.after(() => api.close());
  return { api, calls };
}

test("app-login returns a bearer token and sets no cookie", async (t) => {
  const { api, calls } = build(t);
  const res = await api.inject({
    method: "POST",
    url: "/api/v1/auth/app-login",
    payload: { username: "alice", password: "right password", label: "Pixel" },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["set-cookie"], undefined);
  assert.equal(res.headers["cache-control"], "no-store");
  const body = res.json();
  assert.equal(body.token, "hubs_new");
  assert.deepEqual(body.account, {
    id: userId,
    username: "alice",
    role: "user",
  });
  assert.equal(body.session.id, sessionId);
  assert.equal(body.session.current, true);
  assert.equal(body.session.label, "Pixel");
  assert.equal(body.idleTimeoutSeconds, 60 * 24 * 60 * 60);
  assert.deepEqual(calls.login.context.app, { label: "Pixel" });

  const bad = await api.inject({
    method: "POST",
    url: "/api/v1/auth/app-login",
    payload: { username: "alice", password: "wrong" },
  });
  assert.equal(bad.statusCode, 401);

  for (const payload of [
    { username: "alice" },
    { username: "alice", password: "x", extra: 1 },
    { username: "alice", password: "x", label: "" },
  ]) {
    const r = await api.inject({
      method: "POST",
      url: "/api/v1/auth/app-login",
      payload,
    });
    assert.equal(r.statusCode, 400, JSON.stringify(payload));
  }
});

test("an app session works as a bearer without CSRF; a cookie still needs CSRF", async (t) => {
  const { api } = build(t);
  const post = (headers) =>
    api.inject({
      method: "POST",
      url: "/api/v1/devices",
      headers,
      payload: { name: "Tablet" },
    });
  assert.equal(
    (await post({ authorization: "Bearer hubs_app" })).statusCode,
    201,
  );
  assert.equal(
    (await post({ cookie: "hub_session=hubs_browser" })).statusCode,
    403,
  );
  assert.equal(
    (await post({ cookie: "hub_session=hubs_browser", "x-csrf-token": csrf }))
      .statusCode,
    201,
  );
});

test("each session kind is accepted only its own way", async (t) => {
  const { api } = build(t);
  const me = (headers) =>
    api.inject({ method: "GET", url: "/api/v1/auth/me", headers });
  assert.equal(
    (await me({ authorization: "Bearer hubs_app" })).statusCode,
    200,
  );
  assert.equal(
    (await me({ cookie: "hub_session=hubs_browser" })).statusCode,
    200,
  );
  // A browser session moved into a header, or an app token put in a cookie.
  assert.equal(
    (await me({ authorization: "Bearer hubs_browser" })).statusCode,
    401,
  );
  assert.equal((await me({ cookie: "hub_session=hubs_app" })).statusCode, 401);
  // A bearer app token wins over a cookie: a bad one is not rescued.
  assert.equal(
    (
      await me({
        authorization: "Bearer hubs_unknown",
        cookie: "hub_session=hubs_browser",
      })
    ).statusCode,
    401,
  );
  // A device token is not an account.
  assert.equal(
    (await me({ authorization: "Bearer hubt_full" })).statusCode,
    401,
  );
});

test("reading messages with an app token takes the account path", async (t) => {
  const { api, calls } = build(t);
  const url = `/api/v1/channels/${channelId}/messages`;
  assert.equal(
    (
      await api.inject({
        method: "GET",
        url,
        headers: { authorization: "Bearer hubs_app" },
      })
    ).statusCode,
    200,
  );
  assert.equal(
    (
      await api.inject({
        method: "GET",
        url,
        headers: { authorization: "Bearer hubt_read" },
      })
    ).statusCode,
    200,
  );
  assert.deepEqual(calls.reads, [
    ["member", userId, channelId],
    ["device", deviceId, channelId],
  ]);
});

test("app sessions: list marks the current one; revoke is CSRF-free for apps and audited", async (t) => {
  const { api, calls } = build(t);
  const list = await api.inject({
    method: "GET",
    url: "/api/v1/auth/app-sessions",
    headers: { authorization: "Bearer hubs_app" },
  });
  assert.equal(list.statusCode, 200);
  assert.equal(calls.listed, userId);
  assert.deepEqual(
    list.json().sessions.map((s) => s.current),
    [true, false],
  );
  assert.equal(JSON.stringify(list.json()).includes("csrf"), false);

  const url = `/api/v1/auth/app-sessions/${sessionId.toUpperCase()}`;
  assert.equal(
    (
      await api.inject({
        method: "DELETE",
        url,
        headers: { cookie: "hub_session=hubs_browser" },
      })
    ).statusCode,
    403,
    "cookie needs CSRF",
  );
  const done = await api.inject({
    method: "DELETE",
    url,
    headers: { authorization: "Bearer hubs_app" },
  });
  assert.equal(done.statusCode, 204);
  assert.deepEqual(calls.revoked, [userId, sessionId.toUpperCase()]);
  const event = calls.audit.find(
    (e) => e.action === "account.app_session_revoked",
  );
  assert.equal(event.targetId, sessionId);
  assert.equal(event.actorId, userId);

  const missing = await api.inject({
    method: "DELETE",
    url: "/api/v1/auth/app-sessions/5e550000-0000-4000-8000-000000000009",
    headers: { authorization: "Bearer hubs_app" },
  });
  assert.equal(missing.statusCode, 404);
  const anon = await api.inject({
    method: "GET",
    url: "/api/v1/auth/app-sessions",
  });
  assert.equal(anon.statusCode, 401);
});

test("logout with an app token ends that session", async (t) => {
  const { api, calls } = build(t);
  const res = await api.inject({
    method: "POST",
    url: "/api/v1/auth/logout",
    headers: { authorization: "Bearer hubs_app" },
  });
  assert.equal(res.statusCode, 204);
  assert.ok(calls.audit.some((e) => e.logout === sessionId));
});

test("changes: device token with channel:read, validated query, wait only with a signal", async (t) => {
  const { api, calls } = build(t);
  const get = (url, token = "hubt_read") =>
    api.inject({
      method: "GET",
      url,
      headers: { authorization: `Bearer ${token}` },
    });

  const ok = await get("/api/v1/devices/me/changes?after=5&wait=30");
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.headers["cache-control"], "no-store");
  assert.deepEqual(ok.json(), {
    cursor: "7",
    channels: [
      { channelId, latestCursor: "7", latestAt: createdAt.toISOString() },
    ],
    channelIds: [channelId],
  });
  assert.equal(calls.changes[0].after, "5");
  assert.equal(
    calls.changes[0].wait,
    undefined,
    "no signal configured: never waits",
  );

  for (const url of [
    "/api/v1/devices/me/changes?after=x",
    "/api/v1/devices/me/changes?wait=100",
    "/api/v1/devices/me/changes?other=1",
  ]) {
    assert.equal((await get(url)).statusCode, 400, url);
  }
  assert.equal(
    (await get("/api/v1/devices/me/changes", "nope")).statusCode,
    401,
  );
  assert.equal(
    (await get("/api/v1/devices/me/changes", "hubs_app")).statusCode,
    401,
    "an account token is not a device",
  );
});

test("changes: waits are capped at 25 s and two per credential", async (t) => {
  const signal = new ChannelSignal();
  const release = [];
  const seen = [];
  const { api } = build(t, {
    changeSignal: signal,
    messages: {
      changesAsDevice: async (_auth, _after, wait) => {
        seen.push(wait?.waitMs ?? 0);
        if (wait) await new Promise((r) => release.push(r));
        return { cursor: null, channels: [], channelIds: [] };
      },
    },
  });
  const get = (wait) =>
    api.inject({
      method: "GET",
      url: `/api/v1/devices/me/changes?wait=${wait}`,
      headers: { authorization: "Bearer hubt_read" },
    });
  const first = get(99 % 100);
  const second = get(10);
  await new Promise((r) => setTimeout(r, 30));
  const third = await get(10); // over the per-credential cap: answers at once
  assert.equal(third.statusCode, 200);
  assert.deepEqual(seen, [25_000, 10_000, 0]);
  release.forEach((r) => r());
  assert.equal((await first).statusCode, 200);
  assert.equal((await second).statusCode, 200);
  // Slots are freed again.
  release.length = 0;
  const again = get(3);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(seen.at(-1), 3_000);
  release.forEach((r) => r());
  await again;
});

test("sign-out disables the calling device, cuts live sockets and is audited", async (t) => {
  const { api, calls } = build(t);
  const denied = await api.inject({
    method: "POST",
    url: "/api/v1/devices/me/sign-out",
    headers: { authorization: "Bearer hubt_read" },
  });
  assert.equal(denied.statusCode, 403, "needs device:write");
  assert.deepEqual(calls.disabled, []);

  const res = await api.inject({
    method: "POST",
    url: "/api/v1/devices/me/sign-out",
    headers: { authorization: "Bearer hubt_full" },
  });
  assert.equal(res.statusCode, 204);
  assert.deepEqual(calls.disabled, [[userId, deviceId]]);
  assert.deepEqual(calls.live, [deviceId]);
  const event = calls.audit.find((e) => e.action === "device.signed_out");
  assert.equal(event.actorType, "device");
  assert.equal(event.targetId, deviceId);
  assert.equal(JSON.stringify(event).includes("hubt_"), false);
});

test("capabilities are public and describe limits and features", async (t) => {
  const { api } = build(t, {
    changeSignal: new ChannelSignal(),
    liveEnabled: false,
  });
  const res = await api.inject({ method: "GET", url: "/api/v1/capabilities" });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.apiVersion, 1);
  assert.equal(body.liveWebSocket, false);
  for (const f of [
    "app-sessions",
    "changes",
    "changes-wait",
    "device-sign-out",
  ]) {
    assert.ok(body.features.includes(f), f);
  }
  assert.equal(body.limits.retentionMax, 1000);
  assert.equal(body.limits.changesMaxWaitSeconds, 25);
  assert.equal(body.limits.minPollIntervalSeconds, 5);
  assert.equal(body.limits.browserSessionHours, 8);
  assert.equal(body.limits.appSessionDays, 365);

  const { api: plain } = build(t);
  const without = (
    await plain.inject({ method: "GET", url: "/api/v1/capabilities" })
  ).json();
  assert.equal(without.features.includes("changes-wait"), false);
  assert.equal(without.limits.changesMaxWaitSeconds, 0);
});

// ---------------------------------------------------------------------------
// Read events, presence, profile photos and shared files.

test("changes passes readsAfter and peersVersion through and reports reads; a waiting device is online", async (t) => {
  const { PresenceTracker } = await import("@hub/application");
  const presence = new PresenceTracker();
  const seen = [];
  const { api } = build(t, {
    presence,
    peers: {
      list: async () => [],
      version: async () => "v9",
      invalidate: () => {},
    },
    changeSignal: new ChannelSignal(),
    messages: {
      changesAsDevice: async (auth, after, wait, extras) => {
        seen.push({ online: presence.isOnline(auth.device.id), wait, extras });
        return {
          cursor: "7",
          channels: [],
          channelIds: [channelId],
          reads: {
            events: [
              { channelId, deviceId: "peer", cursor: "6", readAt: createdAt },
            ],
            cursor: "41",
            more: false,
          },
          peersVersion: await extras.peers.version(auth),
        };
      },
    },
  });
  const res = await api.inject({
    url: "/api/v1/devices/me/changes?wait=1&readsAfter=40&peersVersion=v8",
    headers: { authorization: "Bearer hubt_read" },
  });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json().reads, {
    events: [
      {
        channelId,
        deviceId: "peer",
        latestReadCursor: "6",
        readAt: createdAt.toISOString(),
      },
    ],
    cursor: "41",
    more: false,
  });
  assert.equal(res.json().peersVersion, "v9");
  assert.equal(seen[0].online, true);
  assert.equal(seen[0].extras.readsAfter, "40");
  assert.equal(seen[0].extras.peersVersion, "v8");

  const empty = await api.inject({
    url: "/api/v1/devices/me/changes?readsAfter=",
    headers: { authorization: "Bearer hubt_read" },
  });
  assert.equal(empty.statusCode, 200);
  assert.equal(seen[1].extras.readsAfter, "");
  const bad = await api.inject({
    url: "/api/v1/devices/me/changes?peersVersion=NOPE!",
    headers: { authorization: "Bearer hubt_read" },
  });
  assert.equal(bad.statusCode, 400);
});

test("peers, profile photos and capabilities", async (t) => {
  const { AvatarService } = await import("@hub/application");
  const objects = new Map();
  const store = {
    put: async (key, bytes, type) =>
      void objects.set(key, { bytes, contentType: type }),
    get: async (key) => objects.get(key) ?? null,
    delete: async (key) => void objects.delete(key),
  };
  let record = null;
  const avatars = new AvatarService(
    {
      find: async () => record,
      set: async (_id, next) => {
        const old = record;
        record = next;
        return old;
      },
      reaches: async () => true,
    },
    store,
    () => "k",
  );
  const { api } = build(t, {
    avatars,
    peers: {
      list: async () => [
        {
          deviceId: "22222222-2222-4222-8222-222222222222",
          name: "Bob",
          channelIds: [channelId],
          online: true,
          lastSeenAt: createdAt,
          avatarVersion: null,
        },
      ],
      version: async () => "v1",
      invalidate: () => {},
    },
  });
  const auth = { authorization: "Bearer hubt_full" };

  const peers = await api.inject({
    url: "/api/v1/devices/me/peers",
    headers: auth,
  });
  assert.equal(peers.json().version, "v1");
  assert.equal(peers.json().peers[0].online, true);

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7]);
  const put = await api.inject({
    method: "PUT",
    url: "/api/v1/devices/me/avatar",
    headers: { ...auth, "content-type": "image/png" },
    payload: png,
  });
  assert.equal(put.statusCode, 200);
  assert.equal(put.json().type, "image/png");
  const version = put.json().avatarVersion;

  const svg = await api.inject({
    method: "PUT",
    url: "/api/v1/devices/me/avatar",
    headers: { ...auth, "content-type": "image/svg+xml" },
    payload: "<svg/>",
  });
  assert.equal(svg.statusCode, 400);
  const readOnly = await api.inject({
    method: "PUT",
    url: "/api/v1/devices/me/avatar",
    headers: { authorization: "Bearer hubt_read", "content-type": "image/png" },
    payload: png,
  });
  assert.equal(readOnly.statusCode, 403);

  const got = await api.inject({
    url: `/api/v1/devices/${deviceId}/avatar?v=${version}`,
    headers: auth,
  });
  assert.equal(got.statusCode, 200);
  assert.equal(got.headers["content-type"], "image/png");
  assert.match(got.headers["cache-control"], /immutable/);
  assert.deepEqual(Buffer.from(got.rawPayload), png);
  const again = await api.inject({
    url: `/api/v1/devices/${deviceId}/avatar`,
    headers: { ...auth, "if-none-match": got.headers.etag },
  });
  assert.equal(again.statusCode, 304);

  const del = await api.inject({
    method: "DELETE",
    url: "/api/v1/devices/me/avatar",
    headers: auth,
  });
  assert.equal(del.statusCode, 204);
  assert.equal(
    (
      await api.inject({
        url: `/api/v1/devices/${deviceId}/avatar`,
        headers: auth,
      })
    ).statusCode,
    404,
  );

  const caps = (await api.inject("/api/v1/capabilities")).json();
  assert.ok(caps.features.includes("presence"));
  assert.ok(caps.features.includes("avatars"));
  assert.ok(caps.features.includes("read-events"));
  assert.ok(!caps.features.includes("blobs"));
  assert.equal(caps.limits.avatarMaxBytes, 512 * 1024);
  assert.equal(caps.limits.presenceOnlineSeconds, 45);
});

test("file routes map the service and its errors", async (t) => {
  const { GoneError, ConflictError } = await import("@hub/application");
  const blob = {
    id: "0b000000-0000-4000-8000-000000000001",
    size: 10,
    status: "ready",
    expiresAt: createdAt,
    uploadExpiresAt: createdAt,
  };
  const calls = [];
  const { api } = build(t, {
    blobs: {
      settings: async () => ({
        enabled: true,
        maxBytes: 5000,
        ttlDays: 14,
        accountQuotaBytes: 1,
      }),
      create: async (_auth, channel, size) => {
        calls.push(["create", channel, size]);
        return {
          blob,
          recipients: 2,
          upload: {
            url: "https://r2/put",
            method: "PUT",
            headers: { "Content-Length": "10" },
          },
        };
      },
      complete: async () => {
        throw new ConflictError("Nothing has been uploaded yet.");
      },
      download: async () => {
        throw new GoneError("gone");
      },
      ack: async () => ({ deleted: true }),
    },
  });
  const auth = { authorization: "Bearer hubt_full" };
  const made = await api.inject({
    method: "POST",
    url: `/api/v1/channels/${channelId}/blobs`,
    headers: auth,
    payload: { size: 10 },
  });
  assert.equal(made.statusCode, 201);
  assert.equal(made.json().upload.url, "https://r2/put");
  assert.equal(made.json().recipients, 2);
  assert.deepEqual(calls[0], ["create", channelId, 10]);
  assert.equal(
    (
      await api.inject({
        method: "POST",
        url: `/api/v1/channels/${channelId}/blobs`,
        headers: auth,
        payload: { size: "10" },
      })
    ).statusCode,
    400,
  );
  const complete = await api.inject({
    method: "POST",
    url: `/api/v1/blobs/${blob.id}/complete`,
    headers: auth,
  });
  assert.equal(complete.statusCode, 409);
  assert.equal(complete.json().error.code, "conflict");
  const download = await api.inject({
    url: `/api/v1/blobs/${blob.id}`,
    headers: auth,
  });
  assert.equal(download.statusCode, 410);
  assert.equal(download.json().error.code, "gone");
  const ack = await api.inject({
    method: "POST",
    url: `/api/v1/blobs/${blob.id}/ack`,
    headers: auth,
  });
  assert.deepEqual(ack.json(), { deleted: true });

  const caps = (await api.inject("/api/v1/capabilities")).json();
  assert.ok(caps.features.includes("blobs"));
  assert.equal(caps.limits.blobMaxBytes, 5000);
});

// B1/B3/B6: chat management and key id with a device token, token refresh.
const otherChannel = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const target = "a2000000-0000-4000-8000-000000000002";

function buildManage(t) {
  const calls = { members: [], channels: [], audit: [], refresh: [] };
  const authorizeChannel = async (auth, id) => {
    if (id !== channelId)
      throw Object.assign(new Error("x"), { name: "NotFoundError" });
    return { id };
  };
  const channel = {
    id: channelId,
    ownerId: userId,
    type: "json",
    name: "Ctl",
    status: "active",
    retentionCount: 10,
    maxPayloadBytes: 100,
    encrypted: true,
    keyId: "0a1b2c3d",
    createdAt,
  };
  const { api } = build(t, {
    credentials: {
      authenticate: async (token) => tokens[token] ?? null,
      refresh: async (owner, id) => {
        calls.refresh.push([owner, id]);
        return {
          credential: { ...tokens.hubt_full.credential, id: "cred-2" },
          token: "hubt_new",
        };
      },
    },
    messages: { authorizeChannel },
    members: {
      remove: async (...a) => calls.members.push(["remove", ...a]),
      leave: async (...a) => calls.members.push(["leave", ...a]),
      setRole: async (...a) => {
        calls.members.push(["role", ...a]);
        return {
          accountId: target,
          username: "bob",
          role: a[3],
          joinedAt: createdAt,
        };
      },
    },
    channels: {
      list: async () => [],
      disable: async (...a) => {
        calls.channels.push(["disable", ...a]);
        return { ...channel, status: "disabled" };
      },
      setKeyId: async (...a) => {
        calls.channels.push(["keyId", ...a]);
        return channel;
      },
    },
    audit: { record: async (e) => calls.audit.push(e), list: async () => [] },
  });
  return { api, calls };
}

test("a channel:manage token manages chats as its owner and is audited as the device", async (t) => {
  const { api, calls } = buildManage(t);
  const h = { authorization: "Bearer hubt_manage" };
  const base = `/api/v1/channels/${channelId}`;
  assert.equal(
    (await api.inject({ method: "POST", url: `${base}/leave`, headers: h }))
      .statusCode,
    204,
  );
  assert.equal(
    (
      await api.inject({
        method: "DELETE",
        url: `${base}/members/${target}`,
        headers: h,
      })
    ).statusCode,
    204,
  );
  const role = await api.inject({
    method: "PATCH",
    url: `${base}/members/${target}`,
    headers: h,
    payload: { role: "readonly" },
  });
  assert.equal(role.statusCode, 200);
  assert.equal(
    (await api.inject({ method: "POST", url: `${base}/disable`, headers: h }))
      .statusCode,
    200,
  );
  const key = await api.inject({
    method: "PUT",
    url: `${base}/key-id`,
    headers: h,
    payload: { keyId: "0a1b2c3d" },
  });
  assert.equal(key.statusCode, 200);
  assert.equal(key.json().keyId, "0a1b2c3d");
  // The device's owner account acts, never an id from the request.
  assert.deepEqual(
    calls.members.map((c) => [c[0], c[1]]),
    [
      ["leave", userId],
      ["remove", userId],
      ["role", userId],
    ],
  );
  assert.deepEqual(
    calls.channels.map((c) => [c[0], c[1]]),
    [
      ["disable", userId],
      ["keyId", userId],
    ],
  );
  assert.equal(calls.audit.length, 5);
  for (const e of calls.audit) {
    assert.equal(e.actorType, "device");
    assert.equal(e.actorId, deviceId);
    assert.equal(e.actorLabel, "Phone");
  }
});

test("managing needs the channel:manage scope and a channel the token reaches", async (t) => {
  const { api, calls } = buildManage(t);
  for (const token of ["hubt_full", "hubt_read"]) {
    const r = await api.inject({
      method: "POST",
      url: `/api/v1/channels/${channelId}/leave`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(r.statusCode, 403);
  }
  const none = await api.inject({
    method: "POST",
    url: `/api/v1/channels/${channelId}/leave`,
  });
  assert.equal(none.statusCode, 401);
  const elsewhere = await api.inject({
    method: "POST",
    url: `/api/v1/channels/${otherChannel}/disable`,
    headers: { authorization: "Bearer hubt_manage" },
  });
  assert.ok(elsewhere.statusCode >= 400);
  assert.equal(calls.members.length + calls.channels.length, 0);
});

test("key-id rejects anything but 8 hex characters", async (t) => {
  const { api } = buildManage(t);
  const bad = await api.inject({
    method: "PUT",
    url: `/api/v1/channels/${channelId}/key-id`,
    headers: { authorization: "Bearer hubt_manage" },
    payload: { keyId: 5 },
  });
  assert.equal(bad.statusCode, 400);
});

test("a device refreshes its token and the reply is audited without secrets", async (t) => {
  const { api, calls } = buildManage(t);
  const denied = await api.inject({
    method: "POST",
    url: "/api/v1/devices/me/token/refresh",
    headers: { authorization: "Bearer hubt_read" },
  });
  assert.equal(denied.statusCode, 403);
  const ok = await api.inject({
    method: "POST",
    url: "/api/v1/devices/me/token/refresh",
    headers: { authorization: "Bearer hubt_full" },
  });
  assert.equal(ok.statusCode, 201);
  assert.equal(ok.json().token, "hubt_new");
  assert.deepEqual(calls.refresh, [[userId, "cred-1"]]);
  assert.equal(calls.audit.at(-1).action, "credential.refreshed");
  assert.ok(!JSON.stringify(calls.audit).includes("hubt_new"));
});

test("capabilities advertise channel-manage, key-id and token-refresh", async (t) => {
  const { api } = build(t);
  const caps = (await api.inject({ url: "/api/v1/capabilities" })).json();
  for (const f of ["channel-manage", "key-id", "token-refresh"])
    assert.ok(caps.features.includes(f), f);
});

test("an app session names its device; other devices and browsers can't", async (t) => {
  const linked = [];
  const { api, calls } = build(t, {
    accounts: {
      authenticate: async (token) => principals[token] ?? null,
      linkAppSessionDevice: async (auth, id) => {
        linked.push([auth.session.id, id]);
        return id === deviceId;
      },
    },
  });
  const put = (id, headers = { authorization: "Bearer hubs_app" }) =>
    api.inject({
      method: "PUT",
      url: "/api/v1/auth/app-sessions/current/device",
      headers,
      payload: { deviceId: id },
    });
  assert.equal((await put(deviceId)).statusCode, 204);
  assert.deepEqual(linked, [[sessionId, deviceId]]);
  assert.equal(calls.audit.at(-1).action, "account.app_session_linked");
  assert.equal((await put(channelId)).statusCode, 404);
  assert.equal((await put(deviceId, {})).statusCode, 401);
});

test("member invites follow the admin's setting", async (t) => {
  const values = { "signup.enabled": true, "signup.user_invites": 0 };
  let full = false;
  const link = {
    id: "77777777-7777-4777-8777-777777777777",
    label: "Sam",
    createdBy: userId,
    personal: true,
    maxUses: 1,
    useCount: 0,
    createdAt,
    expiresAt: new Date("2026-12-25T00:00:00Z"),
    revokedAt: null,
  };
  const { api, calls } = build(t, {
    settings: { get: async (key) => values[key] ?? false },
    accounts: {
      authenticate: async (token) =>
        token === "hubs_admin"
          ? {
              account: { ...account, role: "admin" },
              session: session("app"),
            }
          : (principals[token] ?? null),
      createPersonalInvite: async (owner, limit, input) => {
        assert.deepEqual([owner, limit, input], [userId, 2, { label: "Sam" }]);
        return full ? null : { link, token: "hubi_secret" };
      },
      listPersonalInvites: async (_owner, limit) => ({
        links: [link],
        remaining: limit - 1,
      }),
      revokePersonalInvite: async (owner, id) =>
        owner === userId && id === link.id,
    },
  });
  const call = (method, path = "", token = "hubs_app") =>
    api.inject({
      method,
      url: `/api/v1/auth/invites${path}`,
      headers: { authorization: `Bearer ${token}` },
      ...(method === "POST" && { payload: { label: "Sam" } }),
    });
  const caps = async () => (await api.inject("/api/v1/capabilities")).json();

  assert.equal((await call("POST")).statusCode, 403);
  assert.ok(!(await caps()).features.includes("user-invites"));

  values["signup.user_invites"] = 2;
  const on = await caps();
  assert.ok(on.features.includes("user-invites"));
  assert.equal(on.limits.userInvitesPerAccount, 2);
  assert.equal(on.limits.userInviteDays, 7);
  const made = await call("POST");
  assert.equal(made.statusCode, 201);
  assert.equal(made.json().token, "hubi_secret");
  const event = calls.audit.at(-1);
  assert.equal(event.action, "signup_link.created");
  assert.ok(!JSON.stringify(event).includes("hubi_"));
  const listed = (await call("GET")).json();
  assert.equal(listed.remaining, 1);
  assert.ok(!JSON.stringify(listed).includes("hubi_"));

  full = true;
  assert.equal((await call("POST")).statusCode, 409);
  assert.equal((await call("DELETE", `/${link.id}`)).statusCode, 204);
  assert.equal((await call("DELETE", `/${deviceId}`)).statusCode, 404);
  assert.equal((await call("POST", "", "hubs_admin")).statusCode, 403);

  values["signup.enabled"] = false;
  assert.equal((await call("POST")).statusCode, 403);
  assert.ok(!(await caps()).features.includes("user-invites"));
});
