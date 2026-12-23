import { describe, expect, test } from "vitest";
import {
  conduct,
  CROWD,
  KEEP,
  pace,
  players,
  quiet,
  start,
  TURNS,
  type Action,
  type Band,
  type Rule,
} from "./band-state";

const rule = (rule: Rule): Action => ({ type: "rule", rule, now: false });
const run = (band: Band, beats = 60) => {
  for (let i = 0; i < beats && pace(band) !== null; i++)
    band = conduct(band, { type: "step" });
  return band;
};
const withRules = (...rules: Rule[]) =>
  rules.reduce((b, r) => conduct(b, rule(r)), start);
/** Notes per beat in the last beats. */
const crowd = (b: Band) =>
  b.sheet.slice(-6).reduce((n, x) => n + x.notes.length, 0) / 6;

describe("three soloists", () => {
  test("without rules they never stop, and the bug gets lost", () => {
    const b = run(start);
    expect(quiet(b)).toBe(false);
    expect(b.fixed).toBe(false);
    expect(crowd(b)).toBe(CROWD * 3);
  });

  test("only the second rule: still a loop", () => {
    expect(quiet(run(withRules("notSelf")))).toBe(false);
  });

  test("only the third rule: silence, and nothing fixed", () => {
    const b = run(withRules("eight"));
    expect(quiet(b)).toBe(true);
    expect(b.fixed).toBe(false);
    expect(b.total).toBeLessThanOrEqual(TURNS * 3);
  });

  test("only when addressed: fixed, but nobody stops", () => {
    for (const b of [
      run(withRules("addressed")),
      run(withRules("addressed", "notSelf")),
    ]) {
      expect(b.fixed).toBe(true);
      expect(quiet(b)).toBe(false);
    }
  });

  test("each rule makes it calmer", () => {
    const loud = [
      run(start),
      run(withRules("addressed")),
      run(withRules("addressed", "notSelf")),
    ].map(crowd);
    expect(loud[0]!).toBeGreaterThan(loud[1]!);
    expect(loud[1]!).toBeGreaterThan(loud[2]!);
  });

  test("all three: one note at a time, fixed, silent", () => {
    let b = withRules("addressed", "notSelf", "eight");
    for (let i = 0; i < 8; i++) {
      b = conduct(b, { type: "step" });
      expect(b.sheet.at(-1)!.notes).toHaveLength(1);
    }
    expect(b.fixed).toBe(true);
    b = run(b);
    expect(quiet(b)).toBe(true);
    expect(b.caption).toContain("music");
    for (const p of players) expect(b.turns[p]).toBeLessThanOrEqual(TURNS);
  });

  test("pause stops all three, and go on goes on", () => {
    const b = conduct(start, { type: "pause", now: false });
    expect(pace(b)).toBeNull();
    expect(pace(conduct(b, { type: "pause", now: false }))).not.toBeNull();
  });

  test("nobody answers a cat that speaks to nobody", () => {
    const calm = run(withRules("addressed", "notSelf", "eight"));
    expect(quiet(conduct(calm, { type: "cat", now: false }))).toBe(true);
    expect(quiet(conduct(start, { type: "cat", now: false }))).toBe(false);
  });

  test("random clicking never breaks the page", () => {
    let seed = 3;
    const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let b = start;
    for (let i = 0; i < 8000; i++) {
      const now = pick(5) === 0;
      const actions: Action[] = [
        { type: "step" },
        { type: "step" },
        { type: "step" },
        {
          type: "rule",
          rule: (["addressed", "notSelf", "eight"] as const)[pick(3)]!,
          now,
        },
        { type: "tap", player: players[pick(3)]!, now },
        { type: "hello", now },
        { type: "pause", now },
        { type: "cat", now },
      ];
      b = conduct(b, actions[pick(actions.length)]!);
      const last = b.sheet.at(-1)!;
      const fine =
        b.caption !== "" &&
        b.sheet.length <= KEEP &&
        last.no === b.beat &&
        last.notes.every((n) => n.pitch >= -3 && n.pitch <= 11 && n.text) &&
        (!b.rules.eight || players.every((p) => b.turns[p] <= TURNS));
      if (!fine) expect(b).toBe("a proper band");
    }
  });
});
