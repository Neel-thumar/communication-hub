import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AccessService,
  ChannelService,
  InputError,
  NotFoundError,
} from "../dist/index.js";

const ownerId = "99999999-9999-4999-8999-999999999999";
const deviceId = "11111111-1111-4111-8111-111111111111";
const channelId = "22222222-2222-4222-8222-222222222222";

test("assigning needs real ids and an existing device and channel", async () => {
  const calls = [];
  const service = new AccessService(
    {
      assign: async (o, d, c) => {
        calls.push(["assign", o, d, c]);
        return c === channelId;
      },
      unassign: async () => false,
      list: async (o, filter) => {
        calls.push(["list", o, filter]);
        return [];
      },
    },
    {},
  );
  await assert.rejects(
    service.assign(ownerId, "nope", channelId),
    NotFoundError,
  );
  await assert.rejects(
    service.assign(ownerId, deviceId, "nope"),
    NotFoundError,
  );
  assert.equal(calls.length, 0);

  await service.assign(
    ownerId.toUpperCase(),
    deviceId.toUpperCase(),
    channelId,
  );
  assert.deepEqual(calls[0], ["assign", ownerId, deviceId, channelId]);
  await assert.rejects(
    service.assign(ownerId, deviceId, "33333333-3333-4333-8333-333333333333"),
    NotFoundError,
  );
  await assert.rejects(
    service.unassign(ownerId, deviceId, channelId),
    NotFoundError,
  );
  await service.list(ownerId, { deviceId });
  assert.deepEqual(calls.at(-1), ["list", ownerId, { deviceId }]);
  await assert.rejects(
    service.list(ownerId, { channelId: "x" }),
    NotFoundError,
  );
});

test("every method rejects a non-UUID owner and forwards a valid one", async () => {
  const calls = [];
  const service = new AccessService(
    {
      assign: async (o) => calls.push(o) > 0,
      unassign: async (o) => calls.push(o) > 0,
      list: async (o) => {
        calls.push(o);
        return [];
      },
    },
    {},
  );
  const run = [
    (o) => service.assign(o, deviceId, channelId),
    (o) => service.unassign(o, deviceId, channelId),
    (o) => service.list(o),
  ];
  for (const call of run) {
    for (const bad of ["", "nope"]) {
      await assert.rejects(call(bad), NotFoundError);
    }
  }
  assert.equal(calls.length, 0);
  for (const call of run) await call(ownerId.toUpperCase());
  assert.deepEqual(calls, [ownerId, ownerId, ownerId]);
});

test("a device sees only its effective, active channels", async () => {
  const rows = [
    { id: channelId, status: "active" },
    { id: "x", status: "disabled" },
  ];
  const asked = [];
  const service = new AccessService(
    {},
    {
      findByIds: async (ids) => {
        asked.push(ids);
        return rows;
      },
    },
  );
  const channels = await service.channelsFor({
    credential: { allowedChannelIds: [channelId, "x"] },
  });
  assert.deepEqual(asked[0], [channelId, "x"]);
  assert.deepEqual(
    channels.map((c) => c.id),
    [channelId],
  );
});

test("channel update validates fields, keeps the type, and maps conflicts", async () => {
  const patches = [];
  const service = new ChannelService({
    update: async (_owner, id, patch) => {
      patches.push(patch);
      if (patch.name === "taken") return "name_taken";
      if (id !== channelId) return null;
      return { id, ...patch };
    },
  });
  for (const input of [
    {},
    { name: " " },
    { retentionCount: 0 },
    { retentionCount: 1001 },
    { maxPayloadBytes: 70000 },
    { status: "gone" },
  ]) {
    await assert.rejects(service.update(ownerId, channelId, input), InputError);
  }
  assert.equal(patches.length, 0);
  await assert.rejects(
    service.update(ownerId, channelId, { name: "taken" }),
    /already exists/,
  );
  await assert.rejects(
    service.update(ownerId, "33333333-3333-4333-8333-333333333333", {
      name: "ok",
    }),
    NotFoundError,
  );
  await assert.rejects(
    service.update(ownerId, "nope", { name: "ok" }),
    NotFoundError,
  );
  const updated = await service.update(ownerId, channelId, {
    name: " Ops ",
    retentionCount: 5,
  });
  assert.deepEqual(updated, { id: channelId, name: "Ops", retentionCount: 5 });
});

const activeDevice = {
  id: deviceId,
  name: "Pi",
  status: "active",
  createdAt: new Date("2026-12-12T00:00:00Z"),
};

function viewSetup({ device = activeDevice, access } = {}) {
  const calls = { owned: [], forDevice: [] };
  const assignments = {
    forDevice: async (o, d) => {
      calls.forDevice.push([o, d]);
      return access === undefined
        ? {
            assignedChannelIds: [channelId],
            readOnlyChannelIds: [channelId],
            historyFloors: { [channelId]: "12" },
          }
        : access;
    },
  };
  const devices = {
    findOwned: async (o, d) => {
      calls.owned.push([o, d]);
      return o === ownerId && d === deviceId ? device : null;
    },
  };
  return { calls, service: new AccessService(assignments, {}, devices) };
}

test("viewAsDevice builds a session principal for an own, active device", async () => {
  const { service, calls } = viewSetup();
  const now = new Date("2026-12-13T00:00:00Z");
  const auth = await service.viewAsDevice(
    ownerId.toUpperCase(),
    deviceId.toUpperCase(),
    now,
  );
  assert.deepEqual(calls.owned, [[ownerId, deviceId]]);
  assert.deepEqual(calls.forDevice, [[ownerId, deviceId]]);
  assert.equal(auth.device, activeDevice);
  assert.deepEqual(auth.credential.scopes, [
    "device:read",
    "channel:read",
    "channel:publish",
  ]);
  assert.equal(auth.credential.deviceId, deviceId);
  assert.deepEqual(auth.credential.allowedChannelIds, [channelId]);
  assert.deepEqual(auth.readOnlyChannelIds, [channelId]);
  assert.deepEqual(auth.historyFloors, { [channelId]: "12" });
});

test("viewAsDevice is null for foreign, disabled, malformed or unreachable devices", async () => {
  const foreign = viewSetup();
  assert.equal(
    await foreign.service.viewAsDevice(
      "66666666-6666-4666-8666-666666666666",
      deviceId,
    ),
    null,
  );
  assert.equal(foreign.calls.forDevice.length, 0);

  const disabled = viewSetup({
    device: { ...activeDevice, status: "disabled" },
  });
  assert.equal(await disabled.service.viewAsDevice(ownerId, deviceId), null);
  assert.equal(disabled.calls.forDevice.length, 0);

  const malformed = viewSetup();
  assert.equal(await malformed.service.viewAsDevice(ownerId, "nope"), null);
  assert.equal(malformed.calls.owned.length, 0);
  await assert.rejects(
    malformed.service.viewAsDevice("nope", deviceId),
    NotFoundError,
  );

  const gone = viewSetup({ access: null });
  assert.equal(await gone.service.viewAsDevice(ownerId, deviceId), null);

  // Without a devices repository there is nothing to look up.
  const bare = new AccessService({}, {});
  assert.equal(await bare.viewAsDevice(ownerId, deviceId), null);
});
