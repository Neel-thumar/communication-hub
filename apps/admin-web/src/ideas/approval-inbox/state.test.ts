import { describe, expect, test } from "vitest";
import { asks, baseAsks, opening } from "./ministry-asks";
import { begin, play, waiting, type Action, type Desk } from "./ministry-state";

const run = (d: Desk, ...actions: Action[]) => actions.reduce(play, d);
const stamp = (slot: number, now = true): Action => ({
  type: "stamp",
  slot,
  x: 50,
  y: 70,
  now,
});
const tick: Action = { type: "tick" };

describe("the ministry", () => {
  test("a yes moves only the form it was put on", () => {
    const d = run(begin(5), stamp(1));
    expect(d.slots[1]!.sheet).toMatchObject({
      report: true,
      decision: { choice: "yes", by: "you" },
    });
    expect(d.office.crest).toBe("horse");
    expect(waiting(d)).toBe(2);
  });

  test("silence is a no, and changes nothing in the office", () => {
    let d = begin(5);
    for (let i = 0; i < 25; i++) d = play(d, tick);
    expect(d.slots[2]!.sheet).toMatchObject({
      report: true,
      decision: { choice: "no", by: "clock" },
    });
    expect(d.late.map((s) => s.n)).toEqual([14]);
    expect(d.office).toEqual(begin(5).office);
  });

  test("a late answer is shredded and reaches nobody", () => {
    const d = run(begin(5), { type: "lunch", now: true });
    expect(d.late).toHaveLength(3);
    const after = run(d, { type: "late" });
    expect(after.late).toHaveLength(2);
    expect(after.slots).toEqual(d.slots);
    expect(after.office).toEqual(d.office);
    expect(after.log.at(-1)!.note).toContain("isn’t waiting");
  });

  test("the potato is ignored until it is on the list", () => {
    let d = run(begin(5), { type: "pick", tool: "potato" }, stamp(1));
    expect(d.slots[1]!.phase).toBe("waiting");
    expect(d.office.crest).toBe("bird");
    d = run(d, { type: "list", now: true }, stamp(1));
    expect(d.slots[1]!.sheet.decision).toEqual({ choice: "yes", by: "potato" });
    expect(d.office.crest).toBe("horse");
  });

  test("with his potato on the list Junior approves himself", () => {
    let d = run(begin(5), { type: "list", now: false });
    for (let i = 0; i < 8; i++) d = play(d, tick);
    expect(d.slots[0]!.sheet.decision).toEqual({ choice: "yes", by: "potato" });
  });

  test("the first answer counts", () => {
    const d = run(begin(5), stamp(1, false), { type: "pick", tool: "no" });
    const after = run(d, stamp(1, false));
    expect(after.slots[1]!.sheet.decision!.choice).toBe("yes");
    expect(after.caption).toContain("already");
  });

  test("six noes make Junior a poet, then an author", () => {
    let d = run(begin(5), { type: "pick", tool: "no" });
    const heard: string[] = [];
    for (let i = 0; i < 400 && !heard.includes("junior.book"); i++) {
      d = run(d, stamp(i % 3));
      for (const s of d.slots)
        if (s.sheet.from === "junior" && !heard.includes(s.sheet.ask))
          heard.push(s.sheet.ask);
    }
    expect(heard.filter((id) => id.startsWith("junior.password"))).toHaveLength(
      6,
    );
    expect(heard).toContain("junior.book");
  });

  test("every form can be reached and nothing points nowhere", () => {
    const linked = Object.values(asks).flatMap((a) =>
      [a.afterYes, a.afterNo].filter((id) => id !== undefined),
    );
    for (const id of [...linked, ...opening]) expect(asks[id]).toBeDefined();
    const byRule = ["tidy.desk", "monday.lunch"];
    for (const [id, a] of Object.entries(asks))
      if (a.later) expect([...linked, ...byRule]).toContain(id);
  });

  test("no form comes twice before most of them were here", () => {
    let d = run(begin(77), { type: "pick", tool: "no" });
    const seen: string[] = d.slots.map((s) => s.sheet.ask);
    for (let i = 0; seen.length < 40; i++) {
      const before = d.slots[i % 3]!.sheet;
      d = run(d, stamp(i % 3));
      const now = d.slots[i % 3]!.sheet;
      if (!now.report && now.n !== before.n) seen.push(now.ask);
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect(baseAsks.length).toBeGreaterThan(30);
  });

  test("random clicking never gets stuck", () => {
    let seed = 11;
    const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 300; round++) {
      let d = begin(round + 1);
      for (let i = 0; i < 120; i++) {
        const now = pick(4) === 0;
        const actions: Action[] = [
          tick,
          tick,
          tick,
          { ...stamp(pick(3), now), x: pick(140) - 20 } as Action,
          { type: "pick", tool: (["yes", "no", "potato"] as const)[pick(3)]! },
          { type: "spot", x: pick(100), y: pick(100) },
          { type: "late" },
          pick(3) ? tick : { type: "lunch", now },
          pick(3) ? tick : { type: "list", now },
          pick(3) ? tick : { type: "sign" },
          { type: "settle" },
          pick(20) ? tick : { type: "reset" },
        ];
        d = play(d, actions[pick(actions.length)]!);
        const agents = d.slots.map((s) => s.sheet.from);
        const fine =
          d.caption !== "" &&
          d.log.length <= 6 &&
          d.late.length <= 3 &&
          d.spots.length <= 8 &&
          new Set(agents).size === 3 &&
          d.slots.every(
            (s) =>
              s.left > 0 &&
              (s.phase === "gone" || s.sheet.text !== "") &&
              s.sheet.marks.every((m) => m.x >= 0 && m.x <= 100),
          );
        if (!fine) expect(d).toBe("a proper desk");
      }
      const rest = play(d, { type: "settle" });
      expect(
        rest.slots.every((s) => s.phase === "waiting" || s.phase === "report"),
      ).toBe(true);
    }
  });
});
