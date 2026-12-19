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
  for (const slot of made.room.slots) {
    assert.equal(slot.claimExpiresAt - start, 30 * 60_000);
  }
  assert.equal(made.room.expiresAt - start, 240 * 60_000);
  assert.equal(roomStatus(made.room, start), "waiting");
});

test("the claim window never outlasts the room", async () => {
  const { service } = setup({ claimMinutes: 60, lifetimeMinutes: 10 });
  const made = await service.create({});
  assert.equal(made.room.slots[0].claimExpiresAt - start, 10 * 60_000);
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
  assert.equal(sent.message.from, "a");
  assert.equal(sent.duplicate, false);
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

test("start makes a room with the maker already in as Agent A", async () => {
  const { service } = setup();
  const started = await service.start({ name: " prod ", purpose: "Fix it" });
  assert.equal(started.slot, "a");
  assert.match(started.token, /^lwa_/);
  assert.match(started.invite, /^lwl_/);
  assert.match(started.watch, /^lww_/);
  assert.equal(started.room.slots[0].name, "prod");
  assert.ok(started.room.slots[0].claimedAt);
  assert.equal(started.room.slots[1].claimedAt, null);
  const auth = await service.authenticate(started.token);
  assert.equal(auth.slot, "a");
  assert.equal(auth.room.slots[0].name, "prod");
  // The invite is for the other side.
  assert.equal((await service.inspectLink(started.invite)).slot, "b");
  await assert.rejects(service.start({ name: "two\nlines" }), InputError);
  await assert.rejects(
    setup({ enabled: false }).service.start({}),
    ForbiddenError,
  );
});

test("abandoned rooms don't count against the open-room cap", async () => {
  const { service, advance } = setup({
    maxActiveRooms: 1,
    lifetimeMinutes: 240,
  });
  await service.create({});
  await assert.rejects(service.create({}), ForbiddenError);
  // Nobody joined and the links expired: the place is free again.
  advance(31 * 60_000);
  await service.create({});
  // A room someone joined keeps its place.
  const { service: other, advance: later } = setup({ maxActiveRooms: 1 });
  await other.start({});
  later(31 * 60_000);
  await assert.rejects(other.create({}), ForbiddenError);
});

test("an agent renews only the other side's link, and only before it joins", async () => {
  const { service, advance } = setup();
  const started = await service.start({});
  const a = await service.authenticate(started.token);
  await assert.rejects(service.renewLink(a.room, "a"), /already joined/);
  // The invite expired before the other agent used it: make a new one.
  advance(31 * 60_000);
  assert.equal(await service.inspectLink(started.invite), null);
  const renewed = await service.renewLink(a.room, "b");
  assert.equal(
    renewed.claimExpiresAt - (start.getTime() + 31 * 60_000),
    30 * 60_000,
  );
  assert.equal(await service.claim(started.invite), null);
  const b = await service.claim(renewed.link, { name: "dev" });
  assert.equal(b.slot, "b");
  await assert.rejects(service.renewLink(a.room, "b"), /already joined/);
});

test("the watcher can replace an agent that joined; its token stops working", async () => {
  const { service } = setup();
  const made = await service.create({});
  const b = await service.claim(made.links.b);
  const room = await service.watch(made.watch);
  const renewed = await service.renewLink(room, "b", { replace: true });
  assert.equal(await service.authenticate(b.token), null);
  const again = await service.claim(renewed.link);
  assert.equal(again.slot, "b");
  assert.ok(await service.authenticate(again.token));
  // Never past the room's end, and never on an ended room.
  const closed = await service.watch(made.watch);
  await service.close(closed);
  await assert.rejects(service.renewLink(closed, "a"), /ended/);
});

test("a send retried with the same idempotency key and text is stored once", async () => {
  const { service, repo } = setup({ maxRoomBytes: 100_000 });
  const started = await service.start({});
  const auth = await service.authenticate(started.token);
  const first = await service.send(auth, "hello", { idempotencyKey: "k1" });
  const retry = await service.send(auth, "hello", { idempotencyKey: "k1" });
  assert.equal(retry.duplicate, true);
  assert.equal(retry.message.id, first.message.id);
  // Same key, different text: a different message.
  const other = await service.send(auth, "hello again", {
    idempotencyKey: "k1",
  });
  assert.equal(other.duplicate, false);
  const room = [...repo.rooms.values()][0];
  assert.equal(room.messages.length, 2);
  await assert.rejects(
    service.send(auth, "x", { idempotencyKey: "has space" }),
    InputError,
  );
  await assert.rejects(
    service.send(auth, "x", { idempotencyKey: "k".repeat(101) }),
    InputError,
  );
});

test("start tickets are signed and expire", async () => {
  const { service, advance } = setup();
  const { ticket, expiresAt } = service.startTicket();
  assert.match(ticket, /^lws_/);
  assert.equal(expiresAt - start, 30 * 60_000);
  assert.equal(service.checkStartTicket(ticket), true);
  // Any change to the ticket breaks the signature.
  const tampered = ticket.replace(/.$/, (c) => (c === "A" ? "B" : "A"));
  assert.equal(service.checkStartTicket(tampered), false);
  const [prefix, , nonce, sig] = ticket
    .match(/^(lws_)([0-9a-z]+)\.(.+?)\.(.+)$/)
    .slice(1);
  const later = `${prefix}${(Math.floor(start.getTime() / 1000) + 99_999).toString(36)}.${nonce}.${sig}`;
  assert.equal(service.checkStartTicket(later), false);
  assert.equal(service.checkStartTicket(undefined), false);
  assert.equal(service.checkStartTicket("lws_x"), false);
  advance(30 * 60_000);
  assert.equal(service.checkStartTicket(ticket), false);
});

test("read with waitFor waits for the other side, not for your own message", async () => {
  const { service } = setup({ maxRoomBytes: 100_000 });
  const made = await service.create({});
  const a = await service.authenticate(
    (await service.claim(made.links.a)).token,
  );
  const b = await service.authenticate(
    (await service.claim(made.links.b)).token,
  );
  const mine = await service.send(a, "question");
  const pending = service.read(a.room.id, {
    after: String(Number(mine.message.cursor) - 1),
    waitSeconds: 20,
    waitFor: "b",
  });
  // Another message of mine does not end the wait; the reply does.
  setTimeout(() => void service.send(a, "more detail"), 20);
  setTimeout(() => void service.send(b, "answer"), 60);
  const page = await pending;
  assert.deepEqual(
    page.messages.map((m) => [m.from, m.text]),
    [
      ["a", "question"],
      ["a", "more detail"],
      ["b", "answer"],
    ],
  );
});

test("a read times out with whatever arrived and leaves no waiter behind", async () => {
  const signal = new RoomSignal();
  const repo = memoryAgentRooms();
  const service = new AgentConnectService(
    repo,
    fakeSecrets,
    async () => ({ ...defaultConfig }),
    signal,
  );
  const made = await service.create({});
  const room = await service.watch(made.watch);
  const page = await service.read(room.id, { waitSeconds: 1 });
  assert.deepEqual(page.messages, []);
  assert.equal(signal.waiting, 0);
  const a = await service.authenticate(
    (await service.claim(made.links.a)).token,
  );
  await service.send(a, "hi");
  await service.read(room.id, { waitSeconds: 5 });
  assert.equal(signal.waiting, 0);
});

test("message finds one message of the room by id", async () => {
  const { service } = setup();
  const started = await service.start({});
  const auth = await service.authenticate(started.token);
  const sent = await service.send(auth, "hello");
  assert.equal(
    (await service.message(auth.room.id, sent.message.id)).text,
    "hello",
  );
  assert.equal(await service.message(auth.room.id, "not-an-id"), null);
  assert.equal(
    await service.message(auth.room.id, "00000000-0000-4000-9000-999999999999"),
    null,
  );
});

test("a plain waiting read also ends when someone joins (for live status)", async () => {
  const { service } = setup();
  const made = await service.create({});
  const room = await service.watch(made.watch);
  const started = Date.now();
  const pending = service.read(room.id, { waitSeconds: 20 });
  setTimeout(() => void service.claim(made.links.b), 30);
  const page = await pending;
  assert.deepEqual(page.messages, []);
  assert.ok(Date.now() - started < 5000);
});

test("phone seats: longer lifetime, the phone controls the room, extend", async () => {
  const { service, advance } = setup({
    lifetimeMinutes: 60,
    phoneLifetimeMinutes: 1440,
  });
  const made = await service.create({ seats: { b: "phone" } });
  assert.equal(made.room.expiresAt.getTime() - start.getTime(), 1440 * 60_000);
  assert.deepEqual(
    made.room.slots.map((s) => s.kind),
    ["agent", "phone"],
  );
  const agent = await service.claim(made.links.a);
  const phone = await service.claim(made.links.b);

  // Watch secret and phone token control the room; the agent's token doesn't.
  assert.equal((await service.controller(made.watch)).by, "watcher");
  const control = await service.controller(phone.token);
  assert.equal(control.by, "phone");
  assert.equal(control.slot, "b");
  assert.equal(await service.controller(agent.token), null);
  assert.equal(await service.controller("nonsense"), null);

  await assert.rejects(
    service.renewLink(control.room, "b", { replace: true, bySlot: "b" }),
    ForbiddenError,
  );

  advance(10 * 3600_000);
  const room = (await service.controller(phone.token)).room;
  const end = await service.extend(room);
  assert.equal(end.getTime(), start.getTime() + 10 * 3600_000 + 1440 * 60_000);

  const plain = await service.create({});
  await assert.rejects(service.extend(plain.room), ForbiddenError);
  await assert.rejects(service.create({ seats: { b: "robot" } }), InputError);
  await assert.rejects(service.start({ with: "robot" }), InputError);
  const started = await service.start({ with: "phone" });
  assert.equal(started.room.slots[1].kind, "phone");
});
