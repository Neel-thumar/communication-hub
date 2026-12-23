import { describe, expect, it } from "vitest";
import idea from "./idea";
import { BAKE, bake, code, output, start, type Action } from "./oven-state";

const run = (...actions: Action[]) => actions.reduce(bake, start);
const tick = (looking: boolean, n = BAKE): Action[] =>
  Array.from({ length: n }, () => ({ type: "tick", looking }));

describe("the oven", () => {
  it("takes the same 42 minutes, watched or not", () => {
    const watched = run(...tick(true));
    const away = run({ type: "leave" }, ...tick(false));
    for (const o of [watched, away]) {
      expect(o.end).toBe("done");
      expect(o.minute).toBe(BAKE);
      expect(o.messages).toHaveLength(1);
      expect(code[o.messages[0]!.end]).toBe(0);
    }
    expect(watched.messages[0]!.you).toBe("watching");
    expect(away.messages[0]!.you).toBe("away");
  });

  it("reports failures too, once, with the last words", () => {
    for (const type of ["fuse", "door"] as const) {
      const o = run({ type }, ...tick(true));
      expect(o.end).toBe(type);
      expect(o.messages).toHaveLength(1);
      expect(code[type]).toBeGreaterThan(0);
      expect(output(o.minute, o.end).at(-1)!.minute).toBe(o.minute);
    }
  });

  it("gets nervous only while somebody looks", () => {
    expect(run({ type: "leave" }, ...tick(false, 30)).nerves).toBe(0);
    expect(run(...tick(true, 30)).nerves).toBe(5);
  });

  it("starts again with the old messages, and does nothing after the end", () => {
    const o = run({ type: "finish" }, { type: "finish" }, { type: "again" });
    expect(o.messages).toHaveLength(1);
    expect(o.end).toBeNull();
    expect(o.minute).toBe(0);
  });

  it("never gets stuck, whatever you press", () => {
    const all: Action[] = [
      { type: "tick", looking: true },
      { type: "tick", looking: false },
      { type: "stare" },
      { type: "knock" },
      { type: "leave" },
      { type: "home" },
      { type: "door" },
      { type: "fuse" },
      { type: "again" },
      { type: "finish" },
      { type: "job", job: " " },
    ];
    let o = start;
    for (let i = 0; i < 4000; i++) {
      o = bake(o, all[(i * 7919 + ((i * i) % 13)) % all.length]!);
      expect(o.minute).toBeLessThanOrEqual(BAKE);
      expect(o.messages.length).toBeLessThanOrEqual(5);
      expect(o.caption).not.toBe("");
      if (o.end === null) expect(o.power && !o.open).toBe(true);
    }
    expect(bake(bake(o, { type: "again" }), { type: "finish" }).end).toBe(
      "done",
    );
  });

  it("asks for things that exist", () => {
    expect(idea.task).toContain("Retry-After");
    expect(idea.task).toContain("2000 characters");
  });
});
