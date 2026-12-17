import assert from "node:assert/strict";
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
