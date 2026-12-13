import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import {
  formatPairingCode,
  InputError,
  normalizePairingCode,
  NotFoundError,
  pairingAlphabet,
  PairingService,
} from "../dist/index.js";

const owner = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const device = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const now = new Date("2026-12-13T00:00:00Z");

function setup(createResult = "ok") {
  const state = { created: [], consumed: [], issued: [], codes: new Map() };
  const secrets = {
    generateSecret: () => "s",
    createVerifier: (c) => Buffer.from(`v:${c}`),
    verify: () => true,
  };
  const repo = {
    create: async (input) => {
      state.created.push(input);
      if (createResult === "ok") {
        state.codes.set(Buffer.from(input.codeHash).toString(), input);
      }
      return createResult;
    },
    consume: async (hash, at) => {
      state.consumed.push(Buffer.from(hash).toString());
      const found = state.codes.get(Buffer.from(hash).toString());
      if (!found || found.used || found.expiresAt <= at) return null;
      found.used = true;
      return {
        ownerId: found.ownerId,
        deviceId: found.deviceId,
        deviceName: "Phone",
        scopes: found.scopes,
        ttlDays: found.ttlDays,
      };
    },
  };
  const credentials = {
    issue: async (input) => {
      state.issued.push(input);
      return {
        credential: {
          scopes: input.scopes,
          expiresAt: new Date(now.getTime() + input.ttlDays * 86_400_000),
        },
        token: "hubt_x.y",
      };
    },
  };
  let clock = now;
  const service = new PairingService(repo, credentials, secrets, () => clock);
  return { service, state, setClock: (d) => (clock = d) };
}

test("codes use an unambiguous alphabet and normalise typed input", () => {
  assert.equal(pairingAlphabet.length, 31);
  for (const bad of "0O1IL") assert.equal(pairingAlphabet.includes(bad), false);
  assert.equal(normalizePairingCode(" abcd-efgh "), "ABCDEFGH");
  assert.equal(normalizePairingCode("ABCD EFGH"), "ABCDEFGH");
  assert.equal(normalizePairingCode("ABCDEFG"), null);
  assert.equal(normalizePairingCode("ABCDEFG0"), null);
  assert.equal(formatPairingCode("ABCDEFGH"), "ABCD-EFGH");
});

test("create makes a formatted code, stores only its hash, and expires in 10 minutes", async () => {
  const { service, state } = setup();
  const made = await service.create(owner, device);
  assert.match(made.code, /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  assert.equal(made.expiresAt.getTime(), now.getTime() + 600_000);
  const stored = state.created[0];
  assert.equal(
    JSON.stringify(stored).includes(made.code.replace("-", "")),
    false,
  );
  assert.deepEqual(stored.scopes, [
    "device:read",
    "channel:read",
    "channel:publish",
  ]);
  assert.equal(stored.ttlDays, 90);
});

test("create validates scopes and lifetime and maps repository outcomes", async () => {
  const { service } = setup();
  for (const options of [
    { scopes: [] },
    { scopes: ["root"] },
    { ttlDays: 0 },
    { ttlDays: 366 },
    { ttlDays: 1.5 },
  ]) {
    await assert.rejects(service.create(owner, device, options), InputError);
  }
  await assert.rejects(service.create("nope", device), NotFoundError);
  await assert.rejects(
    setup("device_missing").service.create(owner, device),
    NotFoundError,
  );
  await assert.rejects(
    setup("too_many").service.create(owner, device),
    /3 unused codes/,
  );
  await assert.rejects(
    setup("duplicate").service.create(owner, device),
    /unique/,
  );
});

test("redeem trades a code for one token, once, with the stored scopes", async () => {
  const { service, state } = setup();
  const { code } = await service.create(owner, device, {
    scopes: ["channel:read"],
    ttlDays: 30,
  });
  const typed = code.toLowerCase();
  const paired = await service.redeem(typed);
  assert.equal(paired.deviceName, "Phone");
  assert.equal(paired.token, "hubt_x.y");
  assert.deepEqual(state.issued[0].scopes, ["channel:read"]);
  assert.equal(state.issued[0].ttlDays, 30);
  assert.equal(state.issued[0].ownerId, owner);
  assert.equal(await service.redeem(code), null, "single use");
});

test("bad, unknown and expired codes all look alike and never reach the token service", async () => {
  const { service, state, setClock } = setup();
  const { code } = await service.create(owner, device);
  for (const bad of ["", "nonsense", "ABCD-EFGH", "0000-0000"]) {
    assert.equal(await service.redeem(bad), null, bad);
  }
  setClock(new Date(now.getTime() + 601_000));
  assert.equal(await service.redeem(code), null, "expired");
  assert.equal(state.issued.length, 0);
});
