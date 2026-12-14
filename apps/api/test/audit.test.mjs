import assert from "node:assert/strict";
import { test } from "node:test";
import { buildServer } from "../dist/server.js";

const at = new Date("2026-12-01T00:00:00Z");
const deviceId = "11111111-1111-4111-8111-111111111111";
const credentialId = "33333333-3333-4333-8333-333333333333";
const channelId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const csrf = "csrf-value";
const cookie = "hub_session=hubs_token";

const device = {
  id: deviceId,
  name: "Laptop",
  status: "active",
  createdAt: at,
};
const channel = {
  id: channelId,
  type: "chat",
  name: "general",
  status: "active",
  retentionCount: 30,
  maxPayloadBytes: 65536,
  createdAt: at,
};
const credential = {
  id: credentialId,
  deviceId,
  scopes: ["channel:read"],
  allowedChannelIds: [channelId],
  createdAt: at,
  expiresAt: new Date("2027-01-01T00:00:00Z"),
  revokedAt: null,
  lastUsedAt: null,
};

function setup(t) {
  const recorded = [];
  const list = t.mock.fn(async () => ({
    events: [
      {
        id: "e1",
        cursor: "7",
        occurredAt: at,
        action: "account.login.failed",
        actorType: "anonymous",
        actorId: null,
        actorLabel: null,
        targetType: null,
        targetId: null,
        targetLabel: null,
        ip: "10.0.0.9",
        details: { reason: "bad_password" },
      },
    ],
    nextCursor: "7",
  }));
  const api = buildServer({
    checkReadiness: async () => {},
    credentials: {
      authenticate: async () => null,
      issue: async () => ({ credential, token: "hubt_secret" }),
      revoke: async () => true,
      list: async () => [],
    },
    devices: {
      register: async () => device,
      list: async () => [],
      disable: async () => device,
    },
    channels: {
      create: async () => channel,
      list: async () => [],
      disable: async () => channel,
    },
    messages: {
      publish: async () => null,
      readAsDevice: async () => ({ messages: [], nextCursor: null }),
      readAsMember: async () => ({ messages: [], nextCursor: null }),
    },
    accounts: {
      login: async () => null,
      authenticate: async (token) =>
        token === "hubs_token"
          ? {
              account: {
                id: "a1",
                username: "root",
                role: "admin",
                status: "active",
                createdAt: at,
              },
              session: { id: "s1", csrfToken: csrf },
            }
          : token === "hubs_user"
            ? {
                account: {
                  id: "u1",
                  username: "pat",
                  role: "user",
                  status: "active",
                  createdAt: at,
                },
                session: { id: "s2", csrfToken: csrf },
              }
            : null,
      logout: async () => {},
      signUp: async () => null,
      list: async () => [],
      createSignupLink: async () => null,
      listSignupLinks: async () => [],
      revokeSignupLink: async () => false,
    },
    audit: { record: async (event) => void recorded.push(event), list },
    cookieSecure: false,
  });
  t.after(() => api.close());
  return { api, recorded, list };
}

test("state-changing account actions are audited with the acting account and client address", async (t) => {
  const { api, recorded } = setup(t);
  const call = (method, url, payload) =>
    api.inject({
      method,
      url,
      payload,
      headers: {
        cookie: "hub_session=hubs_user",
        "x-csrf-token": csrf,
      },
      remoteAddress: "10.0.0.5",
    });

  await call("POST", "/api/v1/devices", { name: "Laptop" });
  await call("POST", `/api/v1/devices/${deviceId}/disable`);
  await call("POST", "/api/v1/credentials", {
    deviceId,
    scopes: ["channel:read"],
  });
  await call("DELETE", `/api/v1/credentials/${credentialId}`);
  await call("POST", "/api/v1/channels", { type: "chat", name: "general" });
  await call("POST", `/api/v1/channels/${channelId}/disable`);
  await call("POST", "/api/v1/auth/logout");

  assert.deepEqual(
    recorded.map((event) => event.action),
    [
      "device.registered",
      "device.disabled",
      "credential.issued",
      "credential.revoked",
      "channel.created",
      "channel.disabled",
      "account.logout",
    ],
  );
  for (const event of recorded) {
    assert.equal(event.actorType, "account");
    assert.equal(event.actorId, "u1");
    assert.equal(event.actorLabel, "pat");
    assert.equal(event.ip, "10.0.0.5");
  }
  assert.equal(
    JSON.stringify(recorded).includes("hubt_secret"),
    false,
    "an issued token never reaches the audit trail",
  );
});

test("rejected or failed actions leave no audit event", async (t) => {
  const { api, recorded } = setup(t);
  const res = await api.inject({
    method: "POST",
    url: "/api/v1/devices",
    headers: { cookie, "x-csrf-token": "wrong" },
    payload: { name: "Laptop" },
  });
  assert.equal(res.statusCode, 403);
  assert.deepEqual(recorded, []);
});

test("audit events are listed for admins only, with filters and a cursor", async (t) => {
  const { api, list } = setup(t);
  const anonymous = await api.inject({
    method: "GET",
    url: "/api/v1/admin/audit-events",
  });
  assert.equal(anonymous.statusCode, 401);

  const res = await api.inject({
    method: "GET",
    url: "/api/v1/admin/audit-events?limit=5&before=9&prefix=account.login",
    headers: { cookie },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["cache-control"], "no-store");
  assert.deepEqual(res.json(), {
    events: [
      {
        id: "e1",
        cursor: "7",
        occurredAt: "2026-12-01T00:00:00.000Z",
        action: "account.login.failed",
        actorType: "anonymous",
        actorId: null,
        actorLabel: null,
        targetType: null,
        targetId: null,
        targetLabel: null,
        ip: "10.0.0.9",
        details: { reason: "bad_password" },
      },
    ],
    nextCursor: "7",
  });
  assert.deepEqual(list.mock.calls[0]?.arguments[0], {
    filter: { actionPrefix: "account.login" },
    limit: 5,
    before: "9",
  });
});

test("malformed audit queries are rejected", async (t) => {
  const { api } = setup(t);
  for (const query of ["limit=abc", "before=x", "action=A;B", "bogus=1"]) {
    const res = await api.inject({
      method: "GET",
      url: `/api/v1/admin/audit-events?${query}`,
      headers: { cookie },
    });
    assert.equal(res.statusCode, 400, query);
  }
});
