import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import { inviteLimits } from "@hub/application";
import {
  createPostgresPool,
  PostgresAccountRepository,
  PostgresAssignmentRepository,
  PostgresChannelRepository,
  PostgresCredentialRepository,
  PostgresDeviceRepository,
  PostgresInviteRepository,
  PostgresMemberRepository,
  PostgresMessageRepository,
} from "../dist/index.js";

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

const unique = () => `it-${randomUUID().slice(0, 8)}`;
const at = new Date();
const later = (ms) => new Date(Date.now() + ms);
const day = 24 * 60 * 60 * 1000;

async function makeAccount(client) {
  const account = await new PostgresAccountRepository(client).createAccount(
    unique(),
    "hash",
    "user",
  );
  assert.ok(account);
  return account.id;
}

function repos(client) {
  return {
    channels: new PostgresChannelRepository(client),
    messages: new PostgresMessageRepository(client),
    members: new PostgresMemberRepository(client),
    devices: new PostgresDeviceRepository(client),
    assignments: new PostgresAssignmentRepository(client),
    credentials: new PostgresCredentialRepository(client),
    invites: new PostgresInviteRepository(client),
  };
}

async function setup(client) {
  const owner = await makeAccount(client);
  const r = repos(client);
  const channel = await r.channels.create({
    ownerId: owner,
    name: unique(),
    type: "chat",
    retentionCount: 100,
    maxPayloadBytes: 1024,
  });
  return { owner, channel, ...r };
}

let verifierByte = 1;
const newInvite = (channelId, createdBy, extra = {}) => ({
  channelId,
  verifier: Buffer.alloc(32, verifierByte++ % 250),
  label: null,
  createdBy,
  audience: "account",
  role: "member",
  maxUses: 1,
  requireApproval: false,
  history: "all",
  expiresAt: later(day),
  ...extra,
});

async function makeInvite(r, channelId, createdBy, extra) {
  const invite = await r.invites.create(newInvite(channelId, createdBy, extra));
  assert.ok(invite);
  return invite;
}

const guestInput = (inviteId, name, extra = {}) => ({
  inviteId,
  displayName: name,
  requestVerifier: null,
  credentialVerifier: Buffer.alloc(32, 9),
  credentialExpiresAt: later(30 * day),
  at,
  ...extra,
});

const useCount = async (client, id) =>
  (
    await client.query(
      "SELECT use_count FROM public.channel_invites WHERE id = $1",
      [id],
    )
  ).rows[0].use_count;

async function post(r, channel, owner, count) {
  const device = await r.devices.create(owner, unique());
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(
      await r.messages.append({
        channelId: channel.id,
        senderDeviceId: device.id,
        type: "text",
        payload: { i },
        retentionCount: 100,
      }),
    );
  }
  return out;
}

test("create stores the invite with its creator name and caps live links", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const invite = await r.invites.create(
      newInvite(channel.id, owner, {
        label: "Team",
        audience: "anyone",
        role: "readonly",
        maxUses: null,
        requireApproval: true,
        history: "from_join",
      }),
    );
    assert.equal(invite.channelId, channel.id);
    assert.equal(invite.label, "Team");
    assert.equal(invite.audience, "anyone");
    assert.equal(invite.role, "readonly");
    assert.equal(invite.maxUses, null);
    assert.equal(invite.useCount, 0);
    assert.equal(invite.requireApproval, true);
    assert.equal(invite.history, "from_join");
    assert.equal(invite.createdBy, owner);
    assert.ok(invite.createdByName);
    assert.equal(invite.revokedAt, null);

    // Revoked and expired links do not count towards the cap.
    const revoked = await makeInvite(r, channel.id, owner);
    assert.equal(await r.invites.revoke(channel.id, revoked.id, at), true);
    await makeInvite(r, channel.id, owner, { expiresAt: later(-day) });
    for (let i = 1; i < inviteLimits.maxActiveInvites; i++) {
      await makeInvite(r, channel.id, owner);
    }
    assert.equal(await r.invites.create(newInvite(channel.id, owner)), null);
    // Revoking one frees a slot.
    const live = (await r.invites.list(channel.id)).find(
      (i) => i.revokedAt === null && i.expiresAt > new Date(),
    );
    await r.invites.revoke(channel.id, live.id, at);
    assert.ok(await r.invites.create(newInvite(channel.id, owner)));
  }));

test("list filters by creator, find returns the verifier and channel, revoke can be restricted", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const other = await makeAccount(client);
    await r.members.add(channel.id, other, "member");
    const mine = await makeInvite(r, channel.id, owner);
    const theirs = await makeInvite(r, channel.id, other);

    assert.equal((await r.invites.list(channel.id)).length, 2);
    assert.deepEqual(
      (await r.invites.list(channel.id, other)).map((i) => i.id),
      [theirs.id],
    );
    assert.deepEqual(await r.invites.list(randomUUID()), []);

    const record = await r.invites.find(mine.id);
    assert.equal(record.invite.id, mine.id);
    assert.equal(Buffer.from(record.verifier).length, 32);
    assert.deepEqual(record.channel, {
      id: channel.id,
      name: channel.name,
      type: "chat",
      status: "active",
    });
    assert.equal(await r.invites.find(randomUUID()), null);

    // A member can only revoke their own; the owner (no restriction) any.
    assert.equal(await r.invites.revoke(channel.id, mine.id, at, other), false);
    assert.equal((await r.invites.find(mine.id)).invite.revokedAt, null);
    assert.equal(
      await r.invites.revoke(channel.id, theirs.id, at, other),
      true,
    );
    assert.equal(await r.invites.revoke(channel.id, mine.id, at), true);
    assert.ok((await r.invites.find(mine.id)).invite.revokedAt);
    // Wrong channel or unknown id.
    assert.equal(await r.invites.revoke(randomUUID(), mine.id, at), false);
    assert.equal(await r.invites.revoke(channel.id, randomUUID(), at), false);
  }));

test("joinAsAccount joins once, uses the link only on success, and reports already_member", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const joiner = await makeAccount(client);
    const second = await makeAccount(client);
    const invite = await makeInvite(r, channel.id, owner, { maxUses: 2 });

    assert.deepEqual(
      await r.invites.joinAsAccount({
        inviteId: invite.id,
        accountId: joiner,
        at,
      }),
      { status: "joined", channelId: channel.id },
    );
    assert.equal(await useCount(client, invite.id), 1);
    assert.equal(
      (await r.channels.findForMember(joiner, channel.id)).role,
      "member",
    );

    // Already a member: reported, and no use is spent.
    assert.deepEqual(
      await r.invites.joinAsAccount({
        inviteId: invite.id,
        accountId: joiner,
        at,
      }),
      { status: "already_member", channelId: channel.id },
    );
    assert.equal(await useCount(client, invite.id), 1);
    // The owner is a member too.
    assert.equal(
      (
        await r.invites.joinAsAccount({
          inviteId: invite.id,
          accountId: owner,
          at,
        })
      ).status,
      "already_member",
    );

    assert.equal(
      (
        await r.invites.joinAsAccount({
          inviteId: invite.id,
          accountId: second,
          at,
        })
      ).status,
      "joined",
    );
    // Used up now.
    const third = await makeAccount(client);
    assert.deepEqual(
      await r.invites.joinAsAccount({
        inviteId: invite.id,
        accountId: third,
        at,
      }),
      { status: "invalid" },
    );
    assert.equal(await useCount(client, invite.id), 2);
    assert.equal(await r.channels.findForMember(third, channel.id), null);
  }));

test("joinAsAccount grants the invite role", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const joiner = await makeAccount(client);
    const invite = await makeInvite(r, channel.id, owner, { role: "readonly" });
    await r.invites.joinAsAccount({
      inviteId: invite.id,
      accountId: joiner,
      at,
    });
    assert.equal(
      (await r.channels.findForMember(joiner, channel.id)).role,
      "readonly",
    );
  }));

test("joinAsAccount refuses blocked, revoked, expired, unknown and disabled-channel cases without using the link", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const victim = await makeAccount(client);
    const joiner = await makeAccount(client);
    const open = await makeInvite(r, channel.id, owner, { maxUses: null });

    // Blocked accounts: join, get blocked, then fail to rejoin.
    await r.invites.joinAsAccount({ inviteId: open.id, accountId: victim, at });
    assert.equal(await r.invites.block(channel.id, victim, owner), true);
    const before = await useCount(client, open.id);
    assert.deepEqual(
      await r.invites.joinAsAccount({
        inviteId: open.id,
        accountId: victim,
        at,
      }),
      { status: "invalid" },
    );
    assert.equal(await useCount(client, open.id), before);

    // Unknown invite.
    assert.deepEqual(
      await r.invites.joinAsAccount({
        inviteId: randomUUID(),
        accountId: joiner,
        at,
      }),
      { status: "invalid" },
    );

    const revoked = await makeInvite(r, channel.id, owner);
    await r.invites.revoke(channel.id, revoked.id, at);
    const expired = await makeInvite(r, channel.id, owner, {
      expiresAt: new Date(at.getTime() - 1000),
    });
    for (const invite of [revoked, expired]) {
      assert.deepEqual(
        await r.invites.joinAsAccount({
          inviteId: invite.id,
          accountId: joiner,
          at,
        }),
        { status: "invalid" },
      );
      assert.equal(await useCount(client, invite.id), 0);
    }

    await client.query(
      "UPDATE public.channels SET status = 'disabled' WHERE id = $1",
      [channel.id],
    );
    assert.deepEqual(
      await r.invites.joinAsAccount({
        inviteId: open.id,
        accountId: joiner,
        at,
      }),
      { status: "invalid" },
    );
    assert.equal(await r.channels.findForMember(joiner, channel.id), null);
  }));

test("joinAsAccount refuses once the channel holds the maximum members", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const invite = await makeInvite(r, channel.id, owner, { maxUses: null });
    // The owner is member 1.
    for (let i = 1; i < inviteLimits.maxMembers; i++) {
      await r.members.add(channel.id, await makeAccount(client), "member");
    }
    const joiner = await makeAccount(client);
    assert.deepEqual(
      await r.invites.joinAsAccount({
        inviteId: invite.id,
        accountId: joiner,
        at,
      }),
      { status: "invalid" },
    );
    assert.equal(await useCount(client, invite.id), 0);
  }));

test("from_join stores the newest message seq as the member's floor, all stores null", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const [m1, m2, m3] = await post(r, channel, owner, 3);
    const fromJoin = await makeInvite(r, channel.id, owner, {
      history: "from_join",
      maxUses: null,
    });
    const all = await makeInvite(r, channel.id, owner, { maxUses: null });
    const a = await makeAccount(client);
    const b = await makeAccount(client);
    await r.invites.joinAsAccount({ inviteId: fromJoin.id, accountId: a, at });
    await r.invites.joinAsAccount({ inviteId: all.id, accountId: b, at });

    assert.equal(
      (await r.channels.findForMember(a, channel.id)).historyFrom,
      m3.cursor,
    );
    assert.equal(
      (await r.channels.findForMember(b, channel.id)).historyFrom,
      null,
    );

    // recent() honours the floor; later messages are visible.
    const [m4] = await post(r, channel, owner, 1);
    assert.deepEqual(
      (await r.messages.recent(channel.id, 50, undefined, m3.cursor)).map(
        (m) => m.id,
      ),
      [m4.id],
    );
    assert.deepEqual(
      (await r.messages.recent(channel.id, 50)).map((m) => m.id),
      [m4.id, m3.id, m2.id, m1.id],
    );
    // The floor also composes with `before`.
    assert.deepEqual(
      (await r.messages.recent(channel.id, 50, m4.cursor, m1.cursor)).map(
        (m) => m.id,
      ),
      [m3.id, m2.id],
    );
  }));

test("membership floors appear in forDevice and findForAuthentication for ordinary devices", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const [, m2] = await post(r, channel, owner, 2);
    const other = await r.channels.create({
      ownerId: owner,
      name: unique(),
      type: "chat",
      retentionCount: 5,
      maxPayloadBytes: 1024,
    });
    const invite = await makeInvite(r, channel.id, owner, {
      history: "from_join",
    });
    const joiner = await makeAccount(client);
    await r.invites.joinAsAccount({
      inviteId: invite.id,
      accountId: joiner,
      at,
    });
    await r.members.add(other.id, joiner, "member");

    const device = await r.devices.create(joiner, unique());
    await r.assignments.assign(joiner, device.id, channel.id);
    await r.assignments.assign(joiner, device.id, other.id);

    const access = await r.assignments.forDevice(joiner, device.id);
    assert.deepEqual(access.historyFloors, { [channel.id]: m2.cursor });

    const credential = await r.credentials.create({
      ownerId: joiner,
      deviceId: device.id,
      verifier: Buffer.alloc(32, 3),
      scopes: ["channel:read"],
      allowedChannelIds: [],
      label: null,
      expiresAt: later(day),
    });
    const auth = await r.credentials.findForAuthentication(credential.id);
    assert.deepEqual(auth.historyFloors, { [channel.id]: m2.cursor });
    assert.deepEqual(
      [...auth.assignedChannelIds].sort(),
      [channel.id, other.id].sort(),
    );
  }));

test("account approval creates one pending request, approve makes the member with role and floor", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const [m1] = await post(r, channel, owner, 1);
    const invite = await makeInvite(r, channel.id, owner, {
      requireApproval: true,
      history: "from_join",
      role: "readonly",
      maxUses: 5,
    });
    const joiner = await makeAccount(client);

    assert.deepEqual(
      await r.invites.joinAsAccount({
        inviteId: invite.id,
        accountId: joiner,
        at,
      }),
      { status: "pending", channelId: channel.id },
    );
    assert.equal(await useCount(client, invite.id), 1);
    assert.equal(await r.channels.findForMember(joiner, channel.id), null);

    // A second attempt reports pending without spending another use.
    assert.deepEqual(
      await r.invites.joinAsAccount({
        inviteId: invite.id,
        accountId: joiner,
        at,
      }),
      { status: "pending", channelId: channel.id },
    );
    assert.equal(await useCount(client, invite.id), 1);

    const pending = await r.invites.listRequests(channel.id);
    assert.equal(pending.length, 1);
    assert.equal(pending[0].kind, "account");
    assert.equal(pending[0].channelId, channel.id);
    assert.ok(pending[0].displayName);

    // Messages posted while waiting are above the floor taken at approval.
    const [m2] = await post(r, channel, owner, 1);
    const decided = await r.invites.decideRequest(
      channel.id,
      pending[0].id,
      true,
      at,
    );
    assert.equal(decided.id, pending[0].id);
    const access = await r.channels.findForMember(joiner, channel.id);
    assert.equal(access.role, "readonly");
    assert.equal(access.historyFrom, m2.cursor);
    assert.notEqual(m1.cursor, m2.cursor);
    assert.deepEqual(await r.invites.listRequests(channel.id), []);
    // Already decided.
    assert.equal(
      await r.invites.decideRequest(channel.id, pending[0].id, true, at),
      null,
    );
  }));

test("denying a request adds nobody; blocked accounts are not added on approve; unknown or foreign requests are null", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const elsewhere = await r.channels.create({
      ownerId: owner,
      name: unique(),
      type: "chat",
      retentionCount: 5,
      maxPayloadBytes: 1024,
    });
    const invite = await makeInvite(r, channel.id, owner, {
      requireApproval: true,
      maxUses: null,
    });
    const denied = await makeAccount(client);
    const sneaky = await makeAccount(client);
    for (const id of [denied, sneaky]) {
      await r.invites.joinAsAccount({ inviteId: invite.id, accountId: id, at });
    }
    const requests = await r.invites.listRequests(channel.id);
    assert.equal(requests.length, 2);
    const byName = (id) =>
      requests.find((q) => q.displayName !== undefined && q.id === id);
    assert.ok(byName);

    const [{ id: deniedReq }] = (
      await client.query(
        `SELECT id FROM public.channel_join_requests WHERE account_id = $1`,
        [denied],
      )
    ).rows;
    const [{ id: sneakyReq }] = (
      await client.query(
        `SELECT id FROM public.channel_join_requests WHERE account_id = $1`,
        [sneaky],
      )
    ).rows;

    // Wrong channel and unknown id.
    assert.equal(
      await r.invites.decideRequest(elsewhere.id, deniedReq, true, at),
      null,
    );
    assert.equal(
      await r.invites.decideRequest(channel.id, randomUUID(), true, at),
      null,
    );

    assert.ok(await r.invites.decideRequest(channel.id, deniedReq, false, at));
    assert.equal(await r.channels.findForMember(denied, channel.id), null);
    assert.equal(
      (
        await client.query(
          "SELECT status FROM public.channel_join_requests WHERE id = $1",
          [deniedReq],
        )
      ).rows[0].status,
      "denied",
    );

    // Blocking a pending (non-member) account is a no-op, so block via a
    // direct row to mimic "blocked after requesting".
    await client.query(
      `INSERT INTO public.channel_blocks (channel_id, account_id, blocked_by)
       VALUES ($1, $2, $3)`,
      [channel.id, sneaky, owner],
    );
    assert.ok(await r.invites.decideRequest(channel.id, sneakyReq, true, at));
    assert.equal(await r.channels.findForMember(sneaky, channel.id), null);
  }));

test("joinAsGuest creates a guest device owned by the channel owner with a channel-scoped credential", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const [, m2] = await post(r, channel, owner, 2);
    const invite = await makeInvite(r, channel.id, owner, {
      audience: "anyone",
      history: "from_join",
      maxUses: 3,
    });

    const joined = await r.invites.joinAsGuest(guestInput(invite.id, "Ann"));
    assert.equal(joined.status, "joined");
    assert.equal(joined.channelId, channel.id);
    assert.equal(joined.displayName, "Ann");
    assert.equal(await useCount(client, invite.id), 1);

    const {
      rows: [device],
    } = await client.query(
      "SELECT owner_id, kind, status, name FROM public.devices WHERE id = $1",
      [joined.deviceId],
    );
    assert.deepEqual(device, {
      owner_id: owner,
      kind: "guest",
      status: "active",
      name: "Ann",
    });
    const {
      rows: [cred],
    } = await client.query(
      `SELECT scopes, allowed_channel_ids, device_id, revoked_at
       FROM public.credentials WHERE id = $1`,
      [joined.credentialId],
    );
    assert.deepEqual([...cred.scopes].sort(), [
      "channel:publish",
      "channel:read",
      "device:read",
    ]);
    assert.deepEqual(cred.allowed_channel_ids, [channel.id]);
    assert.equal(cred.device_id, joined.deviceId);
    assert.equal(cred.revoked_at, null);
    const {
      rows: [guest],
    } = await client.query(
      `SELECT role, history_from_seq::text AS floor, invite_id, display_name
       FROM public.channel_guests WHERE id = $1`,
      [joined.guestId],
    );
    assert.deepEqual(guest, {
      role: "member",
      floor: m2.cursor,
      invite_id: invite.id,
      display_name: "Ann",
    });
    assert.equal(
      (
        await client.query(
          "SELECT 1 FROM public.device_channels WHERE device_id = $1 AND channel_id = $2",
          [joined.deviceId, channel.id],
        )
      ).rowCount,
      1,
    );
    const guests = await r.invites.listGuests(channel.id);
    assert.deepEqual(
      guests.map((g) => [g.id, g.deviceId, g.displayName, g.role]),
      [[joined.guestId, joined.deviceId, "Ann", "member"]],
    );

    // The credential authenticates the guest on that channel only.
    const auth = await r.credentials.findForAuthentication(joined.credentialId);
    assert.deepEqual(auth.assignedChannelIds, [channel.id]);
    assert.deepEqual(auth.readOnlyChannelIds, []);
    assert.deepEqual(auth.historyFloors, { [channel.id]: m2.cursor });
    assert.equal(auth.device.ownerId, owner);
    assert.equal(auth.device.status, "active");
  }));

test("readonly guests are readonly in authentication, and guests stay out of the owner's lists", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const ordinary = await r.devices.create(owner, unique());
    await r.assignments.assign(owner, ordinary.id, channel.id);
    const ordinaryCredential = await r.credentials.create({
      ownerId: owner,
      deviceId: ordinary.id,
      verifier: Buffer.alloc(32, 4),
      scopes: ["channel:read"],
      allowedChannelIds: [],
      label: null,
      expiresAt: later(day),
    });
    const invite = await makeInvite(r, channel.id, owner, {
      audience: "anyone",
      role: "readonly",
      history: "all",
    });
    const joined = await r.invites.joinAsGuest(
      guestInput(invite.id, "Watcher"),
    );
    const auth = await r.credentials.findForAuthentication(joined.credentialId);
    assert.deepEqual(auth.assignedChannelIds, [channel.id]);
    assert.deepEqual(auth.readOnlyChannelIds, [channel.id]);
    assert.deepEqual(auth.historyFloors, {});

    assert.deepEqual(
      (await r.devices.list(owner, 100)).map((d) => d.id),
      [ordinary.id],
    );
    assert.deepEqual(
      (await r.credentials.list(owner, {}, 100)).map((c) => c.id),
      [ordinaryCredential.id],
    );
    assert.deepEqual(
      (await r.assignments.list(owner, {})).map((a) => a.deviceId),
      [ordinary.id],
    );
    assert.deepEqual(
      await r.credentials.list(owner, { deviceId: joined.deviceId }, 100),
      [],
    );
  }));

test("guest links: account-audience, revoked, expired, used-up and disabled-channel links are invalid", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const accountLink = await makeInvite(r, channel.id, owner, {
      audience: "account",
    });
    assert.deepEqual(
      await r.invites.joinAsGuest(guestInput(accountLink.id, "Nope")),
      { status: "invalid" },
    );
    assert.equal(await useCount(client, accountLink.id), 0);

    const revoked = await makeInvite(r, channel.id, owner, {
      audience: "anyone",
    });
    await r.invites.revoke(channel.id, revoked.id, at);
    const expired = await makeInvite(r, channel.id, owner, {
      audience: "anyone",
      expiresAt: new Date(at.getTime() - 1000),
    });
    const single = await makeInvite(r, channel.id, owner, {
      audience: "anyone",
    });
    assert.equal(
      (await r.invites.joinAsGuest(guestInput(single.id, "One"))).status,
      "joined",
    );
    for (const invite of [revoked, expired, single]) {
      assert.deepEqual(
        await r.invites.joinAsGuest(guestInput(invite.id, "Two")),
        { status: "invalid" },
      );
    }
    assert.equal(await useCount(client, single.id), 1);

    const open = await makeInvite(r, channel.id, owner, {
      audience: "anyone",
      maxUses: null,
    });
    await client.query(
      "UPDATE public.channels SET status = 'disabled' WHERE id = $1",
      [channel.id],
    );
    assert.deepEqual(await r.invites.joinAsGuest(guestInput(open.id, "Late")), {
      status: "invalid",
    });
  }));

test("guests are capped per channel", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const invite = await makeInvite(r, channel.id, owner, {
      audience: "anyone",
      maxUses: null,
    });
    for (let i = 0; i < inviteLimits.maxGuests; i++) {
      const joined = await r.invites.joinAsGuest(
        guestInput(invite.id, `g${i}`),
      );
      assert.equal(joined.status, "joined");
    }
    assert.deepEqual(await r.invites.joinAsGuest(guestInput(invite.id, "x")), {
      status: "invalid",
    });
    assert.equal(await useCount(client, invite.id), inviteLimits.maxGuests);
  }));

test("pending requests are capped when approval is required", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const invite = await makeInvite(r, channel.id, owner, {
      audience: "anyone",
      requireApproval: true,
      maxUses: null,
    });
    for (let i = 0; i < inviteLimits.maxPendingRequests; i++) {
      const out = await r.invites.joinAsGuest(
        guestInput(invite.id, `g${i}`, {
          requestVerifier: Buffer.alloc(32, 5),
        }),
      );
      assert.equal(out.status, "pending");
    }
    assert.deepEqual(
      await r.invites.joinAsGuest(
        guestInput(invite.id, "extra", {
          requestVerifier: Buffer.alloc(32, 5),
        }),
      ),
      { status: "invalid" },
    );
  }));

test("guest approval: nothing is created until approved, then the token is collected once", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const [m1] = await post(r, channel, owner, 1);
    const invite = await makeInvite(r, channel.id, owner, {
      audience: "anyone",
      requireApproval: true,
      history: "from_join",
      role: "readonly",
      maxUses: 5,
    });
    const requestVerifier = Buffer.alloc(32, 8);
    const pending = await r.invites.joinAsGuest(
      guestInput(invite.id, "Waiting", { requestVerifier }),
    );
    assert.equal(pending.status, "pending");
    assert.equal(await useCount(client, invite.id), 1);
    assert.deepEqual(await r.invites.listGuests(channel.id), []);
    assert.equal(
      (
        await client.query(
          "SELECT count(*)::int AS n FROM public.devices WHERE kind = 'guest' AND owner_id = $1",
          [owner],
        )
      ).rows[0].n,
      0,
    );

    const record = await r.invites.findGuestRequest(pending.requestId);
    assert.equal(record.status, "pending");
    assert.deepEqual(Buffer.from(record.verifier), requestVerifier);
    assert.equal(await r.invites.findGuestRequest(randomUUID()), null);
    // Collecting before approval says pending and creates nothing.
    const collectInput = (requestId) => ({
      requestId,
      credentialVerifier: Buffer.alloc(32, 6),
      credentialExpiresAt: later(30 * day),
      at,
    });
    assert.deepEqual(
      await r.invites.collectGuest(collectInput(pending.requestId)),
      {
        status: "pending",
      },
    );

    const [listed] = await r.invites.listRequests(channel.id);
    assert.equal(listed.kind, "guest");
    assert.equal(listed.displayName, "Waiting");
    // The floor is taken when the guest is created, after this message.
    const [m2] = await post(r, channel, owner, 1);
    assert.ok(await r.invites.decideRequest(channel.id, listed.id, true, at));
    assert.equal(
      (await r.invites.findGuestRequest(pending.requestId)).status,
      "approved",
    );
    assert.deepEqual(await r.invites.listGuests(channel.id), []);

    const collected = await r.invites.collectGuest(
      collectInput(pending.requestId),
    );
    assert.equal(collected.status, "joined");
    assert.equal(collected.displayName, "Waiting");
    const auth = await r.credentials.findForAuthentication(
      collected.credentialId,
    );
    assert.deepEqual(auth.readOnlyChannelIds, [channel.id]);
    assert.deepEqual(auth.historyFloors, { [channel.id]: m2.cursor });
    assert.notEqual(m1.cursor, m2.cursor);
    assert.equal((await r.invites.listGuests(channel.id)).length, 1);

    // Second collection: gone, and nothing more is created.
    assert.deepEqual(
      await r.invites.collectGuest(collectInput(pending.requestId)),
      {
        status: "gone",
      },
    );
    assert.equal((await r.invites.listGuests(channel.id)).length, 1);
    assert.equal(
      (await r.invites.findGuestRequest(pending.requestId)).status,
      "collected",
    );
  }));

test("a denied guest request is reported as denied and creates nothing", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const invite = await makeInvite(r, channel.id, owner, {
      audience: "anyone",
      requireApproval: true,
    });
    const pending = await r.invites.joinAsGuest(
      guestInput(invite.id, "Nope", { requestVerifier: Buffer.alloc(32, 2) }),
    );
    const [listed] = await r.invites.listRequests(channel.id);
    assert.ok(await r.invites.decideRequest(channel.id, listed.id, false, at));
    assert.equal(
      (await r.invites.findGuestRequest(pending.requestId)).status,
      "denied",
    );
    assert.deepEqual(
      await r.invites.collectGuest({
        requestId: pending.requestId,
        credentialVerifier: Buffer.alloc(32, 6),
        credentialExpiresAt: later(day),
        at,
      }),
      { status: "denied" },
    );
    assert.deepEqual(await r.invites.listGuests(channel.id), []);
  }));

test("removeGuest disables the device, revokes credentials, detaches and returns the device id", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const elsewhere = await r.channels.create({
      ownerId: owner,
      name: unique(),
      type: "chat",
      retentionCount: 5,
      maxPayloadBytes: 1024,
    });
    const invite = await makeInvite(r, channel.id, owner, {
      audience: "anyone",
      maxUses: 2,
    });
    const guestA = await r.invites.joinAsGuest(guestInput(invite.id, "A"));
    const guestB = await r.invites.joinAsGuest(guestInput(invite.id, "B"));

    assert.equal(
      await r.invites.removeGuest(elsewhere.id, guestA.guestId),
      null,
    );
    assert.equal(await r.invites.removeGuest(channel.id, randomUUID()), null);
    assert.equal((await r.invites.listGuests(channel.id)).length, 2);

    assert.equal(
      await r.invites.removeGuest(channel.id, guestA.guestId),
      guestA.deviceId,
    );
    assert.deepEqual(
      (await r.invites.listGuests(channel.id)).map((g) => g.id),
      [guestB.guestId],
    );
    const {
      rows: [dev],
    } = await client.query("SELECT status FROM public.devices WHERE id = $1", [
      guestA.deviceId,
    ]);
    assert.equal(dev.status, "disabled");
    const {
      rows: [cred],
    } = await client.query(
      "SELECT revoked_at FROM public.credentials WHERE id = $1",
      [guestA.credentialId],
    );
    assert.ok(cred.revoked_at);
    const auth = await r.credentials.findForAuthentication(guestA.credentialId);
    assert.deepEqual(auth.assignedChannelIds, []);
    assert.equal(
      (
        await client.query(
          "SELECT 1 FROM public.device_channels WHERE device_id = $1",
          [guestA.deviceId],
        )
      ).rowCount,
      0,
    );
    // Removing twice finds nothing; the other guest is untouched.
    assert.equal(await r.invites.removeGuest(channel.id, guestA.guestId), null);
    const other = await r.credentials.findForAuthentication(
      guestB.credentialId,
    );
    assert.equal(other.credential.revokedAt, null);
    assert.deepEqual(other.assignedChannelIds, [channel.id]);
  }));

test("block removes a member and their device attachments, denies pending requests, and bars rejoining", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const keep = await r.channels.create({
      ownerId: owner,
      name: unique(),
      type: "chat",
      retentionCount: 5,
      maxPayloadBytes: 1024,
    });
    const member = await makeAccount(client);
    const bystander = await makeAccount(client);
    await r.members.add(channel.id, member, "member");
    await r.members.add(keep.id, member, "member");
    await r.members.add(channel.id, bystander, "member");
    const device = await r.devices.create(member, unique());
    await r.assignments.assign(member, device.id, channel.id);
    await r.assignments.assign(member, device.id, keep.id);
    // A pending request from the same account (e.g. filed before).
    const invite = await makeInvite(r, channel.id, owner, {
      requireApproval: true,
      maxUses: null,
    });
    await client.query(
      `INSERT INTO public.channel_join_requests
         (channel_id, invite_id, kind, account_id, display_name)
       VALUES ($1, $2, 'account', $3, 'x')`,
      [channel.id, invite.id, member],
    );

    // Owner and non-members cannot be blocked.
    assert.equal(await r.invites.block(channel.id, owner, owner), false);
    assert.equal(await r.invites.block(channel.id, randomUUID(), owner), false);
    assert.equal(
      await r.invites.block(channel.id, await makeAccount(client), owner),
      false,
    );
    assert.equal(
      (await r.channels.findForMember(owner, channel.id)).role,
      "owner",
    );

    assert.equal(await r.invites.block(channel.id, member, owner), true);
    assert.equal(await r.channels.findForMember(member, channel.id), null);
    assert.ok(await r.channels.findForMember(member, keep.id));
    assert.ok(await r.channels.findForMember(bystander, channel.id));
    assert.deepEqual(
      (await r.assignments.list(member, {})).map((a) => a.channelId),
      [keep.id],
    );
    assert.deepEqual(await r.invites.listRequests(channel.id), []);
    assert.equal(
      (
        await client.query(
          "SELECT status FROM public.channel_join_requests WHERE account_id = $1",
          [member],
        )
      ).rows[0].status,
      "denied",
    );

    const blocks = await r.invites.listBlocks(channel.id);
    assert.equal(blocks.length, 1);
    assert.equal(blocks[0].accountId, member);
    assert.equal(blocks[0].channelId, channel.id);
    assert.ok(blocks[0].username);
    assert.ok(blocks[0].blockedAt instanceof Date);

    // Blocked: not even a fresh link works, and a second block is false.
    const open = await makeInvite(r, channel.id, owner, { maxUses: null });
    assert.deepEqual(
      await r.invites.joinAsAccount({
        inviteId: open.id,
        accountId: member,
        at,
      }),
      { status: "invalid" },
    );
    assert.equal(await r.invites.block(channel.id, member, owner), false);

    assert.equal(await r.invites.unblock(channel.id, member), true);
    assert.equal(await r.invites.unblock(channel.id, member), false);
    assert.deepEqual(await r.invites.listBlocks(channel.id), []);
    assert.equal(
      (
        await r.invites.joinAsAccount({
          inviteId: open.id,
          accountId: member,
          at,
        })
      ).status,
      "joined",
    );
  }));

// Regression: the floor subquery once used an unqualified `channel_id`, which
// bound to messages.channel_id, so the floor was the highest seq of ANY channel.
test("from_join floor for an account is that channel's newest seq, not another channel's", () =>
  inRolledBackTransaction(async (client) => {
    const { owner, channel, ...r } = await setup(client);
    const busy = await r.channels.create({
      ownerId: owner,
      name: unique(),
      type: "chat",
      retentionCount: 100,
      maxPayloadBytes: 1024,
    });
    await post(r, busy, owner, 3);
    const invite = await makeInvite(r, channel.id, owner, {
      history: "from_join",
    });
    const joiner = await makeAccount(client);
    await r.invites.joinAsAccount({
      inviteId: invite.id,
      accountId: joiner,
      at,
    });
    // Empty channel: the floor should be 0.
    assert.equal(
      (await r.channels.findForMember(joiner, channel.id)).historyFrom,
      "0",
    );
  }));
