import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CallService,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../dist/index.js";

const A = { deviceId: "a", name: "Alice phone" };
const B = { deviceId: "b", name: "Bob phone" };

function setup() {
  let t = 1_000_000;
  const woken = [];
  const svc = new CallService(
    (c) => woken.push(c),
    () => t,
  );
  return { svc, woken, tick: (ms) => (t += ms) };
}

test("ready flag expires", () => {
  const { svc, tick } = setup();
  assert.equal(svc.isReady("b"), false);
  svc.markReady("b");
  assert.equal(svc.isReady("b"), true);
  tick(61_000);
  assert.equal(svc.isReady("b"), false);
});

test("ring, accept, exchange signals, connect", async () => {
  const { svc, woken } = setup();
  const call = svc.start({ channelId: "c1", caller: A, callee: B });
  assert.deepEqual(woken, ["c1"]);
  assert.equal(svc.incoming("b")?.id, call.id);
  assert.equal(svc.incoming("a"), null);
  assert.throws(() => svc.signal(call.id, "b", "answer", "x"), ConflictError);
  svc.signal(call.id, "a", "offer", "sdp");
  assert.throws(() => svc.accept(call.id, "a"), ForbiddenError);
  svc.accept(call.id, "b");
  assert.equal(svc.incoming("b"), null);
  const got = await svc.poll(call.id, "b", 0, 0);
  assert.equal(got.signals.length, 1);
  assert.equal(got.signals[0].data, "sdp");
  // A's own signals are not echoed back.
  assert.equal((await svc.poll(call.id, "a", 0, 0)).signals.length, 0);
  svc.connected(call.id, "a");
  assert.equal(svc.get(call.id, "a").status, "accepted");
  svc.connected(call.id, "b");
  assert.equal(svc.get(call.id, "a").status, "ended");
  assert.equal(svc.get(call.id, "a").reason, "connected");
  // Both phones are free again.
  svc.start({ channelId: "c1", caller: A, callee: B });
});

test("a long-poll wakes on a new signal", async () => {
  const { svc } = setup();
  const call = svc.start({ channelId: "c1", caller: A, callee: B });
  svc.accept(call.id, "b");
  const waiting = svc.poll(call.id, "a", 0, 20_000);
  svc.signal(call.id, "b", "answer", "sdp2");
  const got = await waiting;
  assert.equal(got.signals[0].type, "answer");
  assert.equal(got.cursor, 1);
});

test("busy, decline, missed", () => {
  const { svc, tick } = setup();
  const call = svc.start({ channelId: "c1", caller: A, callee: B });
  assert.throws(
    () =>
      svc.start({
        channelId: "c2",
        caller: { deviceId: "c", name: "C" },
        callee: B,
      }),
    ConflictError,
  );
  svc.end(call.id, "b");
  assert.equal(svc.get(call.id, "a").reason, "declined");
  const next = svc.start({ channelId: "c1", caller: A, callee: B });
  tick(31_000);
  assert.equal(svc.get(next.id, "a").reason, "missed");
  assert.equal(svc.incoming("b"), null);
});

test("only the two phones see a call", () => {
  const { svc } = setup();
  const call = svc.start({ channelId: "c1", caller: A, callee: B });
  assert.throws(() => svc.get(call.id, "x"), NotFoundError);
  assert.throws(() => svc.end(call.id, "x"), NotFoundError);
});

test("a video call tells the callee it is video; default is audio", () => {
  const { svc } = setup();
  const audio = svc.start({ channelId: "c1", caller: A, callee: B });
  assert.equal(audio.media, "audio");
  svc.end(audio.id, "a");
  const video = svc.start({
    channelId: "c1",
    media: "video",
    caller: A,
    callee: B,
  });
  assert.equal(video.media, "video");
  assert.equal(svc.incoming("b")?.media, "video");
  assert.equal(svc.get(video.id, "b").media, "video");
  // A video offer up to 32 KiB fits.
  svc.signal(video.id, "a", "offer", "x".repeat(32_768));
});

test("listeners hear ringing, accepted and ended, and whether it was answered", () => {
  const { svc, tick } = setup();
  const seen = [];
  svc.onChange((c) =>
    seen.push([c.event, c.unanswered, c.view(c.callee).reason]),
  );
  const first = svc.start({ channelId: "c1", caller: A, callee: B });
  svc.accept(first.id, "b");
  svc.end(first.id, "a");
  svc.start({ channelId: "c1", caller: A, callee: B, ringSeconds: 45 });
  tick(40_000);
  assert.equal(svc.incoming("b")?.expiresInSeconds, 5);
  tick(6_000);
  assert.equal(svc.incoming("b"), null);
  assert.deepEqual(seen, [
    ["ringing", false, undefined],
    ["accepted", false, undefined],
    ["ended", false, "ended"],
    ["ringing", false, undefined],
    ["ended", true, "missed"],
  ]);
});
