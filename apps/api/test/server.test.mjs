import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { URL } from "node:url";
import process from "node:process";
import { InputError } from "@hub/application";
import { buildServer } from "../dist/server.js";

const createdAt = new Date("2026-12-01T00:00:00Z");
const deviceId = "11111111-1111-4111-8111-111111111111";
const credentialId = "33333333-3333-4333-8333-333333333333";
const csrf = "csrf-token-value";
const adminCookie = "hub_admin_session=hubs_token";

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
  device,
  credential: credential(scopes),
});
const adminPrincipal = {
  admin: { id: "a1", username: "root", status: "active", createdAt },
  session: { id: "s1", csrfToken: csrf },
};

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
      update: async (_id, patch) => ({ ...device, ...patch }),
    },
    access: {
      assign: async () => {},
      unassign: async () => {},
      list: async () => [],
      channelsFor: async () => [],
    },
    channels: {
      create: async () => channelRecord,
      list: async () => [channelRecord],
      disable: async () => channelRecord,
      update: async (_id, patch) => ({ ...channelRecord, ...patch }),
    },
    messages: {
      publish: async () => messageRecord,
      readAsDevice: async () => ({
        messages: [messageRecord],
        nextCursor: null,
      }),
      readAsAdmin: async () => ({
        messages: [messageRecord],
        nextCursor: null,
      }),
    },
    admin: {
      login: async () => null,
      authenticate: async (token) =>
        token === "hubs_token" ? adminPrincipal : null,
      logout: async () => {},
    },
    cookieSecure: false,
    ...overrides,
  });
  t.after(() => api.close());
  return api;
}

const asAdmin = (extra = {}) => ({
  cookie: adminCookie,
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
    "/docs/api",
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
  for (const path of [
    "/api/v1/missing",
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
  assert.equal((await api.inject("/api/v1/admin/me")).statusCode, 401);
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
  const response = await api.inject({ url, headers: asAdmin() });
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
      admin: { login: async (_user, password) => {
        throw Object.assign(new Error(password + " postgresql://user:DB_CANARY@host/db"), {code: "ECONNREFUSED"});
      } },
    });
    const res = await api.inject({
      method: "POST",
      url: "/api/v1/admin/login?value=QUERY_CANARY",
      headers: {authorization:"Bearer TOKEN_CANARY", cookie:"hub_admin_session=COOKIE_CANARY", "x-csrf-token":"CSRF_CANARY"},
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

test("admin login sets a hardened session cookie and returns the CSRF token", async (t) => {
  const login = t.mock.fn(async () => ({
    admin: adminPrincipal.admin,
    session: adminPrincipal.session,
    token: "hubs_token",
  }));
  for (const cookieSecure of [false, true]) {
    const api = serverWith(t, {
      admin: { ...serverAdmin(), login },
      cookieSecure,
    });
    const response = await api.inject({
      method: "POST",
      url: "/api/v1/admin/login",
      payload: { username: "root", password: "a long enough password" },
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.deepEqual(response.json(), {
      admin: { id: "a1", username: "root" },
      csrfToken: csrf,
    });
    const cookie = response.headers["set-cookie"];
    assert.match(cookie, /^hub_admin_session=hubs_token;/);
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
    "root",
    "a long enough password",
    { ip: "127.0.0.1" },
  ]);
});

function serverAdmin() {
  return {
    login: async () => null,
    authenticate: async (token) =>
      token === "hubs_token" ? adminPrincipal : null,
    logout: async () => {},
  };
}

test("a failed admin login is a generic 401 without a cookie", async (t) => {
  const response = await serverWith(t).inject({
    method: "POST",
    url: "/api/v1/admin/login",
    payload: { username: "root", password: "wrong" },
  });
  assert.equal(response.statusCode, 401);
  assert.equal(response.headers["set-cookie"], undefined);
  assert.equal(response.json().error.message, "Invalid username or password.");
});

test("login input is validated strictly instead of coerced or stripped", async (t) => {
  const login = t.mock.fn(async () => null);
  const api = serverWith(t, { admin: { ...serverAdmin(), login } });
  const post = (payload) =>
    api.inject({ method: "POST", url: "/api/v1/admin/login", payload });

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
    url: "/api/v1/admin/login",
  });
  assert.equal(empty.statusCode, 400);
  assert.equal(login.mock.callCount(), 0);
});

test("admin/me needs the session cookie, found among other cookies", async (t) => {
  const api = serverWith(t);
  const missing = await api.inject("/api/v1/admin/me");
  assert.equal(missing.statusCode, 401);
  const wrong = await api.inject({
    url: "/api/v1/admin/me",
    headers: { cookie: "hub_admin_session=bogus" },
  });
  assert.equal(wrong.statusCode, 401);
  const lookalike = await api.inject({
    url: "/api/v1/admin/me",
    headers: { cookie: "x_hub_admin_session=hubs_token" },
  });
  assert.equal(lookalike.statusCode, 401);

  const ok = await api.inject({
    url: "/api/v1/admin/me",
    headers: { cookie: `theme=dark; ${adminCookie}; other=1` },
  });
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(ok.json(), {
    admin: { id: "a1", username: "root" },
    csrfToken: csrf,
  });
});

test("state-changing admin routes require the session and a matching CSRF token", async (t) => {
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
  assert.equal((await post({ cookie: adminCookie })).statusCode, 403);
  assert.equal(
    (await post({ cookie: adminCookie, "x-csrf-token": "wrong" })).statusCode,
    403,
  );
  assert.equal(register.mock.callCount(), 0);

  const created = await post(asAdmin());
  assert.equal(created.statusCode, 201);
  assert.equal(created.json().id, deviceId);
  assert.deepEqual(register.mock.calls[0].arguments, ["Laptop"]);
});

test("device listing is admin-only and bounds its limit", async (t) => {
  const list = t.mock.fn(async (limit = 50) => {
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
    headers: { cookie: adminCookie },
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().devices[0].id, deviceId);
  assert.deepEqual(list.mock.calls[0].arguments, [5]);

  for (const limit of ["0", "101", "abc", "1.5"]) {
    const bad = await api.inject({
      url: `/api/v1/devices?limit=${limit}`,
      headers: { cookie: adminCookie },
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
    headers: asAdmin(),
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
  const post = (payload, headers = asAdmin()) =>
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
  assert.equal((await post({ deviceId }, asAdmin())).statusCode, 400);
  assert.equal(
    (await post({ deviceId, scopes: ["device:read"] }, { cookie: adminCookie }))
      .statusCode,
    403,
  );
  assert.equal(issue.mock.callCount(), 2);
});

test("credential revoke returns 204 or 404 and needs CSRF", async (t) => {
  const revoke = t.mock.fn(async (id) => id === credentialId);
  const api = serverWith(t, {
    credentials: {
      authenticate: async () => null,
      issue: async () => null,
      revoke,
    },
  });
  const del = (id, headers = asAdmin()) =>
    api.inject({ method: "DELETE", url: `/api/v1/credentials/${id}`, headers });

  assert.equal(
    (await del(credentialId, { cookie: adminCookie })).statusCode,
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
  const api = serverWith(t, { admin: { ...serverAdmin(), logout } });

  const noCsrf = await api.inject({
    method: "POST",
    url: "/api/v1/admin/logout",
    headers: { cookie: adminCookie },
  });
  assert.equal(noCsrf.statusCode, 403);
  assert.equal(logout.mock.callCount(), 0);

  const response = await api.inject({
    method: "POST",
    url: "/api/v1/admin/logout",
    headers: asAdmin(),
  });
  assert.equal(response.statusCode, 204);
  assert.match(
    response.headers["set-cookie"],
    /^hub_admin_session=;.*Max-Age=0/,
  );
  assert.deepEqual(logout.mock.calls[0].arguments, ["s1"]);
});

test("channel management is admin-only, CSRF-protected, and strictly validated", async (t) => {
  const create = t.mock.fn(async (input) => ({ ...channelRecord, ...input }));
  const disable = t.mock.fn(async () => ({
    ...channelRecord,
    status: "disabled",
  }));
  const list = t.mock.fn(async () => [channelRecord]);
  const api = serverWith(t, { channels: { create, list, disable } });
  const post = (payload, headers = asAdmin()) =>
    api.inject({ method: "POST", url: "/api/v1/channels", headers, payload });

  assert.equal((await post({ type: "chat", name: "g" }, {})).statusCode, 401);
  assert.equal(
    (await post({ type: "chat", name: "g" }, { cookie: adminCookie }))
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
  assert.deepEqual(create.mock.calls[0].arguments[0], {
    type: "json",
    name: "sensors",
    retentionCount: 5,
  });

  assert.equal((await api.inject("/api/v1/channels")).statusCode, 401);
  const listed = await api.inject({
    url: "/api/v1/channels?limit=5",
    headers: { cookie: adminCookie },
  });
  assert.equal(listed.statusCode, 200);
  assert.equal(listed.json().channels[0].id, channelId);
  assert.deepEqual(list.mock.calls[0].arguments, [5]);
  assert.equal(
    (
      await api.inject({
        url: "/api/v1/channels?limit=x",
        headers: { cookie: adminCookie },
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
        headers: { cookie: adminCookie },
      })
    ).statusCode,
    403,
  );
  const disabled = await api.inject({
    method: "POST",
    url,
    headers: asAdmin(),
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
        readAsAdmin: async () => {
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
      readAsAdmin: async () => ({ messages: [], nextCursor: null }),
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
    (await post({ payload: 1 }, { cookie: adminCookie, "x-csrf-token": csrf }))
      .statusCode,
    401,
    "admins can't publish as a device",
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
      readAsAdmin: async () => ({ messages: [], nextCursor: null }),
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

test("messages are read by a device bearer token or, without one, an admin session", async (t) => {
  const readAsDevice = t.mock.fn(async () => ({
    messages: [messageRecord],
    nextCursor: "41",
  }));
  const readAsAdmin = t.mock.fn(async () => ({
    messages: [],
    nextCursor: null,
  }));
  const authenticate = t.mock.fn(async (token) =>
    token === "hubt_token" ? devicePrincipal(["channel:read"]) : null,
  );
  const api = serverWith(t, {
    credentials: { authenticate },
    messages: { publish: async () => messageRecord, readAsDevice, readAsAdmin },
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
  assert.equal(readAsAdmin.mock.callCount(), 0);

  const asAdminResponse = await api.inject({
    url,
    headers: { cookie: adminCookie },
  });
  assert.equal(asAdminResponse.statusCode, 200);
  assert.deepEqual(readAsAdmin.mock.calls[0].arguments[1], {});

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
        headers: { authorization: "Bearer hubt_wrong", cookie: adminCookie },
      })
    ).statusCode,
    401,
    "a bad bearer token is never rescued by an admin cookie",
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
      headers: { cookie: adminCookie },
    });
    assert.equal(response.statusCode, 400, query);
  }
});

test("credential listing is admin-only, filtered, bounded, and never includes tokens", async (t) => {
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
    headers: { cookie: adminCookie },
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.headers["cache-control"], "no-store");
  const [item] = ok.json().credentials;
  assert.equal(item.id, credentialId);
  assert.equal(item.revokedAt, null);
  assert.equal("token" in item || "verifier" in item, false);
  assert.deepEqual(list.mock.calls[0].arguments[0], { limit: 5, deviceId });

  await api.inject({
    url: "/api/v1/credentials",
    headers: { cookie: adminCookie },
  });
  assert.deepEqual(list.mock.calls[1].arguments[0], {});

  for (const query of ["limit=abc", "limit=1000", "extra=1"]) {
    const bad = await api.inject({
      url: `/api/v1/credentials?${query}`,
      headers: { cookie: adminCookie },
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
      readAsAdmin: async () => ({ messages: [], nextCursor: null }),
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

test("admin edit routes need a session and CSRF, and audit what changed", async (t) => {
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
    headers: { cookie: adminCookie },
    payload: { name: "New" },
  });
  assert.equal(noCsrf.statusCode, 403);

  const renamed = await api.inject({
    method: "PATCH",
    url: `/api/v1/devices/${deviceId}`,
    headers: asAdmin(),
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
    headers: asAdmin(),
    payload: { retentionCount: 5 },
  });
  assert.equal(channel.statusCode, 200);
  assert.equal(events.at(-1).action, "channel.updated");

  const badStatus = await api.inject({
    method: "PATCH",
    url: `/api/v1/channels/${channelId}`,
    headers: asAdmin(),
    payload: { status: "gone" },
  });
  assert.equal(badStatus.statusCode, 400);
});

test("assignments are admin-only, audited, and listed", async (t) => {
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
    (await api.inject({ method: "PUT", url, headers: { cookie: adminCookie } }))
      .statusCode,
    403,
  );
  assert.equal(
    (await api.inject({ method: "PUT", url, headers: asAdmin() })).statusCode,
    204,
  );
  assert.equal(
    (await api.inject({ method: "DELETE", url, headers: asAdmin() }))
      .statusCode,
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
    headers: { cookie: adminCookie },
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
      update: async (id, input) => {
        seen.push(["update", id, input]);
        return credentialRecord;
      },
    },
  });
  const issued = await api.inject({
    method: "POST",
    url: "/api/v1/credentials",
    headers: asAdmin(),
    payload: { deviceId, scopes: ["channel:read"], label: "Pi" },
  });
  assert.equal(issued.statusCode, 201);
  assert.equal(issued.json().credential.label, "Pi");
  assert.equal(seen[0][1].label, "Pi");
  const edited = await api.inject({
    method: "PATCH",
    url: `/api/v1/credentials/${credentialRecord.id}`,
    headers: asAdmin(),
    payload: { label: null, ttlDays: 30 },
  });
  assert.equal(edited.statusCode, 200);
  assert.deepEqual(seen[1][2], { label: null, ttlDays: 30 });
});
