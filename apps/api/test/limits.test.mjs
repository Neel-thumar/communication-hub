import assert from "node:assert/strict";
import { test } from "node:test";
import { TokenBucketLimiter } from "@hub/application";
import { buildServer } from "../dist/server.js";

const createdAt = new Date("2026-12-01T00:00:00Z");
const channelId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const deviceId = "11111111-1111-4111-8111-111111111111";
const credentialId = "33333333-3333-4333-8333-333333333333";
const csrf = "csrf-value";
const adminCookie = "hub_session=hubs_token";

const device = { id: deviceId, name: "Laptop", status: "active", createdAt };
const channel = {
  id: channelId,
  type: "chat",
  name: "general",
  status: "disabled",
  retentionCount: 30,
  maxPayloadBytes: 65536,
  createdAt,
};
const message = {
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  channelId,
  senderDeviceId: deviceId,
  type: "chat.message",
  payload: { text: "hi" },
  createdAt,
  cursor: "1",
};
const principal = (id = credentialId, scopes = ["channel:publish"]) => ({
  device,
  credential: {
    id,
    deviceId,
    scopes,
    allowedChannelIds: [channelId],
    createdAt,
    expiresAt: new Date("2027-01-01T00:00:00Z"),
    revokedAt: null,
    lastUsedAt: null,
  },
});

function limiter(capacity, now = () => 0) {
  return new TokenBucketLimiter({ capacity, refillPerSecond: 1, now });
}

function setup(t, { overrides = {}, ...rest } = {}) {
  const spies = {
    login: t.mock.fn(async () => null),
    signUp: t.mock.fn(async () => null),
    authenticate: t.mock.fn(async (token) =>
      token === "hubt_good" ? principal() : null,
    ),
    publish: t.mock.fn(async () => message),
  };
  const api = buildServer({
    checkReadiness: async () => {},
    credentials: {
      authenticate: spies.authenticate,
      issue: async () => null,
      revoke: async (_owner, id) => id === credentialId,
      list: async () => [],
    },
    devices: {
      register: async () => device,
      list: async () => [],
      disable: async (_owner, id) => (id === deviceId ? device : null),
    },
    channels: {
      create: async () => channel,
      list: async () => [],
      disable: async () => channel,
    },
    messages: {
      publish: spies.publish,
      readAsDevice: async () => ({ messages: [], nextCursor: null }),
      readAsMember: async () => ({ messages: [], nextCursor: null }),
    },
    accounts: {
      login: spies.login,
      authenticate: async (token) =>
        token === "hubs_token"
          ? {
              account: {
                id: "a1",
                username: "root",
                role: "user",
                status: "active",
                createdAt,
              },
              session: { id: "s1", csrfToken: csrf },
            }
          : null,
      logout: async () => {},
      signUp: spies.signUp,
      list: async () => [],
      createSignupLink: async () => null,
      listSignupLinks: async () => [],
      revokeSignupLink: async () => false,
    },
    cookieSecure: false,
    ...rest,
    ...overrides,
  });
  t.after(() => api.close());
  return { api, spies };
}

const login = (api, remoteAddress = "10.0.0.1", headers = {}) =>
  api.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    remoteAddress,
    headers,
    payload: { username: "root", password: "wrong password" },
  });

test("login is limited per client address and says when to retry", async (t) => {
  const { api, spies } = setup(t, {
    limits: {
      login: limiter(3),
      authFailures: limiter(100),
      publish: limiter(100),
    },
  });

  for (let i = 0; i < 3; i += 1)
    assert.equal((await login(api)).statusCode, 401);
  const blocked = await login(api);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.headers["retry-after"], "1");
  assert.equal(blocked.headers["cache-control"], "no-store");
  assert.equal(blocked.json().error.code, "rate_limited");
  assert.equal(
    spies.login.mock.callCount(),
    3,
    "a limited attempt never reaches the check",
  );

  assert.equal(
    (await login(api, "10.0.0.2")).statusCode,
    401,
    "other addresses are unaffected",
  );
});

test("only the configured rightmost proxy hop affects the login budget", async (t) => {
  const limits = () => ({
    login: limiter(1),
    authFailures: limiter(100),
    publish: limiter(100),
  });

  const direct = setup(t, { limits: limits() });
  assert.equal(
    (await login(direct.api, "10.0.0.1", { "x-forwarded-for": "1.1.1.1" }))
      .statusCode,
    401,
  );
  assert.equal(
    (await login(direct.api, "10.0.0.1", { "x-forwarded-for": "2.2.2.2" }))
      .statusCode,
    429,
    "the forged header is ignored",
  );

  const proxied = setup(t, { limits: limits(), trustedProxyHops: 1 });
  assert.equal(
    (
      await login(proxied.api, "10.0.0.1", {
        "x-forwarded-for": "9.9.9.9, 1.1.1.1",
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (
      await login(proxied.api, "10.0.0.1", {
        "x-forwarded-for": "8.8.8.8, 1.1.1.1",
      })
    ).statusCode,
    429,
  );
  assert.equal(
    (await login(proxied.api, "10.0.0.1", { "x-forwarded-for": "2.2.2.2" }))
      .statusCode,
    401,
    "behind a trusted proxy each real client has its own budget",
  );
});

test("repeated failed authentication blocks an address before any lookup, successes cost nothing", async (t) => {
  const { api, spies } = setup(t, {
    limits: {
      login: limiter(100),
      authFailures: limiter(2),
      publish: limiter(100),
    },
  });
  const get = (token, remoteAddress = "10.0.0.1") =>
    api.inject({
      url: "/api/v1/devices/me",
      remoteAddress,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  // Valid requests never spend the failure budget.
  for (let i = 0; i < 5; i += 1) {
    const ok = await get("hubt_good");
    assert.equal(
      ok.statusCode,
      i < 5 ? 403 : 200,
      "authenticated; scope check is separate",
    );
  }

  assert.equal((await get("hubt_bad")).statusCode, 401);
  assert.equal(
    (await get()).statusCode,
    401,
    "a missing token counts as a failure too",
  );
  const calls = spies.authenticate.mock.callCount();

  const blocked = await get("hubt_bad");
  assert.equal(blocked.statusCode, 429);
  assert.ok(Number(blocked.headers["retry-after"]) >= 1);
  assert.equal(
    spies.authenticate.mock.callCount(),
    calls,
    "no database lookup while blocked",
  );

  assert.equal(
    (await get("hubt_bad", "10.0.0.9")).statusCode,
    401,
    "another address is not blocked",
  );
});

test("the same failure budget protects session routes", async (t) => {
  const { api } = setup(t, {
    limits: {
      login: limiter(100),
      authFailures: limiter(1),
      publish: limiter(100),
    },
  });
  const me = () =>
    api.inject({
      url: "/api/v1/auth/me",
      headers: { cookie: "hub_session=bogus" },
    });
  assert.equal((await me()).statusCode, 401);
  assert.equal((await me()).statusCode, 429);
});

test("publishing is limited per credential on REST, not per address", async (t) => {
  const { api, spies } = setup(t, {
    limits: {
      login: limiter(100),
      authFailures: limiter(100),
      publish: limiter(2),
    },
  });
  spies.authenticate.mock.mockImplementation(async (token) =>
    token === "hubt_good"
      ? principal(credentialId)
      : token === "hubt_other"
        ? principal("44444444-4444-4444-8444-444444444444")
        : null,
  );
  const publish = (token, remoteAddress = "10.0.0.1") =>
    api.inject({
      method: "POST",
      url: `/api/v1/channels/${channelId}/messages`,
      remoteAddress,
      headers: { authorization: `Bearer ${token}` },
      payload: { payload: { text: "x" } },
    });

  assert.equal((await publish("hubt_good")).statusCode, 201);
  assert.equal((await publish("hubt_good", "10.0.0.2")).statusCode, 201);
  const limited = await publish("hubt_good", "10.0.0.3");
  assert.equal(
    limited.statusCode,
    429,
    "the budget follows the credential, whatever the address",
  );
  assert.equal(spies.publish.mock.callCount(), 2);
  assert.equal(
    (await publish("hubt_other")).statusCode,
    201,
    "another credential has its own budget",
  );
});

test("without limiters nothing is limited", async (t) => {
  const { api } = setup(t);
  for (let i = 0; i < 25; i += 1)
    assert.equal((await login(api)).statusCode, 401);
});

test("revoking, disabling a device, and disabling a channel notify live connections", async (t) => {
  const events = [];
  const { api } = setup(t, {
    live: {
      credentialRevoked: (id) => events.push(["credential", id]),
      deviceDisabled: (id) => events.push(["device", id]),
      channelDisabled: (id) => events.push(["channel", id]),
    },
  });
  const session = { cookie: adminCookie, "x-csrf-token": csrf };

  const revoked = await api.inject({
    method: "DELETE",
    url: `/api/v1/credentials/${credentialId.toUpperCase()}`,
    headers: session,
  });
  assert.equal(revoked.statusCode, 204);
  await api.inject({
    method: "DELETE",
    url: "/api/v1/credentials/44444444-4444-4444-8444-444444444444",
    headers: session,
  });
  await api.inject({
    method: "POST",
    url: `/api/v1/devices/${deviceId}/disable`,
    headers: session,
  });
  await api.inject({
    method: "POST",
    url: "/api/v1/devices/55555555-5555-4555-8555-555555555555/disable",
    headers: session,
  });
  await api.inject({
    method: "POST",
    url: `/api/v1/channels/${channelId}/disable`,
    headers: session,
  });

  assert.deepEqual(events, [
    ["credential", credentialId],
    ["device", deviceId],
    ["channel", channelId],
  ]);
});

test("a request that fails CSRF or auth never notifies live connections", async (t) => {
  const events = [];
  const { api } = setup(t, {
    live: {
      credentialRevoked: (id) => events.push(id),
      deviceDisabled: (id) => events.push(id),
      channelDisabled: (id) => events.push(id),
    },
  });
  await api.inject({
    method: "DELETE",
    url: `/api/v1/credentials/${credentialId}`,
  });
  await api.inject({
    method: "DELETE",
    url: `/api/v1/credentials/${credentialId}`,
    headers: { cookie: adminCookie },
  });
  assert.deepEqual(events, []);
});
