import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  createPostgresPool,
  PostgresAccountRepository,
  PostgresChannelRepository,
  PostgresCredentialRepository,
  PostgresDeviceRepository,
  PostgresInviteRepository,
  PostgresMemberRepository,
  PostgresMessageRepository,
  PostgresPlatformRepository,
  PostgresSettingsRepository,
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
const day = 24 * 60 * 60 * 1000;
const later = (ms) => new Date(Date.now() + ms);
const count = async (client, sql, params) =>
  Number((await client.query(sql, params)).rows[0].n);

function repos(client) {
  return {
    accounts: new PostgresAccountRepository(client),
    channels: new PostgresChannelRepository(client),
    messages: new PostgresMessageRepository(client),
    members: new PostgresMemberRepository(client),
    devices: new PostgresDeviceRepository(client),
    credentials: new PostgresCredentialRepository(client),
    invites: new PostgresInviteRepository(client),
    platform: new PostgresPlatformRepository(client),
  };
}

async function makeAccount(r, role = "user") {
  const account = await r.accounts.createAccount(unique(), "hash", role);
  assert.ok(account);
  return account;
}

async function makeChannel(r, owner) {
  return r.channels.create({
    ownerId: owner.id,
    type: "chat",
    name: unique(),
    retentionCount: 50,
    maxPayloadBytes: 1024,
  });
}

const say = (r, channel, device, text, replyTo) =>
  r.messages.append({
    channelId: channel.id,
    senderDeviceId: device.id,
    type: "chat.message",
    payload: { text },
    replyTo,
    retentionCount: 50,
  });

test("deleting an account removes everything it owns and leaves other people's data", () =>
  inRolledBackTransaction(async (client) => {
    const r = repos(client);
    const doomed = await makeAccount(r);
    const friend = await makeAccount(r);
    const mine = await makeChannel(r, doomed);
    const theirs = await makeChannel(r, friend);
    await r.members.add(mine.id, friend.id, "member");
    await r.members.add(theirs.id, doomed.id, "member");

    const myDevice = await r.devices.create(doomed.id, unique());
    const friendDevice = await r.devices.create(friend.id, unique());
    await r.credentials.create({
      ownerId: doomed.id,
      deviceId: myDevice.id,
      verifier: Buffer.alloc(32, 7),
      scopes: ["channel:read"],
      allowedChannelIds: [],
      label: null,
      expiresAt: later(day),
    });
    await client.query(
      "INSERT INTO public.device_channels (device_id, channel_id) VALUES ($1, $2), ($1, $3)",
      [myDevice.id, mine.id, theirs.id],
    );
    await say(r, mine, myDevice, "in my channel");
    await say(r, theirs, myDevice, "in a friend's channel");
    const keep = await say(r, theirs, friendDevice, "friend's own message");
    // A guest of the doomed channel and an invite the doomed account made elsewhere.
    const invite = await r.invites.create({
      channelId: mine.id,
      verifier: Buffer.alloc(32, 8),
      label: null,
      createdBy: doomed.id,
      audience: "anyone",
      role: "member",
      maxUses: 3,
      requireApproval: false,
      history: "all",
      expiresAt: later(day),
    });
    await r.invites.joinAsGuest({
      inviteId: invite.id,
      displayName: "Ann",
      requestVerifier: null,
      credentialVerifier: Buffer.alloc(32, 9),
      credentialExpiresAt: later(day),
      at: new Date(),
    });
    const elsewhere = await r.invites.create({
      channelId: theirs.id,
      verifier: Buffer.alloc(32, 10),
      label: null,
      createdBy: doomed.id,
      audience: "account",
      role: "member",
      maxUses: 1,
      requireApproval: false,
      history: "all",
      expiresAt: later(day),
    });
    await r.accounts.createSession({
      accountId: doomed.id,
      verifier: Buffer.alloc(32, 1),
      csrfToken: "c",
      createdAt: new Date(),
      expiresAt: later(day),
    });
    await r.platform.createReport({
      channelId: theirs.id,
      reporterId: doomed.id,
      reason: "x",
    });

    const removed = await r.platform.deleteAccount(doomed.id);
    assert.deepEqual(removed, { channelIds: [mine.id] });

    const none = (sql, ...p) => count(client, sql, p);
    assert.equal(
      await none(
        "SELECT count(*) n FROM public.accounts WHERE id = $1",
        doomed.id,
      ),
      0,
    );
    assert.equal(
      await none(
        "SELECT count(*) n FROM public.devices WHERE owner_id = $1",
        doomed.id,
      ),
      0,
    );
    assert.equal(
      await none(
        "SELECT count(*) n FROM public.channels WHERE id = $1",
        mine.id,
      ),
      0,
    );
    assert.equal(
      await none(
        "SELECT count(*) n FROM public.messages WHERE channel_id = $1",
        mine.id,
      ),
      0,
    );
    assert.equal(
      await none(
        "SELECT count(*) n FROM public.account_sessions WHERE account_id = $1",
        doomed.id,
      ),
      0,
    );
    assert.equal(
      await none(
        "SELECT count(*) n FROM public.channel_guests WHERE channel_id = $1",
        mine.id,
      ),
      0,
    );
    assert.equal(
      await none(
        "SELECT count(*) n FROM public.channel_reports WHERE reporter_id = $1",
        doomed.id,
      ),
      0,
    );
    assert.equal(
      await none(
        "SELECT count(*) n FROM public.channel_members WHERE account_id = $1",
        doomed.id,
      ),
      0,
    );

    // The friend keeps their channel, their own message and their device;
    // the doomed account's message in it is gone, and its invite is revoked.
    assert.equal(
      await none(
        "SELECT count(*) n FROM public.channels WHERE id = $1",
        theirs.id,
      ),
      1,
    );
    assert.equal(
      await none(
        "SELECT count(*) n FROM public.devices WHERE id = $1",
        friendDevice.id,
      ),
      1,
    );
    const left = await r.messages.recent(theirs.id, 10);
    assert.deepEqual(
      left.map((m) => m.id),
      [keep.id],
    );
    const {
      rows: [inv],
    } = await client.query(
      "SELECT created_by, revoked_at FROM public.channel_invites WHERE id = $1",
      [elsewhere.id],
    );
    assert.equal(inv.created_by, friend.id);
    assert.ok(inv.revoked_at, "the deleted person's links stop working");

    assert.equal(
      await r.platform.deleteAccount(doomed.id),
      null,
      "already gone",
    );
  }));

test("admin accounts cannot be deleted through the platform repository", () =>
  inRolledBackTransaction(async (client) => {
    const r = repos(client);
    const admin = await makeAccount(r, "admin");
    assert.equal(await r.platform.deleteAccount(admin.id), null);
    assert.ok(await r.accounts.findById(admin.id));
  }));

test("suspending ends sessions and cuts off the account's tokens; reactivating restores login", () =>
  inRolledBackTransaction(async (client) => {
    const r = repos(client);
    const user = await makeAccount(r);
    const device = await r.devices.create(user.id, unique());
    const credential = await r.credentials.create({
      ownerId: user.id,
      deviceId: device.id,
      verifier: Buffer.alloc(32, 5),
      scopes: ["channel:read"],
      allowedChannelIds: [],
      label: null,
      expiresAt: later(day),
    });
    const session = await r.accounts.createSession({
      accountId: user.id,
      verifier: Buffer.alloc(32, 2),
      csrfToken: "c",
      createdAt: new Date(),
      expiresAt: later(day),
    });
    assert.ok(await r.credentials.findForAuthentication(credential.id));

    const suspended = await r.platform.setStatus(
      user.id,
      "disabled",
      new Date(),
    );
    assert.equal(suspended.status, "disabled");
    assert.equal(
      await r.credentials.findForAuthentication(credential.id),
      null,
    );
    const record = await r.accounts.findSession(session.id);
    assert.ok(record.session.revokedAt, "the session was revoked");

    const back = await r.platform.setStatus(user.id, "active", new Date());
    assert.equal(back.status, "active");
    assert.ok(await r.credentials.findForAuthentication(credential.id));
    assert.equal(
      await r.platform.setStatus(randomUUID(), "disabled", new Date()),
      null,
    );
  }));

test("limits count only the person's own devices, and null restores the default", () =>
  inRolledBackTransaction(async (client) => {
    const r = repos(client);
    const user = await makeAccount(r);
    const channel = await makeChannel(r, user);
    await r.devices.create(user.id, unique());
    const invite = await r.invites.create({
      channelId: channel.id,
      verifier: Buffer.alloc(32, 11),
      label: null,
      createdBy: user.id,
      audience: "anyone",
      role: "member",
      maxUses: 2,
      requireApproval: false,
      history: "all",
      expiresAt: later(day),
    });
    await r.invites.joinAsGuest({
      inviteId: invite.id,
      displayName: "Gus",
      requestVerifier: null,
      credentialVerifier: Buffer.alloc(32, 12),
      credentialExpiresAt: later(day),
      at: new Date(),
    });

    let usage = await r.platform.usage(user.id);
    assert.deepEqual(usage, {
      maxDevices: null,
      maxChannels: null,
      deviceCount: 1,
      channelCount: 1,
    });
    await r.platform.setQuotas(user.id, { maxDevices: 5 });
    await r.platform.setQuotas(user.id, { maxChannels: 2 });
    usage = await r.platform.usage(user.id);
    assert.equal(
      usage.maxDevices,
      5,
      "a later change leaves the other limit alone",
    );
    assert.equal(usage.maxChannels, 2);
    await r.platform.setQuotas(user.id, { maxDevices: null });
    assert.equal((await r.platform.usage(user.id)).maxDevices, null);

    // A disabled (signed-out) device stops counting toward the limit.
    const spare = await r.devices.create(user.id, unique());
    assert.equal((await r.platform.usage(user.id)).deviceCount, 2);
    await r.devices.disable(user.id, spare.id);
    assert.equal((await r.platform.usage(user.id)).deviceCount, 1);
    assert.equal(await r.platform.usage(randomUUID()), null);
    await assert.rejects(
      client.query(
        "UPDATE public.accounts SET max_devices = -1 WHERE id = $1",
        [user.id],
      ),
    );
  }));

test("a reset link works once, only while valid, and ends sessions and lockouts", () =>
  inRolledBackTransaction(async (client) => {
    const r = repos(client);
    const user = await makeAccount(r);
    const admin = await makeAccount(r, "admin");
    const session = await r.accounts.createSession({
      accountId: user.id,
      verifier: Buffer.alloc(32, 3),
      csrfToken: "c",
      createdAt: new Date(),
      expiresAt: later(day),
    });
    await client.query(
      "UPDATE public.accounts SET failed_attempts = 4, locked_until = now() + interval '1 hour' WHERE id = $1",
      [user.id],
    );
    const link = await r.accounts.createResetLink({
      accountId: user.id,
      verifier: Buffer.alloc(32, 4),
      createdBy: admin.id,
      expiresAt: later(day),
    });
    const found = await r.accounts.findResetLink(link.id);
    assert.equal(found.usedAt, null);

    const done = await r.accounts.useResetLink({
      linkId: link.id,
      passwordHash: "new-hash",
      at: new Date(),
    });
    assert.equal(done.id, user.id);
    const {
      rows: [row],
    } = await client.query(
      "SELECT password_hash, failed_attempts, locked_until FROM public.accounts WHERE id = $1",
      [user.id],
    );
    assert.deepEqual(row, {
      password_hash: "new-hash",
      failed_attempts: 0,
      locked_until: null,
    });
    assert.ok((await r.accounts.findSession(session.id)).session.revokedAt);
    assert.equal(
      await r.accounts.useResetLink({
        linkId: link.id,
        passwordHash: "again",
        at: new Date(),
      }),
      null,
      "single use",
    );

    const expired = await r.accounts.createResetLink({
      accountId: user.id,
      verifier: Buffer.alloc(32, 6),
      createdBy: admin.id,
      expiresAt: new Date(Date.now() - 1000),
    });
    assert.equal(
      await r.accounts.useResetLink({
        linkId: expired.id,
        passwordHash: "x",
        at: new Date(),
      }),
      null,
    );
    await r.platform.setStatus(user.id, "disabled", new Date());
    const blocked = await r.accounts.createResetLink({
      accountId: user.id,
      verifier: Buffer.alloc(32, 7),
      createdBy: admin.id,
      expiresAt: later(day),
    });
    assert.equal(
      await r.accounts.useResetLink({
        linkId: blocked.id,
        passwordHash: "x",
        at: new Date(),
      }),
      null,
      "a suspended account cannot be brought back by a reset link",
    );
    assert.equal(
      (await r.accounts.findResetLink(blocked.id)).usedAt,
      null,
      "and the link is not spent",
    );
  }));

test("reports are metadata only, deduplicated per person, resolved once", () =>
  inRolledBackTransaction(async (client) => {
    const r = repos(client);
    const owner = await makeAccount(r);
    const member = await makeAccount(r);
    const stranger = await makeAccount(r);
    const admin = await makeAccount(r, "admin");
    const channel = await makeChannel(r, owner);
    await r.members.add(channel.id, member.id, "member");
    const device = await r.devices.create(owner.id, unique());
    await say(r, channel, device, "secret words");

    const input = (reporterId, reason = "spam") => ({
      channelId: channel.id,
      reporterId,
      reason,
    });
    assert.equal(
      await r.platform.createReport(input(stranger.id)),
      "not_member",
    );
    assert.equal(await r.platform.createReport(input(member.id)), "ok");
    assert.equal(
      await r.platform.createReport(input(member.id, "again")),
      "duplicate",
    );
    assert.equal(
      await r.platform.createReport(input(owner.id, "me too")),
      "ok",
    );

    const reports = await r.platform.listReports(10);
    assert.equal(reports.length, 2);
    const report = reports.find((x) => x.reporterUsername === member.username);
    assert.equal(report.ownerUsername, owner.username);
    assert.equal(report.memberCount, 2);
    assert.equal(report.messageCount, 1);
    const flat = JSON.stringify(report);
    assert.equal(flat.includes("secret words"), false);
    assert.equal(flat.includes(channel.name), false, "no channel name");

    const resolved = await r.platform.resolveReport(
      report.id,
      admin.id,
      "actioned",
      new Date(),
    );
    assert.equal(resolved.status, "actioned");
    assert.equal(
      await r.platform.resolveReport(
        report.id,
        admin.id,
        "dismissed",
        new Date(),
      ),
      null,
    );
    // After resolution the same person may report again.
    assert.equal(await r.platform.createReport(input(member.id, "new")), "ok");

    assert.equal(await r.platform.disableChannel(channel.id), true);
    assert.equal((await r.channels.findById(channel.id)).status, "disabled");
    assert.equal(await r.platform.disableChannel(randomUUID()), false);
  }));

test("stats are counts only", () =>
  inRolledBackTransaction(async (client) => {
    const r = repos(client);
    const before = await r.platform.stats(new Date());
    const user = await makeAccount(r);
    await makeAccount(r, "admin");
    const channel = await makeChannel(r, user);
    await r.channels.update(user.id, channel.id, { encrypted: true });
    const device = await r.devices.create(user.id, unique());
    await say(r, channel, device, "hello");
    await client.query(
      `INSERT INTO public.audit_events (action, actor_type) VALUES ('account.login.succeeded', 'account')`,
    );
    const after = await r.platform.stats(new Date());
    assert.equal(after.accounts.total, before.accounts.total + 2);
    assert.equal(after.accounts.admins, before.accounts.admins + 1);
    assert.equal(
      after.accounts.signupsLast7Days,
      before.accounts.signupsLast7Days + 2,
    );
    assert.equal(after.channels.encrypted, before.channels.encrypted + 1);
    assert.equal(after.devices.total, before.devices.total + 1);
    assert.equal(after.messages, before.messages + 1);
    assert.ok(
      after.events24h.some((e) => e.action === "account.login.succeeded"),
    );
    assert.equal(JSON.stringify(after).includes("hello"), false);

    // Dashboard numbers: today's message and sign-up land in the last bucket.
    assert.equal(after.messagesLast24h, before.messagesLast24h + 1);
    assert.equal(after.channels.chat, before.channels.chat + 1);
    assert.equal(
      after.accounts.signupsLast30Days,
      before.accounts.signupsLast30Days + 2,
    );
    assert.equal(after.daily.length, 14);
    const today = after.daily.at(-1);
    const was = before.daily.at(-1);
    assert.equal(today.messages, was.messages + 1);
    assert.equal(today.signups, was.signups + 2);
    assert.equal(today.signIns, was.signIns + 1);
    assert.ok(
      after.daily.every((d, i, all) => i === 0 || d.date > all[i - 1].date),
    );
  }));

test("settings: a seeded table, batched upserts, who changed it", () =>
  inRolledBackTransaction(async (client) => {
    const r = repos(client);
    const settings = new PostgresSettingsRepository(client);
    const admin = await makeAccount(r, "admin");
    const seeded = await settings.loadAll();
    assert.equal(seeded.get("signup.enabled")?.value, true);
    assert.equal(seeded.get("limits.default_devices")?.value, 50);

    const at = new Date("2026-12-14T10:00:00Z");
    await settings.saveMany(
      [
        { key: "signup.enabled", value: false },
        { key: "maintenance.message", value: "Back soon" },
        { key: "brand.new_key", value: 7 },
      ],
      admin.id,
      at,
    );
    const after = await settings.loadAll();
    assert.equal(after.get("signup.enabled")?.value, false);
    assert.equal(after.get("maintenance.message")?.value, "Back soon");
    assert.equal(
      after.get("brand.new_key")?.value,
      7,
      "a new key needs no migration",
    );
    assert.equal(after.get("signup.enabled")?.updatedByName, admin.username);
    assert.equal(
      after.get("signup.enabled")?.updatedAt.toISOString(),
      at.toISOString(),
    );
    assert.equal(
      after.get("pairing.enabled")?.value,
      true,
      "untouched rows stay",
    );
    await assert.rejects(
      () => settings.saveMany([{ key: "Bad Key!", value: 1 }], admin.id, at),
      /check/i,
    );
  }));
