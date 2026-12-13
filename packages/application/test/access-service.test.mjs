import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AccessService,
  ChannelService,
  InputError,
  NotFoundError,
} from "../dist/index.js";

const deviceId = "11111111-1111-4111-8111-111111111111";
const channelId = "22222222-2222-4222-8222-222222222222";

test("assigning needs real ids and an existing device and channel", async () => {
  const calls = [];
  const service = new AccessService(
    {
      assign: async (d, c) => {
        calls.push(["assign", d, c]);
        return c === channelId;
      },
      unassign: async () => false,
      list: async (filter) => {
        calls.push(["list", filter]);
        return [];
      },
    },
    {},
  );
  await assert.rejects(service.assign("nope", channelId), NotFoundError);
  await assert.rejects(service.assign(deviceId, "nope"), NotFoundError);
  assert.equal(calls.length, 0);

  await service.assign(deviceId.toUpperCase(), channelId);
  assert.deepEqual(calls[0], ["assign", deviceId, channelId]);
  await assert.rejects(
    service.assign(deviceId, "33333333-3333-4333-8333-333333333333"),
    NotFoundError,
  );
  await assert.rejects(service.unassign(deviceId, channelId), NotFoundError);
  await service.list({ deviceId });
  assert.deepEqual(calls.at(-1), ["list", { deviceId }]);
  await assert.rejects(service.list({ channelId: "x" }), NotFoundError);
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
    update: async (id, patch) => {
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
    await assert.rejects(service.update(channelId, input), InputError);
  }
  assert.equal(patches.length, 0);
  await assert.rejects(
    service.update(channelId, { name: "taken" }),
    /already exists/,
  );
  await assert.rejects(
    service.update("33333333-3333-4333-8333-333333333333", { name: "ok" }),
    NotFoundError,
  );
  await assert.rejects(service.update("nope", { name: "ok" }), NotFoundError);
  const updated = await service.update(channelId, {
    name: " Ops ",
    retentionCount: 5,
  });
  assert.deepEqual(updated, { id: channelId, name: "Ops", retentionCount: 5 });
});
