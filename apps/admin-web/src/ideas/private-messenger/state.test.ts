import { describe, expect, test } from "vitest";
import { badLink, signIn, stories } from "./tree-lines";
import {
  awkward,
  canRead,
  honest,
  isIn,
  KEEPS,
  pace,
  play,
  start,
  visitors,
  waiting,
  type Deed,
  type Rules,
  type Tree,
} from "./tree-state";

const now = { now: true, after: 0 } as const;
const from = (t: Tree, ...deeds: Deed[]) =>
  deeds.reduce((s, deed) => play(s, { ...deed, ...now }), t);
const settle = (t: Tree) => {
  for (let i = 0; i < 80 && t.todo.length > 0; i++)
    t = play(t, { type: "step" });
  return t;
};
/** The opening is over: Bea is in, the ladder is used up. */
const open = settle(start);
/** Turns the tags until the ladder is this one, then drops it. */
function ladder(t: Tree, want: Partial<Rules>): Tree {
  if (t.hangs) t = from(t, { type: "ladder" });
  for (const field of Object.keys(want) as (keyof Rules)[])
    for (let i = 0; i < 3 && t.rules[field] !== want[field]; i++)
      t = from(t, { type: "turn", field });
  expect(t.rules).toMatchObject(want);
  return from(t, { type: "ladder" });
}
const send = (who: (typeof visitors)[number]): Deed => ({ type: "send", who });

describe("the ladder", () => {
  test("the opening shows one climb, then the same old answer", () => {
    expect(isIn(open, "bea")).toBe(true);
    expect(open.hangs).toBe(false);
    expect(open.owl).toBe(badLink);
  });

  test("a bad link gets the same answer whatever is wrong with it", () => {
    const revoked = from(ladder(open, { audience: "anyone" }), {
      type: "ladder",
    });
    const expired = from(ladder(open, { ttlDays: 1 }), { type: "day" });
    for (const t of [open, revoked, expired])
      expect(from(t, send("pim")).owl).toBe(badLink);
  });

  test("without an account you can't use an account link, and it isn't used up", () => {
    const t = from(ladder(open, { audience: "account" }), send("ollie"));
    expect(t.owl).toBe(signIn);
    expect(t.left).toBe(1);
  });

  test("every climb takes a peg", () => {
    let t = ladder(open, { audience: "anyone", maxUses: 3 });
    t = from(t, send("ollie"), send("pim"));
    expect(t.left).toBe(1);
    t = from(t, send("kevin"), { type: "out", who: "pim" }, send("pim"));
    expect(t.hangs).toBe(false);
    expect(isIn(t, "pim")).toBe(false);
  });

  test("asking uses the link, even when you say no", () => {
    let t = ladder(open, { audience: "anyone", requireApproval: true });
    t = from(t, send("kevin"));
    expect(waiting(t)).toEqual(["kevin"]);
    t = from(t, { type: "nod", yes: false }, send("ollie"));
    expect(t.owl).toBe(badLink);
  });

  test("history decides what a newcomer can read", () => {
    const fresh = from(ladder(open, { audience: "anyone" }), send("ollie"));
    expect(canRead(fresh, "ollie", open.log[0]!)).toBe(false);
    const all = from(
      ladder(open, { audience: "anyone", history: "all" }),
      send("ollie"),
    );
    expect(canRead(all, "ollie", open.log[0]!)).toBe(true);
  });

  test("read-only people never add a note", () => {
    let t = ladder(open, { audience: "anyone", role: "readonly" });
    const before = t.nextId;
    t = from(t, send("pim"));
    expect(isIn(t, "pim")).toBe(true);
    expect(t.nextId).toBe(before);
  });

  test("changing a rule revokes the ladder that is out", () => {
    const t = from(ladder(open, {}), { type: "turn", field: "role" });
    expect(t).toMatchObject({ hangs: false, over: "revoked" });
    expect(isIn(t, "bea")).toBe(true);
  });
});

describe("Kevin", () => {
  test("eats the biscuits only when he can read where they are", () => {
    const kevin = send("kevin");
    const blind = from(ladder(open, { audience: "anyone" }), kevin);
    expect(blind.biscuits).toBe(true);
    expect(from(blind, { type: "hide" }).biscuits).toBe(false);
    const reads = ladder(open, { audience: "anyone", history: "all" });
    expect(from(reads, kevin).biscuits).toBe(false);
  });

  test("uses a ladder that hangs overnight", () => {
    const t = from(ladder(open, { audience: "anyone" }), { type: "day" });
    expect(awkward(t)).toBe(true);
  });

  test("tells the truth in the end, and may stay", () => {
    let t = open;
    for (let i = 0; i < stories.length && !honest(t); i++)
      t = from(t, send("kevin"));
    expect(honest(t)).toBe(true);
    t = from(ladder(t, { audience: "anyone" }), send("kevin"));
    expect(t.kept).toBe(true);
    expect(awkward(t)).toBe(false);
  });
});

test("random pressing never gets stuck or breaks a rule", () => {
  let seed = 7;
  const random = (n: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  const fields = Object.keys(start.rules) as (keyof Rules)[];
  const all: (() => Deed)[] = [
    () => ({ type: "turn", field: fields[random(fields.length)]! }),
    () => ({ type: "ladder" }),
    () => send(visitors[random(5)]!),
    () => send(visitors[random(5)]!),
    () => ({ type: "nod", yes: random(2) === 0 }),
    () => ({
      type: "face",
      who: random(6) === 5 ? "you" : visitors[random(5)]!,
    }),
    () => ({ type: "out", who: visitors[random(5)]! }),
    () => ({ type: "joke" }),
    () => ({ type: "hide" }),
    () => ({ type: "day" }),
    () => ({ type: "owl" }),
    () => (random(8) ? { type: "owl" } : { type: "carving" }),
  ];
  for (let run = 0; run < 400; run++) {
    let t = start;
    for (let i = 0; i < 120; i++) {
      if (random(3) === 0 && pace(t) !== null) t = play(t, { type: "step" });
      else
        t = play(t, {
          ...all[random(all.length)]!(),
          now: random(4) === 0,
          after: random(900),
        });
      expect(t.log.length).toBeLessThanOrEqual(KEEPS);
      expect(t.left === null || t.left >= 0).toBe(true);
      expect(t.todo.length).toBeLessThan(25);
      if (t.eyes !== "you") expect(isIn(t, t.eyes)).toBe(true);
      expect(t.caption).not.toMatch(/undefined|NaN/);
    }
    t = settle(t);
    // Whatever happened: everybody rests, and a new ladder still works.
    for (const who of visitors)
      expect(["ground", "waits", "in"]).toContain(t.people[who].at);
    for (let i = waiting(t).length; i > 0; i--)
      t = from(t, { type: "nod", yes: false });
    if (isIn(t, "ollie")) t = from(t, { type: "out", who: "ollie" });
    t = from(
      ladder(t, { audience: "anyone", requireApproval: false }),
      send("ollie"),
    );
    expect(isIn(t, "ollie")).toBe(true);
  }
});
