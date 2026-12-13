import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  createPostgresPool,
  PostgresAccountRepository,
  PostgresAssignmentRepository,
  PostgresChannelRepository,
  PostgresCredentialRepository,
  PostgresDeviceRepository,
  PostgresMemberRepository,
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
    members: new PostgresMemberRepository(client),
    devices: new PostgresDeviceRepository(client),
    assignments: new PostgresAssignmentRepository(client),
    credentials: new PostgresCredentialRepository(client),
  };
}

const newChannel = (ownerId) => ({
  ownerId,
  name: unique(),
  type: "chat",
  retentionCount: 5,
  maxPayloadBytes: 1024,
});

const roleRows = async (client, channelId) =>
  (
    await client.query(
      `SELECT account_id, role FROM public.channel_members
       WHERE channel_id = $1`,
      [channelId],
    )
  ).rows;

test("creating a channel makes its creator the one owner member", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeAccount(client);
    const { channels } = repos(client);
    const channel = await channels.create(newChannel(owner));
    assert.deepEqual(await roleRows(client, channel.id), [
      { account_id: owner, role: "owner" },
    ]);

    // A rejected duplicate adds no membership either.
    const dup = await channels.create({
      ...newChannel(owner),
      name: channel.name,
    });
    assert.equal(dup, null);
    const {
      rows: [{ count }],
    } = await client.query(
      "SELECT count(*)::int FROM public.channel_members WHERE account_id = $1",
      [owner],
    );
    assert.equal(count, 1);

    // The database allows only one owner per channel.
    const other = await makeAccount(client);
    await client.query("SAVEPOINT s");
    await assert.rejects(
      client.query(
        `INSERT INTO public.channel_members (channel_id, account_id, role)
         VALUES ($1, $2, 'owner')`,
        [channel.id, other],
      ),
      /channel_members_one_owner_idx/,
    );
    await client.query("ROLLBACK TO SAVEPOINT s");
  }));

test("findForMember and listForMember return the role and hide other channels", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeAccount(client);
    const guest = await makeAccount(client);
    const stranger = await makeAccount(client);
    const { channels, members } = repos(client);
    const shared = await channels.create(newChannel(owner));
    const private_ = await channels.create(newChannel(owner));
    await members.add(shared.id, guest, "readonly");

    assert.deepEqual(await channels.findForMember(guest, shared.id), {
      channel: shared,
      role: "readonly",
      historyFrom: null,
    });
    assert.equal(
      (await channels.findForMember(owner, shared.id)).role,
      "owner",
    );
    assert.equal(await channels.findForMember(guest, private_.id), null);
    assert.equal(await channels.findForMember(stranger, shared.id), null);
    assert.equal(await channels.findForMember(guest, randomUUID()), null);

    assert.deepEqual(
      (await channels.listForMember(guest, 100)).map((a) => [
        a.channel.id,
        a.role,
      ]),
      [[shared.id, "readonly"]],
    );
    assert.deepEqual(
      (await channels.listForMember(owner, 100))
        .map((a) => [a.channel.id, a.role])
        .sort(),
      [
        [shared.id, "owner"],
        [private_.id, "owner"],
      ].sort(),
    );
    assert.deepEqual(await channels.listForMember(stranger, 100), []);
    assert.equal((await channels.listForMember(owner, 1)).length, 1);
  }));

test("members: add is idempotent and ignores unknown or disabled accounts, list puts the owner first", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeAccount(client);
    const guest = await makeAccount(client);
    const gone = await makeAccount(client);
    const { channels, members } = repos(client);
    const channel = await channels.create(newChannel(owner));

    const added = await members.add(channel.id, guest, "member");
    assert.equal(added.accountId, guest);
    assert.equal(added.channelId, channel.id);
    assert.equal(added.role, "member");
    assert.ok(added.username);
    assert.ok(added.joinedAt instanceof Date);

    // Adding again with another role leaves the existing membership alone.
    const again = await members.add(channel.id, guest, "readonly");
    assert.equal(again.role, "member");
    assert.equal((await roleRows(client, channel.id)).length, 2);
    // ...and cannot demote or duplicate the owner.
    assert.equal(
      (await members.add(channel.id, owner, "readonly")).role,
      "owner",
    );

    assert.equal(await members.add(channel.id, randomUUID(), "member"), null);
    assert.equal(await members.add(randomUUID(), guest, "member"), null);
    await client.query(
      "UPDATE public.accounts SET status = 'disabled' WHERE id = $1",
      [gone],
    );
    assert.equal(await members.add(channel.id, gone, "member"), null);

    const listed = await members.list(channel.id, 100);
    assert.deepEqual(
      listed.map((m) => [m.accountId, m.role]),
      [
        [owner, "owner"],
        [guest, "member"],
      ],
    );
    assert.equal((await members.list(channel.id, 1)).length, 1);
    assert.deepEqual(await members.list(randomUUID(), 10), []);
  }));

test("setRole changes a member but never the owner", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeAccount(client);
    const guest = await makeAccount(client);
    const stranger = await makeAccount(client);
    const { channels, members } = repos(client);
    const channel = await channels.create(newChannel(owner));
    await members.add(channel.id, guest, "member");

    assert.equal(
      (await members.setRole(channel.id, guest, "readonly")).role,
      "readonly",
    );
    assert.equal(
      (await members.setRole(channel.id, guest, "member")).role,
      "member",
    );
    assert.equal(await members.setRole(channel.id, owner, "readonly"), null);
    assert.equal(await members.setRole(channel.id, stranger, "member"), null);
    assert.equal(
      (await channels.findForMember(owner, channel.id)).role,
      "owner",
    );
  }));

test("remove drops the member and detaches only their devices from that channel", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeAccount(client);
    const guest = await makeAccount(client);
    const stranger = await makeAccount(client);
    const { channels, members, devices, assignments } = repos(client);
    const shared = await channels.create(newChannel(owner));
    const other = await channels.create(newChannel(owner));
    await members.add(shared.id, guest, "member");
    await members.add(other.id, guest, "member");

    const ownerDevice = await devices.create(owner, unique());
    const guestDevice = await devices.create(guest, unique());
    for (const [who, device, channel] of [
      [owner, ownerDevice, shared],
      [guest, guestDevice, shared],
      [guest, guestDevice, other],
    ]) {
      assert.equal(await assignments.assign(who, device.id, channel.id), true);
    }

    assert.equal(await members.remove(shared.id, owner), false, "owner stays");
    assert.equal(await members.remove(shared.id, stranger), false);
    assert.equal(await members.remove(randomUUID(), guest), false);
    assert.equal((await assignments.list(guest, {})).length, 2);

    assert.equal(await members.remove(shared.id, guest), true);
    assert.equal(await members.remove(shared.id, guest), false, "already gone");
    assert.equal(await channels.findForMember(guest, shared.id), null);
    assert.deepEqual(
      (await assignments.list(guest, {})).map((a) => a.channelId),
      [other.id],
      "only the removed channel is detached",
    );
    assert.deepEqual(
      (await assignments.list(owner, {})).map((a) => a.channelId),
      [shared.id],
      "the owner's device is untouched",
    );
    assert.equal(
      (await members.list(shared.id, 10)).some((m) => m.accountId === guest),
      false,
    );
  }));

test("assign lets a member attach their own device to someone else's channel", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeAccount(client);
    const guest = await makeAccount(client);
    const stranger = await makeAccount(client);
    const { channels, members, devices, assignments } = repos(client);
    const channel = await channels.create(newChannel(owner));
    await members.add(channel.id, guest, "readonly");
    const guestDevice = await devices.create(guest, unique());
    const strangerDevice = await devices.create(stranger, unique());
    const ownerDevice = await devices.create(owner, unique());

    assert.equal(
      await assignments.assign(guest, guestDevice.id, channel.id),
      true,
    );
    assert.equal(
      await assignments.assign(guest, guestDevice.id, channel.id),
      true,
      "repeat is a no-op",
    );
    // A non-member cannot attach their own device.
    assert.equal(
      await assignments.assign(stranger, strangerDevice.id, channel.id),
      false,
    );
    // Nobody can attach someone else's device, member or not.
    assert.equal(
      await assignments.assign(guest, ownerDevice.id, channel.id),
      false,
    );
    assert.equal(
      await assignments.assign(owner, guestDevice.id, channel.id),
      false,
    );
    assert.equal(
      await assignments.assign(stranger, guestDevice.id, channel.id),
      false,
    );
    assert.deepEqual(
      (await assignments.list(guest, {})).map((a) => [a.deviceId, a.channelId]),
      [[guestDevice.id, channel.id]],
    );
  }));

test("forDevice lists usable and read-only channels, and is null for another owner's device", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeAccount(client);
    const guest = await makeAccount(client);
    const { channels, members, devices, assignments } = repos(client);
    const own = await channels.create(newChannel(owner));
    const shared = await channels.create(newChannel(owner));
    const watched = await channels.create(newChannel(owner));
    await members.add(shared.id, guest, "member");
    await members.add(watched.id, guest, "readonly");
    const bare = await devices.create(guest, unique());
    const device = await devices.create(guest, unique());
    for (const c of [shared, watched]) {
      await assignments.assign(guest, device.id, c.id);
    }

    const access = await assignments.forDevice(guest, device.id);
    assert.deepEqual(
      [...access.assignedChannelIds].sort(),
      [shared.id, watched.id].sort(),
    );
    assert.deepEqual(access.readOnlyChannelIds, [watched.id]);

    assert.deepEqual(await assignments.forDevice(guest, bare.id), {
      assignedChannelIds: [],
      readOnlyChannelIds: [],
      historyFloors: {},
    });
    assert.equal(await assignments.forDevice(owner, device.id), null);
    assert.equal(await assignments.forDevice(guest, randomUUID()), null);

    // Losing membership drops the channel from the device's view.
    await members.remove(shared.id, guest);
    assert.deepEqual(
      (await assignments.forDevice(guest, device.id)).assignedChannelIds,
      [watched.id],
    );
    assert.ok(own);
  }));

test("a credential reaches a channel only while its device owner is a member", () =>
  inRolledBackTransaction(async (client) => {
    const owner = await makeAccount(client);
    const guest = await makeAccount(client);
    const { channels, members, devices, assignments, credentials } =
      repos(client);
    const shared = await channels.create(newChannel(owner));
    const watched = await channels.create(newChannel(owner));
    await members.add(shared.id, guest, "member");
    await members.add(watched.id, guest, "readonly");
    const device = await devices.create(guest, unique());
    await assignments.assign(guest, device.id, shared.id);
    await assignments.assign(guest, device.id, watched.id);
    const token = await credentials.create({
      ownerId: guest,
      deviceId: device.id,
      verifier: Buffer.alloc(32, 3),
      scopes: ["channel:read", "channel:publish"],
      allowedChannelIds: [],
      label: null,
      expiresAt: new Date(Date.now() + 864e5),
    });

    let record = await credentials.findForAuthentication(token.id);
    assert.deepEqual(
      [...record.assignedChannelIds].sort(),
      [shared.id, watched.id].sort(),
    );
    assert.deepEqual(record.readOnlyChannelIds, [watched.id]);

    // Promoting the read-only member clears the flag at once.
    await members.setRole(watched.id, guest, "member");
    record = await credentials.findForAuthentication(token.id);
    assert.deepEqual(record.readOnlyChannelIds, []);

    // Removing the member makes the channel vanish from the device.
    await members.remove(shared.id, guest);
    record = await credentials.findForAuthentication(token.id);
    assert.deepEqual(record.assignedChannelIds, [watched.id]);

    // Even a leftover attachment is ignored once the membership row is gone.
    await client.query(
      "DELETE FROM public.channel_members WHERE channel_id = $1 AND account_id = $2",
      [watched.id, guest],
    );
    record = await credentials.findForAuthentication(token.id);
    assert.deepEqual(record.assignedChannelIds, []);
    assert.deepEqual(record.readOnlyChannelIds, []);
  }));
