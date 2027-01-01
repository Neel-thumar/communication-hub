import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  createPostgresPool,
  PostgresAccountRepository,
  PostgresAssignmentRepository,
  PostgresChannelRepository,
  PostgresDeviceRepository,
  PostgresMemberRepository,
  PostgresPushRepository,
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
const token = () => randomBytes(40).toString("hex");

test("targets are the registered phones that can read the chat right now", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const devices = new PostgresDeviceRepository(client);
    const channels = new PostgresChannelRepository(client);
    const members = new PostgresMemberRepository(client);
    const assignments = new PostgresAssignmentRepository(client);
    const push = new PostgresPushRepository(client);
    const alice = await accounts.createAccount(unique(), "h", "user");
    const bob = await accounts.createAccount(unique(), "h", "user");
    const chat = await channels.create({
      ownerId: alice.id,
      name: unique(),
      type: "chat",
      retentionCount: 50,
      maxPayloadBytes: 1024,
    });
    await members.add(chat.id, bob.id, "member");
    const phone = async (owner, name) => {
      const device = await devices.create(owner.id, name);
      await assignments.assign(owner.id, device.id, chat.id);
      await client.query(
        `INSERT INTO public.credentials (device_id, token_verifier, scopes, expires_at)
         VALUES ($1, $2, '{channel:read}', now() + interval '1 day')`,
        [device.id, randomBytes(32)],
      );
      return device;
    };
    const a = await phone(alice, "A");
    const b = await phone(bob, "B");
    const [ta, tb] = [token(), token()];
    await push.register(a.id, ta);
    await push.register(b.id, tb);

    const targets = async () =>
      (await push.messageTargets(chat.id, a.id)).map((t) => t.token);
    assert.deepEqual(await targets(), [tb]);
    const call = await push.callTarget(chat.id, a.id, { own: false });
    assert.deepEqual([call.deviceId, call.name], [b.id, "B"]);

    // Muted (forever, then until a past time), then unmuted.
    await push.mute(b.id, chat.id, null);
    assert.deepEqual(await targets(), []);
    assert.deepEqual(await push.mutes(b.id), [
      { channelId: chat.id, until: null },
    ]);
    assert.ok(await push.callTarget(chat.id, a.id, { own: false }));
    await push.mute(b.id, chat.id, new Date(0));
    assert.deepEqual(await targets(), [tb]);
    assert.deepEqual(await push.mutes(b.id), []);
    await push.unmute(b.id, chat.id);

    // No working credential, a suspended owner, a removed member: no push.
    const without = async (sql, id) => {
      await client.query("SAVEPOINT s");
      await client.query(sql, [id]);
      const result = await targets();
      await client.query("ROLLBACK TO SAVEPOINT s");
      return result;
    };
    for (const [sql, id] of [
      [
        "UPDATE public.credentials SET revoked_at = now() WHERE device_id = $1",
        b.id,
      ],
      ["UPDATE public.accounts SET status = 'disabled' WHERE id = $1", bob.id],
      ["DELETE FROM public.channel_members WHERE account_id = $1", bob.id],
      ["UPDATE public.devices SET status = 'disabled' WHERE id = $1", b.id],
    ]) {
      assert.deepEqual(await without(sql, id), [], sql);
    }
    assert.deepEqual(await targets(), [tb]);

    // The same phone signs in again as a new device: the token moves.
    const b2 = await phone(bob, "B2");
    await push.register(b2.id, tb);
    assert.equal(await push.find(b.id), null);
    assert.deepEqual(await targets(), [tb]);
    await push.forget(tb);
    assert.deepEqual(await targets(), []);

    // Calls to the caller's own account: only when asked, never the caller.
    const pc = await phone(alice, "PC");
    const target = async (from, options) =>
      (await push.callTarget(chat.id, from.id, options))?.deviceId;
    assert.equal(await target(pc, { own: false }), undefined);
    assert.equal(await target(pc, { own: true }), a.id);
    assert.equal(await target(a, { own: true }), undefined);
    assert.equal(await target(pc, { own: true, deviceId: a.id }), a.id);
    assert.equal(await target(pc, { own: true, deviceId: b2.id }), undefined);
    await client.query(
      "UPDATE public.devices SET kind = 'guest' WHERE id = $1",
      [pc.id],
    );
    assert.equal(await target(pc, { own: true }), undefined);
  }));
