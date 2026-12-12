import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  checkPostgres,
  createPostgresPool,
  PostgresDeviceRepository,
} from "../dist/index.js";

test("the migrated schema supports device registration, lookup, and disable", async () => {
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
      const repository = new PostgresDeviceRepository(client);
      const name = "Integration test's device";
      const device = await repository.create(name);
      assert.equal(device.name, name);
      assert.equal(device.status, "active");
      assert.ok(device.createdAt instanceof Date);
      assert.deepEqual(await repository.findById(device.id), device);

      const disabled = { ...device, status: "disabled" };
      assert.deepEqual(await repository.disable(device.id), disabled);
      assert.deepEqual(await repository.disable(device.id), disabled);
      assert.deepEqual(await repository.findById(device.id), disabled);

      const missingId = randomUUID();
      assert.equal(await repository.findById(missingId), null);
      assert.equal(await repository.disable(missingId), null);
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
});
