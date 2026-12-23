import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { test } from "node:test";
import { InputError, PushService } from "../dist/index.js";

const chat = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const auth = { device: { id: "d1" } };
const message = (cursor, type = "chat.message") => ({
  id: `m${cursor}`,
  channelId: chat,
  senderDeviceId: "sender",
  type,
  payload: { text: "secret words" },
  cursor: String(cursor),
});

function setup({ live = [], enabled = true, result = "sent" } = {}) {
  const sent = [];
  const forgotten = [];
  const state = { live: new Set(live), enabled, result };
  const targets = [
    { deviceId: "d1", token: "t1" },
    { deviceId: "d2", token: "t2" },
  ];
  const repo = {
    messageTargets: async (_c, except) =>
      targets.filter((t) => t.deviceId !== except),
    find: async (id) => targets.find((t) => t.deviceId === id) ?? null,
    forget: async (token) => forgotten.push(token),
    register: async () => {},
    mute: async () => {},
  };
  const sender = {
    send: async (note) => {
      sent.push(note);
      if (state.result === "throw") throw new Error("offline");
      return state.result;
    },
  };
  const svc = new PushService(
    repo,
    sender,
    (id) => state.live.has(id),
    async () => state.enabled,
    { warn: () => {} },
    () => Date.now(),
    40,
  );
  return { svc, sent, forgotten, state };
}

test("phones without a live connection get ids only, never the text", async () => {
  const { svc, sent } = setup({ live: ["d2"] });
  svc.messagePublished(message(5), true);
  await sleep(10);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].token, "t1");
  assert.deepEqual(sent[0].data, {
    type: "message",
    channelId: chat,
    messageId: "m5",
    cursor: "5",
  });
  svc.stop();
});

test("a burst is one push now and one for the newest message later", async () => {
  const { svc, sent, state } = setup({ live: ["d2"] });
  for (const n of [1, 3, 2]) svc.messagePublished(message(n), true);
  await sleep(100);
  assert.deepEqual(
    sent.map((s) => s.data.cursor),
    ["1", "3"],
  );
  await sleep(60);
  // The app opens during the window: the later push is not needed.
  svc.messagePublished(message(4), true);
  svc.messagePublished(message(5), true);
  await sleep(5);
  state.live.add("d1");
  await sleep(100);
  assert.equal(sent.at(-1).data.cursor, "4");
  svc.stop();
});

test("a JSON message is pushed when its sender asked", async () => {
  const { svc, sent } = setup({ live: ["d2"] });
  svc.messagePublished(message(1, "json.message"), true);
  await sleep(10);
  assert.equal(sent.length, 1);
  svc.stop();
});

test("off, or not to notify: nothing is sent; failures never escape", async () => {
  const off = setup({ enabled: false });
  off.svc.messagePublished(message(1), true);
  const json = setup();
  json.svc.messagePublished(message(1, "json.message"), false);
  const broken = setup({ result: "throw" });
  broken.svc.messagePublished(message(1), true);
  await sleep(10);
  assert.equal(off.sent.length, 0);
  assert.equal(json.sent.length, 0);
  assert.equal(broken.sent.length, 2);
  broken.svc.stop();
});

test("a dead token is forgotten", async () => {
  const { svc, forgotten } = setup({ result: "gone" });
  assert.equal(await svc.test(auth), "gone");
  assert.deepEqual(forgotten, ["t1"]);
});

test("an undelivered message is pushed to that device only, unless it is back", async () => {
  const { svc, sent, state } = setup();
  svc.undelivered("d2", message(8));
  await sleep(5);
  assert.deepEqual(
    sent.map((s) => s.token),
    ["t2"],
  );
  state.live.add("d1");
  svc.undelivered("d1", message(9));
  await sleep(5);
  assert.equal(sent.length, 1);
  svc.stop();
});

test("a ring carries ids and its end time, and expires with the ringing", async () => {
  const { svc, sent } = setup();
  svc.ring("d1", { id: "c", channelId: chat, media: "video" }, "d2", 45);
  await sleep(5);
  assert.equal(sent[0].ttlSeconds, 45);
  assert.equal(sent[0].data.fromDeviceId, "d2");
  assert.ok(Date.parse(sent[0].data.expiresAt) > Date.now() + 40_000);
});

test("bad tokens and past mute times are refused", async () => {
  const { svc } = setup();
  await assert.rejects(svc.register(auth, "short"), InputError);
  await assert.rejects(svc.register(auth, `${"x".repeat(30)} y`), InputError);
  await assert.rejects(svc.mute(auth, chat, new Date(0)), InputError);
  await svc.register(auth, "x".repeat(150));
  await svc.mute(auth, chat, null);
});
