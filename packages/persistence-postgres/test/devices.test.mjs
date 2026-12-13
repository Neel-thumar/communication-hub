import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  checkPostgres,
  createPostgresPool,
  PostgresAccountRepository,
  PostgresDeviceRepository,
} from "../dist/index.js";

const unique = () => `it-${randomUUID().slice(0, 8)}`;

async function makeOwner(client) {
  const account = await new PostgresAccountRepository(client).createAccount(
    unique(),
    "hash",
    "user",
  );
  assert.ok(account);
  return account.id;
}

async function inRolledBackTransaction(run) {
  assert.ok(
    process.env.DATABASE_URL,
    "DATABASE_URL is required for integration tests",
  );
  const pool = createPostgresPool(process.env.DATABASE_URL);
  try {
    await checkPostgres(pool);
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

test("the migrated schema supports device registration, lookup, and disable", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeOwner(client);
    const repository = new PostgresDeviceRepository(client);
    const name = "Integration test's device";
    const device = await repository.create(owner, name);
    assert.equal(device.name, name);
    assert.equal(device.status, "active");
    assert.equal(device.ownerId, owner);
    assert.ok(device.createdAt instanceof Date);
    assert.deepEqual(await repository.findOwned(owner, device.id), device);

    const disabled = { ...device, status: "disabled" };
    assert.deepEqual(await repository.disable(owner, device.id), disabled);
    assert.deepEqual(await repository.disable(owner, device.id), disabled);
    assert.deepEqual(await repository.findOwned(owner, device.id), disabled);

    const missingId = randomUUID();
    assert.equal(await repository.findOwned(owner, missingId), null);
    assert.equal(await repository.disable(owner, missingId), null);
  }));

test("another owner cannot find, list, update, or disable a device", () =>
  inRolledBackTransaction(async (client) => {
    const a = await makeOwner(client);
    const b = await makeOwner(client);
    const repository = new PostgresDeviceRepository(client);
    const mine = await repository.create(a, "A's device");
    const theirs = await repository.create(b, "B's device");

    assert.equal(await repository.findOwned(b, mine.id), null);
    assert.deepEqual(
      (await repository.list(b, 100)).map((d) => d.id),
      [theirs.id],
    );
    assert.deepEqual(
      (await repository.list(a, 100)).map((d) => d.id),
      [mine.id],
    );
    assert.equal(await repository.update(b, mine.id, { name: "Hijack" }), null);
    assert.equal(
      await repository.update(b, mine.id, { status: "disabled" }),
      null,
    );
    assert.equal(await repository.disable(b, mine.id), null);

    // Untouched for its real owner.
    assert.deepEqual(await repository.findOwned(a, mine.id), mine);
    const renamed = await repository.update(a, mine.id, { name: "Renamed" });
    assert.equal(renamed?.name, "Renamed");
    assert.equal(renamed?.ownerId, a);
  }));
