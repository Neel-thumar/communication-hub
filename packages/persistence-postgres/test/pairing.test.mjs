import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  createPostgresPool,
  PostgresAccountRepository,
  PostgresDeviceRepository,
  PostgresPairingRepository,
  PostgresPlatformRepository,
} from "../dist/index.js";

async function inRolledBackTransaction(run) {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is required");
  const pool = createPostgresPool(process.env.DATABASE_URL);
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await run(client);
    } finally {
      try {
        await client.query("ROLLBACK");
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.end();
  }
}

const unique = () => `it-${randomUUID().slice(0, 8)}`;
const at = new Date();
const later = (ms) => new Date(Date.now() + ms);
let byte = 1;
const input = (ownerId, deviceId, extra = {}) => ({
  codeHash: Buffer.alloc(32, byte++),
  ownerId,
  deviceId,
  scopes: ["channel:read", "channel:publish"],
  ttlDays: 30,
  at,
  expiresAt: later(600_000),
  ...extra,
});

async function setup(client) {
  const accounts = new PostgresAccountRepository(client);
  const owner = await accounts.createAccount(unique(), "hash", "user");
  const other = await accounts.createAccount(unique(), "hash", "user");
  const devices = new PostgresDeviceRepository(client);
  const device = await devices.create(owner.id, unique());
  return {
    owner,
    other,
    device,
    devices,
    repo: new PostgresPairingRepository(client),
    platform: new PostgresPlatformRepository(client),
  };
}

test("a code is only made for the owner's own active device, a few at a time", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, other, device, devices, repo } = await setup(client);
    assert.equal(
      await repo.create(input(other.id, device.id)),
      "device_missing",
    );
    assert.equal(
      await repo.create(input(owner.id, randomUUID())),
      "device_missing",
    );
    for (let i = 0; i < 3; i += 1) {
      assert.equal(await repo.create(input(owner.id, device.id)), "ok");
    }
    assert.equal(await repo.create(input(owner.id, device.id)), "too_many");
    const same = Buffer.alloc(32, 250);
    const second = await devices.create(owner.id, unique());
    assert.equal(
      await repo.create(input(owner.id, second.id, { codeHash: same })),
      "ok",
    );
    // A clash aborts the surrounding test transaction, so roll back to a savepoint.
    await client.query("SAVEPOINT clash");
    assert.equal(
      await repo.create(input(owner.id, second.id, { codeHash: same })),
      "duplicate",
    );
    await client.query("ROLLBACK TO SAVEPOINT clash");
    await devices.disable(owner.id, second.id);
    assert.equal(
      await repo.create(input(owner.id, second.id)),
      "device_missing",
    );
  }));

test("consume spends a code once, only while valid, and returns what to issue", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, device, repo } = await setup(client);
    const live = input(owner.id, device.id);
    assert.equal(await repo.create(live), "ok");
    const spent = await repo.consume(live.codeHash, new Date());
    assert.deepEqual(spent, {
      ownerId: owner.id,
      deviceId: device.id,
      deviceName: device.name,
      scopes: ["channel:read", "channel:publish"],
      ttlDays: 30,
    });
    assert.equal(
      await repo.consume(live.codeHash, new Date()),
      null,
      "single use",
    );
    assert.equal(
      await repo.consume(Buffer.alloc(32, 99), new Date()),
      null,
      "unknown",
    );

    const old = input(owner.id, device.id, {
      expiresAt: new Date(Date.now() - 1000),
    });
    assert.equal(await repo.create(old), "ok");
    assert.equal(await repo.consume(old.codeHash, new Date()), null, "expired");
  }));

test("a disabled device or suspended owner cannot be paired, and the code stays unspent", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, device, devices, repo, platform } = await setup(client);
    const a = input(owner.id, device.id);
    assert.equal(await repo.create(a), "ok");
    await platform.setStatus(owner.id, "disabled", new Date());
    assert.equal(await repo.consume(a.codeHash, new Date()), null);
    await platform.setStatus(owner.id, "active", new Date());
    await devices.disable(owner.id, device.id);
    assert.equal(await repo.consume(a.codeHash, new Date()), null);
    const {
      rows: [row],
    } = await client.query(
      "SELECT used_at FROM public.pairing_codes WHERE code_hash = $1",
      [a.codeHash],
    );
    assert.equal(row.used_at, null);
  }));

test("deleting the account removes its pairing codes with it", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, device, repo, platform } = await setup(client);
    assert.equal(await repo.create(input(owner.id, device.id)), "ok");
    assert.ok(await platform.deleteAccount(owner.id));
    const { rows } = await client.query(
      "SELECT 1 FROM public.pairing_codes WHERE owner_id = $1",
      [owner.id],
    );
    assert.equal(rows.length, 0);
  }));
