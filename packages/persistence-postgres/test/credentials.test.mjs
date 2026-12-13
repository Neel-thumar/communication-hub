import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  createPostgresPool,
  PostgresAccountRepository,
  PostgresCredentialRepository,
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
      const owner = await makeOwner(client);
      const devices = new PostgresDeviceRepository(client);
      const credentials = new PostgresCredentialRepository(client);
      const device = await devices.create(owner, "Credential test device");
      const verifier = Buffer.alloc(32, 7);
      const channelId = randomUUID();
      const expiresAt = new Date(Date.now() + 864e5);

      const created = await credentials.create({
        ownerId: owner,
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
      assert.equal(
        await credentials.revoke(owner, created.id, revokedAt),
        true,
      );
      assert.equal(
        await credentials.revoke(
          owner,
          created.id,
          new Date(revokedAt.getTime() + 1),
        ),
        true,
      );
      current = await credentials.findForAuthentication(created.id);
      assert.deepEqual(current.credential.revokedAt, revokedAt, "first wins");
      assert.equal(
        await credentials.revoke(owner, randomUUID(), revokedAt),
        false,
      );

      await devices.disable(owner, device.id);
      const request = {
        ownerId: owner,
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
      const owner = await makeOwner(client);
      const devices = new PostgresDeviceRepository(client);
      const credentials = new PostgresCredentialRepository(client);
      const first = await devices.create(owner, "List device one");
      const second = await devices.create(owner, "List device two");
      const make = (deviceId) =>
        credentials.create({
          ownerId: owner,
          deviceId,
          verifier: Buffer.alloc(32, 1),
          scopes: ["device:read"],
          allowedChannelIds: [],
          expiresAt: new Date(Date.now() + 864e5),
        });
      const a = await make(first.id);
      const b = await make(first.id);
      const c = await make(second.id);

      const forFirst = await credentials.list(
        owner,
        { deviceId: first.id },
        10,
      );
      assert.equal(forFirst.length, 2);
      assert.deepEqual(
        new Set(forFirst.map((x) => x.id)),
        new Set([a.id, b.id]),
      );
      assert.deepEqual(
        (await credentials.list(owner, { deviceId: second.id }, 10)).map(
          (x) => x.id,
        ),
        [c.id],
      );
      assert.equal(
        (await credentials.list(owner, { deviceId: first.id }, 1)).length,
        1,
      );
      const everything = await credentials.list(owner, {}, 200);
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

test("another owner cannot issue, list, update, or revoke a credential", () =>
  inRolledBackTransaction(async (client) => {
    const a = await makeOwner(client);
    const b = await makeOwner(client);
    const devices = new PostgresDeviceRepository(client);
    const credentials = new PostgresCredentialRepository(client);
    const device = await devices.create(a, "A's device");
    const input = (ownerId) => ({
      ownerId,
      deviceId: device.id,
      verifier: Buffer.alloc(32, 3),
      scopes: ["device:read"],
      allowedChannelIds: [],
      label: "mine",
      expiresAt: new Date(Date.now() + 864e5),
    });

    assert.equal(
      await credentials.create(input(b)),
      null,
      "B cannot issue for A's device",
    );
    const created = await credentials.create(input(a));
    assert.ok(created);

    assert.deepEqual(await credentials.list(b, {}, 100), []);
    assert.deepEqual(
      await credentials.list(b, { deviceId: device.id }, 100),
      [],
    );
    assert.equal(
      await credentials.update(b, created.id, { label: "Hijack" }),
      null,
    );
    assert.equal(await credentials.revoke(b, created.id, new Date()), false);

    const record = await credentials.findForAuthentication(created.id);
    assert.equal(record.credential.revokedAt, null);
    assert.equal(record.credential.label, "mine");
    assert.equal(record.device.ownerId, a);
    assert.deepEqual(
      (await credentials.list(a, {}, 100)).map((x) => x.id),
      [created.id],
    );
    assert.equal(
      (await credentials.update(a, created.id, { label: "ok" }))?.label,
      "ok",
    );
    assert.equal(await credentials.revoke(a, created.id, new Date()), true);
  }));
