import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { URL } from "node:url";
import process from "node:process";
import {
  AccountInputError,
  ForbiddenError,
  InputError,
  NotFoundError,
  TokenBucketLimiter,
} from "@hub/application";
import { buildServer } from "../dist/server.js";

const createdAt = new Date("2026-12-01T00:00:00Z");
const deviceId = "11111111-1111-4111-8111-111111111111";
const credentialId = "33333333-3333-4333-8333-333333333333";
const csrf = "csrf-token-value";
const userId = "a1000000-0000-4000-8000-000000000001";
const otherUserId = "b2000000-0000-4000-8000-000000000002";
const adminId = "c3000000-0000-4000-8000-000000000003";
const sessionCookie = "hub_session=hubs_token";
const otherCookie = "hub_session=hubs_other";
const adminCookie = "hub_session=hubs_admin";

const device = { id: deviceId, name: "Laptop", status: "active", createdAt };
const channelId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const channelRecord = {
  id: channelId,
  type: "chat",
  name: "general",
  status: "active",
  retentionCount: 30,
  maxPayloadBytes: 65536,
  createdAt,
};
const messageRecord = {
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  channelId,
  senderDeviceId: deviceId,
  type: "chat.message",
  payload: { text: "hi" },
  createdAt,
  cursor: "42",
};
const credential = (scopes) => ({
  id: credentialId,
  deviceId,
  scopes,
  allowedChannelIds: [],
  createdAt,
  expiresAt: new Date("2027-01-01T00:00:00Z"),
  revokedAt: null,
  lastUsedAt: null,
});
const devicePrincipal = (scopes) => ({
  device: { ...device, ownerId: userId },
  credential: credential(scopes),
});
const accountPrincipal = (id, username, role) => ({
  account: { id, username, role, status: "active", createdAt },
  session: { id: `s-${username}`, csrfToken: csrf },
});
const userPrincipal = accountPrincipal(userId, "alice", "user");
const otherPrincipal = accountPrincipal(otherUserId, "bob", "user");
const adminPrincipal = accountPrincipal(adminId, "root", "admin");
const principals = {
  hubs_token: userPrincipal,
  hubs_other: otherPrincipal,
  hubs_admin: adminPrincipal,
};

const signupLink = {
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  label: "friends",
  maxUses: 5,
  useCount: 0,
  createdAt,
  expiresAt: new Date("2026-12-08T00:00:00Z"),
  revokedAt: null,
};

function accountService(overrides = {}) {
  return {
    login: async () => null,
    authenticate: async (token) => principals[token] ?? null,
    logout: async () => {},
    signUp: async () => null,
    list: async () => [],
    createSignupLink: async () => {
      throw new Error("unexpected createSignupLink");
    },
    listSignupLinks: async () => [],
    revokeSignupLink: async () => false,
    createResetLink: async () => {
      throw new Error("unexpected createResetLink");
    },
    resetPassword: async () => null,
    ...overrides,
  };
}

function serverChannels() {
  return {
    create: async () => channelRecord,
    list: async () => [],
    disable: async () => channelRecord,
    update: async () => channelRecord,
  };
}

function pairingService(overrides = {}) {
  return {
    create: async () => {
      throw new Error("unexpected pairing.create");
    },
    redeem: async () => null,
    ...overrides,
  };
}

function platformService(overrides = {}) {
  return {
    list: async () => [],
    defaults: async () => ({ maxDevices: 50, maxChannels: 50 }),
    setStatus: async () => {
      throw new Error("unexpected setStatus");
    },
    setQuotas: async () => {
      throw new Error("unexpected setQuotas");
    },
    deleteAccount: async () => {
      throw new Error("unexpected deleteAccount");
    },
    stats: async () => {
      throw new Error("unexpected stats");
    },
    report: async () => {},
    listReports: async () => [],
    resolveReport: async () => {
      throw new Error("unexpected resolveReport");
    },
    ...overrides,
  };
}

const overviewOf = (account, extra = {}) => ({
  account,
  maxDevices: null,
  maxChannels: null,
  deviceCount: 2,
  channelCount: 1,
  ...extra,
});

function serverWith(t, overrides = {}) {
  const api = buildServer({
    checkReadiness: async () => {},
    credentials: {
      authenticate: async () => null,
      issue: async () => {
        throw new Error("unexpected issue");
      },
      revoke: async () => false,
      list: async () => [],
      update: async () => {
        throw new Error("unexpected update");
      },
    },
    devices: {
      register: async () => device,
      list: async () => [device],
      disable: async () => device,
      get: async () => device,
      update: async (_owner, _id, patch) => ({ ...device, ...patch }),
    },
    access: {
      assign: async () => {},
      unassign: async () => {},
      list: async () => [],
      channelsFor: async () => [],
      viewAsDevice: async () => null,
    },
    members: {
      list: async () => [],
      setRole: async () => {
        throw new Error("unexpected setRole");
      },
      remove: async () => {},
      leave: async () => {},
    },
    invites: new Proxy(
      {},
      {
        get: (_t, name) => async () => {
          throw new Error(`unexpected invites.${String(name)}`);
        },
      },
    ),
    channels: {
      create: async () => channelRecord,
      list: async () => [{ channel: channelRecord, role: "owner" }],
      disable: async () => channelRecord,
      update: async (_owner, _id, patch) => ({ ...channelRecord, ...patch }),
    },
    messages: {
      publish: async () => messageRecord,
      readAsDevice: async () => ({
        messages: [messageRecord],
        nextCursor: null,
      }),
      readAsMember: async () => ({
        messages: [messageRecord],
        nextCursor: null,
      }),
    },
    accounts: accountService(),
    platform: platformService(),
    pairing: pairingService(),
    cookieSecure: false,
    ...overrides,
  });
  t.after(() => api.close());
  return api;
}

const asUser = (extra = {}) => ({
  cookie: sessionCookie,
  "x-csrf-token": csrf,
  ...extra,
});

test("production console serves only defined pages and hashed assets with browser security headers", async (t) => {
  const temp = await mkdtemp(join(tmpdir(), "hub-console-"));
  t.after(() => rm(temp, { recursive: true }));
  const root = join(temp, "dist");
  await mkdir(join(root, "assets"), { recursive: true });
  await Promise.all([
    writeFile(join(root, "index.html"), "<h1>Console</h1>"),
    writeFile(join(root, "llms.txt"), "# Hub docs"),
    writeFile(join(root, "assets/index-hash1234.js"), "export {};"),
    writeFile(join(root, "assets/font-hash1234.woff2"), "font"),
    writeFile(join(root, "assets/unlisted.txt"), "not public"),
    writeFile(join(root, ".env"), "not public"),
    writeFile(join(temp, "private.txt"), "not public"),
  ]);
  const api = serverWith(t, { consoleRoot: root });
  for (const path of [
    "/",
    "/overview",
    "/security",
    "/operations",
    "/docs",
    "/docs/read",
    "/docs/access",
    "/docs/live",
    "/docs/encryption",
    "/docs/agents",
    "/docs/guide",
    "/docs/api",
    "/docs/api/messages",
    "/docs/api/agent-connect",
    "/docs/errors",
    "/docs/ideas",
    "/ideas",
    "/terminal",
    "/ideas/home-control",
  ]) {
    const response = await api.inject(path);
    assert.equal(response.statusCode, 200);
    assert.match(response.body, /Console/);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.match(
      response.headers["content-security-policy"],
      /frame-ancestors 'none'/,
    );
    assert.equal(response.headers["x-content-type-options"], "nosniff");
  }
  assert.equal(
    (await api.inject("/operations/")).headers.location,
    "/operations",
  );
  assert.equal(
    (await api.inject("/ideas/home-control/?a=1")).headers.location,
    "/ideas/home-control?a=1",
  );
  // Addresses from before the Linkwell rename keep working.
  const moved = await api.inject("/commut-chat");
  assert.equal(moved.statusCode, 308);
  assert.equal(moved.headers.location, "/linkwell-chat");
  assert.equal(
    (await api.inject("/commut-chat/new")).headers.location,
    "/linkwell-chat/new",
  );
  assert.equal((await api.inject("/linkwell-chat")).statusCode, 200);
  assert.equal(
    (await api.inject({ method: "HEAD", url: "/security" })).body,
    "",
  );
  const llms = await api.inject("/llms.txt");
  assert.equal(llms.statusCode, 200);
  assert.match(llms.headers["content-type"], /^text\/plain/);
  assert.match(llms.body, /Hub docs/);
  const asset = await api.inject("/assets/index-hash1234.js");
  assert.equal(asset.statusCode, 200);
  assert.match(asset.headers["cache-control"], /immutable/);
  const font = await api.inject("/assets/font-hash1234.woff2");
  assert.equal(font.statusCode, 200);
  assert.equal(font.headers["content-type"], "font/woff2");
  assert.match(font.headers["cache-control"], /immutable/);
  for (const path of [
    "/api/v1/missing",
    "/ideas/Not_an_id",
    "/ideas/a/b",
    "/docs/api/Not_a_group",
    "/docs/api/a/b",
    "/assets/missing-12345678.css",
    "/assets/unlisted.txt",
    "/assets/%2e%2e%2fprivate.txt",
    "/.env",
    "/neel/CREDENTIALS.md",
  ]) {
    const missing = await api.inject(path);
    assert.equal(missing.statusCode, 404, path);
    assert.equal(missing.json().error.code, "not_found");
  }
  assert.equal((await api.inject("/api/v1/auth/me")).statusCode, 401);
});

test("production refuses to start without a built console", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "hub-console-empty-"));
  t.after(() => rm(root, { recursive: true }));
  const api = serverWith(t, { consoleRoot: root });
  await assert.rejects(api.ready(), /run pnpm web:build/);
});

test("operations is admin-only and returns an uncached snapshot", async (t) => {
  const snapshot = {
    liveEnabled: false,
    live: { connectionLimit: 1000, subscriptions: 0, devices: [] },
    storage: {
      messagesBytes: 8192,
      auditBytes: 8192,
      auditRetentionDays: 90,
      channels: [],
      moreChannels: false,
    },
  };
  const readOperations = t.mock.fn(async () => snapshot);
  const api = serverWith(t, { readOperations });
  const url = "/api/v1/admin/operations";
  assert.equal((await api.inject(url)).statusCode, 401);
  assert.equal(readOperations.mock.callCount(), 0);
  assert.equal(
    (await api.inject({ url, headers: asUser() })).statusCode,
    403,
    "a plain user may not see operations",
  );
  assert.equal(readOperations.mock.callCount(), 0);
  const response = await api.inject({
    url,
    headers: { cookie: adminCookie },
  });
  assert.deepEqual(response.json(), snapshot);
  assert.equal(response.headers["cache-control"], "no-store");
});

test("request and exception logs omit secret-bearing fields and retain a diagnostic code", async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [
    "--input-type=module",
    "-e",
    `
    import {buildServer} from ${JSON.stringify(new URL("../dist/server.js", import.meta.url).href)};
    const api = buildServer({
      logger: true,
      cookieSecure: true,
      checkReadiness: async () => {},
      accounts: { login: async (_user, password) => {
        throw Object.assign(new Error(password + " postgresql://user:DB_CANARY@host/db"), {code: "ECONNREFUSED"});
      } },
    });
    const res = await api.inject({
      method: "POST",
      url: "/api/v1/auth/login?value=QUERY_CANARY",
      headers: {authorization:"Bearer TOKEN_CANARY", cookie:"hub_session=COOKIE_CANARY", "x-csrf-token":"CSRF_CANARY"},
      payload: {username:"operator", password:"PASSWORD_CANARY"},
    });
    if (res.statusCode !== 500) throw new Error("expected an internal error");
    await api.close();
  `,
  ]);
  assert.match(stdout, /Unhandled request error/);
  assert.match(stdout, /ECONNREFUSED/);
  assert.doesNotMatch(stdout, /CANARY|postgresql:\/\//);
});

test("liveness succeeds even when readiness is unavailable", async (t) => {
  const readiness = t.mock.fn(async () => {
    throw new Error("internal database detail");
  });
  const api = serverWith(t, { checkReadiness: readiness });

  const health = await api.inject("/api/v1/health");
  assert.equal(health.statusCode, 200);
  assert.deepEqual(health.json(), { status: "ok" });
  assert.equal(readiness.mock.callCount(), 0);

  const ready = await api.inject("/api/v1/ready");
  assert.equal(ready.statusCode, 503);
  assert.equal(ready.headers["cache-control"], "no-store");
  const { requestId } = ready.json();
  assert.match(requestId, /\S/);
  assert.deepEqual(ready.json(), { status: "not_ready", requestId });
});

test("readiness succeeds once the dependency is reachable", async (t) => {
  const response = await serverWith(t).inject("/api/v1/ready");
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: "ready" });
});

test("devices/me returns the caller's device for a credential with device:read", async (t) => {
  const authenticate = t.mock.fn(async () => devicePrincipal(["device:read"]));
  const api = serverWith(t, { credentials: { authenticate } });

  const response = await api.inject({
    url: "/api/v1/devices/me",
    headers: { authorization: "bearer hubt_token" },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["cache-control"], "no-store");
  const body = response.json();
  assert.deepEqual(body.device, {
    ...device,
    createdAt: createdAt.toISOString(),
  });
  assert.deepEqual(body.credential.scopes, ["device:read"]);
  assert.equal(body.credential.revokedAt, null);
  assert.deepEqual(authenticate.mock.calls[0].arguments, ["hubt_token"]);
});

test("devices/me answers every authentication failure identically with 401", async (t) => {
  const authenticate = t.mock.fn(async () => null);
  const api = serverWith(t, { credentials: { authenticate } });

  const bodies = new Set();
  for (const authorization of [
    undefined,
    "",
    "Basic abc",
    "Bearer",
    "Bearer a b",
    "Bearer hubt_unknown",
  ]) {
    const response = await api.inject({
      url: "/api/v1/devices/me",
      headers: authorization === undefined ? {} : { authorization },
    });
    assert.equal(response.statusCode, 401, String(authorization));
    assert.equal(response.headers["www-authenticate"], "Bearer");
    assert.equal(response.headers["cache-control"], "no-store");
    const { error } = response.json();
    bodies.add(JSON.stringify({ ...error, requestId: "x" }));
  }
  assert.equal(bodies.size, 1);
  assert.equal(
    authenticate.mock.callCount(),
    1,
    "only a well-formed header reaches the service",
  );
});

test("a credential without device:read is forbidden, not unauthorized", async (t) => {
  const api = serverWith(t, {
    credentials: {
      authenticate: async () => devicePrincipal(["channel:read"]),
    },
  });
  const response = await api.inject({
    url: "/api/v1/devices/me",
    headers: { authorization: "Bearer hubt_token" },
  });
  assert.equal(response.statusCode, 403);
  assert.equal(response.json().error.code, "forbidden");
});

test("an authentication backend failure returns a generic 500 without internals", async (t) => {
  const api = serverWith(t, {
    credentials: {
      authenticate: async () => {
        throw new Error("connect ECONNREFUSED secret-host:5432");
      },
    },
  });
  const response = await api.inject({
    url: "/api/v1/devices/me",
    headers: { authorization: "Bearer hubt_token" },
  });
  assert.equal(response.statusCode, 500);
  assert.equal(response.body.includes("secret-host"), false);
  assert.equal(response.json().error.code, "internal_error");
});

test("login sets a hardened session cookie and returns the CSRF token", async (t) => {
  const login = t.mock.fn(async () => ({
    account: userPrincipal.account,
    session: userPrincipal.session,
    token: "hubs_token",
  }));
  for (const cookieSecure of [false, true]) {
    const api = serverWith(t, {
      accounts: accountService({ login }),
      cookieSecure,
    });
    const response = await api.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { username: "alice", password: "a long enough password" },
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.deepEqual(response.json(), {
      account: { id: userId, username: "alice", role: "user" },
      csrfToken: csrf,
    });
    const cookie = response.headers["set-cookie"];
    assert.match(cookie, /^hub_session=hubs_token;/);
    for (const attribute of [
      "HttpOnly",
      "SameSite=Strict",
      "Path=/api/v1",
      "Max-Age=28800",
    ]) {
      assert.ok(cookie.includes(attribute), attribute);
    }
    assert.equal(cookie.includes("Secure"), cookieSecure);
  }
  assert.deepEqual(login.mock.calls[0].arguments, [
    "alice",
    "a long enough password",
    { ip: "127.0.0.1" },
  ]);
});

test("a failed login is a generic 401 without a cookie", async (t) => {
  const response = await serverWith(t).inject({
    method: "POST",
    url: "/api/v1/auth/login",
    payload: { username: "root", password: "wrong" },
  });
  assert.equal(response.statusCode, 401);
  assert.equal(response.headers["set-cookie"], undefined);
  assert.equal(response.json().error.message, "Invalid username or password.");
});

test("login input is validated strictly instead of coerced or stripped", async (t) => {
  const login = t.mock.fn(async () => null);
  const api = serverWith(t, { accounts: accountService({ login }) });
  const post = (payload) =>
    api.inject({ method: "POST", url: "/api/v1/auth/login", payload });

  for (const payload of [
    {},
    { username: "root" },
    { username: "root", password: 123456789012 },
    { username: "root", password: "x", extra: true },
    { username: "", password: "x" },
    { username: "root", password: "x".repeat(513) },
  ]) {
    const response = await post(payload);
    assert.equal(response.statusCode, 400, JSON.stringify(payload));
    assert.equal(response.json().error.code, "bad_request");
  }
  const empty = await api.inject({
    method: "POST",
    url: "/api/v1/auth/login",
  });
  assert.equal(empty.statusCode, 400);
  assert.equal(login.mock.callCount(), 0);
});

test("auth/me needs the session cookie, found among other cookies", async (t) => {
  const api = serverWith(t);
  const missing = await api.inject("/api/v1/auth/me");
  assert.equal(missing.statusCode, 401);
  const wrong = await api.inject({
    url: "/api/v1/auth/me",
    headers: { cookie: "hub_session=bogus" },
  });
  assert.equal(wrong.statusCode, 401);
  const lookalike = await api.inject({
    url: "/api/v1/auth/me",
    headers: { cookie: "x_hub_session=hubs_token" },
  });
  assert.equal(lookalike.statusCode, 401);

  const ok = await api.inject({
    url: "/api/v1/auth/me",
    headers: { cookie: `theme=dark; ${sessionCookie}; other=1` },
  });
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(ok.json(), {
    account: { id: userId, username: "alice", role: "user" },
    csrfToken: csrf,
  });
});

test("state-changing owner routes require the session and a matching CSRF token", async (t) => {
  const register = t.mock.fn(async () => device);
  const api = serverWith(t, {
    devices: { register, list: async () => [], disable: async () => device },
  });
  const post = (headers) =>
    api.inject({
      method: "POST",
      url: "/api/v1/devices",
      headers,
      payload: { name: "Laptop" },
    });

  assert.equal((await post({ "x-csrf-token": csrf })).statusCode, 401);
  assert.equal((await post({ cookie: sessionCookie })).statusCode, 403);
  assert.equal(
    (await post({ cookie: sessionCookie, "x-csrf-token": "wrong" })).statusCode,
    403,
  );
  assert.equal(register.mock.callCount(), 0);

  const created = await post(asUser());
  assert.equal(created.statusCode, 201);
  assert.equal(created.json().id, deviceId);
  assert.deepEqual(register.mock.calls[0].arguments, [userId, "Laptop"]);
});

test("device listing needs a session and bounds its limit", async (t) => {
  const list = t.mock.fn(async (_owner, limit = 50) => {
    if (limit < 1 || limit > 100)
      throw new InputError("Limit must be 1 to 100.");
    return [device];
  });
  const api = serverWith(t, {
    devices: {
      register: async () => device,
      list,
      disable: async () => device,
    },
  });
  assert.equal((await api.inject("/api/v1/devices")).statusCode, 401);

  const ok = await api.inject({
    url: "/api/v1/devices?limit=5",
    headers: { cookie: sessionCookie },
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().devices[0].id, deviceId);
  assert.deepEqual(list.mock.calls[0].arguments, [userId, 5]);

  for (const limit of ["0", "101", "abc", "1.5"]) {
    const bad = await api.inject({
      url: `/api/v1/devices?limit=${limit}`,
      headers: { cookie: sessionCookie },
    });
    assert.equal(bad.statusCode, 400, limit);
  }
});

test("disable reports a missing device as 404", async (t) => {
  const api = serverWith(t, {
    devices: {
      register: async () => device,
      list: async () => [],
      disable: async () => null,
    },
  });
  const response = await api.inject({
    method: "POST",
    url: `/api/v1/devices/${deviceId}/disable`,
    headers: asUser(),
  });
  assert.equal(response.statusCode, 404);
  assert.equal(response.json().error.code, "not_found");
});

test("credential issue returns the token once and surfaces input errors as 400", async (t) => {
  const issue = t.mock.fn(async (input) => {
    if (input.scopes.includes("bogus")) throw new InputError("Unknown scope.");
    return { credential: credential(input.scopes), token: "hubt_secret" };
  });
  const api = serverWith(t, {
    credentials: {
      authenticate: async () => null,
      issue,
      revoke: async () => true,
    },
  });
  const post = (payload, headers = asUser()) =>
    api.inject({
      method: "POST",
      url: "/api/v1/credentials",
      headers,
      payload,
    });

  const created = await post({
    deviceId,
    scopes: ["device:read"],
    ttlDays: 30,
  });
  assert.equal(created.statusCode, 201);
  assert.equal(created.headers["cache-control"], "no-store");
  assert.equal(created.json().token, "hubt_secret");
  assert.deepEqual(issue.mock.calls[0].arguments[0], {
    ownerId: userId,
    deviceId,
    scopes: ["device:read"],
    ttlDays: 30,
  });

  const rejected = await post({ deviceId, scopes: ["bogus"] });
  assert.equal(rejected.statusCode, 400);
  assert.equal(rejected.json().error.message, "Unknown scope.");

  assert.equal(
    (await post({ deviceId, scopes: ["device:read"], ttlDays: "30" }))
      .statusCode,
    400,
  );
  assert.equal((await post({ deviceId }, asUser())).statusCode, 400);
  assert.equal(
    (
      await post(
        { deviceId, scopes: ["device:read"] },
        { cookie: sessionCookie },
      )
    ).statusCode,
    403,
  );
  assert.equal(issue.mock.callCount(), 2);
});

test("credential revoke returns 204 or 404 and needs CSRF", async (t) => {
  const revoke = t.mock.fn(async (_owner, id) => id === credentialId);
  const api = serverWith(t, {
    credentials: {
      authenticate: async () => null,
      issue: async () => null,
      revoke,
    },
  });
  const del = (id, headers = asUser()) =>
    api.inject({ method: "DELETE", url: `/api/v1/credentials/${id}`, headers });

  assert.equal(
    (await del(credentialId, { cookie: sessionCookie })).statusCode,
    403,
  );
  assert.equal(revoke.mock.callCount(), 0);
  assert.equal((await del(credentialId)).statusCode, 204);
  assert.equal(
    (await del("44444444-4444-4444-8444-444444444444")).statusCode,
    404,
  );
});

test("logout revokes the session and expires the cookie", async (t) => {
  const logout = t.mock.fn(async () => {});
  const api = serverWith(t, { accounts: accountService({ logout }) });

  const noCsrf = await api.inject({
    method: "POST",
    url: "/api/v1/auth/logout",
    headers: { cookie: sessionCookie },
  });
  assert.equal(noCsrf.statusCode, 403);
  assert.equal(logout.mock.callCount(), 0);

  const response = await api.inject({
    method: "POST",
    url: "/api/v1/auth/logout",
    headers: asUser(),
  });
  assert.equal(response.statusCode, 204);
  assert.match(response.headers["set-cookie"], /^hub_session=;.*Max-Age=0/);
  assert.deepEqual(logout.mock.calls[0].arguments, ["s-alice"]);
});

test("channel management needs a session, CSRF-protected, and strictly validated", async (t) => {
  const create = t.mock.fn(async (_owner, input) => ({
    ...channelRecord,
    ...input,
  }));
  const disable = t.mock.fn(async () => ({
    ...channelRecord,
    status: "disabled",
  }));
  const list = t.mock.fn(async () => [
    { channel: channelRecord, role: "owner" },
  ]);
  const api = serverWith(t, { channels: { create, list, disable } });
  const post = (payload, headers = asUser()) =>
    api.inject({ method: "POST", url: "/api/v1/channels", headers, payload });

  assert.equal((await post({ type: "chat", name: "g" }, {})).statusCode, 401);
  assert.equal(
    (await post({ type: "chat", name: "g" }, { cookie: sessionCookie }))
      .statusCode,
    403,
  );
  for (const payload of [
    {},
    { type: "chat" },
    { type: "chat", name: "g", retentionCount: "30" },
    { type: "chat", name: "g", extra: true },
    { type: "chat", name: "g", retentionCount: 1.5 },
  ]) {
    assert.equal(
      (await post(payload)).statusCode,
      400,
      JSON.stringify(payload),
    );
  }
  assert.equal(create.mock.callCount(), 0);

  const created = await post({
    type: "json",
    name: "sensors",
    retentionCount: 5,
  });
  assert.equal(created.statusCode, 201);
  assert.equal(created.json().type, "json");
  assert.equal(create.mock.calls[0].arguments[0], userId);
  assert.deepEqual(create.mock.calls[0].arguments[1], {
    type: "json",
    name: "sensors",
    retentionCount: 5,
  });

  assert.equal((await api.inject("/api/v1/channels")).statusCode, 401);
  const listed = await api.inject({
    url: "/api/v1/channels?limit=5",
    headers: { cookie: sessionCookie },
  });
  assert.equal(listed.statusCode, 200);
  assert.equal(listed.json().channels[0].id, channelId);
  assert.equal(listed.json().channels[0].role, "owner");
  assert.deepEqual(list.mock.calls[0].arguments, [userId, 5]);
  assert.equal(
    (
      await api.inject({
        url: "/api/v1/channels?limit=x",
        headers: { cookie: sessionCookie },
      })
    ).statusCode,
    400,
  );

  const url = `/api/v1/channels/${channelId}/disable`;
  assert.equal(
    (
      await api.inject({
        method: "POST",
        url,
        headers: { cookie: sessionCookie },
      })
    ).statusCode,
    403,
  );
  const disabled = await api.inject({
    method: "POST",
    url,
    headers: asUser(),
  });
  assert.equal(disabled.statusCode, 200);
  assert.equal(disabled.json().status, "disabled");
});

test("domain errors from the services map to 400, 403, and 404 responses", async (t) => {
  const { InputError, NotFoundError, ForbiddenError } =
    await import("@hub/application");
  for (const [error, status] of [
    [new InputError("Bad payload."), 400],
    [new NotFoundError("Channel not found."), 404],
    [new ForbiddenError("The credential lacks the required scope."), 403],
  ]) {
    const api = serverWith(t, {
      credentials: {
        authenticate: async () =>
          devicePrincipal(["channel:publish", "channel:read"]),
      },
      messages: {
        publish: async () => {
          throw error;
        },
        readAsDevice: async () => {
          throw error;
        },
        readAsMember: async () => {
          throw error;
        },
      },
    });
    const response = await api.inject({
      method: "POST",
      url: `/api/v1/channels/${channelId}/messages`,
      headers: { authorization: "Bearer hubt_token" },
      payload: { payload: { text: "x" } },
    });
    assert.equal(response.statusCode, status);
    assert.equal(response.json().error.message, error.message);
  }
});

test("devices publish with channel:publish and the payload is passed through untouched", async (t) => {
  const publish = t.mock.fn(async () => messageRecord);
  const authenticate = t.mock.fn(async () =>
    devicePrincipal(["channel:publish"]),
  );
  const api = serverWith(t, {
    credentials: { authenticate },
    messages: {
      publish,
      readAsDevice: async () => ({ messages: [], nextCursor: null }),
      readAsMember: async () => ({ messages: [], nextCursor: null }),
    },
  });
  const post = (payload, headers = { authorization: "Bearer hubt_token" }) =>
    api.inject({
      method: "POST",
      url: `/api/v1/channels/${channelId}/messages`,
      headers,
      payload,
    });

  const created = await post({ payload: { text: "hi" } });
  assert.equal(created.statusCode, 201);
  assert.equal(created.headers["cache-control"], "no-store");
  assert.deepEqual(created.json(), {
    ...messageRecord,
    createdAt: createdAt.toISOString(),
  });
  const [auth, id, payload] = publish.mock.calls[0].arguments;
  assert.equal(auth.device.id, deviceId);
  assert.equal(id, channelId);
  assert.deepEqual(payload, { text: "hi" });

  await post({ payload: [1, 2, 3] });
  await post({ payload: "plain" });
  assert.deepEqual(publish.mock.calls[2].arguments[2], "plain");

  for (const body of [
    {},
    { payload: 1, extra: true },
    { text: "no envelope" },
  ]) {
    assert.equal((await post(body)).statusCode, 400, JSON.stringify(body));
  }
  assert.equal((await post({ payload: 1 }, {})).statusCode, 401);
  assert.equal(
    (
      await post(
        { payload: 1 },
        { cookie: sessionCookie, "x-csrf-token": csrf },
      )
    ).statusCode,
    401,
    "accounts can't publish as a device",
  );
  assert.equal(publish.mock.callCount(), 3);

  const tooBig = await post({ payload: { blob: "x".repeat(81_000) } });
  assert.equal(tooBig.statusCode, 400);
  assert.equal(publish.mock.callCount(), 3);
});

test("a device without channel:publish is forbidden before the service runs", async (t) => {
  const publish = t.mock.fn(async () => messageRecord);
  const api = serverWith(t, {
    credentials: {
      authenticate: async () => devicePrincipal(["channel:read"]),
    },
    messages: {
      publish,
      readAsDevice: async () => ({ messages: [], nextCursor: null }),
      readAsMember: async () => ({ messages: [], nextCursor: null }),
    },
  });
  const response = await api.inject({
    method: "POST",
    url: `/api/v1/channels/${channelId}/messages`,
    headers: { authorization: "Bearer hubt_token" },
    payload: { payload: { text: "x" } },
  });
  assert.equal(response.statusCode, 403);
  assert.equal(publish.mock.callCount(), 0);
});

test("messages are read by a device bearer token or, without one, an account session", async (t) => {
  const readAsDevice = t.mock.fn(async () => ({
    messages: [messageRecord],
    nextCursor: "41",
  }));
  const readAsMember = t.mock.fn(async () => ({
    messages: [],
    nextCursor: null,
  }));
  const authenticate = t.mock.fn(async (token) =>
    token === "hubt_token" ? devicePrincipal(["channel:read"]) : null,
  );
  const api = serverWith(t, {
    credentials: { authenticate },
    messages: {
      publish: async () => messageRecord,
      readAsDevice,
      readAsMember,
    },
  });
  const url = `/api/v1/channels/${channelId}/messages`;

  const asDevice = await api.inject({
    url: `${url}?limit=2&before=50`,
    headers: { authorization: "Bearer hubt_token" },
  });
  assert.equal(asDevice.statusCode, 200);
  assert.equal(asDevice.headers["cache-control"], "no-store");
  assert.equal(asDevice.json().nextCursor, "41");
  assert.equal(asDevice.json().messages[0].cursor, "42");
  assert.deepEqual(readAsDevice.mock.calls[0].arguments[1], channelId);
  assert.deepEqual(readAsDevice.mock.calls[0].arguments[2], {
    limit: 2,
    before: "50",
  });
  assert.equal(readAsMember.mock.callCount(), 0);

  const asAccountResponse = await api.inject({
    url,
    headers: { cookie: sessionCookie },
  });
  assert.equal(asAccountResponse.statusCode, 200);
  assert.deepEqual(readAsMember.mock.calls[0].arguments, [
    userId,
    channelId,
    {},
  ]);

  assert.equal((await api.inject(url)).statusCode, 401);
  assert.equal(
    (await api.inject({ url, headers: { authorization: "Bearer hubt_wrong" } }))
      .statusCode,
    401,
  );
  assert.equal(
    (
      await api.inject({
        url,
        headers: { authorization: "Bearer hubt_wrong", cookie: sessionCookie },
      })
    ).statusCode,
    401,
    "a bad bearer token is never rescued by a session cookie",
  );
  for (const query of [
    "limit=abc",
    "before=-1",
    "before=abc",
    "extra=1",
    "limit=1000",
  ]) {
    const response = await api.inject({
      url: `${url}?${query}`,
      headers: { cookie: sessionCookie },
    });
    assert.equal(response.statusCode, 400, query);
  }
});

test("credential listing needs a session, filtered, bounded, and never includes tokens", async (t) => {
  const list = t.mock.fn(async () => [credential(["device:read"])]);
  const api = serverWith(t, {
    credentials: {
      authenticate: async () => null,
      issue: async () => null,
      revoke: async () => true,
      list,
    },
  });
  assert.equal((await api.inject("/api/v1/credentials")).statusCode, 401);

  const ok = await api.inject({
    url: `/api/v1/credentials?limit=5&deviceId=${deviceId}`,
    headers: { cookie: sessionCookie },
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.headers["cache-control"], "no-store");
  const [item] = ok.json().credentials;
  assert.equal(item.id, credentialId);
  assert.equal(item.revokedAt, null);
  assert.equal("token" in item || "verifier" in item, false);
  assert.deepEqual(list.mock.calls[0].arguments, [
    userId,
    { limit: 5, deviceId },
  ]);

  await api.inject({
    url: "/api/v1/credentials",
    headers: { cookie: sessionCookie },
  });
  assert.deepEqual(list.mock.calls[1].arguments[1], {});

  for (const query of ["limit=abc", "limit=1000", "extra=1"]) {
    const bad = await api.inject({
      url: `/api/v1/credentials?${query}`,
      headers: { cookie: sessionCookie },
    });
    assert.equal(bad.statusCode, 400, query);
  }
});

test("a device read forwards after and peek, and rejects bad values", async (t) => {
  const readAsDevice = t.mock.fn(async () => ({
    messages: [],
    nextCursor: null,
    readers: [
      { deviceId: deviceId, lastReadCursor: "5", lastReadAt: new Date(0) },
    ],
    devices: [{ id: deviceId, name: "d" }],
  }));
  const api = serverWith(t, {
    credentials: {
      authenticate: async () => devicePrincipal(["channel:read"]),
    },
    messages: {
      publish: async () => messageRecord,
      readAsDevice,
      readAsMember: async () => ({ messages: [], nextCursor: null }),
    },
  });
  const url = `/api/v1/channels/${channelId}/messages`;
  const headers = { authorization: "Bearer hubt_token" };
  const ok = await api.inject({ url: `${url}?after=9&peek=true`, headers });
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(readAsDevice.mock.calls[0].arguments[2], {
    after: "9",
    peek: true,
  });
  assert.deepEqual(ok.json().readers, [
    {
      deviceId,
      lastReadCursor: "5",
      lastReadAt: "1970-01-01T00:00:00.000Z",
    },
  ]);
  assert.deepEqual(ok.json().devices, [{ id: deviceId, name: "d" }]);
  for (const bad of ["after=x", "peek=maybe"]) {
    const res = await api.inject({ url: `${url}?${bad}`, headers });
    assert.equal(res.statusCode, 400);
  }
});

test("owner edit routes need a session and CSRF, and audit what changed", async (t) => {
  const events = [];
  const api = serverWith(t, {
    audit: {
      record: async (e) => events.push(e),
      list: async () => ({ events: [], nextCursor: null }),
    },
  });
  const noCsrf = await api.inject({
    method: "PATCH",
    url: `/api/v1/devices/${deviceId}`,
    headers: { cookie: sessionCookie },
    payload: { name: "New" },
  });
  assert.equal(noCsrf.statusCode, 403);

  const renamed = await api.inject({
    method: "PATCH",
    url: `/api/v1/devices/${deviceId}`,
    headers: asUser(),
    payload: { name: "New name", status: "disabled" },
  });
  assert.equal(renamed.statusCode, 200);
  assert.equal(renamed.json().name, "New name");
  assert.deepEqual(
    events.map((e) => e.action),
    ["device.renamed", "device.disabled"],
  );

  const channel = await api.inject({
    method: "PATCH",
    url: `/api/v1/channels/${channelId}`,
    headers: asUser(),
    payload: { retentionCount: 5 },
  });
  assert.equal(channel.statusCode, 200);
  assert.equal(events.at(-1).action, "channel.updated");

  const badStatus = await api.inject({
    method: "PATCH",
    url: `/api/v1/channels/${channelId}`,
    headers: asUser(),
    payload: { status: "gone" },
  });
  assert.equal(badStatus.statusCode, 400);
});

test("assignments need a session, audited, and listed", async (t) => {
  const calls = [];
  const events = [];
  const api = serverWith(t, {
    audit: {
      record: async (e) => events.push(e),
      list: async () => ({ events: [], nextCursor: null }),
    },
    access: {
      assign: async (...a) => calls.push(["assign", ...a]),
      unassign: async (...a) => calls.push(["unassign", ...a]),
      list: async () => [{ deviceId, channelId, assignedAt: new Date(0) }],
      channelsFor: async () => [],
    },
  });
  const url = `/api/v1/devices/${deviceId}/channels/${channelId}`;
  assert.equal((await api.inject({ method: "PUT", url })).statusCode, 401);
  assert.equal(
    (
      await api.inject({
        method: "PUT",
        url,
        headers: { cookie: sessionCookie },
      })
    ).statusCode,
    403,
  );
  assert.equal(
    (await api.inject({ method: "PUT", url, headers: asUser() })).statusCode,
    204,
  );
  assert.equal(
    (await api.inject({ method: "DELETE", url, headers: asUser() })).statusCode,
    204,
  );
  assert.deepEqual(
    calls.map((c) => c[0]),
    ["assign", "unassign"],
  );
  assert.deepEqual(
    events.map((e) => e.action),
    ["device.channel_assigned", "device.channel_unassigned"],
  );
  const list = await api.inject({
    url: "/api/v1/assignments",
    headers: { cookie: sessionCookie },
  });
  assert.equal(
    list.json().assignments[0].assignedAt,
    "1970-01-01T00:00:00.000Z",
  );
});

test("device login needs the right token and device name, and fails uniformly", async (t) => {
  const principal = devicePrincipal(["channel:read"]);
  const api = serverWith(t, {
    credentials: {
      authenticate: async (token) => (token === "hubt_good" ? principal : null),
      issue: async () => null,
      revoke: async () => false,
      list: async () => [],
      update: async () => null,
    },
    access: {
      assign: async () => {},
      unassign: async () => {},
      list: async () => [],
      channelsFor: async () => [channelRecord],
    },
  });
  const login = (payload) =>
    api.inject({ method: "POST", url: "/api/v1/device/login", payload });

  const ok = await login({
    deviceName: ` ${principal.device.name.toUpperCase()} `,
    token: "hubt_good",
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.headers["cache-control"], "no-store");
  assert.equal(ok.json().device.id, principal.device.id);
  assert.equal(ok.json().channels[0].id, channelRecord.id);
  assert.deepEqual(ok.json().scopes, ["channel:read"]);

  const wrongName = await login({
    deviceName: "someone else",
    token: "hubt_good",
  });
  const wrongToken = await login({
    deviceName: principal.device.name,
    token: "hubt_bad",
  });
  assert.equal(wrongName.statusCode, 401);
  assert.deepEqual(
    { ...wrongName.json(), error: { ...wrongName.json().error, requestId: 0 } },
    {
      ...wrongToken.json(),
      error: { ...wrongToken.json().error, requestId: 0 },
    },
  );
  assert.equal((await login({ deviceName: "x" })).statusCode, 400);

  const refreshed = await api.inject({
    url: "/api/v1/devices/me/channels",
    headers: { authorization: "Bearer hubt_good" },
  });
  assert.equal(refreshed.json().channels.length, 1);
});

test("a device renames itself only with device:write", async (t) => {
  const principal = (scopes) => devicePrincipal(scopes);
  let scopes = ["channel:read"];
  const api = serverWith(t, {
    credentials: {
      authenticate: async () => principal(scopes),
      issue: async () => null,
      revoke: async () => false,
      list: async () => [],
      update: async () => null,
    },
  });
  const rename = () =>
    api.inject({
      method: "PATCH",
      url: "/api/v1/devices/me",
      headers: { authorization: "Bearer hubt_x" },
      payload: { name: "Mine" },
    });
  assert.equal((await rename()).statusCode, 403);
  scopes = ["device:write"];
  const ok = await rename();
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().name, "Mine");
});

test("credentials can be labelled at issue time and edited later", async (t) => {
  const seen = [];
  const credentialRecord = {
    id: "33333333-3333-4333-8333-333333333333",
    deviceId,
    scopes: ["channel:read"],
    allowedChannelIds: [],
    label: "Pi",
    createdAt: new Date(0),
    expiresAt: new Date(1000),
    revokedAt: null,
    lastUsedAt: null,
  };
  const api = serverWith(t, {
    credentials: {
      authenticate: async () => null,
      issue: async (input) => {
        seen.push(["issue", input]);
        return { credential: credentialRecord, token: "hubt_x" };
      },
      revoke: async () => false,
      list: async () => [],
      update: async (owner, id, input) => {
        seen.push(["update", owner, id, input]);
        return credentialRecord;
      },
    },
  });
  const issued = await api.inject({
    method: "POST",
    url: "/api/v1/credentials",
    headers: asUser(),
    payload: { deviceId, scopes: ["channel:read"], label: "Pi" },
  });
  assert.equal(issued.statusCode, 201);
  assert.equal(issued.json().credential.label, "Pi");
  assert.equal(seen[0][1].label, "Pi");
  assert.equal(seen[0][1].ownerId, userId);
  const edited = await api.inject({
    method: "PATCH",
    url: `/api/v1/credentials/${credentialRecord.id}`,
    headers: asUser(),
    payload: { label: null, ttlDays: 30 },
  });
  assert.equal(edited.statusCode, 200);
  assert.equal(seen[1][1], userId);
  assert.deepEqual(seen[1][3], { label: null, ttlDays: 30 });
});

test("admin-only routes: no session is 401, a plain user 403, an admin passes", async (t) => {
  const readOperations = t.mock.fn(async () => ({ liveEnabled: false }));
  const auditList = t.mock.fn(async () => ({ events: [], nextCursor: null }));
  const platform = platformService({ list: t.mock.fn(async () => []) });
  const accounts = accountService({
    listSignupLinks: t.mock.fn(async () => []),
    createSignupLink: t.mock.fn(async () => ({
      link: signupLink,
      token: "hubi_secret",
    })),
    revokeSignupLink: t.mock.fn(async () => true),
  });
  const api = serverWith(t, {
    accounts,
    platform,
    readOperations,
    audit: { record: async () => {}, list: auditList },
  });
  const linkUrl = `/api/v1/admin/signup-links/${signupLink.id}`;
  const routes = [
    ["GET", "/api/v1/admin/operations", false, 200],
    ["GET", "/api/v1/admin/audit-events", false, 200],
    ["GET", "/api/v1/admin/accounts", false, 200],
    ["GET", "/api/v1/admin/signup-links", false, 200],
    ["POST", "/api/v1/admin/signup-links", true, 201],
    ["DELETE", linkUrl, true, 204],
  ];
  const send = ([method, url, writes], headers) =>
    api.inject({ method, url, headers, ...(writes && { payload: {} }) });

  for (const route of routes) {
    const label = `${route[0]} ${route[1]}`;
    assert.equal((await send(route, {})).statusCode, 401, label);
    assert.equal(
      (await send(route, asUser())).statusCode,
      403,
      `${label} as user`,
    );
    assert.equal(
      (await send(route, { cookie: adminCookie, "x-csrf-token": csrf }))
        .statusCode,
      route[3],
      `${label} as admin`,
    );
  }
  // The role check happens before any service runs for a plain user.
  assert.equal(readOperations.mock.callCount(), 1);
  assert.equal(auditList.mock.callCount(), 1);
  assert.equal(platform.list.mock.callCount(), 1);
  assert.equal(accounts.createSignupLink.mock.callCount(), 1);
  assert.equal(accounts.revokeSignupLink.mock.callCount(), 1);

  // An admin session still needs CSRF on changes.
  assert.equal(
    (
      await api.inject({
        method: "POST",
        url: "/api/v1/admin/signup-links",
        headers: { cookie: adminCookie },
        payload: {},
      })
    ).statusCode,
    403,
  );
});

test("owner-scoped routes always pass the caller's own account id to the services", async (t) => {
  const calls = [];
  const spy = (name, result) =>
    t.mock.fn(async (...args) => {
      calls.push([name, args[0]?.ownerId ?? args[0]]);
      return typeof result === "function" ? result(...args) : result;
    });
  const api = serverWith(t, {
    devices: {
      register: spy("devices.register", device),
      list: spy("devices.list", [device]),
      get: spy("devices.get", device),
      update: spy("devices.update", device),
      disable: spy("devices.disable", device),
    },
    channels: {
      create: spy("channels.create", channelRecord),
      list: spy("channels.list", [{ channel: channelRecord, role: "owner" }]),
      update: spy("channels.update", channelRecord),
      disable: spy("channels.disable", channelRecord),
    },
    credentials: {
      authenticate: async () => null,
      issue: spy("credentials.issue", (input) => ({
        credential: credential(input.scopes),
        token: "hubt_x",
      })),
      list: spy("credentials.list", []),
      update: spy("credentials.update", credential(["channel:read"])),
      revoke: spy("credentials.revoke", true),
    },
    access: {
      assign: spy("access.assign", undefined),
      unassign: spy("access.unassign", undefined),
      list: spy("access.list", []),
      channelsFor: async () => [],
    },
    messages: {
      publish: async () => messageRecord,
      readAsDevice: async () => ({ messages: [], nextCursor: null }),
      readAsMember: spy("messages.readAsMember", {
        messages: [],
        nextCursor: null,
      }),
    },
  });
  // Both ids from the *request* point at someone else; they must be ignored.
  const assignment = `/api/v1/devices/${deviceId}/channels/${channelId}`;
  const requests = [
    ["devices.list", "GET", "/api/v1/devices"],
    ["devices.register", "POST", "/api/v1/devices", { name: "d" }],
    ["devices.get", "PATCH", `/api/v1/devices/${deviceId}`, { name: "n" }],
    ["devices.update", null, null],
    ["devices.disable", "POST", `/api/v1/devices/${deviceId}/disable`],
    ["channels.list", "GET", "/api/v1/channels"],
    [
      "channels.create",
      "POST",
      "/api/v1/channels",
      { type: "chat", name: "c" },
    ],
    [
      "channels.update",
      "PATCH",
      `/api/v1/channels/${channelId}`,
      { name: "n" },
    ],
    ["channels.disable", "POST", `/api/v1/channels/${channelId}/disable`],
    ["credentials.list", "GET", "/api/v1/credentials"],
    [
      "credentials.issue",
      "POST",
      "/api/v1/credentials",
      { deviceId, scopes: ["channel:read"] },
    ],
    [
      "credentials.update",
      "PATCH",
      `/api/v1/credentials/${credentialId}`,
      { label: "x" },
    ],
    ["credentials.revoke", "DELETE", `/api/v1/credentials/${credentialId}`],
    ["access.list", "GET", "/api/v1/assignments"],
    ["access.assign", "PUT", assignment],
    ["access.unassign", "DELETE", assignment],
    ["messages.readAsMember", "GET", `/api/v1/channels/${channelId}/messages`],
  ];
  for (const [owner, cookie] of [
    [userId, sessionCookie],
    [otherUserId, otherCookie],
  ]) {
    calls.length = 0;
    for (const [name, method, url, payload] of requests) {
      if (method === null) continue; // second service call of the PATCH above
      const response = await api.inject({
        method,
        url,
        payload,
        headers: { cookie, "x-csrf-token": csrf },
      });
      assert.ok(response.statusCode < 300, `${name}: ${response.statusCode}`);
    }
    assert.deepEqual(
      calls,
      requests.map(([name]) => [name, owner]),
      "every service call is scoped to the signed-in account",
    );
  }

  // A client cannot name an owner: unknown fields and params are refused.
  const headers = asUser();
  for (const [method, url, payload] of [
    ["POST", "/api/v1/devices", { name: "d", ownerId: otherUserId }],
    [
      "POST",
      "/api/v1/credentials",
      { deviceId, scopes: ["channel:read"], ownerId: otherUserId },
    ],
    [
      "POST",
      "/api/v1/channels",
      { type: "chat", name: "c", ownerId: otherUserId },
    ],
    ["GET", `/api/v1/devices?ownerId=${otherUserId}`],
    ["GET", `/api/v1/channels?ownerId=${otherUserId}`],
    ["GET", `/api/v1/assignments?ownerId=${otherUserId}`],
  ]) {
    const response = await api.inject({ method, url, payload, headers });
    assert.equal(response.statusCode, 400, `${method} ${url}`);
  }
});

test("signup creates a user session, counts bad invitations, and surfaces input errors", async (t) => {
  const signUp = t.mock.fn(async (invite, username) => {
    if (invite === "bad") return null;
    if (username === "taken") {
      throw new AccountInputError("Username is already taken.");
    }
    return {
      account: accountPrincipal("n1", username, "user").account,
      session: { id: "s-new", csrfToken: csrf },
      token: "hubs_new",
    };
  });
  const authFailures = new TokenBucketLimiter({
    capacity: 2,
    refillPerSecond: 1,
    now: () => 0,
  });
  const login = new TokenBucketLimiter({
    capacity: 100,
    refillPerSecond: 1,
    now: () => 0,
  });
  const api = serverWith(t, {
    accounts: accountService({ signUp }),
    limits: {
      login,
      authFailures,
      publish: new TokenBucketLimiter({
        capacity: 1,
        refillPerSecond: 1,
        now: () => 0,
      }),
    },
  });
  const post = (payload) =>
    api.inject({ method: "POST", url: "/api/v1/auth/signup", payload });
  const good = {
    invite: "hubi_ok",
    username: "newbie",
    password: "pw-pw-pw-pw",
  };

  const ok = await post(good);
  assert.equal(ok.statusCode, 201);
  assert.equal(ok.headers["cache-control"], "no-store");
  assert.match(ok.headers["set-cookie"], /^hub_session=hubs_new;.*HttpOnly/);
  assert.deepEqual(ok.json(), {
    account: { id: "n1", username: "newbie", role: "user" },
    csrfToken: csrf,
  });
  assert.deepEqual(signUp.mock.calls[0].arguments, [
    "hubi_ok",
    "newbie",
    "pw-pw-pw-pw",
    { ip: "127.0.0.1" },
  ]);
  assert.equal(authFailures.peek("127.0.0.1").allowed, true);

  const taken = await post({ ...good, username: "taken" });
  assert.equal(taken.statusCode, 400);
  assert.equal(taken.json().error.message, "Username is already taken.");
  assert.equal(taken.headers["set-cookie"], undefined);

  const bad = await post({ ...good, invite: "bad" });
  assert.equal(bad.statusCode, 400);
  assert.match(bad.json().error.message, /invitation is not valid/);
  assert.equal(bad.headers["set-cookie"], undefined);
  // One token spent of two; a second bad invitation exhausts the budget.
  assert.equal(authFailures.peek("127.0.0.1").allowed, true);
  assert.equal((await post({ ...good, invite: "bad" })).statusCode, 400);
  assert.equal(authFailures.peek("127.0.0.1").allowed, false);
  const blocked = await post(good);
  assert.equal(blocked.statusCode, 429);
  assert.equal(signUp.mock.callCount(), 4, "blocked before the service runs");

  for (const payload of [
    {},
    { invite: "x", username: "u" },
    { ...good, role: "admin" },
    { ...good, invite: "" },
    { ...good, password: 12345 },
  ]) {
    const response = await api.inject({
      method: "POST",
      url: "/api/v1/auth/signup",
      remoteAddress: "10.9.9.9",
      payload,
    });
    assert.equal(response.statusCode, 400, JSON.stringify(payload));
  }
  assert.equal(signUp.mock.callCount(), 4);
});

test("admins list accounts and manage signup links; the token is shown once and audited", async (t) => {
  const events = [];
  const created = t.mock.fn(async () => ({
    link: signupLink,
    token: "hubi_one_time",
  }));
  const revokeSignupLink = t.mock.fn(async (id) => id === signupLink.id);
  const api = serverWith(t, {
    platform: platformService({
      list: async () => [
        overviewOf(userPrincipal.account),
        overviewOf(adminPrincipal.account),
      ],
    }),
    accounts: accountService({
      createSignupLink: created,
      listSignupLinks: async () => [signupLink],
      revokeSignupLink,
    }),
    audit: {
      record: async (e) => events.push(e),
      list: async () => ({ events: [], nextCursor: null }),
    },
  });
  const admin = { cookie: adminCookie, "x-csrf-token": csrf };

  const accounts = await api.inject({
    url: "/api/v1/admin/accounts",
    headers: admin,
  });
  assert.equal(accounts.statusCode, 200);
  assert.equal(accounts.headers["cache-control"], "no-store");
  assert.deepEqual(
    accounts.json().accounts.map((a) => [a.username, a.role, a.status]),
    [
      ["alice", "user", "active"],
      ["root", "admin", "active"],
    ],
  );
  assert.equal(JSON.stringify(accounts.json()).includes("password"), false);

  const create = await api.inject({
    method: "POST",
    url: "/api/v1/admin/signup-links",
    headers: admin,
    payload: { label: "friends", maxUses: 5, ttlDays: 7 },
  });
  assert.equal(create.statusCode, 201);
  assert.equal(create.headers["cache-control"], "no-store");
  assert.equal(create.json().token, "hubi_one_time");
  assert.equal(create.json().link.label, "friends");
  assert.deepEqual(created.mock.calls[0].arguments, [
    adminId,
    { label: "friends", maxUses: 5, ttlDays: 7 },
  ]);
  const bad = await api.inject({
    method: "POST",
    url: "/api/v1/admin/signup-links",
    headers: admin,
    payload: { maxUses: "5", extra: 1 },
  });
  assert.equal(bad.statusCode, 400);

  const listed = await api.inject({
    url: "/api/v1/admin/signup-links",
    headers: admin,
  });
  assert.equal(listed.statusCode, 200);
  assert.equal(listed.json().links[0].id, signupLink.id);
  assert.equal(listed.json().links[0].useCount, 0);
  assert.equal(listed.body.includes("hubi_"), false, "list never has tokens");
  assert.equal("token" in listed.json().links[0], false);

  const revoke = (id) =>
    api.inject({
      method: "DELETE",
      url: `/api/v1/admin/signup-links/${id}`,
      headers: admin,
    });
  assert.equal((await revoke(signupLink.id)).statusCode, 204);
  const missing = await revoke("eeeeeeee-eeee-4eee-8eee-000000000000");
  assert.equal(missing.statusCode, 404);

  assert.deepEqual(
    events.map((e) => [e.action, e.actorType, e.actorId, e.targetId]),
    [
      ["signup_link.created", "account", adminId, signupLink.id],
      ["signup_link.revoked", "account", adminId, signupLink.id],
    ],
  );
  assert.equal(JSON.stringify(events).includes("hubi_one_time"), false);
});

const memberRecord = {
  accountId: otherUserId,
  username: "bob",
  role: "member",
  joinedAt: createdAt,
};
const memberDto = { ...memberRecord, joinedAt: createdAt.toISOString() };
const memberUrl = `/api/v1/channels/${channelId}/members/${otherUserId}`;

test("member routes need a session and CSRF on every state change", async (t) => {
  const members = {
    list: t.mock.fn(async () => [memberRecord]),
    setRole: t.mock.fn(async () => memberRecord),
    remove: t.mock.fn(async () => {}),
    leave: t.mock.fn(async () => {}),
  };
  const api = serverWith(t, { members });
  const requests = [
    ["GET", `/api/v1/channels/${channelId}/members`, undefined],
    ["PATCH", memberUrl, { role: "viewer" }],
    ["DELETE", memberUrl, undefined],
    ["POST", `/api/v1/channels/${channelId}/leave`, undefined],
  ];
  for (const [method, url, payload] of requests) {
    const anonymous = await api.inject({ method, url, payload });
    assert.equal(anonymous.statusCode, 401, `${method} ${url}`);
    if (method !== "GET") {
      const noCsrf = await api.inject({
        method,
        url,
        payload,
        headers: { cookie: sessionCookie },
      });
      assert.equal(noCsrf.statusCode, 403, `${method} ${url}`);
      const wrongCsrf = await api.inject({
        method,
        url,
        payload,
        headers: { cookie: sessionCookie, "x-csrf-token": "nope" },
      });
      assert.equal(wrongCsrf.statusCode, 403, `${method} ${url}`);
    }
  }
  for (const fn of Object.values(members)) {
    assert.equal(fn.mock.callCount(), 0);
  }

  // Listing is a read: no CSRF header needed.
  const listed = await api.inject({
    url: `/api/v1/channels/${channelId}/members`,
    headers: { cookie: sessionCookie },
  });
  assert.equal(listed.statusCode, 200);
  assert.equal(listed.headers["cache-control"], "no-store");
  assert.deepEqual(listed.json(), { members: [memberDto] });
});

test("member routes pass the caller's account id first and audit with the account actor", async (t) => {
  const members = {
    list: t.mock.fn(async () => [memberRecord]),
    setRole: t.mock.fn(async () => ({ ...memberRecord, role: "viewer" })),
    remove: t.mock.fn(async () => {}),
    leave: t.mock.fn(async () => {}),
  };
  const events = [];
  const api = serverWith(t, {
    members,
    audit: {
      record: async (event) => void events.push(event),
      list: async () => ({ events: [], nextCursor: null }),
    },
  });
  for (const [cookie, caller] of [
    [sessionCookie, userId],
    [otherCookie, otherUserId],
  ]) {
    const headers = { cookie, "x-csrf-token": csrf };
    await api.inject({
      url: `/api/v1/channels/${channelId}/members`,
      headers,
    });
    const patched = await api.inject({
      method: "PATCH",
      url: memberUrl,
      headers,
      payload: { role: "viewer" },
    });
    assert.equal(patched.statusCode, 200);
    assert.equal(patched.headers["cache-control"], "no-store");
    assert.deepEqual(patched.json(), { ...memberDto, role: "viewer" });
    const removed = await api.inject({
      method: "DELETE",
      url: memberUrl,
      headers,
    });
    assert.equal(removed.statusCode, 204);
    assert.equal(removed.body, "");
    const left = await api.inject({
      method: "POST",
      url: `/api/v1/channels/${channelId}/leave`,
      headers,
    });
    assert.equal(left.statusCode, 204);
    assert.equal(left.body, "");

    assert.equal(members.list.mock.calls.at(-1).arguments[0], caller);
    assert.deepEqual(members.list.mock.calls.at(-1).arguments, [
      caller,
      channelId,
    ]);
    assert.deepEqual(members.setRole.mock.calls.at(-1).arguments, [
      caller,
      channelId,
      otherUserId,
      "viewer",
    ]);
    assert.deepEqual(members.remove.mock.calls.at(-1).arguments, [
      caller,
      channelId,
      otherUserId,
    ]);
    assert.deepEqual(members.leave.mock.calls.at(-1).arguments, [
      caller,
      channelId,
    ]);
  }

  assert.deepEqual(
    events
      .slice(0, 3)
      .map((e) => [
        e.action,
        e.actorType,
        e.actorId,
        e.actorLabel,
        e.targetType,
        e.targetId,
      ]),
    [
      [
        "channel.member_role_changed",
        "account",
        userId,
        "alice",
        "channel",
        channelId,
      ],
      [
        "channel.member_removed",
        "account",
        userId,
        "alice",
        "channel",
        channelId,
      ],
      ["channel.member_left", "account", userId, "alice", "channel", channelId],
    ],
  );
  assert.deepEqual(events[0].details, {
    memberId: otherUserId,
    role: "viewer",
  });
  assert.deepEqual(events[1].details, { memberId: otherUserId });
  assert.equal(events[3].actorId, otherUserId);
  const text = JSON.stringify(events);
  for (const secret of [csrf, "hubs_token", "hubs_other"]) {
    assert.ok(!text.includes(secret), `audit leaked ${secret}`);
  }
});

test("member routes validate params and a strict role body before the service runs", async (t) => {
  const members = {
    list: t.mock.fn(async () => []),
    setRole: t.mock.fn(async () => memberRecord),
    remove: t.mock.fn(async () => {}),
    leave: t.mock.fn(async () => {}),
  };
  const api = serverWith(t, { members });
  const headers = asUser();
  const long = "x".repeat(37);
  for (const payload of [
    {},
    { role: 5 },
    { role: "x".repeat(21) },
    { role: "viewer", extra: true },
    { role: "viewer", accountId: userId },
    "viewer",
  ]) {
    const response = await api.inject({
      method: "PATCH",
      url: memberUrl,
      headers,
      payload,
    });
    assert.equal(response.statusCode, 400, JSON.stringify(payload));
  }
  for (const [method, url, payload] of [
    ["GET", `/api/v1/channels/${long}/members`],
    [
      "PATCH",
      `/api/v1/channels/${long}/members/${otherUserId}`,
      { role: "viewer" },
    ],
    [
      "PATCH",
      `/api/v1/channels/${channelId}/members/${long}`,
      { role: "viewer" },
    ],
    ["DELETE", `/api/v1/channels/${long}/members/${otherUserId}`],
    ["DELETE", `/api/v1/channels/${channelId}/members/${long}`],
    ["POST", `/api/v1/channels/${long}/leave`],
  ]) {
    const response = await api.inject({ method, url, payload, headers });
    assert.equal(response.statusCode, 400, `${method} ${url}`);
  }
  for (const fn of Object.values(members)) {
    assert.equal(fn.mock.callCount(), 0);
  }
});

test("member service errors map to 400, 403 and 404 and are not audited", async (t) => {
  for (const [error, status] of [
    [new InputError("bad role"), 400],
    [new ForbiddenError("owners only"), 403],
    [new NotFoundError("Channel not found."), 404],
  ]) {
    const fail = async () => {
      throw error;
    };
    const events = [];
    const api = serverWith(t, {
      members: { list: fail, setRole: fail, remove: fail, leave: fail },
      audit: {
        record: async (event) => void events.push(event),
        list: async () => ({ events: [], nextCursor: null }),
      },
    });
    const headers = asUser();
    for (const [method, url, payload] of [
      ["GET", `/api/v1/channels/${channelId}/members`],
      ["PATCH", memberUrl, { role: "viewer" }],
      ["DELETE", memberUrl],
      ["POST", `/api/v1/channels/${channelId}/leave`],
    ]) {
      const response = await api.inject({ method, url, payload, headers });
      assert.equal(response.statusCode, status, `${method} ${url}`);
      assert.equal(response.json().error.message, error.message);
    }
    assert.deepEqual(events, []);
  }
});

const viewDevicePath = `/api/v1/devices/${deviceId}`;
const viewChannelPath = `${viewDevicePath}/channels/${channelId}/messages`;

test("view-as-device returns 404 for a device the account may not view, on all three routes", async (t) => {
  const viewAsDevice = t.mock.fn(async () => null);
  const readAsDevice = t.mock.fn(async () => ({
    messages: [],
    nextCursor: null,
  }));
  const publish = t.mock.fn(async () => messageRecord);
  const channelsFor = t.mock.fn(async () => []);
  const api = serverWith(t, {
    access: {
      assign: async () => {},
      unassign: async () => {},
      list: async () => [],
      channelsFor,
      viewAsDevice,
    },
    messages: {
      publish,
      readAsDevice,
      readAsMember: async () => ({ messages: [], nextCursor: null }),
    },
  });
  const headers = asUser();
  for (const [method, url, payload] of [
    ["GET", `${viewDevicePath}/session`],
    ["GET", viewChannelPath],
    ["POST", viewChannelPath, { payload: { text: "x" } }],
  ]) {
    const response = await api.inject({ method, url, payload, headers });
    assert.equal(response.statusCode, 404, `${method} ${url}`);
    assert.equal(response.json().error.message, "Device not found.");
  }
  assert.equal(viewAsDevice.mock.callCount(), 3);
  assert.equal(channelsFor.mock.callCount(), 0);
  assert.equal(readAsDevice.mock.callCount(), 0);
  assert.equal(publish.mock.callCount(), 0);
});

test("view-as-device needs a session, and publishing needs CSRF", async (t) => {
  const viewAsDevice = t.mock.fn(async () =>
    devicePrincipal(["channel:read", "channel:publish"]),
  );
  const publish = t.mock.fn(async () => messageRecord);
  const api = serverWith(t, {
    access: {
      assign: async () => {},
      unassign: async () => {},
      list: async () => [],
      channelsFor: async () => [],
      viewAsDevice,
    },
    messages: {
      publish,
      readAsDevice: async () => ({ messages: [], nextCursor: null }),
      readAsMember: async () => ({ messages: [], nextCursor: null }),
    },
  });
  for (const [method, url, payload] of [
    ["GET", `${viewDevicePath}/session`],
    ["GET", viewChannelPath],
    ["POST", viewChannelPath, { payload: { text: "x" } }],
  ]) {
    const response = await api.inject({ method, url, payload });
    assert.equal(response.statusCode, 401, `${method} ${url}`);
  }
  for (const headers of [
    { cookie: sessionCookie },
    { cookie: sessionCookie, "x-csrf-token": "nope" },
  ]) {
    const response = await api.inject({
      method: "POST",
      url: viewChannelPath,
      headers,
      payload: { payload: { text: "x" } },
    });
    assert.equal(response.statusCode, 403);
  }
  assert.equal(viewAsDevice.mock.callCount(), 0);
  assert.equal(publish.mock.callCount(), 0);

  // Reads work with the cookie alone.
  for (const url of [`${viewDevicePath}/session`, viewChannelPath]) {
    const response = await api.inject({
      url,
      headers: { cookie: sessionCookie },
    });
    assert.equal(response.statusCode, 200, url);
    assert.equal(response.headers["cache-control"], "no-store");
  }
});

test("view-as-device forwards the viewed principal and only the session's account and path device id", async (t) => {
  const principal = devicePrincipal(["channel:read", "channel:publish"]);
  const viewAsDevice = t.mock.fn(async () => principal);
  const readAsDevice = t.mock.fn(async () => ({
    messages: [messageRecord],
    nextCursor: "41",
  }));
  const publish = t.mock.fn(async () => messageRecord);
  const api = serverWith(t, {
    access: {
      assign: async () => {},
      unassign: async () => {},
      list: async () => [],
      channelsFor: async () => [],
      viewAsDevice,
    },
    messages: {
      publish,
      readAsDevice,
      readAsMember: async () => ({ messages: [], nextCursor: null }),
    },
  });

  for (const [cookie, account] of [
    [sessionCookie, userId],
    [otherCookie, otherUserId],
  ]) {
    // Whatever the request says about owners, the service sees the session.
    const read = await api.inject({
      url: `${viewChannelPath}?limit=2&before=50&after=3&peek=true&ownerId=${otherUserId}`,
      headers: { cookie },
    });
    assert.equal(read.statusCode, 400, "unknown query field is refused");
    const ok = await api.inject({
      url: `${viewChannelPath}?limit=2&before=50&after=3&peek=true`,
      headers: { cookie },
    });
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.json().nextCursor, "41");
    assert.deepEqual(viewAsDevice.mock.calls.at(-1).arguments, [
      account,
      deviceId,
    ]);
    assert.deepEqual(readAsDevice.mock.calls.at(-1).arguments, [
      principal,
      channelId,
      { limit: 2, before: "50", after: "3", peek: true },
    ]);

    const posted = await api.inject({
      method: "POST",
      url: viewChannelPath,
      headers: { cookie, "x-csrf-token": csrf },
      payload: { payload: { text: "hi" } },
    });
    assert.equal(posted.statusCode, 201);
    assert.equal(posted.json().id, messageRecord.id);
    assert.deepEqual(viewAsDevice.mock.calls.at(-1).arguments, [
      account,
      deviceId,
    ]);
    assert.deepEqual(publish.mock.calls.at(-1).arguments, [
      principal,
      channelId,
      { text: "hi" },
      undefined,
    ]);
  }

  const bare = await api.inject({
    url: viewChannelPath,
    headers: { cookie: sessionCookie },
  });
  assert.equal(bare.statusCode, 200);
  assert.deepEqual(readAsDevice.mock.calls.at(-1).arguments[2], {});

  for (const [method, url, payload] of [
    ["GET", `${viewChannelPath}?limit=x`],
    ["GET", `${viewChannelPath}?before=abc`],
    ["GET", `${viewChannelPath}?peek=maybe`],
    ["POST", viewChannelPath, {}],
    ["POST", viewChannelPath, { payload: 1, extra: true }],
    ["GET", `/api/v1/devices/${"x".repeat(37)}/session`],
  ]) {
    const response = await api.inject({
      method,
      url,
      payload,
      headers: asUser(),
    });
    assert.equal(response.statusCode, 400, `${method} ${url}`);
  }
});

test("view-as-device publishing is rate limited per device id", async (t) => {
  let now = 0;
  const publishLimit = new TokenBucketLimiter({
    capacity: 2,
    refillPerSecond: 1,
    now: () => now,
  });
  const idle = () =>
    new TokenBucketLimiter({
      capacity: 100,
      refillPerSecond: 1,
      now: () => now,
    });
  const publish = t.mock.fn(async () => messageRecord);
  const principal = devicePrincipal(["channel:publish"]);
  const api = serverWith(t, {
    limits: { login: idle(), authFailures: idle(), publish: publishLimit },
    access: {
      assign: async () => {},
      unassign: async () => {},
      list: async () => [],
      channelsFor: async () => [],
      viewAsDevice: async () => principal,
    },
    messages: {
      publish,
      readAsDevice: async () => ({ messages: [], nextCursor: null }),
      readAsMember: async () => ({ messages: [], nextCursor: null }),
    },
  });
  const post = () =>
    api.inject({
      method: "POST",
      url: viewChannelPath,
      headers: asUser(),
      payload: { payload: { text: "x" } },
    });
  assert.equal((await post()).statusCode, 201);
  assert.equal((await post()).statusCode, 201);
  const limited = await post();
  assert.equal(limited.statusCode, 429);
  assert.equal(limited.headers["retry-after"], "1");
  assert.equal(limited.json().error.code, "rate_limited");
  assert.equal(publish.mock.callCount(), 2);
  // Keyed by device id, not by credential or account.
  assert.equal(publishLimit.peek(`view:${deviceId}`).allowed, false);
  assert.equal(publishLimit.peek(credentialId).allowed, true);
  now += 1000;
  assert.equal((await post()).statusCode, 201);
});

test("device session replies flag read-only channels", async (t) => {
  const second = {
    ...channelRecord,
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    name: "alerts",
  };
  const withReadOnly = {
    ...devicePrincipal(["channel:read"]),
    readOnlyChannelIds: [second.id],
  };
  const channelsFor = async () => [channelRecord, second];
  const api = serverWith(t, {
    credentials: {
      authenticate: async (token) =>
        token === "hubt_good" ? withReadOnly : null,
      issue: async () => null,
      revoke: async () => false,
      list: async () => [],
      update: async () => null,
    },
    access: {
      assign: async () => {},
      unassign: async () => {},
      list: async () => [],
      channelsFor,
      viewAsDevice: async () => withReadOnly,
    },
  });
  const flags = (response) =>
    response.json().channels.map((c) => [c.id, c.readOnly]);
  const expected = [
    [channelRecord.id, false],
    [second.id, true],
  ];

  const login = await api.inject({
    method: "POST",
    url: "/api/v1/device/login",
    payload: { deviceName: device.name, token: "hubt_good" },
  });
  assert.equal(login.statusCode, 200);
  assert.deepEqual(flags(login), expected);

  const mine = await api.inject({
    url: "/api/v1/devices/me/channels",
    headers: { authorization: "Bearer hubt_good" },
  });
  assert.deepEqual(flags(mine), expected);

  const viewed = await api.inject({
    url: `${viewDevicePath}/session`,
    headers: { cookie: sessionCookie },
  });
  assert.equal(viewed.statusCode, 200);
  assert.equal(viewed.json().device.id, deviceId);
  assert.deepEqual(viewed.json().scopes, ["channel:read"]);
  assert.deepEqual(flags(viewed), expected);

  // Principals without the field (no read-only grants) show false everywhere.
  const plain = serverWith(t, {
    access: {
      assign: async () => {},
      unassign: async () => {},
      list: async () => [],
      channelsFor,
      viewAsDevice: async () => devicePrincipal(["channel:read"]),
    },
  });
  const unflagged = await plain.inject({
    url: `${viewDevicePath}/session`,
    headers: { cookie: sessionCookie },
  });
  assert.deepEqual(flags(unflagged), [
    [channelRecord.id, false],
    [second.id, false],
  ]);

  // Without channel:read the viewed session lists nothing.
  const noRead = serverWith(t, {
    access: {
      assign: async () => {},
      unassign: async () => {},
      list: async () => [],
      channelsFor,
      viewAsDevice: async () => devicePrincipal(["channel:publish"]),
    },
  });
  const empty = await noRead.inject({
    url: `${viewDevicePath}/session`,
    headers: { cookie: sessionCookie },
  });
  assert.deepEqual(empty.json().channels, []);
});

test("a device with channel:read can list who is in a channel it can read", async (t) => {
  const principal = devicePrincipal(["channel:read"]);
  const authorizeChannel = t.mock.fn(async (_auth, id) => ({
    ...channelRecord,
    id,
  }));
  const members = {
    list: t.mock.fn(async () => []),
    listForChannel: t.mock.fn(async () => [memberRecord]),
    setRole: async () => memberRecord,
    remove: async () => {},
    leave: async () => {},
  };
  const api = serverWith(t, {
    credentials: {
      authenticate: async (token) => (token === "hubt_good" ? principal : null),
      issue: async () => null,
      revoke: async () => false,
      list: async () => [],
      update: async () => null,
    },
    members,
    messages: {
      publish: async () => messageRecord,
      readAsDevice: async () => ({ messages: [], nextCursor: null }),
      readAsMember: async () => ({ messages: [], nextCursor: null }),
      authorizeChannel,
    },
  });
  const url = `/api/v1/channels/${channelId}/members`;
  const ok = await api.inject({
    url,
    headers: { authorization: "Bearer hubt_good" },
  });
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(ok.json(), { members: [memberDto] });
  assert.equal(authorizeChannel.mock.callCount(), 1);
  assert.equal(members.list.mock.callCount(), 0);

  const bad = await api.inject({
    url,
    headers: { authorization: "Bearer hubt_wrong" },
  });
  assert.equal(bad.statusCode, 401);
});

const reportRecord = {
  id: "99999999-9999-4999-8999-999999999999",
  channelId,
  ownerUsername: "alice",
  memberCount: 3,
  messageCount: 40,
  reporterUsername: "bob",
  reason: "spam",
  status: "open",
  createdAt,
  resolvedAt: null,
};

test("platform admin routes: admin only, CSRF on changes, own-account guards live in the service", async (t) => {
  const setStatus = t.mock.fn(async (_actor, _id, status) =>
    overviewOf({ ...userPrincipal.account, status }),
  );
  const setQuotas = t.mock.fn(async () =>
    overviewOf(userPrincipal.account, { maxDevices: 3 }),
  );
  const deleteAccount = t.mock.fn(async () => ({
    account: userPrincipal.account,
    channelIds: [channelId],
  }));
  const stats = t.mock.fn(async () => ({
    accounts: {
      total: 2,
      active: 2,
      suspended: 0,
      admins: 1,
      signupsLast7Days: 1,
      signupsLast30Days: 2,
      activeLast7Days: 2,
    },
    devices: { total: 4, active: 4 },
    channels: { total: 2, active: 2, encrypted: 1, chat: 1, json: 1 },
    guests: 0,
    messages: 12,
    messagesLast24h: 3,
    openReports: 1,
    openInvitations: 1,
    daily: [{ date: "2026-12-14", signups: 1, messages: 3, signIns: 2 }],
    events24h: [{ action: "account.login.succeeded", count: 5 }],
  }));
  const resolveReport = t.mock.fn(async () => ({
    report: { ...reportRecord, status: "actioned" },
    disabledChannelId: channelId,
  }));
  const createResetLink = t.mock.fn(async () => ({
    token: "hubr_secret",
    expiresAt: createdAt,
    username: "alice",
  }));
  const channelDisabled = t.mock.fn();
  const events = [];
  const api = serverWith(t, {
    platform: platformService({
      setStatus,
      setQuotas,
      deleteAccount,
      stats,
      listReports: async () => [reportRecord],
      resolveReport,
    }),
    accounts: accountService({ createResetLink }),
    live: {
      credentialRevoked: () => {},
      deviceDisabled: () => {},
      channelDisabled,
    },
    audit: {
      record: async (e) => events.push(e),
      list: async () => ({ events: [], nextCursor: null }),
    },
  });
  const accountUrl = `/api/v1/admin/accounts/${userId}`;
  const routes = [
    ["GET", "/api/v1/admin/stats", false, 200],
    ["GET", "/api/v1/admin/reports", false, 200],
    ["PATCH", accountUrl, { status: "disabled" }, 200],
    ["POST", `${accountUrl}/reset-link`, {}, 201],
    ["DELETE", accountUrl, undefined, 204],
    [
      "POST",
      `/api/v1/admin/reports/${reportRecord.id}/resolve`,
      { action: "disable_channel" },
      200,
    ],
  ];
  const send = ([method, url, payload], headers) =>
    api.inject({ method, url, headers, payload });
  for (const route of routes) {
    const label = `${route[0]} ${route[1]}`;
    assert.equal((await send(route, {})).statusCode, 401, label);
    assert.equal(
      (await send(route, asUser())).statusCode,
      403,
      `${label} user`,
    );
    if (route[0] !== "GET") {
      assert.equal(
        (await send(route, { cookie: adminCookie })).statusCode,
        403,
        `${label} without CSRF`,
      );
    }
  }
  for (const fn of [
    setStatus,
    setQuotas,
    deleteAccount,
    stats,
    resolveReport,
    createResetLink,
  ]) {
    assert.equal(fn.mock.callCount(), 0, "no service ran before the checks");
  }
  const admin = { cookie: adminCookie, "x-csrf-token": csrf };
  for (const route of routes) {
    const res = await send(route, admin);
    assert.equal(res.statusCode, route[3], `${route[0]} ${route[1]}`);
  }
  assert.equal(setStatus.mock.calls[0].arguments[0], adminId);
  assert.deepEqual(
    channelDisabled.mock.calls.map((c) => c.arguments[0]),
    [channelId, channelId],
  );
  const actions = events.map((e) => e.action);
  assert.deepEqual(actions, [
    "account.suspended",
    "account.reset_link_created",
    "account.deleted",
    "report.resolved",
  ]);
  // The reset secret and the report reason never reach the audit trail.
  assert.equal(JSON.stringify(events).includes("hubr_secret"), false);

  // Limits go through their own service call and their own audit event.
  const quota = await send(
    ["PATCH", accountUrl, { maxDevices: 3, maxChannels: null }],
    admin,
  );
  assert.equal(quota.statusCode, 200);
  assert.deepEqual(setQuotas.mock.calls[0].arguments, [
    userId,
    { maxDevices: 3, maxChannels: null },
  ]);
  assert.equal(events.at(-1).action, "account.quota_changed");
  assert.equal((await send(["PATCH", accountUrl, {}], admin)).statusCode, 400);

  const listed = await send(["GET", "/api/v1/admin/reports"], admin);
  const keys = Object.keys(listed.json().reports[0]);
  assert.deepEqual(keys.sort(), [
    "channelId",
    "createdAt",
    "id",
    "memberCount",
    "messageCount",
    "ownerUsername",
    "reason",
    "reporterUsername",
    "resolvedAt",
    "status",
  ]);
});

test("reset links: a bad link or a weak password is a clean 400, success is 204", async (t) => {
  const resetPassword = t.mock.fn(async (token) =>
    token === "hubr_good" ? userPrincipal.account : null,
  );
  const api = serverWith(t, { accounts: accountService({ resetPassword }) });
  const post = (payload) =>
    api.inject({ method: "POST", url: "/api/v1/auth/reset", payload });
  const bad = await post({ token: "hubr_bad", password: "x".repeat(12) });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.headers["set-cookie"], undefined);
  const ok = await post({ token: "hubr_good", password: "x".repeat(12) });
  assert.equal(ok.statusCode, 204);
  assert.equal(ok.headers["set-cookie"], undefined, "no sign-in; log in again");
  assert.equal((await post({ token: "hubr_good" })).statusCode, 400);
});

test("a member can report a channel; it needs a session and CSRF", async (t) => {
  const report = t.mock.fn(async () => {});
  const events = [];
  const api = serverWith(t, {
    platform: platformService({ report }),
    audit: {
      record: async (e) => events.push(e),
      list: async () => ({ events: [], nextCursor: null }),
    },
  });
  const url = `/api/v1/channels/${channelId}/report`;
  const payload = { reason: "spam" };
  assert.equal(
    (await api.inject({ method: "POST", url, payload })).statusCode,
    401,
  );
  assert.equal(
    (
      await api.inject({
        method: "POST",
        url,
        payload,
        headers: { cookie: sessionCookie },
      })
    ).statusCode,
    403,
  );
  const ok = await api.inject({
    method: "POST",
    url,
    payload,
    headers: { cookie: sessionCookie, "x-csrf-token": csrf },
  });
  assert.equal(ok.statusCode, 204);
  assert.deepEqual(report.mock.calls[0].arguments, [userId, channelId, "spam"]);
  assert.equal(events[0].action, "channel.reported");
  assert.equal(JSON.stringify(events).includes("spam"), false);
});

test("pairing codes: the owner asks (session + CSRF), the device trades them in publicly", async (t) => {
  const create = t.mock.fn(async () => ({
    code: "ABCD-EFGH",
    expiresAt: createdAt,
  }));
  const redeem = t.mock.fn(async (code) =>
    code === "ABCD-EFGH"
      ? {
          deviceName: "Phone",
          token: "hubt_secret.token",
          scopes: ["channel:read"],
          expiresAt: createdAt,
        }
      : null,
  );
  const events = [];
  const api = serverWith(t, {
    pairing: pairingService({ create, redeem }),
    audit: {
      record: async (e) => events.push(e),
      list: async () => ({ events: [], nextCursor: null }),
    },
  });
  const url = `/api/v1/devices/${deviceId}/pairing-code`;
  assert.equal(
    (await api.inject({ method: "POST", url, payload: {} })).statusCode,
    401,
  );
  assert.equal(
    (
      await api.inject({
        method: "POST",
        url,
        payload: {},
        headers: { cookie: sessionCookie },
      })
    ).statusCode,
    403,
  );
  assert.equal(create.mock.callCount(), 0);

  const made = await api.inject({
    method: "POST",
    url,
    payload: { scopes: ["channel:read"], ttlDays: 30 },
    headers: { cookie: sessionCookie, "x-csrf-token": csrf },
  });
  assert.equal(made.statusCode, 201);
  assert.equal(made.headers["cache-control"], "no-store");
  assert.deepEqual(made.json(), {
    code: "ABCD-EFGH",
    expiresAt: createdAt.toISOString(),
  });
  // The account id comes from the session, never the request.
  assert.deepEqual(create.mock.calls[0].arguments, [
    userId,
    deviceId,
    { scopes: ["channel:read"], ttlDays: 30 },
  ]);

  const bad = await api.inject({
    method: "POST",
    url: "/api/v1/pair",
    payload: { code: "NOPE" },
  });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.headers["set-cookie"], undefined);
  const ok = await api.inject({
    method: "POST",
    url: "/api/v1/pair",
    payload: { code: "ABCD-EFGH" },
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.headers["cache-control"], "no-store");
  assert.equal(ok.json().token, "hubt_secret.token");
  assert.equal(ok.json().deviceName, "Phone");

  assert.deepEqual(
    events.map((e) => e.action),
    ["device.pairing_code_created", "device.paired"],
  );
  const trail = JSON.stringify(events);
  assert.equal(
    trail.includes("ABCD"),
    false,
    "the code never enters the audit trail",
  );
  assert.equal(trail.includes("hubt_secret"), false);
});

test("redeeming codes is rate limited per address like sign-in", async (t) => {
  const api = serverWith(t, {
    limits: {
      login: new TokenBucketLimiter({ capacity: 2, refillPerSecond: 0.0001 }),
      authFailures: new TokenBucketLimiter({
        capacity: 50,
        refillPerSecond: 1,
      }),
      publish: new TokenBucketLimiter({ capacity: 50, refillPerSecond: 1 }),
    },
  });
  const post = () =>
    api.inject({
      method: "POST",
      url: "/api/v1/pair",
      payload: { code: "ZZZZ-ZZZZ" },
    });
  assert.equal((await post()).statusCode, 400);
  assert.equal((await post()).statusCode, 400);
  const limited = await post();
  assert.equal(limited.statusCode, 429);
  assert.ok(limited.headers["retry-after"]);
});

test("signup also creates a welcome chat, and a failure there never blocks the signup", async (t) => {
  const signUp = async (_invite, username) => ({
    account: accountPrincipal("n1", username, "user").account,
    session: { id: "s-new", csrfToken: csrf },
    token: "hubs_new",
  });
  const create = t.mock.fn(async (owner, input) => ({
    ...channelRecord,
    name: input.name,
  }));
  const events = [];
  const body = {
    invite: "hubi_ok",
    username: "newbie",
    password: "pw-pw-pw-pw",
  };
  const api = serverWith(t, {
    accounts: accountService({ signUp }),
    channels: { ...serverChannels(), create },
    audit: {
      record: async (e) => events.push(e),
      list: async () => ({ events: [], nextCursor: null }),
    },
  });
  const ok = await api.inject({
    method: "POST",
    url: "/api/v1/auth/signup",
    payload: body,
  });
  assert.equal(ok.statusCode, 201);
  assert.deepEqual(create.mock.calls[0].arguments, [
    "n1",
    { type: "chat", name: "General" },
  ]);
  assert.equal(events.at(-1).action, "channel.created");
  assert.equal(events.at(-1).details.welcome, true);

  const broken = serverWith(t, {
    accounts: accountService({ signUp }),
    channels: {
      ...serverChannels(),
      create: async () => {
        throw new Error("quota or storage problem");
      },
    },
  });
  const still = await broken.inject({
    method: "POST",
    url: "/api/v1/auth/signup",
    payload: body,
  });
  assert.equal(still.statusCode, 201);
  assert.match(still.headers["set-cookie"], /hub_session=hubs_new/);
});
