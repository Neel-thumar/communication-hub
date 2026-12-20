import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import { CredentialInputError, CredentialService } from "../dist/index.js";

const ownerId = "99999999-9999-4999-8999-999999999999";
const deviceId = "11111111-1111-4111-8111-111111111111";
const channelId = "22222222-2222-4222-8222-222222222222";
const credentialId = "33333333-3333-4333-8333-333333333333";
const start = new Date("2026-12-12T00:00:00Z");
const secretText = "s".repeat(43);

function setup({ deviceStatus = "active" } = {}) {
  const state = { now: start, stored: null, uses: [] };
  const secrets = {
    generateSecret: () => secretText,
    createVerifier: (secret) => Buffer.from(`v:${secret}`),
    verify: (secret, verifier) =>
      Buffer.from(`v:${secret}`).equals(Buffer.from(verifier)),
  };
  const repository = {
    async create(input) {
      state.created = input;
      if (deviceStatus !== "active") return null;
      state.stored = {
        credential: {
          id: credentialId,
          deviceId: input.deviceId,
          ownerId: input.ownerId,
          scopes: input.scopes,
          allowedChannelIds: input.allowedChannelIds,
          createdAt: state.now,
          expiresAt: input.expiresAt,
          revokedAt: null,
          lastUsedAt: null,
        },
        verifier: input.verifier,
        device: { id: deviceId, ownerId, name: "d", status: deviceStatus },
        assignedChannelIds: [],
        readOnlyChannelIds: [],
      };
      return state.stored.credential;
    },
    async findForAuthentication(id) {
      return state.stored?.credential.id === id ? state.stored : null;
    },
    async revoke(owner, id, at) {
      if (owner !== ownerId) return false;
      if (state.stored?.credential.id !== id) return false;
      state.stored.credential = { ...state.stored.credential, revokedAt: at };
      return true;
    },
    async recordUse(id, at) {
      state.uses.push([id, at]);
    },
  };
  const service = new CredentialService(repository, secrets, () => state.now);
  return { service, state };
}

test("issue validates input before storing and returns the token once", async () => {
  const { service, state } = setup();
  const bad = [
    { ownerId: "nope", deviceId, scopes: ["device:read"] },
    { ownerId, deviceId: "nope", scopes: ["device:read"] },
    { ownerId, deviceId, scopes: [] },
    { ownerId, deviceId, scopes: ["admin:everything"] },
    { ownerId, deviceId, scopes: ["device:read"], allowedChannelIds: ["x"] },
    { ownerId, deviceId, scopes: ["device:read"], ttlDays: 0 },
    { ownerId, deviceId, scopes: ["device:read"], ttlDays: 366 },
    { ownerId, deviceId, scopes: ["device:read"], ttlDays: 1.5 },
  ];
  for (const input of bad) {
    await assert.rejects(service.issue(input), CredentialInputError);
  }
  assert.equal(state.stored, null);

  const { credential, token } = await service.issue({
    ownerId: ownerId.toUpperCase(),
    deviceId: deviceId.toUpperCase(),
    scopes: ["device:read", "device:read"],
    allowedChannelIds: [channelId.toUpperCase(), channelId],
  });
  assert.equal(token, `hubt_${credentialId.replaceAll("-", "")}.${secretText}`);
  assert.equal(state.created.ownerId, ownerId);
  assert.deepEqual(credential.scopes, ["device:read"]);
  assert.deepEqual(credential.allowedChannelIds, [channelId]);
  assert.equal(credential.expiresAt.getTime() - start.getTime(), 90 * 864e5);
  assert.equal(JSON.stringify(credential).includes(secretText), false);
});

test("issue fails for an inactive or missing device", async () => {
  const { service } = setup({ deviceStatus: "disabled" });
  await assert.rejects(
    service.issue({ ownerId, deviceId, scopes: ["device:read"] }),
    /not found or not active/,
  );
});

test("authenticate accepts a valid token and records use", async () => {
  const { service, state } = setup();
  const { token } = await service.issue({
    ownerId,
    deviceId,
    scopes: ["device:read"],
  });
  const result = await service.authenticate(token);
  assert.equal(result?.device.id, deviceId);
  assert.deepEqual(result?.credential.scopes, ["device:read"]);
  assert.equal(state.uses.length, 1);
});

test("authenticate rejects bad, expired, revoked, and disabled-device tokens alike", async () => {
  const { service, state } = setup();
  const { token } = await service.issue({
    ownerId,
    deviceId,
    scopes: ["device:read"],
    ttlDays: 1,
  });
  const id = credentialId.replaceAll("-", "");
  const rejected = [
    "",
    "Bearer x",
    "hubt_short.secret",
    `hubt_${id}.${"x".repeat(43)}`,
    `hubt_${"0".repeat(32)}.${secretText}`,
  ];
  for (const candidate of rejected) {
    assert.equal(await service.authenticate(candidate), null, candidate);
  }
  assert.equal(state.uses.length, 0);

  state.stored.device = { ...state.stored.device, status: "disabled" };
  assert.equal(await service.authenticate(token), null);
  state.stored.device = { ...state.stored.device, status: "active" };
  assert.notEqual(await service.authenticate(token), null);

  state.now = new Date(start.getTime() + 864e5);
  assert.equal(await service.authenticate(token), null, "expired at boundary");

  state.now = start;
  assert.equal(await service.revoke(ownerId, credentialId), true);
  assert.equal(await service.authenticate(token), null);
  assert.equal(
    await service.revoke(ownerId, "33333333-3333-4333-8333-333333333334"),
    false,
  );
  await assert.rejects(service.revoke(ownerId, "nope"), CredentialInputError);
  assert.equal(
    await service.revoke("66666666-6666-4666-8666-666666666666", credentialId),
    false,
    "another owner cannot revoke it",
  );
  await assert.rejects(
    service.revoke("nope", credentialId),
    CredentialInputError,
  );
});

test("list validates its filter and limit, and forwards normalized values", async () => {
  const calls = [];
  const service = new CredentialService(
    {
      list: async (owner, filter, limit) => {
        calls.push([owner, filter, limit]);
        return [];
      },
    },
    {},
  );

  for (const options of [
    { limit: 0 },
    { limit: 201 },
    { limit: 1.5 },
    { deviceId: "nope" },
  ]) {
    await assert.rejects(
      service.list(ownerId, options),
      CredentialInputError,
      JSON.stringify(options),
    );
  }
  assert.equal(calls.length, 0);

  await assert.rejects(service.list("nope"), CredentialInputError);
  assert.equal(calls.length, 0);

  await service.list(ownerId);
  await service.list(ownerId.toUpperCase(), {
    deviceId: deviceId.toUpperCase(),
    limit: 5,
  });
  assert.deepEqual(calls, [
    [ownerId, {}, 100],
    [ownerId, { deviceId }, 5],
  ]);
});

function accessSetup(assigned, stored, readOnly = [], floors = undefined) {
  const secrets = {
    generateSecret: () => secretText,
    createVerifier: () => Buffer.alloc(32),
    verify: () => true,
  };
  const record = {
    credential: {
      id: credentialId,
      deviceId,
      scopes: ["channel:read"],
      allowedChannelIds: stored,
      label: null,
      createdAt: start,
      expiresAt: new Date("2027-01-01T00:00:00Z"),
      revokedAt: null,
      lastUsedAt: null,
    },
    verifier: Buffer.alloc(32),
    device: { id: deviceId, ownerId, name: "d", status: "active" },
    assignedChannelIds: assigned,
    readOnlyChannelIds: readOnly,
    ...(floors === undefined ? {} : { historyFloors: floors }),
  };
  const service = new CredentialService(
    {
      findForAuthentication: async () => record,
      recordUse: async () => {},
    },
    secrets,
    () => start,
  );
  return service.authenticate(
    `hubt_${credentialId.replaceAll("-", "")}.${secretText}`,
  );
}

test("a token reaches the device's assigned channels; its own list only narrows them", async () => {
  const other = "44444444-4444-4444-8444-444444444444";
  const all = await accessSetup([channelId, other], []);
  assert.deepEqual(all.credential.allowedChannelIds, [channelId, other]);

  const narrowed = await accessSetup([channelId, other], [other]);
  assert.deepEqual(narrowed.credential.allowedChannelIds, [other]);

  // Listing a channel that isn't assigned grants nothing.
  const stray = await accessSetup([channelId], [other]);
  assert.deepEqual(stray.credential.allowedChannelIds, []);

  const none = await accessSetup([], []);
  assert.deepEqual(none.credential.allowedChannelIds, []);
});

test("update validates like issue, restarts the lifetime, and needs a live token", async () => {
  const calls = [];
  const secrets = {
    generateSecret: () => secretText,
    createVerifier: () => Buffer.alloc(32),
    verify: () => true,
  };
  const service = new CredentialService(
    {
      update: async (owner, id, patch) => {
        calls.push([owner, id, patch]);
        if (owner !== ownerId) return null;
        return id === credentialId ? { id, ...patch } : null;
      },
    },
    secrets,
    () => start,
  );
  for (const input of [
    {},
    { scopes: [] },
    { scopes: ["nope"] },
    { allowedChannelIds: ["x"] },
    { ttlDays: 0 },
    { label: "x".repeat(61) },
  ]) {
    await assert.rejects(
      service.update(ownerId, credentialId, input),
      CredentialInputError,
    );
  }
  await assert.rejects(
    service.update(ownerId, "nope", { label: "a" }),
    CredentialInputError,
  );
  await assert.rejects(
    service.update("nope", credentialId, { label: "a" }),
    CredentialInputError,
  );
  assert.equal(calls.length, 0);

  await service.update(ownerId.toUpperCase(), credentialId, {
    label: "  Kitchen Pi ",
    ttlDays: 10,
  });
  assert.equal(calls[0][0], ownerId);
  assert.equal(calls[0][2].label, "Kitchen Pi");
  assert.equal(
    calls[0][2].expiresAt.getTime(),
    start.getTime() + 10 * 86_400_000,
  );
  await service.update(ownerId, credentialId, { label: "  " });
  assert.equal(calls[1][2].label, null);
  await assert.rejects(
    service.update(ownerId, "55555555-5555-4555-8555-555555555555", {
      label: "a",
    }),
    /not found/,
  );
});

test("another owner's credential looks missing on update", async () => {
  const service = new CredentialService(
    { update: async (owner) => (owner === ownerId ? {} : null) },
    {},
    () => start,
  );
  await assert.rejects(
    service.update("66666666-6666-4666-8666-666666666666", credentialId, {
      label: "a",
    }),
    /not found/,
  );
});

test("authenticate reports read-only channels, narrowed to the effective ones", async () => {
  const other = "44444444-4444-4444-8444-444444444444";
  const third = "55555555-5555-4555-8555-555555555555";

  const all = await accessSetup([channelId, other], [], [other]);
  assert.deepEqual(all.readOnlyChannelIds, [other]);

  // The token's own list drops the read-only channel, so it disappears too.
  const narrowed = await accessSetup([channelId, other], [channelId], [other]);
  assert.deepEqual(narrowed.credential.allowedChannelIds, [channelId]);
  assert.deepEqual(narrowed.readOnlyChannelIds, []);

  // A read-only id that isn't assigned at all never leaks through.
  const stray = await accessSetup([channelId], [], [third]);
  assert.deepEqual(stray.readOnlyChannelIds, []);
});

test("authenticate passes the history floors through", async () => {
  const other = "44444444-4444-4444-8444-444444444444";
  const floors = { [channelId]: "17", [other]: "3" };
  const auth = await accessSetup([channelId, other], [], [], floors);
  assert.deepEqual(auth.historyFloors, floors);
  // Floors are keyed by channel, so narrowing the token keeps them untouched.
  const narrowed = await accessSetup(
    [channelId, other],
    [channelId],
    [],
    floors,
  );
  assert.deepEqual(narrowed.historyFloors, floors);
});

test("refresh issues a same-shape token and shortens the old one to a grace period", async () => {
  const { service, state } = setup();
  const first = await service.issue({
    ownerId,
    deviceId,
    scopes: ["channel:read", "channel:manage"],
    allowedChannelIds: [channelId],
    label: "Phone",
    ttlDays: 30,
  });
  const patches = [];
  const repo = Object.getOwnPropertyDescriptor(service, "credentials").value;
  repo.list = async () => [state.stored.credential];
  repo.update = async (owner, id, patch) => {
    patches.push([owner, id, patch]);
    return state.stored.credential;
  };
  state.now = new Date(start.getTime() + 5 * 86_400_000);
  state.stored.credential.label = "Phone";
  const next = await service.refresh(ownerId, first.credential.id);
  assert.deepEqual(state.created.scopes, ["channel:read", "channel:manage"]);
  assert.deepEqual(state.created.allowedChannelIds, [channelId]);
  assert.equal(state.created.label, "Phone");
  assert.equal(
    state.created.expiresAt.getTime(),
    state.now.getTime() + 30 * 86_400_000,
  );
  assert.ok(next.token.startsWith("hubt_"));
  assert.equal(patches.length, 1);
  assert.equal(
    patches[0][2].expiresAt.getTime(),
    state.now.getTime() + 10 * 60_000,
  );
  await assert.rejects(service.refresh(ownerId, "nope"));
});
