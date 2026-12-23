import { describe, expect, test } from "vitest";
import { scripts, type Who } from "./kiosk-lines";
import { pose, tall, wide } from "./kiosk-plan";
import {
  KEEP,
  lineNos,
  pace,
  play,
  replies,
  sideOf,
  start,
  visible,
  type Action,
  type Kiosk,
} from "./kiosk-state";

const now = { now: true } as const;
const run = (k: Kiosk, ...actions: Action[]) => actions.reduce(play, k);
/** Answers in turn whatever is offered, until somebody new is on the line. */
function serve(k: Kiosk): Kiosk {
  const { who } = k.lines[k.sel];
  let after = k;
  for (let i = 0; i < 20 && after.lines[k.sel].who === who; i++) {
    const offered = replies(after).filter((r) => !r.key);
    const reply = offered[i % offered.length]!;
    after = play(after, { type: "reply", reply, ...now });
  }
  return after;
}

describe("the kiosk", () => {
  test("a customer sees only their own line, and only since they arrived", () => {
    const k = run(start, { type: "ask", text: "Hello?", ...now });
    expect(visible(k.lines[0]).map((n) => n.text)).toEqual([
      "One right sock, please.",
      "Hello?",
    ]);
    expect(k.lines[0].log.length).toBe(4);
    expect(visible(k.lines[1])).toHaveLength(1);
  });

  test("three lines: the fourth customer gets one when it's free, and it looks empty", () => {
    const k = run(start, { type: "bye", ...now });
    const line = k.lines[0];
    expect(line.who).toBe("greta");
    expect(visible(line)).toHaveLength(1);
    expect(line.log.some((n) => n.from === "plum")).toBe(true);
  });

  test("the key is never sent", () => {
    const k = run(
      start,
      { type: "pick", line: 1, ...now },
      { type: "reply", reply: replies({ ...start, sel: 1 })[2]!, ...now },
    );
    expect(k.keyTries).toBe(1);
    expect(k.lines[1].log.some((n) => n.from === "you")).toBe(false);
  });

  test("the gull gets three messages through, on this line only", () => {
    const k = run(start, { type: "gull", now: false });
    expect(k.lines[0].slow).toBe(true);
    expect(k.lines[0].log).toHaveLength(start.lines[0].log.length + 3);
    expect(k.lines[1]).toBe(start.lines[1]);
    const more = run(k, { type: "ask", text: "Me again", now: false });
    expect(more.lines[0].log).toEqual(k.lines[0].log);
  });

  test("a right sock from the cupboard makes Mr Plum want a left one", () => {
    const k = run(
      start,
      { type: "cupboard", ...now },
      { type: "cupboard", ...now },
    );
    const after = run(k, { type: "reply", reply: replies(k)[0]!, ...now });
    expect(after.lines[0].beat).toBe("wrong");
    expect(after.rightSock).toBe(false);
  });

  test("everybody can be served, and they come back", () => {
    let k = start;
    for (let i = 0; i < 12; i++) k = serve(k);
    expect(k.sold).toBeGreaterThan(5);
  });

  test("every answer leads somewhere", () => {
    for (const { beats } of Object.values(scripts))
      for (const { replies: offered, buys } of Object.values(beats)) {
        expect(offered.length > 0).toBe(buys === undefined);
        for (const r of offered) if (!r.key) expect(beats[r.to]).toBeDefined();
      }
  });

  test("random clicking never gets stuck", () => {
    let seed = 7;
    const random = (n: number) => {
      seed = (seed * 16807) % 2147483647;
      return seed % n;
    };
    for (let game = 0; game < 120; game++) {
      let k = start;
      const still = game % 2 === 0;
      for (let i = 0; i < 120; i++) {
        const offered = replies(k);
        const deeds: Action[] = [
          { type: "turn", by: random(5) - 2, now: still },
          { type: "pick", line: lineNos[random(3)]!, now: still },
          { type: "write", text: "Hm.", now: still },
          { type: "ask", text: "Hello?", now: still },
          { type: "bye", now: still },
          { type: "gull", now: still },
          { type: "search", now: still },
          { type: "cupboard", now: still },
          { type: "key", now: still },
          { type: "snail", now: still },
          { type: "step" },
          { type: "step" },
          ...offered.map((reply): Action => ({
            type: "reply",
            reply,
            now: still,
          })),
        ];
        k = play(k, deeds[random(deeds.length)]!);
        const here = [...k.lines.flatMap((l) => l.who ?? []), ...k.queue];
        // Nobody is lost or doubled, and no channel is over its limit.
        expect([...here, ...k.away].sort()).toEqual(
          (Object.keys(scripts) as Who[]).sort(),
        );
        for (const l of k.lines) {
          expect(l.log.length).toBeLessThanOrEqual(KEEP);
          expect(
            visible(l).every((n) => n.from === l.who || n.from === "you") ||
              !l.who,
          ).toBe(true);
          if (still) expect(l.phase).toBe("here");
        }
        expect(k.caption).not.toMatch(/undefined|null/);
      }
      // Left alone, everybody ends up at a counter again.
      for (let i = 0; i < 60 && pace(k) !== null; i++)
        k = play(k, { type: "step" });
      expect(k.lines.every((l) => l.who && l.phase === "here")).toBe(true);
    }
  });
});

describe("the turn", () => {
  test("every wall ends up flat, facing us, alone", () => {
    for (const plan of [wide, tall])
      for (const turned of [-3, -2, -1, 0, 1, 2, 3, 6]) {
        const { faces } = pose(plan, turned * 90);
        const seen = Object.entries(faces).filter(([, f]) => f.seen);
        expect(seen.map(([side]) => side)).toEqual([sideOf(turned)]);
        expect(seen[0]![1].transform).toBe("none");
      }
  });

  test("customers stand in front of the kiosk at the front, behind it at the back", () => {
    const at = (angle: number, z: number) =>
      pose(wide, angle).place(0, z, wide.floor, 0).layer > 5000;
    expect([at(0, wide.out), at(180, wide.out)]).toEqual([true, false]);
    expect([at(0, wide.back), at(180, wide.back)]).toEqual([false, true]);
  });
});
