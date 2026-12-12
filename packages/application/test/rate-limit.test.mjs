import assert from "node:assert/strict";
import { test } from "node:test";
import { TokenBucketLimiter } from "../dist/index.js";

function clock(start = 0) {
  const state = { now: start };
  return { state, now: () => state.now };
}

test("allows a burst up to capacity, then reports when to retry", () => {
  const { state, now } = clock();
  const limiter = new TokenBucketLimiter({
    capacity: 3,
    refillPerSecond: 1,
    now,
  });

  for (let i = 0; i < 3; i += 1) {
    assert.deepEqual(limiter.take("a"), { allowed: true, retryAfterMs: 0 });
  }
  assert.deepEqual(limiter.take("a"), { allowed: false, retryAfterMs: 1000 });

  state.now += 400;
  assert.deepEqual(limiter.take("a"), { allowed: false, retryAfterMs: 600 });
  state.now += 600;
  assert.equal(limiter.take("a").allowed, true);
});

test("never refills beyond capacity and keeps keys independent", () => {
  const { state, now } = clock();
  const limiter = new TokenBucketLimiter({
    capacity: 2,
    refillPerSecond: 10,
    now,
  });
  limiter.take("a");
  limiter.take("a");
  assert.equal(limiter.take("a").allowed, false);
  assert.equal(
    limiter.take("b").allowed,
    true,
    "another key has its own bucket",
  );

  state.now += 3_600_000;
  assert.equal(limiter.take("a").allowed, true);
  assert.equal(limiter.take("a").allowed, true);
  assert.equal(
    limiter.take("a").allowed,
    false,
    "an idle hour only refills to capacity",
  );
});

test("peek reports without spending, and penalize drains without going negative", () => {
  const { state, now } = clock();
  const limiter = new TokenBucketLimiter({
    capacity: 2,
    refillPerSecond: 1,
    now,
  });

  assert.equal(limiter.peek("new").allowed, true);
  assert.equal(limiter.size, 0, "peeking an unknown key creates nothing");

  limiter.take("a");
  assert.equal(limiter.peek("a").allowed, true);
  assert.equal(limiter.peek("a").allowed, true, "peek doesn't spend");

  limiter.penalize("a", 50);
  assert.deepEqual(limiter.peek("a"), { allowed: false, retryAfterMs: 1000 });
  state.now += 1000;
  assert.equal(
    limiter.take("a").allowed,
    true,
    "recovers one token per second",
  );
});

test("a request costing more than the bucket holds is never allowed", () => {
  const limiter = new TokenBucketLimiter({
    capacity: 2,
    refillPerSecond: 1,
    now: () => 0,
  });
  assert.equal(limiter.take("a", 3).allowed, false);
  assert.equal(limiter.take("a", 2).allowed, true);
});

test("memory stays bounded: full buckets are forgotten first, then the oldest", () => {
  const { state, now } = clock();
  const limiter = new TokenBucketLimiter({
    capacity: 5,
    refillPerSecond: 1,
    maxKeys: 3,
    now,
  });
  limiter.take("a");
  limiter.take("b");
  limiter.take("c");
  assert.equal(limiter.size, 3);

  state.now += 60_000; // every bucket has refilled completely
  limiter.take("d");
  assert.equal(limiter.size, 1, "idle full buckets were dropped");

  for (const key of ["e", "f", "g", "h", "i"]) limiter.take(key);
  assert.ok(limiter.size <= 3, `size ${limiter.size} must stay within maxKeys`);
});

test("rejects a nonsensical configuration", () => {
  assert.throws(
    () => new TokenBucketLimiter({ capacity: 0, refillPerSecond: 1 }),
    /positive/,
  );
  assert.throws(
    () => new TokenBucketLimiter({ capacity: 1, refillPerSecond: 0 }),
    /positive/,
  );
});
