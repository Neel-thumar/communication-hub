import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  createPostgresPool,
  PostgresAdminRepository,
  PostgresDeviceRepository,
} from "../dist/index.js";

const policy = { maxAttempts: 3, lockMs: 60_000 };

async function inRolledBackTransaction(run) {
  assert.ok(
    process.env.DATABASE_URL,
    "DATABASE_URL is required for integration tests",
  );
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

test("admin accounts enforce unique usernames and lock out after repeated failures", () =>
  inRolledBackTransaction(async (client) => {
    const admins = new PostgresAdminRepository(client);
    const name = `it-${randomUUID().slice(0, 8)}`;

    const account = await admins.createAccount(name, "hash-1");
    assert.equal(account.username, name);
    assert.equal(account.status, "active");
    assert.equal(await admins.createAccount(name, "hash-2"), null, "duplicate");

    const found = await admins.findForLogin(name);
    assert.equal(found.passwordHash, "hash-1");
    assert.equal(found.lockedUntil, null);
    assert.equal(await admins.findForLogin("missing-user"), null);

    const at = new Date("2026-12-12T10:00:00Z");
    await admins.recordLoginFailure(account.id, at, policy);
    await admins.recordLoginFailure(account.id, at, policy);
    assert.equal((await admins.findForLogin(name)).lockedUntil, null);
    await admins.recordLoginFailure(account.id, at, policy);
    const locked = (await admins.findForLogin(name)).lockedUntil;
    assert.deepEqual(locked, new Date(at.getTime() + policy.lockMs));

    // Failures during a lock neither extend it nor count toward the next one.
    await admins.recordLoginFailure(
      account.id,
      new Date(at.getTime() + 1000),
      policy,
    );
    assert.deepEqual((await admins.findForLogin(name)).lockedUntil, locked);

    await admins.recordLoginSuccess(account.id);
    assert.equal((await admins.findForLogin(name)).lockedUntil, null);
    await admins.recordLoginFailure(account.id, at, policy);
    await admins.recordLoginFailure(account.id, at, policy);
    assert.equal(
      (await admins.findForLogin(name)).lockedUntil,
      null,
      "counter was reset",
    );
  }));

test("admin sessions are stored, throttled, revoked, and revoked in bulk by setPassword", () =>
  inRolledBackTransaction(async (client) => {
    const admins = new PostgresAdminRepository(client);
    const name = `it-${randomUUID().slice(0, 8)}`;
    const account = await admins.createAccount(name, "hash-1");
    const verifier = Buffer.alloc(32, 9);
    const createdAt = new Date("2026-12-12T10:00:00Z");
    const expiresAt = new Date(createdAt.getTime() + 3_600_000);

    const session = await admins.createSession({
      adminId: account.id,
      verifier,
      csrfToken: "csrf-value",
      createdAt,
      expiresAt,
    });
    assert.equal(session.csrfToken, "csrf-value");
    assert.deepEqual(session.lastSeenAt, createdAt);
    assert.equal(session.revokedAt, null);
    assert.equal("verifier" in session, false);

    const record = await admins.findSession(session.id);
    assert.deepEqual(record.session, session);
    assert.ok(Buffer.from(record.verifier).equals(verifier));
    assert.deepEqual(record.admin, account);
    assert.equal(await admins.findSession(randomUUID()), null);

    await admins.touchSession(
      session.id,
      new Date(createdAt.getTime() + 10_000),
    );
    assert.deepEqual(
      (await admins.findSession(session.id)).session.lastSeenAt,
      createdAt,
      "throttled",
    );
    const later = new Date(createdAt.getTime() + 120_000);
    await admins.touchSession(session.id, later);
    assert.deepEqual(
      (await admins.findSession(session.id)).session.lastSeenAt,
      later,
    );

    const revokedAt = new Date(createdAt.getTime() + 200_000);
    assert.equal(await admins.revokeSession(session.id, revokedAt), true);
    assert.equal(
      await admins.revokeSession(session.id, new Date(revokedAt.getTime() + 1)),
      true,
    );
    assert.deepEqual(
      (await admins.findSession(session.id)).session.revokedAt,
      revokedAt,
      "first wins",
    );
    assert.equal(await admins.revokeSession(randomUUID(), revokedAt), false);

    const second = await admins.createSession({
      adminId: account.id,
      verifier,
      csrfToken: "c2",
      createdAt,
      expiresAt,
    });
    const reset = new Date(createdAt.getTime() + 300_000);
    assert.equal(await admins.setPassword(name, "hash-new", reset), true);
    assert.equal((await admins.findForLogin(name)).passwordHash, "hash-new");
    assert.deepEqual(
      (await admins.findSession(second.id)).session.revokedAt,
      reset,
    );
    assert.deepEqual(
      (await admins.findSession(session.id)).session.revokedAt,
      revokedAt,
      "earlier revocation kept",
    );
    assert.equal(await admins.setPassword("missing-user", "x", reset), false);
  }));

test("devices are listed newest first with a bounded limit", () =>
  inRolledBackTransaction(async (client) => {
    const devices = new PostgresDeviceRepository(client);
    const first = await devices.create("List test one");
    await client.query("SELECT pg_sleep(0.01)");
    // created_at defaults to transaction start, so tie-break by id is relied on.
    const second = await devices.create("List test two");
    const listed = await devices.list(100);
    const ids = listed.map((d) => d.id);
    assert.ok(ids.includes(first.id) && ids.includes(second.id));
    assert.equal((await devices.list(1)).length, 1);
    const sorted = [...listed].sort(
      (a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1),
    );
    assert.deepEqual(
      listed.map((d) => d.id),
      sorted.map((d) => d.id),
    );
  }));
