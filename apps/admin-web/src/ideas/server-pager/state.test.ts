import { describe, expect, it } from "vitest";
import idea from "./idea";
import {
  CHAT,
  disk,
  GAP,
  KEEPS,
  level,
  play,
  start,
  type Action,
  type Deed,
  type Ward,
} from "./ward-state";

const press = (w: Ward, ...deeds: Deed[]) =>
  deeds.reduce((s, type) => play(s, { type, now: false }), w);
const wait = (w: Ward, steps: number) => {
  for (let i = 0; i < steps; i++) w = play(w, { type: "step" });
  return w;
};
const say = (w: Ward, text: string, now = false) =>
  play(w, { type: "ask", text, now });
const answers = (w: Ward) => w.chat.filter((m) => m.minute > 28 && m.to).length;

/** Over the mark, and she has called. */
const ill = () => wait(press(start, "feed", "feed", "feed", "feed", "feed"), 1);

describe("the ward", () => {
  it("calls once, and again only after he has recovered", () => {
    let w = ill();
    expect(disk(w)).toBeGreaterThanOrEqual(w.mark);
    expect(w.stomps).toBe(1);
    w = wait(w, 8);
    expect(w.stomps).toBe(1);

    // Just under the mark isn't well yet.
    const edge = disk(w) + 1;
    w = wait(play(w, { type: "mark", mark: edge + 1, now: false }), 1);
    w = wait(play(w, { type: "mark", mark: edge - GAP, now: false }), 1);
    expect(w.stomps).toBe(1);

    w = wait(press(w, "rotate", "rotate"), 1);
    expect(disk(w)).toBeLessThanOrEqual(w.mark - GAP);
    w = wait(press(w, "feed", "feed", "feed", "feed", "feed"), 1);
    expect(w.stomps).toBe(2);
  });

  it("floods the chat when she calls every minute", () => {
    const w = wait(press(ill(), "nag"), 8);
    expect(w.stomps).toBe(9);
    expect(w.chat).toHaveLength(CHAT);
    expect(w.chat.every((m) => m.alarm)).toBe(true);
  });

  it("answers one word and nothing else", () => {
    for (const text of ["status", " Status "])
      expect(answers(wait(say(start, text), 1))).toBe(1);
    for (const text of ["sing", "status please", "status; reboot", "sudo", "?"])
      expect(answers(wait(say(start, text), 6))).toBe(0);
  });

  it("goes quiet when he is off, and answers what waited", () => {
    let w = say(press(ill(), "nose"), "status");
    w = wait(w, 2);
    expect(answers(w)).toBe(0);
    expect(w.chart.at(-1)!.values).toBeNull();
    w = wait(w, 3);
    expect(answers(w)).toBe(1);
    // Still full, but she remembers that she has called.
    expect(disk(w)).toBeGreaterThanOrEqual(w.mark);
    expect(w.stomps).toBe(1);
  });

  it("without cron the logs grow until the disk is full", () => {
    expect(disk(wait(start, 200))).toBeLessThan(80);
    const w = wait(press(start, "clock"), 60);
    expect(disk(w)).toBe(100);
    expect(level(w)).toBe("brave");
    // cron, then the disk.
    expect(w.stomps).toBe(2);
  });

  it("a story fills the memory and costs a service", () => {
    const w = wait(press(start, "tell"), 12);
    expect(w.telling).toBe(false);
    expect(w.mem).toBeLessThan(50);
    expect(w.cron).toBe(false);
    expect(press(w, "nose").cron).toBe(true);
  });

  it("finds two things under the pillow", () => {
    const w = press(start, "pillow", "pillow", "pillow");
    expect(disk(start) - disk(w)).toBe(20);
  });

  it("finishes at once when nothing may move", () => {
    let w = play(start, { type: "nose", now: true });
    expect(w.off).toBe(0);
    w = say(w, "status", true);
    expect(w.question).toBeNull();
    expect(answers(w)).toBe(1);
  });

  it("survives random pressing", () => {
    const deeds: Deed[] = [
      "feed",
      "run",
      "tell",
      "clock",
      "rotate",
      "nose",
      "pillow",
      "nag",
      "minute",
    ];
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let run = 0; run < 300; run++) {
      let w = start;
      for (let i = 0; i < 120; i++) {
        const now = random(4) === 0;
        const r = random(14);
        const action: Action =
          r < 9
            ? { type: deeds[r]!, now }
            : r === 9
              ? { type: "ask", text: random(2) ? "status" : "sing", now }
              : r === 10
                ? { type: "mark", mark: random(140), now }
                : { type: "step" };
        w = play(w, action);
        const fine =
          [disk(w), w.mem, w.load].every((v) => v >= 0 && v <= 100) &&
          w.chat.length <= CHAT &&
          w.chart.length === KEEPS &&
          w.line !== "" &&
          !/undefined|NaN/.test(w.caption + w.line);
        // One check per step: `expect` is too slow for 36,000 of them.
        if (!fine) expect(w).toBe("a healthy state");
      }
      // Whatever happened: a restart, a cure and one word still work.
      w = wait(press(w, "nose"), 5);
      w = wait(press(w, "rotate", "rotate", "rotate", "rotate"), 1);
      expect(w.off).toBe(0);
      w = wait(say(w, "status"), 1);
      expect(w.question).toBeNull();
    }
  });

  it("asks for things that exist", () => {
    for (const part of ["wait=25", "peek=true", "Retry-After", "replyTo"])
      expect(idea.task).toContain(part);
  });
});
