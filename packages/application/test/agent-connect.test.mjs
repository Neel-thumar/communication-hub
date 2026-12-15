import assert from "node:assert/strict";
import { setTimeout } from "node:timers";
import { test } from "node:test";
import {
  AgentConnectService,
  ForbiddenError,
  InputError,
  RoomSignal,
  roomStatus,
} from "../dist/index.js";
import {
  defaultConfig,
  fakeSecrets,
  memoryAgentRooms,
} from "./agent-rooms-memory.mjs";

const start = new Date("2026-12-15T10:00:00Z");
function setup(config = {}) {
  const repo = memoryAgentRooms();
  let now = start;
  const service = new AgentConnectService(
    repo,
    fakeSecrets,
    async () => ({ ...defaultConfig, ...config }),
    new RoomSignal(),
    () => now,
  );
  return {
    repo,
    service,
    advance: (ms) => (now = new Date(now.getTime() + ms)),
  };
}

test("create returns two links and a watch secret with the configured times", async () => {
  const { service } = setup();
  const made = await service.create({ purpose: "  Fix the deploy  " });
  assert.match(made.links.a, /^lwl_/);
  assert.match(made.links.b, /^lwl_/);
  assert.notEqual(made.links.a, made.links.b);
  assert.match(made.watch, /^lww_/);
  assert.equal(made.room.purpose, "Fix the deploy");
  assert.equal(made.room.claimExpiresAt - start, 30 * 60_000);
  assert.equal(made.room.expiresAt - start, 240 * 60_000);
  assert.equal(roomStatus(made.room, start), "waiting");
});

test("the claim window never outlasts the room", async () => {
  const { service } = setup({ claimMinutes: 60, lifetimeMinutes: 10 });
  const made = await service.create({});
  assert.equal(made.room.claimExpiresAt - start, 10 * 60_000);
});

test("create refuses when switched off, at the room cap, or with a bad purpose", async () => {
  await assert.rejects(
    setup({ enabled: false }).service.create({}),
    ForbiddenError,
  );
  const { service } = setup();
  for (let i = 0; i < 3; i += 1) await service.create({});
  await assert.rejects(service.create({}), ForbiddenError);
  await assert.rejects(
    setup().service.create({ purpose: "x".repeat(501) }),
    InputError,
  );
});

test("reading a link does not spend it; claiming does, once", async () => {
  const { service } = setup();
  const made = await service.create({});
  assert.equal((await service.inspectLink(made.links.a)).slot, "a");
  assert.equal((await service.inspectLink(made.links.a)).slot, "a");
  const claimed = await service.claim(made.links.a, { name: " prod " });
  assert.match(claimed.token, /^lwa_/);
  assert.equal(claimed.slot, "a");
  assert.equal(claimed.room.slots[0].name, "prod");
  assert.equal(await service.claim(made.links.a), null);
  assert.equal(await service.inspectLink(made.links.a), null);
  // The other side is still open.
  assert.equal((await service.inspectLink(made.links.b)).slot, "b");
});

test("secrets of the wrong kind or shape are refused without a lookup", async () => {
  const { service } = setup();
  const made = await service.create({});
  assert.equal(await service.claim(made.watch), null);
  assert.equal(await service.watch(made.links.a), null);
  assert.equal(await service.authenticate(made.links.a), null);
  assert.equal(await service.authenticate("lwa_short"), null);
  assert.equal(await service.authenticate(undefined), null);
  assert.ok(await service.watch(made.watch));
});

test("links expire after the claim window and rooms after their lifetime", async () => {
  const { service, advance } = setup();
  const made = await service.create({});
  const a = await service.claim(made.links.a);
  advance(31 * 60_000);
  assert.equal(await service.claim(made.links.b), null);
  assert.ok(await service.authenticate(a.token));
  advance(240 * 60_000);
  assert.equal(await service.authenticate(a.token), null);
  assert.equal(await service.watch(made.watch), null);
});

test("send enforces message size, room size and closed rooms", async () => {
  const { service } = setup();
  const made = await service.create({});
  const a = await service.claim(made.links.a);
  const auth = await service.authenticate(a.token);
  await assert.rejects(service.send(auth, "   "), InputError);
  await assert.rejects(service.send(auth, "a\u0000b"), InputError);
  await assert.rejects(service.send(auth, "é".repeat(501)), InputError);
  const sent = await service.send(auth, "x".repeat(1000));
  assert.equal(sent.from, "a");
  await service.send(auth, "x".repeat(1000));
  await assert.rejects(service.send(auth, "x".repeat(600)), /full/);
  const room = await service.watch(made.watch);
  assert.equal(await service.close(room), true);
  assert.equal(await service.close(room), false);
  await assert.rejects(service.send(auth, "late"), /closed/);
  assert.equal(await service.claim(made.links.b), null);
});

test("read pages oldest first with a cursor", async () => {
  const { service } = setup({ maxRoomBytes: 100_000 });
  const made = await service.create({});
  const auth = await service.authenticate(
    (await service.claim(made.links.a)).token,
  );
  for (let i = 1; i <= 5; i += 1) await service.send(auth, `m${i}`);
  const first = await service.read(auth.room.id, { limit: 2 });
  assert.deepEqual(
    first.messages.map((m) => m.text),
    ["m1", "m2"],
  );
  assert.equal(first.more, true);
  const rest = await service.read(auth.room.id, { after: first.nextCursor });
  assert.deepEqual(
    rest.messages.map((m) => m.text),
    ["m3", "m4", "m5"],
  );
  assert.equal(rest.more, false);
  const none = await service.read(auth.room.id, { after: rest.nextCursor });
  assert.deepEqual(none.messages, []);
  assert.equal(none.nextCursor, rest.nextCursor);
  await assert.rejects(service.read(auth.room.id, { after: "x" }), InputError);
  await assert.rejects(service.read(auth.room.id, { limit: 0 }), InputError);
  await assert.rejects(
    service.read(auth.room.id, { waitSeconds: 26 }),
    InputError,
  );
});

test("a waiting read wakes when the other side sends", async () => {
  const { service } = setup();
  const made = await service.create({});
  const a = await service.authenticate(
    (await service.claim(made.links.a)).token,
  );
  const b = await service.authenticate(
    (await service.claim(made.links.b)).token,
  );
  const started = Date.now();
  const pending = service.read(b.room.id, { waitSeconds: 20 });
  setTimeout(() => void service.send(a, "ping"), 50);
  const page = await pending;
  assert.deepEqual(
    page.messages.map((m) => m.text),
    ["ping"],
  );
  assert.ok(Date.now() - started < 5000);
});

test("a waiting read returns empty when aborted", async () => {
  const { service } = setup();
  const made = await service.create({});
  const room = await service.watch(made.watch);
  const controller = new globalThis.AbortController();
  const pending = service.read(room.id, {
    waitSeconds: 20,
    abort: controller.signal,
  });
  setTimeout(() => controller.abort(), 30);
  const page = await pending;
  assert.deepEqual(page.messages, []);
});

test("RoomSignal forgets cancelled waiters", () => {
  const signal = new RoomSignal();
  const one = signal.subscribe("r");
  const two = signal.subscribe("r");
  assert.equal(signal.waiting, 2);
  one.cancel();
  assert.equal(signal.waiting, 1);
  signal.notify("r");
  assert.equal(signal.waiting, 0);
  two.cancel();
  assert.equal(signal.waiting, 0);
});

test("sweep removes rooms that ended more than ten minutes ago", async () => {
  const { service, repo, advance } = setup({ lifetimeMinutes: 5 });
  await service.create({});
  advance(14 * 60_000);
  assert.equal(await service.sweep(), 0);
  advance(2 * 60_000);
  assert.equal(await service.sweep(), 1);
  assert.equal(repo.rooms.size, 0);
});
