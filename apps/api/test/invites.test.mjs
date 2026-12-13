import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ForbiddenError,
  InputError,
  NotFoundError,
  TokenBucketLimiter,
} from "@hub/application";
import { buildServer } from "../dist/server.js";

const createdAt = new Date("2026-12-01T00:00:00Z");
const expiresAt = new Date("2026-12-08T00:00:00Z");
const csrf = "csrf-token-value";
const userId = "a1000000-0000-4000-8000-000000000001";
const otherUserId = "b2000000-0000-4000-8000-000000000002";
const channelId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const inviteId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const requestId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const guestId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const guestDeviceId = "99999999-9999-4999-8999-999999999999";
const blockedId = "c3000000-0000-4000-8000-000000000003";
const secretToken = "hubj_SECRET_TOKEN_VALUE";
const requestToken = "hubr_SECRET_REQUEST_TOKEN";
const guestBearer = "hubg_SECRET_GUEST_BEARER";
const genericBad = "This invitation is not valid. Ask for a new link.";
const sessionCookie = "hub_session=hubs_token";
const otherCookie = "hub_session=hubs_other";

const principal = (id, username) => ({
  account: { id, username, role: "user", status: "active", createdAt },
  session: { id: `s-${username}`, csrfToken: csrf },
});
const principals = {
  hubs_token: principal(userId, "alice"),
  hubs_other: principal(otherUserId, "bob"),
};
const asUser = (cookie = sessionCookie) => ({
  cookie,
  "x-csrf-token": csrf,
});

const inviteRecord = {
  id: inviteId,
  channelId,
  label: "friends",
  createdByName: "alice",
  audience: "anyone",
  role: "member",
  maxUses: null,
  useCount: 2,
  requireApproval: true,
  history: "from_join",
  createdAt,
  expiresAt,
  revokedAt: null,
  // Must never reach a response even if a service leaked it.
  tokenHash: "HASH_SHOULD_NOT_LEAK",
  verifier: "VERIFIER_SHOULD_NOT_LEAK",
};
const inviteDto = {
  id: inviteId,
  label: "friends",
  createdBy: "alice",
  audience: "anyone",
  role: "member",
  maxUses: null,
  useCount: 2,
  requireApproval: true,
  history: "from_join",
  createdAt: createdAt.toISOString(),
  expiresAt: expiresAt.toISOString(),
  revokedAt: null,
};
const preview = {
  channelName: "general",
  channelType: "chat",
  audience: "anyone",
  role: "member",
  requireApproval: false,
  history: "all",
  invitedBy: "alice",
};
const joinedGuest = {
  status: "joined",
  channelId,
  guestId,
  deviceId: guestDeviceId,
  displayName: "Gus",
  token: guestBearer,
};

function makeInvites(t, overrides = {}) {
  const fns = {
    create: async () => ({ invite: inviteRecord, token: secretToken }),
    list: async () => [inviteRecord],
    revoke: async () => {},
    preview: async () => preview,
    accept: async () => ({ status: "joined", channelId }),
    joinAsGuest: async () => joinedGuest,
    guestStatus: async () => joinedGuest,
    listRequests: async () => [
      {
        id: requestId,
        kind: "guest",
        displayName: "Gus",
        createdAt,
        tokenHash: "LEAK",
      },
    ],
    decide: async () => ({ kind: "guest" }),
    listGuests: async () => [
      { id: guestId, displayName: "Gus", role: "member", createdAt },
    ],
    removeGuest: async () => guestDeviceId,
    block: async () => {},
    unblock: async () => {},
    listBlocks: async () => [
      { accountId: blockedId, username: "mallory", blockedAt: createdAt },
    ],
    ...overrides,
  };
  return Object.fromEntries(
    Object.entries(fns).map(([name, fn]) => [name, t.mock.fn(fn)]),
  );
}

const bucket = (capacity) =>
  new TokenBucketLimiter({ capacity, refillPerSecond: 1, now: () => 0 });

function setup(t, { invites, limits, live } = {}) {
  const spies = invites ?? makeInvites(t);
  const events = [];
  const unexpected = (name) => async () => {
    throw new Error(`unexpected ${name}`);
  };
  const api = buildServer({
    checkReadiness: async () => {},
    credentials: {
      authenticate: async () => null,
      issue: unexpected("issue"),
      revoke: async () => false,
      list: async () => [],
      update: unexpected("update"),
    },
    devices: {
      register: unexpected("register"),
      list: async () => [],
      disable: unexpected("disable"),
      get: unexpected("get"),
      update: unexpected("update"),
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
      setRole: unexpected("setRole"),
      remove: async () => {},
      leave: async () => {},
    },
    invites: spies,
    channels: {
      create: unexpected("create"),
      list: async () => [],
      disable: unexpected("disable"),
      update: unexpected("update"),
    },
    messages: {
      publish: unexpected("publish"),
      readAsDevice: unexpected("readAsDevice"),
      readAsMember: unexpected("readAsMember"),
    },
    accounts: {
      login: async () => null,
      authenticate: async (token) => principals[token] ?? null,
      logout: async () => {},
      signUp: async () => null,
      list: async () => [],
      createSignupLink: unexpected("createSignupLink"),
      listSignupLinks: async () => [],
      revokeSignupLink: async () => false,
    },
    audit: {
      record: async (event) => void events.push(event),
      list: async () => ({ events: [], nextCursor: null }),
    },
    ...(limits && { limits }),
    ...(live && { live }),
    cookieSecure: false,
  });
  t.after(() => api.close());
  return { api, spies, events };
}

const base = `/api/v1/channels/${channelId}`;
const noneCalled = (spies) => {
  for (const [name, fn] of Object.entries(spies)) {
    assert.equal(fn.mock.callCount(), 0, `${name} must not be called`);
  }
};

// [method, url, payload, serviceName] for every account-cookie route.
const accountRoutes = [
  ["POST", `${base}/invites`, {}, "create"],
  ["GET", `${base}/invites`, undefined, "list"],
  ["DELETE", `${base}/invites/${inviteId}`, undefined, "revoke"],
  ["POST", "/api/v1/invites/accept", { token: secretToken }, "accept"],
  ["GET", `${base}/requests`, undefined, "listRequests"],
  ["POST", `${base}/requests/${requestId}/approve`, undefined, "decide"],
  ["POST", `${base}/requests/${requestId}/deny`, undefined, "decide"],
  ["GET", `${base}/guests`, undefined, "listGuests"],
  ["DELETE", `${base}/guests/${guestId}`, undefined, "removeGuest"],
  ["GET", `${base}/blocks`, undefined, "listBlocks"],
  ["POST", `${base}/blocks`, { accountId: blockedId }, "block"],
  ["DELETE", `${base}/blocks/${blockedId}`, undefined, "unblock"],
];

test("account invite routes need a session and CSRF on every state change", async (t) => {
  const { api, spies } = setup(t);
  for (const [method, url, payload] of accountRoutes) {
    const label = `${method} ${url}`;
    const anonymous = await api.inject({ method, url, payload });
    assert.equal(anonymous.statusCode, 401, label);
    if (method !== "GET") {
      const noCsrf = await api.inject({
        method,
        url,
        payload,
        headers: { cookie: sessionCookie },
      });
      assert.equal(noCsrf.statusCode, 403, label);
      const wrong = await api.inject({
        method,
        url,
        payload,
        headers: { cookie: sessionCookie, "x-csrf-token": "nope" },
      });
      assert.equal(wrong.statusCode, 403, label);
    }
  }
  noneCalled(spies);

  // Reads need only the cookie.
  for (const [method, url, payload, name] of accountRoutes) {
    if (method !== "GET") continue;
    const response = await api.inject({
      url,
      headers: { cookie: sessionCookie },
    });
    assert.equal(response.statusCode, 200, url);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.equal(spies[name].mock.callCount(), 1);
    void payload;
  }
});

test("public invite routes work without a session or CSRF", async (t) => {
  const { api } = setup(t);
  const post = (url, payload) => api.inject({ method: "POST", url, payload });
  assert.equal(
    (await post("/api/v1/invites/preview", { token: secretToken })).statusCode,
    200,
  );
  assert.equal(
    (
      await post("/api/v1/invites/guest", {
        token: secretToken,
        displayName: "Gus",
      })
    ).statusCode,
    201,
  );
  assert.equal(
    (await post("/api/v1/invites/guest/status", { requestToken })).statusCode,
    200,
  );
});

test("invite routes pass the caller's account id first, never one from the request", async (t) => {
  const { api, spies } = setup(t);
  for (const [cookie, caller] of [
    [sessionCookie, userId],
    [otherCookie, otherUserId],
  ]) {
    const headers = asUser(cookie);
    for (const [method, url, payload] of accountRoutes) {
      const response = await api.inject({ method, url, payload, headers });
      assert.ok(response.statusCode < 300, `${method} ${url}`);
    }
    const args = (name) => spies[name].mock.calls.at(-1).arguments;
    assert.deepEqual(args("create"), [caller, channelId, {}]);
    assert.deepEqual(args("list"), [caller, channelId]);
    assert.deepEqual(args("revoke"), [caller, channelId, inviteId]);
    assert.deepEqual(args("accept"), [caller, secretToken]);
    assert.deepEqual(args("listRequests"), [caller, channelId]);
    assert.deepEqual(args("decide").slice(0, 3), [
      caller,
      channelId,
      requestId,
    ]);
    assert.deepEqual(args("listGuests"), [caller, channelId]);
    assert.deepEqual(args("removeGuest"), [caller, channelId, guestId]);
    assert.deepEqual(args("listBlocks"), [caller, channelId]);
    assert.deepEqual(args("block"), [caller, channelId, blockedId]);
    assert.deepEqual(args("unblock"), [caller, channelId, blockedId]);
  }
  // approve and deny map to true and false.
  const decisions = spies.decide.mock.calls.map((c) => c.arguments[3]);
  assert.deepEqual(decisions, [true, false, true, false]);
});

test("create forwards the full body and returns the token once with a clean DTO", async (t) => {
  const { api, spies, events } = setup(t);
  const body = {
    label: "friends",
    audience: "anyone",
    role: "readonly",
    ttlDays: 3,
    maxUses: null,
    requireApproval: true,
    history: "from_join",
  };
  const response = await api.inject({
    method: "POST",
    url: `${base}/invites`,
    headers: asUser(),
    payload: body,
  });
  assert.equal(response.statusCode, 201);
  assert.equal(response.headers["cache-control"], "no-store");
  assert.deepEqual(response.json(), { invite: inviteDto, token: secretToken });
  assert.deepEqual(spies.create.mock.calls[0].arguments, [
    userId,
    channelId,
    body,
  ]);
  assert.doesNotMatch(response.body, /SHOULD_NOT_LEAK/);

  assert.equal(events.length, 1);
  assert.equal(events[0].action, "channel.invite_created");
  assert.equal(events[0].actorType, "account");
  assert.equal(events[0].actorId, userId);
  assert.equal(events[0].actorLabel, "alice");
  assert.equal(events[0].targetType, "channel");
  assert.equal(events[0].targetId, channelId);
  assert.deepEqual(events[0].details, {
    inviteId,
    audience: "anyone",
    role: "member",
    requireApproval: true,
  });
  assert.doesNotMatch(JSON.stringify(events), /SECRET|HASH|VERIFIER/);

  // maxUses may be an integer too.
  const withUses = await api.inject({
    method: "POST",
    url: `${base}/invites`,
    headers: asUser(),
    payload: { maxUses: 5 },
  });
  assert.equal(withUses.statusCode, 201);
});

test("listing invites, requests, guests and blocks returns clean DTOs and never a token", async (t) => {
  const { api } = setup(t);
  const get = async (path) => {
    const response = await api.inject({
      url: `${base}/${path}`,
      headers: { cookie: sessionCookie },
    });
    assert.equal(response.statusCode, 200, path);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.doesNotMatch(response.body, /SECRET|HASH|VERIFIER|LEAK|token/i);
    return response.json();
  };
  assert.deepEqual(await get("invites"), { invites: [inviteDto] });
  assert.deepEqual(await get("requests"), {
    requests: [
      {
        id: requestId,
        kind: "guest",
        displayName: "Gus",
        createdAt: createdAt.toISOString(),
      },
    ],
  });
  assert.deepEqual(await get("guests"), {
    guests: [
      {
        id: guestId,
        displayName: "Gus",
        role: "member",
        createdAt: createdAt.toISOString(),
      },
    ],
  });
  assert.deepEqual(await get("blocks"), {
    blocks: [
      {
        accountId: blockedId,
        username: "mallory",
        blockedAt: createdAt.toISOString(),
      },
    ],
  });
});

test("invite bodies and params are strict and rejected before any service runs", async (t) => {
  const { api, spies } = setup(t);
  const long = "x".repeat(101);
  const headers = asUser();
  const bad = [
    ["POST", `${base}/invites`, { extra: 1 }],
    ["POST", `${base}/invites`, { label: 5 }],
    ["POST", `${base}/invites`, { label: "x".repeat(201) }],
    ["POST", `${base}/invites`, { audience: "x".repeat(21) }],
    ["POST", `${base}/invites`, { role: 1 }],
    ["POST", `${base}/invites`, { history: "x".repeat(21) }],
    ["POST", `${base}/invites`, { ttlDays: "3" }],
    ["POST", `${base}/invites`, { ttlDays: 1.5 }],
    ["POST", `${base}/invites`, { maxUses: "many" }],
    ["POST", `${base}/invites`, { maxUses: 1.5 }],
    ["POST", `${base}/invites`, { requireApproval: "yes" }],
    ["POST", `/api/v1/channels/${"a".repeat(37)}/invites`, {}],
    ["GET", `/api/v1/channels/${"a".repeat(37)}/invites`, undefined],
    ["DELETE", `${base}/invites/${"a".repeat(37)}`, undefined],
    ["POST", "/api/v1/invites/accept", {}],
    ["POST", "/api/v1/invites/accept", { token: "" }],
    ["POST", "/api/v1/invites/accept", { token: long }],
    ["POST", "/api/v1/invites/accept", { token: "t", extra: 1 }],
    ["POST", "/api/v1/invites/accept", { token: 5 }],
    ["POST", `${base}/requests/${"a".repeat(37)}/approve`, undefined],
    ["POST", `${base}/requests/${"a".repeat(37)}/deny`, undefined],
    ["DELETE", `${base}/guests/${"a".repeat(37)}`, undefined],
    ["POST", `${base}/blocks`, {}],
    ["POST", `${base}/blocks`, { accountId: 5 }],
    ["POST", `${base}/blocks`, { accountId: "a".repeat(37) }],
    ["POST", `${base}/blocks`, { accountId: blockedId, extra: 1 }],
    ["DELETE", `${base}/blocks/${"a".repeat(37)}`, undefined],
  ];
  for (const [method, url, payload] of bad) {
    const response = await api.inject({ method, url, payload, headers });
    assert.equal(
      response.statusCode,
      400,
      `${method} ${url} ${JSON.stringify(payload)}`,
    );
  }
  // Public routes.
  const publicBad = [
    ["/api/v1/invites/preview", {}],
    ["/api/v1/invites/preview", { token: "" }],
    ["/api/v1/invites/preview", { token: long }],
    ["/api/v1/invites/preview", { token: "t", extra: true }],
    ["/api/v1/invites/preview", { token: 1 }],
    ["/api/v1/invites/guest", { token: "t" }],
    ["/api/v1/invites/guest", { displayName: "Gus" }],
    ["/api/v1/invites/guest", { token: long, displayName: "Gus" }],
    ["/api/v1/invites/guest", { token: "t", displayName: "" }],
    ["/api/v1/invites/guest", { token: "t", displayName: "x".repeat(201) }],
    ["/api/v1/invites/guest", { token: "t", displayName: 5 }],
    ["/api/v1/invites/guest", { token: "t", displayName: "G", extra: 1 }],
    ["/api/v1/invites/guest/status", {}],
    ["/api/v1/invites/guest/status", { requestToken: "" }],
    ["/api/v1/invites/guest/status", { requestToken: long }],
    ["/api/v1/invites/guest/status", { requestToken: "r", extra: 1 }],
    ["/api/v1/invites/guest/status", { token: "r" }],
  ];
  for (const [url, payload] of publicBad) {
    const response = await api.inject({ method: "POST", url, payload });
    assert.equal(response.statusCode, 400, `${url} ${JSON.stringify(payload)}`);
  }
  noneCalled(spies);

  // Oversized bodies are refused too.
  const huge = await api.inject({
    method: "POST",
    url: "/api/v1/invites/preview",
    payload: { token: "t", pad: "x".repeat(2000) },
  });
  assert.equal(huge.statusCode, 400);
  noneCalled(spies);
});

test("service errors map to 400, 403 and 404 and nothing is audited", async (t) => {
  for (const [Error_, status] of [
    [InputError, 400],
    [ForbiddenError, 403],
    [NotFoundError, 404],
  ]) {
    const fail = async () => {
      throw new Error_("nope");
    };
    const { api, events } = setup(t, {
      invites: makeInvites(t, {
        create: fail,
        list: fail,
        revoke: fail,
        accept: fail,
        listRequests: fail,
        decide: fail,
        listGuests: fail,
        removeGuest: fail,
        listBlocks: fail,
        block: fail,
        unblock: fail,
      }),
    });
    for (const [method, url, payload] of accountRoutes) {
      const response = await api.inject({
        method,
        url,
        payload,
        headers: asUser(),
      });
      assert.equal(response.statusCode, status, `${method} ${url}`);
    }
    assert.deepEqual(events, []);
  }
});

test("revoke audits the invite id only", async (t) => {
  const { api, events } = setup(t);
  const response = await api.inject({
    method: "DELETE",
    url: `${base}/invites/${inviteId.toUpperCase()}`,
    headers: asUser(),
  });
  assert.equal(response.statusCode, 204);
  assert.equal(response.body, "");
  assert.equal(events.length, 1);
  assert.equal(events[0].action, "channel.invite_revoked");
  assert.equal(events[0].actorId, userId);
  assert.equal(events[0].targetId, channelId);
  assert.deepEqual(events[0].details, { inviteId });
});

test("preview returns the public summary, and a bad link is the generic 400", async (t) => {
  const { api, spies } = setup(t);
  const ok = await api.inject({
    method: "POST",
    url: "/api/v1/invites/preview",
    payload: { token: secretToken },
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.headers["cache-control"], "no-store");
  assert.deepEqual(ok.json(), preview);
  assert.deepEqual(spies.preview.mock.calls[0].arguments, [secretToken]);

  spies.preview.mock.mockImplementation(async () => null);
  const bad = await api.inject({
    method: "POST",
    url: "/api/v1/invites/preview",
    payload: { token: secretToken },
  });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().error.message, genericBad);
  assert.doesNotMatch(bad.body, /SECRET/);
});

test("accept audits joined and pending, nothing for already_member, and null is the generic 400", async (t) => {
  const { api, spies, events } = setup(t);
  const accept = (headers = asUser()) =>
    api.inject({
      method: "POST",
      url: "/api/v1/invites/accept",
      headers,
      payload: { token: secretToken },
    });
  for (const status of ["joined", "pending", "already_member"]) {
    spies.accept.mock.mockImplementation(async () => ({ status, channelId }));
    const response = await accept();
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.deepEqual(response.json(), { status, channelId });
  }
  assert.deepEqual(
    events.map((e) => [e.action, e.actorType, e.actorId, e.targetId]),
    [
      ["channel.joined", "account", userId, channelId],
      ["channel.join_requested", "account", userId, channelId],
    ],
  );
  assert.doesNotMatch(JSON.stringify(events), /SECRET/);

  spies.accept.mock.mockImplementation(async () => null);
  const bad = await accept();
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().error.message, genericBad);
  assert.equal(events.length, 2);
});

test("guest join answers 201 joined and 202 pending, audits an anonymous actor, and never logs tokens", async (t) => {
  const { api, spies, events } = setup(t);
  const join = () =>
    api.inject({
      method: "POST",
      url: "/api/v1/invites/guest",
      payload: { token: secretToken, displayName: "Gus" },
    });
  const joined = await join();
  assert.equal(joined.statusCode, 201);
  assert.equal(joined.headers["cache-control"], "no-store");
  assert.deepEqual(joined.json(), joinedGuest);
  assert.deepEqual(spies.joinAsGuest.mock.calls[0].arguments, [
    secretToken,
    "Gus",
  ]);

  spies.joinAsGuest.mock.mockImplementation(async () => ({
    status: "pending",
    requestToken,
  }));
  const pending = await join();
  assert.equal(pending.statusCode, 202);
  assert.deepEqual(pending.json(), { status: "pending", requestToken });

  assert.equal(events.length, 2);
  assert.equal(events[0].action, "channel.guest_joined");
  assert.equal(events[0].actorType, "anonymous");
  assert.equal(events[0].targetType, "channel");
  assert.equal(events[0].targetId, channelId);
  assert.equal(events[1].action, "channel.join_requested");
  assert.equal(events[1].actorType, "anonymous");
  assert.equal(events[1].targetId, undefined);
  assert.doesNotMatch(
    JSON.stringify(events),
    /SECRET|hubj_|hubr_|hubg_|Gus/,
    "no token, bearer or name in the audit",
  );

  spies.joinAsGuest.mock.mockImplementation(async () => null);
  const bad = await join();
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().error.message, genericBad);
  assert.equal(events.length, 2);
});

test("guest status reports progress and audits only the approved join", async (t) => {
  const { api, spies, events } = setup(t);
  const poll = () =>
    api.inject({
      method: "POST",
      url: "/api/v1/invites/guest/status",
      payload: { requestToken },
    });
  for (const reply of [
    { status: "pending" },
    { status: "denied" },
    { status: "gone" },
  ]) {
    spies.guestStatus.mock.mockImplementation(async () => reply);
    const response = await poll();
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), reply);
  }
  assert.deepEqual(events, []);

  spies.guestStatus.mock.mockImplementation(async () => joinedGuest);
  const joined = await poll();
  assert.equal(joined.statusCode, 200);
  assert.deepEqual(joined.json(), joinedGuest);
  assert.deepEqual(spies.guestStatus.mock.calls.at(-1).arguments, [
    requestToken,
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].action, "channel.guest_joined");
  assert.equal(events[0].actorType, "anonymous");
  assert.equal(events[0].targetId, channelId);
  assert.deepEqual(events[0].details, { guest: true, approved: true });
  assert.doesNotMatch(JSON.stringify(events), /SECRET|hubr_|hubg_/);

  spies.guestStatus.mock.mockImplementation(async () => null);
  const bad = await poll();
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().error.message, genericBad);
});

test("moderation routes return 204 and audit decisions, removals and blocks", async (t) => {
  const deviceDisabled = t.mock.fn();
  const { api, spies, events } = setup(t, {
    live: {
      credentialRevoked() {},
      deviceDisabled,
      channelDisabled() {},
    },
  });
  const send = (method, url, payload) =>
    api.inject({ method, url, payload, headers: asUser() });

  for (const kind of ["account", "guest"]) {
    spies.decide.mock.mockImplementation(async () => ({ kind }));
    for (const decision of ["approve", "deny"]) {
      const response = await send(
        "POST",
        `${base}/requests/${requestId}/${decision}`,
      );
      assert.equal(response.statusCode, 204);
      assert.equal(response.body, "");
      assert.equal(response.headers["cache-control"], "no-store");
      const event = events.at(-1);
      assert.equal(event.action, "channel.join_decided");
      assert.equal(event.actorId, userId);
      assert.equal(event.targetId, channelId);
      assert.deepEqual(event.details, { decision, kind });
    }
  }

  const removed = await send("DELETE", `${base}/guests/${guestId}`);
  assert.equal(removed.statusCode, 204);
  assert.equal(removed.body, "");
  assert.equal(deviceDisabled.mock.callCount(), 1);
  assert.deepEqual(deviceDisabled.mock.calls[0].arguments, [guestDeviceId]);
  assert.equal(events.at(-1).action, "channel.guest_removed");
  assert.deepEqual(events.at(-1).details, { guestId });
  assert.equal(events.at(-1).actorType, "account");

  const blocked = await send("POST", `${base}/blocks`, {
    accountId: blockedId.toUpperCase(),
  });
  assert.equal(blocked.statusCode, 204);
  assert.equal(events.at(-1).action, "channel.member_blocked");
  assert.deepEqual(events.at(-1).details, { memberId: blockedId });
  assert.equal(events.at(-1).targetId, channelId);

  const unblocked = await send("DELETE", `${base}/blocks/${blockedId}`);
  assert.equal(unblocked.statusCode, 204);
  assert.equal(events.at(-1).action, "channel.member_unblocked");
  assert.deepEqual(events.at(-1).details, { memberId: blockedId });
  void spies;
});

test("a failed guest removal does not close any live connection", async (t) => {
  const deviceDisabled = t.mock.fn();
  const { api, events } = setup(t, {
    invites: makeInvites(t, {
      removeGuest: async () => {
        throw new NotFoundError("gone");
      },
    }),
    live: { credentialRevoked() {}, deviceDisabled, channelDisabled() {} },
  });
  const response = await api.inject({
    method: "DELETE",
    url: `${base}/guests/${guestId}`,
    headers: asUser(),
  });
  assert.equal(response.statusCode, 404);
  assert.equal(deviceDisabled.mock.callCount(), 0);
  assert.deepEqual(events, []);
});

const publicCalls = [
  ["/api/v1/invites/preview", { token: secretToken }, "preview"],
  [
    "/api/v1/invites/guest",
    { token: secretToken, displayName: "Gus" },
    "joinAsGuest",
  ],
  ["/api/v1/invites/guest/status", { requestToken }, "guestStatus"],
];

test("public invite routes stop at the login budget with Retry-After, before the service", async (t) => {
  for (const [url, payload, name] of publicCalls) {
    const { api, spies } = setup(t, {
      limits: {
        login: bucket(2),
        authFailures: bucket(100),
        publish: bucket(100),
      },
    });
    const post = (remoteAddress = "10.0.0.1") =>
      api.inject({ method: "POST", url, payload, remoteAddress });
    assert.notEqual((await post()).statusCode, 429);
    assert.notEqual((await post()).statusCode, 429);
    const limited = await post();
    assert.equal(limited.statusCode, 429, url);
    assert.equal(limited.headers["retry-after"], "1");
    assert.equal(limited.headers["cache-control"], "no-store");
    assert.equal(limited.json().error.code, "rate_limited");
    assert.equal(spies[name].mock.callCount(), 2, "limited call skipped");
    assert.notEqual(
      (await post("10.0.0.2")).statusCode,
      429,
      "other addresses are unaffected",
    );
  }
});

test("public invite routes refuse an address that has used up its failure budget", async (t) => {
  for (const [url, payload, name] of publicCalls) {
    const authFailures = bucket(1);
    authFailures.take("10.0.0.1");
    const { api, spies } = setup(t, {
      limits: { login: bucket(100), authFailures, publish: bucket(100) },
    });
    const response = await api.inject({
      method: "POST",
      url,
      payload,
      remoteAddress: "10.0.0.1",
    });
    assert.equal(response.statusCode, 429, url);
    assert.ok(response.headers["retry-after"]);
    assert.equal(spies[name].mock.callCount(), 0);
  }
});

test("a bad link costs one failure token, success costs none, and enough bad links lock the address out", async (t) => {
  for (const [url, payload, name] of publicCalls) {
    const authFailures = bucket(2);
    const { api, spies } = setup(t, {
      limits: { login: bucket(100), authFailures, publish: bucket(100) },
    });
    const post = () =>
      api.inject({
        method: "POST",
        url,
        payload,
        remoteAddress: "10.0.0.1",
      });
    // Successes never touch the failure bucket.
    for (let i = 0; i < 5; i += 1)
      assert.notEqual((await post()).statusCode, 400);
    assert.equal(authFailures.peek("10.0.0.1").allowed, true);

    spies[name].mock.mockImplementation(async () => null);
    const first = await post();
    assert.equal(first.statusCode, 400, url);
    assert.equal(first.json().error.message, genericBad);
    assert.equal((await post()).statusCode, 400);
    // Two failures spent the budget of two.
    const locked = await post();
    assert.equal(locked.statusCode, 429, url);
    assert.ok(locked.headers["retry-after"]);
    const calls = spies[name].mock.callCount();
    await post();
    assert.equal(spies[name].mock.callCount(), calls, "locked: no lookup");
  }
});

test("accept needs a session before it touches the rate limits, and a bad link costs a failure token", async (t) => {
  const authFailures = bucket(5);
  const login = bucket(2);
  const { api, spies } = setup(t, {
    invites: makeInvites(t, { accept: async () => null }),
    limits: { login, authFailures, publish: bucket(100) },
  });
  const anonymous = await api.inject({
    method: "POST",
    url: "/api/v1/invites/accept",
    payload: { token: secretToken },
    remoteAddress: "10.0.0.1",
  });
  assert.equal(anonymous.statusCode, 401);
  const bad = await api.inject({
    method: "POST",
    url: "/api/v1/invites/accept",
    payload: { token: secretToken },
    headers: asUser(),
    remoteAddress: "10.0.0.1",
  });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().error.message, genericBad);
  assert.equal(spies.accept.mock.callCount(), 1);
  // 2 login tokens: the 401 above consumed none; this took one; one more ok, then limited.
  const second = await api.inject({
    method: "POST",
    url: "/api/v1/invites/accept",
    payload: { token: secretToken },
    headers: asUser(),
    remoteAddress: "10.0.0.1",
  });
  assert.equal(second.statusCode, 400);
  const limited = await api.inject({
    method: "POST",
    url: "/api/v1/invites/accept",
    payload: { token: secretToken },
    headers: asUser(),
    remoteAddress: "10.0.0.1",
  });
  assert.equal(limited.statusCode, 429);
  assert.equal(spies.accept.mock.callCount(), 2);
});
