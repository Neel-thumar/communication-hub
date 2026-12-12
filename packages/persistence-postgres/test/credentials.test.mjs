import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  createPostgresPool,
  PostgresCredentialRepository,
  PostgresDeviceRepository,
} from "../dist/index.js";

test("credentials are stored, authenticated, throttled, and revoked in PostgreSQL", async () => {
  assert.ok(
    process.env.DATABASE_URL,
    "DATABASE_URL is required for integration tests",
  );
  const pool = createPostgresPool(process.env.DATABASE_URL);
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const devices = new PostgresDeviceRepository(client);
      const credentials = new PostgresCredentialRepository(client);
      const device = await devices.create("Credential test device");
      const verifier = Buffer.alloc(32, 7);
      const channelId = randomUUID();
      const expiresAt = new Date(Date.now() + 864e5);

      const created = await credentials.create({
        deviceId: device.id,
        verifier,
        scopes: ["device:read", "channel:publish"],
        allowedChannelIds: [channelId],
        expiresAt,
      });
      assert.ok(created);
      assert.deepEqual(created.scopes, ["device:read", "channel:publish"]);
      assert.deepEqual(created.allowedChannelIds, [channelId]);
      assert.equal(created.revokedAt, null);
      assert.equal(created.lastUsedAt, null);
      assert.equal("verifier" in created, false);

      const record = await credentials.findForAuthentication(created.id);
      assert.deepEqual(record?.credential, created);
      assert.ok(Buffer.from(record.verifier).equals(verifier));
      assert.deepEqual(record.device, device);
      assert.equal(await credentials.findForAuthentication(randomUUID()), null);

      const first = new Date();
      await credentials.recordUse(created.id, first);
      const soon = new Date(first.getTime() + 60_000);
      await credentials.recordUse(created.id, soon);
      let current = await credentials.findForAuthentication(created.id);
      assert.deepEqual(current.credential.lastUsedAt, first, "throttled");
      const later = new Date(first.getTime() + 10 * 60_000);
      await credentials.recordUse(created.id, later);
      current = await credentials.findForAuthentication(created.id);
      assert.deepEqual(current.credential.lastUsedAt, later);

      const revokedAt = new Date();
      assert.equal(await credentials.revoke(created.id, revokedAt), true);
      assert.equal(
        await credentials.revoke(created.id, new Date(revokedAt.getTime() + 1)),
        true,
      );
      current = await credentials.findForAuthentication(created.id);
      assert.deepEqual(current.credential.revokedAt, revokedAt, "first wins");
      assert.equal(await credentials.revoke(randomUUID(), revokedAt), false);

      await devices.disable(device.id);
      const request = {
        deviceId: device.id,
        verifier,
        scopes: ["device:read"],
        allowedChannelIds: [],
        expiresAt,
      };
      assert.equal(await credentials.create(request), null, "disabled device");
      assert.equal(
        await credentials.create({ ...request, deviceId: randomUUID() }),
        null,
        "unknown device",
      );
      current = await credentials.findForAuthentication(created.id);
      assert.equal(current.device.status, "disabled");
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

test("credentials list newest first, optionally for one device, without verifiers", async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is required");
  const pool = createPostgresPool(process.env.DATABASE_URL);
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const devices = new PostgresDeviceRepository(client);
      const credentials = new PostgresCredentialRepository(client);
      const first = await devices.create("List device one");
      const second = await devices.create("List device two");
      const make = (deviceId) =>
        credentials.create({
          deviceId,
          verifier: Buffer.alloc(32, 1),
          scopes: ["device:read"],
          allowedChannelIds: [],
          expiresAt: new Date(Date.now() + 864e5),
        });
      const a = await make(first.id);
      const b = await make(first.id);
      const c = await make(second.id);

      const forFirst = await credentials.list({ deviceId: first.id }, 10);
      assert.equal(forFirst.length, 2);
      assert.deepEqual(
        new Set(forFirst.map((x) => x.id)),
        new Set([a.id, b.id]),
      );
      assert.deepEqual(
        (await credentials.list({ deviceId: second.id }, 10)).map((x) => x.id),
        [c.id],
      );
      assert.equal(
        (await credentials.list({ deviceId: first.id }, 1)).length,
        1,
      );
      const everything = await credentials.list({}, 200);
      assert.ok([a, b, c].every((x) => everything.some((y) => y.id === x.id)));
      assert.ok(everything.every((x) => !("verifier" in x)));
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
