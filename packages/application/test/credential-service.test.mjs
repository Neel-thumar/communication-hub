import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import { CredentialInputError, CredentialService } from "../dist/index.js";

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
      if (deviceStatus !== "active") return null;
      state.stored = {
        credential: {
          id: credentialId,
          deviceId: input.deviceId,
          scopes: input.scopes,
          allowedChannelIds: input.allowedChannelIds,
          createdAt: state.now,
          expiresAt: input.expiresAt,
          revokedAt: null,
          lastUsedAt: null,
        },
        verifier: input.verifier,
        device: { id: deviceId, name: "d", status: deviceStatus },
      };
      return state.stored.credential;
    },
    async findForAuthentication(id) {
      return state.stored?.credential.id === id ? state.stored : null;
    },
    async revoke(id, at) {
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
    { deviceId: "nope", scopes: ["device:read"] },
    { deviceId, scopes: [] },
    { deviceId, scopes: ["admin:everything"] },
    { deviceId, scopes: ["device:read"], allowedChannelIds: ["x"] },
    { deviceId, scopes: ["device:read"], ttlDays: 0 },
    { deviceId, scopes: ["device:read"], ttlDays: 366 },
    { deviceId, scopes: ["device:read"], ttlDays: 1.5 },
  ];
  for (const input of bad) {
    await assert.rejects(service.issue(input), CredentialInputError);
  }
  assert.equal(state.stored, null);

  const { credential, token } = await service.issue({
    deviceId: deviceId.toUpperCase(),
    scopes: ["device:read", "device:read"],
    allowedChannelIds: [channelId.toUpperCase(), channelId],
  });
  assert.equal(token, `hubt_${credentialId.replaceAll("-", "")}.${secretText}`);
  assert.deepEqual(credential.scopes, ["device:read"]);
  assert.deepEqual(credential.allowedChannelIds, [channelId]);
  assert.equal(credential.expiresAt.getTime() - start.getTime(), 90 * 864e5);
  assert.equal(JSON.stringify(credential).includes(secretText), false);
});

test("issue fails for an inactive or missing device", async () => {
  const { service } = setup({ deviceStatus: "disabled" });
  await assert.rejects(
    service.issue({ deviceId, scopes: ["device:read"] }),
    /not found or not active/,
  );
});

test("authenticate accepts a valid token and records use", async () => {
  const { service, state } = setup();
  const { token } = await service.issue({ deviceId, scopes: ["device:read"] });
  const result = await service.authenticate(token);
  assert.equal(result?.device.id, deviceId);
  assert.deepEqual(result?.credential.scopes, ["device:read"]);
  assert.equal(state.uses.length, 1);
});

test("authenticate rejects bad, expired, revoked, and disabled-device tokens alike", async () => {
  const { service, state } = setup();
  const { token } = await service.issue({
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
  assert.equal(await service.revoke(credentialId), true);
  assert.equal(await service.authenticate(token), null);
  assert.equal(
    await service.revoke("33333333-3333-4333-8333-333333333334"),
    false,
  );
  await assert.rejects(service.revoke("nope"), CredentialInputError);
});

test("list validates its filter and limit, and forwards normalized values", async () => {
  const calls = [];
  const service = new CredentialService(
    {
      list: async (filter, limit) => {
        calls.push([filter, limit]);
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
      service.list(options),
      CredentialInputError,
      JSON.stringify(options),
    );
  }
  assert.equal(calls.length, 0);

  await service.list();
  await service.list({ deviceId: deviceId.toUpperCase(), limit: 5 });
  assert.deepEqual(calls, [
    [{}, 100],
    [{ deviceId }, 5],
  ]);
});

function accessSetup(assigned, stored) {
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
    device: { id: deviceId, name: "d", status: "active" },
    assignedChannelIds: assigned,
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
      update: async (id, patch) => {
        calls.push([id, patch]);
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
      service.update(credentialId, input),
      CredentialInputError,
    );
  }
  await assert.rejects(
    service.update("nope", { label: "a" }),
    CredentialInputError,
  );
  assert.equal(calls.length, 0);

  await service.update(credentialId, { label: "  Kitchen Pi ", ttlDays: 10 });
  assert.equal(calls[0][1].label, "Kitchen Pi");
  assert.equal(
    calls[0][1].expiresAt.getTime(),
    start.getTime() + 10 * 86_400_000,
  );
  await service.update(credentialId, { label: "  " });
  assert.equal(calls[1][1].label, null);
  await assert.rejects(
    service.update("55555555-5555-4555-8555-555555555555", { label: "a" }),
    /not found/,
  );
});
