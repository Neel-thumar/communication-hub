import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import {
  ForbiddenError,
  InputError,
  InviteService,
  inviteLimits,
  NotFoundError,
} from "../dist/index.js";

const ownerId = "99999999-9999-4999-8999-999999999999";
const memberId = "11111111-1111-4111-8111-111111111111";
const readonlyId = "22222222-2222-4222-8222-222222222222";
const strangerId = "33333333-3333-4333-8333-333333333333";
const channelId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const start = new Date("2026-12-12T00:00:00Z");
const dayMs = 24 * 60 * 60 * 1000;

const roles = {
  [ownerId]: "owner",
  [memberId]: "member",
  [readonlyId]: "readonly",
};

function setup({ channelStatus = "active" } = {}) {
  const state = {
    now: start,
    secretCount: 0,
    invites: new Map(),
    verifiers: new Map(),
    created: [],
    revoked: [],
    listed: [],
    accountJoins: [],
    guestJoins: [],
    collects: [],
    calls: [],
    capReached: false,
    nextAccountJoin: { status: "joined", channelId },
    nextGuestJoin: null,
    guestRequests: new Map(),
    nextCollect: null,
    removeGuestResult: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    blockResult: true,
    unblockResult: true,
    decideResult: null,
    channelStatus,
  };
  const secrets = {
    // 43 base64url characters, unique per call.
    generateSecret: () =>
      `s${String(++state.secretCount).padStart(3, "0")}`.padEnd(43, "x"),
    createVerifier: (secret) => Buffer.from(`v:${secret}`),
    verify: (secret, verifier) =>
      Buffer.from(`v:${secret}`).equals(Buffer.from(verifier)),
  };
  const invites = {
    async create(input) {
      state.created.push(input);
      if (state.capReached) return null;
      const id = `aaaaaaa${state.created.length}-0000-4000-8000-000000000000`;
      const invite = {
        id,
        channelId: input.channelId,
        label: input.label,
        createdBy: input.createdBy,
        createdByName: `user-${input.createdBy.slice(0, 2)}`,
        audience: input.audience,
        role: input.role,
        maxUses: input.maxUses,
        useCount: 0,
        requireApproval: input.requireApproval,
        history: input.history,
        createdAt: state.now,
        expiresAt: input.expiresAt,
        revokedAt: null,
      };
      state.invites.set(id, invite);
      state.verifiers.set(id, input.verifier);
      return invite;
    },
    async list(channel, createdBy) {
      state.listed.push([channel, createdBy]);
      return [...state.invites.values()].filter(
        (i) => createdBy === undefined || i.createdBy === createdBy,
      );
    },
    async find(id) {
      const invite = state.invites.get(id);
      if (!invite) return null;
      return {
        invite,
        verifier: state.verifiers.get(id),
        channel: {
          id: channelId,
          name: "general",
          type: "chat",
          status: state.channelStatus,
        },
      };
    },
    async revoke(channel, id, at, createdBy) {
      state.revoked.push([channel, id, at, createdBy]);
      const invite = state.invites.get(id);
      if (!invite || (createdBy && invite.createdBy !== createdBy)) {
        return false;
      }
      state.invites.set(id, { ...invite, revokedAt: at });
      return true;
    },
    async joinAsAccount(input) {
      state.accountJoins.push(input);
      return state.nextAccountJoin;
    },
    async joinAsGuest(input) {
      state.guestJoins.push(input);
      return state.nextGuestJoin;
    },
    async findGuestRequest(id) {
      return state.guestRequests.get(id) ?? null;
    },
    async collectGuest(input) {
      state.collects.push(input);
      return state.nextCollect;
    },
    async listRequests(channel) {
      state.calls.push(["listRequests", channel]);
      return [];
    },
    async decideRequest(channel, id, approve, at) {
      state.calls.push(["decide", channel, id, approve, at]);
      return state.decideResult;
    },
    async listGuests(channel) {
      state.calls.push(["listGuests", channel]);
      return [];
    },
    async removeGuest(channel, id) {
      state.calls.push(["removeGuest", channel, id]);
      return state.removeGuestResult;
    },
    async block(channel, target, by) {
      state.calls.push(["block", channel, target, by]);
      return state.blockResult;
    },
    async unblock(channel, target) {
      state.calls.push(["unblock", channel, target]);
      return state.unblockResult;
    },
    async listBlocks(channel) {
      state.calls.push(["listBlocks", channel]);
      return [];
    },
  };
  const channels = {
    async findForMember(account, id) {
      state.member = [account, id];
      const role = roles[account];
      return role && id === channelId
        ? { channel: { id: channelId }, role, historyFrom: null }
        : null;
    },
  };
  const service = new InviteService(
    invites,
    channels,
    secrets,
    () => state.now,
  );
  return { service, state };
}

const tokenOf = async (service, input, who = ownerId) =>
  (await service.create(who, channelId, input)).token;

// ---------------------------------------------------------------- roles

test("strangers and malformed ids get not-found; read-only members cannot create", async () => {
  const { service } = setup();
  await assert.rejects(service.create(strangerId, channelId), NotFoundError);
  await assert.rejects(service.list(strangerId, channelId), NotFoundError);
  await assert.rejects(
    service.revoke(strangerId, channelId, channelId),
    NotFoundError,
  );
  await assert.rejects(service.create(ownerId, "nope"), NotFoundError);
  await assert.rejects(service.create("nope", channelId), NotFoundError);
  await assert.rejects(
    service.create(ownerId, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"),
    NotFoundError,
  );
  await assert.rejects(service.create(readonlyId, channelId), ForbiddenError);
  // Owner and plain member may create.
  assert.ok(await service.create(ownerId, channelId));
  assert.ok(await service.create(memberId.toUpperCase(), channelId));
});

test("the owner lists every link, a member only their own", async () => {
  const { service, state } = setup();
  await service.create(ownerId, channelId);
  await service.create(memberId, channelId);
  assert.equal((await service.list(ownerId, channelId)).length, 2);
  assert.deepEqual(state.listed.at(-1), [channelId, undefined]);
  const own = await service.list(memberId, channelId);
  assert.deepEqual(state.listed.at(-1), [channelId, memberId]);
  assert.equal(own.length, 1);
  // Read-only members may still look (their own list is empty).
  assert.deepEqual(await service.list(readonlyId, channelId), []);
});

test("a member revokes only their own link, the owner any; bad ids are not found", async () => {
  const { service, state } = setup();
  const ownerLink = await service.create(ownerId, channelId);
  const memberLink = await service.create(memberId, channelId);

  await assert.rejects(
    service.revoke(memberId, channelId, ownerLink.invite.id),
    NotFoundError,
  );
  assert.equal(state.revoked.at(-1)[3], memberId);
  await service.revoke(memberId, channelId, memberLink.invite.id);
  assert.equal(state.revoked.at(-1)[2], start);
  await service.revoke(ownerId, channelId, ownerLink.invite.id);
  assert.equal(state.revoked.at(-1)[3], undefined);
  await assert.rejects(
    service.revoke(ownerId, channelId, "nope"),
    NotFoundError,
  );
  await assert.rejects(
    service.revoke(ownerId, channelId, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"),
    NotFoundError,
  );
});

// ---------------------------------------------------------------- create

test("create applies defaults and returns the one-time token", async () => {
  const { service, state } = setup();
  const { invite, token } = await service.create(ownerId, channelId);
  const input = state.created[0];
  assert.equal(input.channelId, channelId);
  assert.equal(input.createdBy, ownerId);
  assert.equal(input.audience, "account");
  assert.equal(input.role, "member");
  assert.equal(input.maxUses, 1);
  assert.equal(input.requireApproval, false);
  assert.equal(input.history, "from_join");
  assert.equal(input.label, null);
  assert.equal(input.expiresAt.getTime(), start.getTime() + 7 * dayMs);
  assert.match(token, /^hubc_[0-9a-f]{32}\.[A-Za-z0-9_-]{43}$/);
  assert.ok(token.startsWith(`hubc_${invite.id.replaceAll("-", "")}.`));
  // Only the verifier is stored, never the secret.
  assert.deepEqual(
    Buffer.from(input.verifier),
    Buffer.from(`v:${token.slice(-43)}`),
  );
});

test("create passes through explicit choices and trims the label", async () => {
  const { service, state } = setup();
  await service.create(ownerId, channelId, {
    label: "  Friends ",
    audience: "anyone",
    role: "readonly",
    ttlDays: 90,
    maxUses: null,
    requireApproval: true,
    history: "all",
  });
  const input = state.created[0];
  assert.equal(input.label, "Friends");
  assert.equal(input.audience, "anyone");
  assert.equal(input.role, "readonly");
  assert.equal(input.maxUses, null);
  assert.equal(input.requireApproval, true);
  assert.equal(input.history, "all");
  assert.equal(input.expiresAt.getTime(), start.getTime() + 90 * dayMs);
  // Blank labels become null; 60 characters is allowed.
  await service.create(ownerId, channelId, { label: "   " });
  assert.equal(state.created[1].label, null);
  await service.create(ownerId, channelId, { label: "x".repeat(60) });
  await service.create(ownerId, channelId, { maxUses: 10_000, ttlDays: 1 });
});

test("create validates every option", async () => {
  const { service, state } = setup();
  for (const input of [
    { audience: "everyone" },
    { audience: "" },
    { role: "owner" },
    { role: "admin" },
    { history: "some" },
    { ttlDays: 0 },
    { ttlDays: 91 },
    { ttlDays: 1.5 },
    { ttlDays: Number.NaN },
    { maxUses: 0 },
    { maxUses: 10_001 },
    { maxUses: 2.5 },
    { maxUses: -1 },
    { requireApproval: "yes" },
    { requireApproval: 1 },
    { requireApproval: null },
    { label: "x".repeat(61) },
    { label: "bad\nlabel" },
    { label: "tab\there" },
  ]) {
    await assert.rejects(
      service.create(ownerId, channelId, input),
      InputError,
      JSON.stringify(input),
    );
  }
  assert.equal(state.created.length, 0);
});

test("create reports the live-invite cap as an input error", async () => {
  const { service, state } = setup();
  state.capReached = true;
  await assert.rejects(
    service.create(ownerId, channelId),
    (error) =>
      error instanceof InputError &&
      error.message.includes(String(inviteLimits.maxActiveInvites)),
  );
});

// ---------------------------------------------------------------- bad links

async function allBadLinks(service, state) {
  const good = await tokenOf(service, { audience: "anyone", maxUses: 1 });
  const id = good.slice(5, 37);
  const secret = good.slice(38);
  const hex = (c) => c.repeat(32);
  return {
    good,
    bad: {
      empty: "",
      garbage: "hello",
      wrongPrefix: `hubt_${id}.${secret}`,
      shortId: `hubc_${id.slice(1)}.${secret}`,
      shortSecret: `hubc_${id}.${secret.slice(1)}`,
      upperId: `hubc_${id.toUpperCase()}.${secret}`,
      wrongSecret: `hubc_${id}.${"z".repeat(43)}`,
      unknown: `hubc_${hex("a")}.${secret}`,
      trailing: `${good} `,
    },
    state,
  };
}

test("preview, accept, joinAsGuest and guestStatus give null for every kind of bad link", async () => {
  const { service, state } = setup();
  const { bad } = await allBadLinks(service, state);
  for (const [name, token] of Object.entries(bad)) {
    assert.equal(await service.preview(token), null, name);
    assert.equal(await service.accept(memberId, token), null, name);
    assert.equal(await service.joinAsGuest(token, "Guest"), null, name);
    assert.equal(await service.guestStatus(token), null, name);
  }
  assert.equal(state.accountJoins.length, 0);
  assert.equal(state.guestJoins.length, 0);
});

test("revoked, expired, used-up and disabled-channel links look like any bad link", async () => {
  const { service, state } = setup();
  const make = async (input) => {
    const { invite, token } = await service.create(ownerId, channelId, {
      audience: "anyone",
      ...input,
    });
    return { invite, token };
  };
  const revoked = await make({});
  const expired = await make({ ttlDays: 1 });
  const usedUp = await make({ maxUses: 2 });
  const unlimited = await make({ maxUses: null });
  const live = await make({});

  await service.revoke(ownerId, channelId, revoked.invite.id);
  state.invites.set(usedUp.invite.id, {
    ...usedUp.invite,
    useCount: 2,
  });
  state.invites.set(unlimited.invite.id, {
    ...unlimited.invite,
    useCount: 50_000,
  });

  // Right now: everything but revoked and used-up works.
  assert.equal(await service.preview(revoked.token), null);
  assert.equal(await service.preview(usedUp.token), null);
  assert.ok(await service.preview(expired.token));
  assert.ok(await service.preview(unlimited.token));
  assert.ok(await service.preview(live.token));

  // Exactly at expiry the link is already dead.
  state.now = new Date(start.getTime() + dayMs);
  assert.equal(await service.preview(expired.token), null);
  assert.equal(await service.accept(memberId, expired.token), null);
  assert.equal(await service.joinAsGuest(expired.token, "G"), null);
  assert.ok(await service.preview(live.token));

  state.channelStatus = "disabled";
  assert.equal(await service.preview(live.token), null);
  assert.equal(await service.accept(memberId, live.token), null);
  assert.equal(await service.joinAsGuest(live.token, "G"), null);
  assert.equal(state.accountJoins.length, 0);
  assert.equal(state.guestJoins.length, 0);
});

// ---------------------------------------------------------------- preview / accept

test("preview describes the link without the secret", async () => {
  const { service } = setup();
  const token = await tokenOf(service, {
    audience: "anyone",
    role: "readonly",
    requireApproval: true,
    history: "all",
  });
  assert.deepEqual(await service.preview(token), {
    channelName: "general",
    channelType: "chat",
    audience: "anyone",
    role: "readonly",
    requireApproval: true,
    history: "all",
    invitedBy: "user-99",
  });
});

test("accept joins through the repository and maps invalid to null", async () => {
  const { service, state } = setup();
  const token = await tokenOf(service);
  const invite = [...state.invites.values()][0];

  assert.deepEqual(await service.accept(strangerId.toUpperCase(), token), {
    status: "joined",
    channelId,
  });
  assert.deepEqual(state.accountJoins[0], {
    inviteId: invite.id,
    accountId: strangerId,
    at: start,
  });
  for (const status of ["pending", "already_member"]) {
    state.nextAccountJoin = { status, channelId };
    assert.deepEqual(await service.accept(strangerId, token), {
      status,
      channelId,
    });
  }
  state.nextAccountJoin = { status: "invalid" };
  assert.equal(await service.accept(strangerId, token), null);
  await assert.rejects(service.accept("nope", token), NotFoundError);
});

test("account links work for anyone signed in, `anyone` links for accounts too", async () => {
  const { service } = setup();
  assert.ok(await service.accept(strangerId, await tokenOf(service)));
  assert.ok(
    await service.accept(
      strangerId,
      await tokenOf(service, { audience: "anyone" }),
    ),
  );
});

// ---------------------------------------------------------------- guests

test("guests cannot use account-audience links", async () => {
  const { service, state } = setup();
  const token = await tokenOf(service, { audience: "account" });
  assert.equal(await service.joinAsGuest(token, "Ann"), null);
  assert.equal(state.guestJoins.length, 0);
});

test("guest names are validated before the link is touched", async () => {
  const { service, state } = setup();
  const token = await tokenOf(service, { audience: "anyone" });
  for (const name of ["", "   ", "x".repeat(41), "bad\nname", "a\u0000b"]) {
    await assert.rejects(service.joinAsGuest(token, name), InputError, name);
  }
  assert.equal(state.guestJoins.length, 0);
  state.nextGuestJoin = {
    status: "joined",
    channelId,
    guestId: "g",
    deviceId: "d",
    credentialId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    displayName: "ignored",
  };
  await service.joinAsGuest(token, "  Ann  ");
  assert.equal(state.guestJoins[0].displayName, "Ann");
  await service.joinAsGuest(token, "x".repeat(40));
  await service.joinAsGuest(token, "é".repeat(40));
});

test("a direct guest join returns a hubt_ token and the display name", async () => {
  const { service, state } = setup();
  const token = await tokenOf(service, { audience: "anyone" });
  const credentialId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  state.nextGuestJoin = {
    status: "joined",
    channelId,
    guestId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
    deviceId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    credentialId,
    displayName: "Ann",
  };
  const out = await service.joinAsGuest(token, "Ann");
  assert.equal(out.status, "joined");
  assert.equal(out.displayName, "Ann");
  assert.equal(out.channelId, channelId);
  assert.equal(out.guestId, state.nextGuestJoin.guestId);
  assert.equal(out.deviceId, state.nextGuestJoin.deviceId);
  assert.match(out.token, /^hubt_[0-9a-f]{32}\.[A-Za-z0-9_-]{43}$/);
  assert.ok(out.token.startsWith(`hubt_${credentialId.replaceAll("-", "")}.`));

  const input = state.guestJoins[0];
  assert.equal(input.requestVerifier, null);
  assert.equal(input.at, start);
  assert.equal(
    input.credentialExpiresAt.getTime(),
    start.getTime() + inviteLimits.guestCredentialDays * dayMs,
  );
  // The token's secret is what the stored verifier was made from.
  const secret = out.token.slice(-43);
  assert.deepEqual(
    Buffer.from(input.credentialVerifier),
    Buffer.from(`v:${secret}`),
  );

  state.nextGuestJoin = { status: "invalid" };
  assert.equal(await service.joinAsGuest(token, "Ann"), null);
});

test("approval flow: request token, pending, denied, gone, and joined exactly once", async () => {
  const { service, state } = setup();
  const token = await tokenOf(service, {
    audience: "anyone",
    requireApproval: true,
  });
  const requestId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  state.nextGuestJoin = { status: "pending", requestId };

  const pending = await service.joinAsGuest(token, "Ann");
  assert.equal(pending.status, "pending");
  assert.match(pending.requestToken, /^hubr_[0-9a-f]{32}\.[A-Za-z0-9_-]{43}$/);
  assert.ok(
    pending.requestToken.startsWith(`hubr_${requestId.replaceAll("-", "")}.`),
  );
  const joinInput = state.guestJoins[0];
  assert.ok(joinInput.requestVerifier);
  assert.deepEqual(
    Buffer.from(joinInput.requestVerifier),
    Buffer.from(`v:${pending.requestToken.slice(-43)}`),
  );

  const requestToken = pending.requestToken;
  const verifier = Buffer.from(joinInput.requestVerifier);
  const setRequest = (status) =>
    state.guestRequests.set(requestId, { id: requestId, status, verifier });

  // The wrong secret is indistinguishable from an unknown request.
  setRequest("pending");
  assert.equal(
    await service.guestStatus(`${requestToken.slice(0, -43)}${"z".repeat(43)}`),
    null,
  );
  assert.equal(
    await service.guestStatus(`hubr_${"a".repeat(32)}.${"z".repeat(43)}`),
    null,
  );

  assert.deepEqual(await service.guestStatus(requestToken), {
    status: "pending",
  });
  setRequest("denied");
  assert.deepEqual(await service.guestStatus(requestToken), {
    status: "denied",
  });
  setRequest("collected");
  assert.deepEqual(await service.guestStatus(requestToken), { status: "gone" });
  assert.equal(state.collects.length, 0);

  // Approved: collected through the repository, which hands out a token once.
  setRequest("approved");
  const credentialId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  state.nextCollect = {
    status: "joined",
    channelId,
    guestId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
    deviceId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    credentialId,
    displayName: "Ann",
  };
  const joined = await service.guestStatus(requestToken);
  assert.equal(joined.status, "joined");
  assert.equal(joined.displayName, "Ann");
  assert.match(joined.token, /^hubt_[0-9a-f]{32}\.[A-Za-z0-9_-]{43}$/);
  assert.equal(state.collects.length, 1);
  assert.equal(state.collects[0].requestId, requestId);
  assert.deepEqual(
    Buffer.from(state.collects[0].credentialVerifier),
    Buffer.from(`v:${joined.token.slice(-43)}`),
  );

  // A lost race (or a second poll) reports what the repository says.
  for (const status of ["pending", "denied", "gone"]) {
    state.nextCollect = { status };
    assert.deepEqual(await service.guestStatus(requestToken), { status });
  }
});

// ---------------------------------------------------------------- moderation

test("moderation is owner-only: plain members get 403, strangers 404", async () => {
  const { service, state } = setup();
  const guestId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const actions = [
    (who) => service.listRequests(who, channelId),
    (who) => service.decide(who, channelId, guestId, true),
    (who) => service.listGuests(who, channelId),
    (who) => service.removeGuest(who, channelId, guestId),
    (who) => service.block(who, channelId, memberId),
    (who) => service.unblock(who, channelId, memberId),
    (who) => service.listBlocks(who, channelId),
  ];
  for (const act of actions) {
    await assert.rejects(act(memberId), ForbiddenError);
    await assert.rejects(act(readonlyId), ForbiddenError);
    await assert.rejects(act(strangerId), NotFoundError);
    await assert.rejects(act("nope"), NotFoundError);
  }
  assert.deepEqual(state.calls, [], "nothing reached the repository");
});

test("the owner lists requests, guests and blocks", async () => {
  const { service, state } = setup();
  assert.deepEqual(await service.listRequests(ownerId, channelId), []);
  assert.deepEqual(await service.listGuests(ownerId, channelId), []);
  assert.deepEqual(await service.listBlocks(ownerId, channelId), []);
  assert.deepEqual(
    state.calls.map((c) => c[0]),
    ["listRequests", "listGuests", "listBlocks"],
  );
});

test("decide approves or denies a pending request and 404s otherwise", async () => {
  const { service, state } = setup();
  const requestId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  await assert.rejects(
    service.decide(ownerId, channelId, requestId, true),
    NotFoundError,
  );
  state.decideResult = {
    id: requestId,
    channelId,
    kind: "account",
    displayName: "Bo",
    createdAt: start,
  };
  assert.equal(
    (await service.decide(ownerId, channelId, requestId.toUpperCase(), false))
      .id,
    requestId,
  );
  assert.deepEqual(state.calls.at(-1), [
    "decide",
    channelId,
    requestId,
    false,
    start,
  ]);
  await service.decide(ownerId, channelId, requestId, true);
  assert.equal(state.calls.at(-1)[3], true);
  await assert.rejects(
    service.decide(ownerId, channelId, "nope", true),
    NotFoundError,
  );
});

test("removeGuest returns the device id so live connections can be closed", async () => {
  const { service, state } = setup();
  const guestId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  assert.equal(
    await service.removeGuest(ownerId, channelId, guestId),
    state.removeGuestResult,
  );
  state.removeGuestResult = null;
  await assert.rejects(
    service.removeGuest(ownerId, channelId, guestId),
    NotFoundError,
  );
  await assert.rejects(
    service.removeGuest(ownerId, channelId, "nope"),
    NotFoundError,
  );
});

test("block and unblock call the repository and 404 when nothing changed", async () => {
  const { service, state } = setup();
  await service.block(ownerId, channelId, memberId.toUpperCase());
  assert.deepEqual(state.calls.at(-1), ["block", channelId, memberId, ownerId]);
  state.blockResult = false;
  await assert.rejects(
    service.block(ownerId, channelId, ownerId),
    NotFoundError,
  );
  await assert.rejects(
    service.block(ownerId, channelId, "nope"),
    NotFoundError,
  );

  await service.unblock(ownerId, channelId, memberId);
  assert.deepEqual(state.calls.at(-1), ["unblock", channelId, memberId]);
  state.unblockResult = false;
  await assert.rejects(
    service.unblock(ownerId, channelId, memberId),
    NotFoundError,
  );
  await assert.rejects(
    service.unblock(ownerId, channelId, "nope"),
    NotFoundError,
  );
});
