import assert from "node:assert/strict";
import { test } from "node:test";
import { SettingsService } from "@hub/application";
import { buildServer } from "../dist/server.js";

const at = new Date("2026-12-01T00:00:00Z");
const csrf = "csrf-value";
const adminHeaders = {
  cookie: "hub_session=hubs_admin",
  "x-csrf-token": csrf,
};
const userHeaders = { cookie: "hub_session=hubs_user", "x-csrf-token": csrf };
const sessionOf = (account) => ({
  account,
  session: { id: "s", csrfToken: csrf },
});
const admin = {
  id: "a1",
  username: "root",
  role: "admin",
  status: "active",
  createdAt: at,
};
const user = {
  id: "u1",
  username: "pat",
  role: "user",
  status: "active",
  createdAt: at,
};

/** An in-memory settings table with the same contract as the Postgres one. */
function memoryRepo() {
  const rows = new Map();
  return {
    rows,
    loadAll: async () => new Map(rows),
    saveMany: async (entries, actorId, when) => {
      for (const { key, value } of entries) {
        rows.set(key, {
          value,
          updatedAt: when,
          updatedByName: actorId ? "root" : null,
        });
      }
    },
  };
}

function setup(t, { signUp = async () => null } = {}) {
  const repo = memoryRepo();
  const settings = new SettingsService(
    repo,
    () => at,
    () => 0,
  );
  const recorded = [];
  const deviceCalls = [];
  const api = buildServer({
    checkReadiness: async () => {},
    credentials: {
      authenticate: async () => null,
      issue: async () => null,
      revoke: async () => true,
      list: async () => [],
    },
    devices: {
      register: async (...args) => (
        deviceCalls.push(args),
        { id: "d", name: "x", status: "active", createdAt: at }
      ),
      list: async () => [],
      disable: async () => null,
    },
    channels: {
      create: async () => null,
      list: async () => [],
      disable: async () => null,
      update: async () => null,
    },
    messages: {
      publish: async () => null,
      readAsDevice: async () => ({ messages: [], nextCursor: null }),
      readAsMember: async () => ({ messages: [], nextCursor: null }),
    },
    accounts: {
      login: async () => null,
      authenticate: async (token) =>
        token === "hubs_admin"
          ? sessionOf(admin)
          : token === "hubs_user"
            ? sessionOf(user)
            : null,
      logout: async () => {},
      signUp,
      list: async () => [],
      createSignupLink: async () => null,
      listSignupLinks: async () => [],
      revokeSignupLink: async () => false,
    },
    platform: { defaults: async () => ({ maxDevices: 50, maxChannels: 50 }) },
    settings,
    audit: {
      record: async (event) => void recorded.push(event),
      list: async () => ({ events: [], nextCursor: null }),
    },
    cookieSecure: false,
  });
  t.after(() => api.close());
  return { api, repo, settings, recorded, deviceCalls };
}

const post = (api, url, headers, payload) =>
  api.inject({ method: "POST", url, headers, payload });

test("an admin cannot use devices or chats: 403 even with a valid session", async (t) => {
  const { api, deviceCalls } = setup(t);
  for (const [method, url, payload] of [
    ["POST", "/api/v1/devices", { name: "Laptop" }],
    ["GET", "/api/v1/devices"],
    ["GET", "/api/v1/channels"],
    ["POST", "/api/v1/channels", { type: "chat", name: "general" }],
    ["GET", "/api/v1/credentials"],
    ["GET", "/api/v1/assignments"],
  ]) {
    const res = await api.inject({
      method,
      url,
      payload,
      headers: adminHeaders,
    });
    assert.equal(res.statusCode, 403, `${method} ${url}`);
  }
  assert.equal(deviceCalls.length, 0);
  // Auth routes still work for admins, and so do admin routes.
  assert.equal(
    (
      await api.inject({
        method: "GET",
        url: "/api/v1/auth/me",
        headers: adminHeaders,
      })
    ).statusCode,
    200,
  );
  assert.equal(
    (await post(api, "/api/v1/auth/logout", adminHeaders)).statusCode,
    204,
  );
  // A plain member still reaches the same routes.
  assert.equal(
    (
      await api.inject({
        method: "GET",
        url: "/api/v1/devices",
        headers: userHeaders,
      })
    ).statusCode,
    200,
  );
});

test("settings: admin only, validated, audited, and public config is minimal", async (t) => {
  const { api, repo, recorded } = setup(t);
  const url = "/api/v1/admin/settings";

  assert.equal((await api.inject({ method: "GET", url })).statusCode, 401);
  assert.equal(
    (await api.inject({ method: "GET", url, headers: userHeaders })).statusCode,
    403,
  );

  const list = await api.inject({ method: "GET", url, headers: adminHeaders });
  assert.equal(list.statusCode, 200);
  const signup = list.json().settings.find((s) => s.key === "signup.enabled");
  assert.deepEqual(
    [signup.type, signup.value, signup.isDefault],
    ["boolean", true, true],
  );

  const patch = (changes, headers = adminHeaders) =>
    api.inject({ method: "PATCH", url, headers, payload: { changes } });

  assert.equal(
    (await patch({ "signup.enabled": false }, { cookie: adminHeaders.cookie }))
      .statusCode,
    403,
    "needs CSRF",
  );
  assert.equal(
    (await patch({ "signup.enabled": "no" })).statusCode,
    400,
    "wrong type",
  );
  assert.equal(
    (await patch({ "limits.default_devices": -1 })).statusCode,
    400,
    "out of range",
  );
  assert.equal(
    (await patch({ "nope.nothing": true })).statusCode,
    400,
    "unknown key",
  );
  assert.equal(repo.rows.size, 0, "a rejected batch saves nothing");

  const ok = await patch({
    "signup.enabled": false,
    "limits.default_devices": 5,
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(repo.rows.get("signup.enabled").value, false);
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].action, "settings.changed");
  assert.deepEqual(recorded[0].details.changes.map((c) => c.key).sort(), [
    "limits.default_devices",
    "signup.enabled",
  ]);

  // Setting the same values again changes nothing and is not audited.
  await patch({ "signup.enabled": false });
  assert.equal(recorded.length, 1);

  const pub = await api.inject({ method: "GET", url: "/api/v1/public-config" });
  assert.deepEqual(pub.json(), {
    signupEnabled: false,
    readOnly: false,
    notice: "",
    googleSignIn: false,
    googleSignup: false,
  });
});

test("sign-up off refuses with 403 before touching the invitation", async (t) => {
  let tried = 0;
  const { api, settings } = setup(t, { signUp: async () => (tried++, null) });
  await settings.update("a1", { "signup.enabled": false });
  const res = await post(
    api,
    "/api/v1/auth/signup",
    {},
    { invite: "x", username: "newbie", password: "long-enough-pass" },
  );
  assert.equal(res.statusCode, 403);
  assert.equal(tried, 0);
});

test("read-only mode blocks members' changes with the notice, but not reads, admins or sign-out", async (t) => {
  const { api, settings } = setup(t);
  await settings.update("a1", {
    "maintenance.read_only": true,
    "maintenance.message": "Back at noon",
  });

  const blocked = await post(api, "/api/v1/devices", userHeaders, {
    name: "Laptop",
  });
  assert.equal(blocked.statusCode, 503);
  assert.equal(blocked.json().error.message, "Back at noon");

  assert.equal(
    (
      await api.inject({
        method: "GET",
        url: "/api/v1/devices",
        headers: userHeaders,
      })
    ).statusCode,
    200,
  );
  assert.equal(
    (await post(api, "/api/v1/auth/logout", userHeaders)).statusCode,
    204,
  );
  assert.equal(
    (
      await api.inject({
        method: "PATCH",
        url: "/api/v1/admin/settings",
        headers: adminHeaders,
        payload: { changes: { "maintenance.read_only": false } },
      })
    ).statusCode,
    200,
    "an admin can always switch it off",
  );
  assert.equal(
    (await post(api, "/api/v1/devices", userHeaders, { name: "Laptop" }))
      .statusCode,
    201,
  );
});
