import assert from "node:assert/strict";
import { setTimeout } from "node:timers";
import { test } from "node:test";
import {
  ChannelSignal,
  ForbiddenError,
  InputError,
  MessageService,
} from "../dist/index.js";

const now = new Date("2026-12-18T00:00:00Z");
const a = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const b = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const off = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const foreign = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const channel = (id, status = "active") => ({
  id,
  type: "chat",
  name: id.slice(0, 4),
  status,
  retentionCount: 30,
  maxPayloadBytes: 65536,
  encrypted: false,
  createdAt: now,
});

const principal = (
  scopes = ["channel:read"],
  allowed = [a, b, off],
  floors = {},
) => ({
  device: {
    id: "dev",
    ownerId: "owner",
    name: "d",
    status: "active",
    createdAt: now,
  },
  credential: {
    id: "cred",
    deviceId: "dev",
    scopes,
    allowedChannelIds: allowed,
  },
  historyFloors: floors,
});

/** Messages share one global sequence, like the real table. */
function setup() {
  const stored = []; // { channelId, cursor (string), createdAt }
  const queries = [];
  const channels = {
    findById: async (id) =>
      id === off ? channel(off, "disabled") : channel(id),
    findByIds: async (ids) =>
      ids
        .filter((id) => id !== foreign)
        .map((id) => (id === off ? channel(off, "disabled") : channel(id))),
  };
  const messages = {
    latest: async (list) => {
      queries.push(list);
      const out = [];
      for (const { channelId, after } of list) {
        const newer = stored.filter(
          (m) =>
            m.channelId === channelId &&
            BigInt(m.cursor) > BigInt(after ?? "0"),
        );
        const top = newer.at(-1);
        if (top)
          out.push({ channelId, cursor: top.cursor, createdAt: top.createdAt });
      }
      return out.sort((x, y) => Number(BigInt(y.cursor) - BigInt(x.cursor)));
    },
  };
  let seq = 0;
  const add = (channelId) => {
    seq += 1;
    stored.push({ channelId, cursor: String(seq), createdAt: now });
    return String(seq);
  };
  return { service: new MessageService(channels, messages), add, queries };
}

test("changes need channel:read and a well-formed cursor", async () => {
  const { service } = setup();
  await assert.rejects(
    service.changesAsDevice(principal(["device:read"]), undefined),
    ForbiddenError,
  );
  for (const bad of ["", "-1", "1.5", "x", "1".repeat(19)]) {
    await assert.rejects(
      service.changesAsDevice(principal(), bad),
      InputError,
      bad,
    );
  }
});

test("without a cursor: the newest message of every readable channel", async () => {
  const { service, add, queries } = setup();
  add(a);
  add(b);
  const latestA = add(a);
  add(off); // disabled channel: never reported
  const result = await service.changesAsDevice(principal(), undefined);
  assert.deepEqual(result.channelIds, [a, b]);
  assert.deepEqual(
    result.channels.map((c) => [c.channelId, c.cursor]),
    [
      [a, latestA],
      [b, "2"],
    ],
  );
  assert.equal(result.cursor, latestA);
  assert.deepEqual(
    queries.at(-1).map((q) => q.channelId),
    [a, b],
    "disabled channels are not even queried",
  );
});

test("with a cursor: only channels with newer messages; the cursor never goes back", async () => {
  const { service, add } = setup();
  add(a);
  const two = add(b);
  let result = await service.changesAsDevice(principal(), two);
  assert.deepEqual(result.channels, []);
  assert.equal(result.cursor, two);

  const three = add(a);
  result = await service.changesAsDevice(principal(), two);
  assert.deepEqual(
    result.channels.map((c) => c.channelId),
    [a],
  );
  assert.equal(result.cursor, three);
});

test("a device with no channels gets an empty answer without a query", async () => {
  const { service, queries } = setup();
  const result = await service.changesAsDevice(principal(undefined, []), "5", {
    waitMs: 10_000,
    signal: new ChannelSignal(),
  });
  assert.deepEqual(result, { cursor: "5", channels: [], channelIds: [] });
  assert.equal(queries.length, 0);
});

test("history floors hide older messages from changes", async () => {
  const { service, add, queries } = setup();
  add(a);
  add(b);
  const floors = { [a]: "1", [b]: "9" };
  let result = await service.changesAsDevice(
    principal(undefined, [a, b], floors),
    undefined,
  );
  assert.deepEqual(result.channels, [], "both below or at their floor");
  assert.deepEqual(
    queries.at(-1).map((q) => q.after),
    ["1", "9"],
  );
  await service.changesAsDevice(principal(undefined, [a, b], floors), "0");
  assert.deepEqual(
    queries.at(-1).map((q) => q.after),
    ["1", "9"],
    "later of cursor and floor",
  );
  const three = add(a);
  result = await service.changesAsDevice(
    principal(undefined, [a, b], floors),
    "0",
  );
  assert.deepEqual(
    result.channels.map((c) => c.cursor),
    [three],
  );
});

test("a waiting request wakes when a message lands in one of its channels", async () => {
  const { service, add } = setup();
  const start = add(a);
  const signal = new ChannelSignal();
  const pending = service.changesAsDevice(principal(), start, {
    waitMs: 5_000,
    signal,
  });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(signal.waiting, 1);
  signal.notify(foreign); // not one of ours: keeps waiting
  await new Promise((r) => setTimeout(r, 20));
  const next = add(b);
  signal.notify(b);
  const result = await pending;
  assert.deepEqual(
    result.channels.map((c) => c.channelId),
    [b],
  );
  assert.equal(result.cursor, next);
  assert.equal(signal.waiting, 0, "subscriptions are cleaned up");
});

test("a wait ends empty at its deadline, and wakeAll ends it early", async () => {
  const { service, add } = setup();
  const start = add(a);
  const signal = new ChannelSignal();
  const began = Date.now();
  let result = await service.changesAsDevice(principal(), start, {
    waitMs: 80,
    signal,
  });
  assert.ok(Date.now() - began >= 70);
  assert.deepEqual(result.channels, []);
  assert.equal(result.cursor, start);

  let aborted = false;
  const pending = service.changesAsDevice(principal(), start, {
    waitMs: 60_000,
    signal,
    aborted: () => aborted,
  });
  await new Promise((r) => setTimeout(r, 20));
  aborted = true;
  signal.wakeAll();
  result = await pending;
  assert.deepEqual(result.channels, []);
  assert.equal(signal.waiting, 0);
});

test("a message already there answers at once, without waiting", async () => {
  const { service, add } = setup();
  add(a);
  const signal = new ChannelSignal();
  const began = Date.now();
  const result = await service.changesAsDevice(principal(), "0", {
    waitMs: 60_000,
    signal,
  });
  assert.ok(Date.now() - began < 1000);
  assert.equal(result.channels.length, 1);
  assert.equal(signal.waiting, 0);
});
