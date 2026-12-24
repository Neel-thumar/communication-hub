import assert from "node:assert/strict";
import process from "node:process";
import { test } from "node:test";
import { createPostgresPool, PostgresAuditRepository } from "../dist/index.js";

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

const record = (action, extra = {}) => ({
  action,
  actorType: "account",
  actorId: null,
  actorLabel: "root",
  targetType: null,
  targetId: null,
  targetLabel: null,
  ip: "10.0.0.1",
  details: {},
  ...extra,
});

test("audit events are stored, listed newest first, filtered and paged by cursor", () =>
  inRolledBackTransaction(async (client) => {
    const audit = new PostgresAuditRepository(client);
    await audit.record(record("account.login.failed", { ip: null }));
    await audit.record(
      record("device.registered", {
        targetType: "device",
        targetLabel: "Laptop",
        details: { note: "x" },
      }),
    );
    await audit.record(record("account.login.succeeded"));

    const [newest, middle, oldest] = await audit.list({}, 3);
    assert.equal(newest?.action, "account.login.succeeded");
    assert.equal(middle?.action, "device.registered");
    assert.deepEqual(middle?.details, { note: "x" });
    assert.equal(middle?.targetLabel, "Laptop");
    assert.equal(oldest?.action, "account.login.failed");
    assert.equal(oldest?.ip, null);
    assert.ok(newest?.occurredAt instanceof Date);

    const older = await audit.list({}, 2, newest?.cursor);
    assert.deepEqual(
      older.map((event) => event.action),
      ["device.registered", "account.login.failed"],
    );

    const logins = await audit.list({ actionPrefix: "account.login" }, 2);
    assert.deepEqual(
      logins.map((event) => event.action),
      ["account.login.succeeded", "account.login.failed"],
    );
    const exact = await audit.list({ action: "device.registered" }, 1);
    assert.equal(exact[0]?.id, middle?.id);
    // A wildcard in the prefix is matched literally, not as a pattern.
    assert.deepEqual(await audit.list({ actionPrefix: "%" }, 5), []);
  }));

test("old audit events are deleted in batches and recent ones are kept", () =>
  inRolledBackTransaction(async (client) => {
    const audit = new PostgresAuditRepository(client);
    await audit.record(record("account.logout"));
    await client.query(
      `INSERT INTO public.audit_events (action, actor_type, occurred_at)
       VALUES ('account.logout', 'account', '2000-01-01T00:00:00Z')`,
    );

    const cutoff = new Date("2001-01-01T00:00:00Z");
    assert.equal(await audit.deleteOlderThan(cutoff, 1000), 1);
    assert.equal(await audit.deleteOlderThan(cutoff, 1000), 0);
    const [kept] = await audit.list({}, 1);
    assert.equal(kept?.action, "account.logout");
  }));

test("terminal bytes are added up per account and since a moment", () =>
  inRolledBackTransaction(async (client) => {
    const audit = new PostgresAuditRepository(client);
    const closed = (account, bytes) =>
      audit.record(
        record("terminal.closed", { details: { account, bytes, seconds: 1 } }),
      );
    const past = new Date(Date.now() - 60_000);
    assert.equal(await audit.terminalBytesSince("acc-1", past), 0);
    await closed("acc-1", 1000);
    await closed("acc-1", 3_000_000_000);
    await closed("acc-2", 5);
    assert.equal(await audit.terminalBytesSince("acc-1", past), 3_000_001_000);
    const future = new Date(Date.now() + 60_000);
    assert.equal(await audit.terminalBytesSince("acc-1", future), 0);
  }));
