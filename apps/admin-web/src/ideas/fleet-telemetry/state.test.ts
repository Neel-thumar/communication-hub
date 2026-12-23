import { describe, expect, it } from "vitest";
import { berths, depthAt, lairs, route, tall, type Point } from "./chart";
import { boats, courses, fleet } from "./fleet";
import {
  cutOff,
  dots,
  isLost,
  KEEPS,
  play,
  quietFor,
  start,
  told,
  waiting,
  type Action,
  type Sea,
} from "./sea-state";

const EMPTY: Point = { x: 60, y: 30 };
const run = (sea: Sea, steps: number) => {
  for (let i = 0; i < steps; i++) sea = play(sea, { type: "step" });
  return sea;
};
const fogOn = (sea: Sea, at: Point) =>
  play(sea, { type: "fog", at, now: false });
/** The swan is slow, so she stays in the fog for as long as we like. */
const swan = (sea: Sea) => {
  const next = play(sea, { type: "pick", boat: "admiral" });
  return play(next, { type: "cover", now: false });
};
const call = (sea: Sea, order: "home" | "out" = "home") =>
  play(sea, { type: "call", order, now: false });

describe("the chart", () => {
  it("keeps every boat, every secret and every berth on the water", () => {
    for (const { id, secret } of fleet)
      for (const p of courses[id]) {
        expect(depthAt(p.x, p.y), id).toBeGreaterThan(20);
        for (const [x, y] of secret)
          expect(depthAt(p.x + x, p.y + y), `${id}, secretly`).toBeGreaterThan(
            0,
          );
      }
    for (const p of [...berths, ...lairs])
      expect(depthAt(p.x, p.y)).toBeGreaterThan(20);
  });

  it("finds a way home by sea from everywhere", () => {
    for (const { id } of fleet)
      for (const from of courses[id].filter((_, i) => i % 7 === 0)) {
        let here = from;
        for (const to of route(from, berths[0]!)) {
          for (let t = 0; t <= 1; t += 0.05)
            expect(
              depthAt(
                here.x + (to.x - here.x) * t,
                here.y + (to.y - here.y) * t,
              ),
            ).toBeGreaterThan(5);
          here = to;
        }
        expect(here).toEqual(berths[0]);
      }
  });

  it("turns back to the same place", () => {
    const p = { x: 420, y: 77 };
    expect(tall.back(tall.spot(p))).toEqual(p);
  });
});

describe("silence", () => {
  it("stops the dots and is noticed only after the time you chose", () => {
    let sea = run(swan(start), 1);
    const before = dots(sea, "admiral").length;
    sea = run(sea, 4);
    expect(dots(sea, "admiral")).toHaveLength(before);
    expect(isLost(sea, "admiral")).toBe(false);
    sea = run(sea, 1);
    expect(isLost(sea, "admiral")).toBe(true);
    expect(sea.caption).toContain("hollow");
    sea = play(sea, { type: "worry", steps: 18, now: false });
    expect(isLost(sea, "admiral")).toBe(false);
  });

  it("leaves a gap without a log book, and fills it with one", () => {
    const gone = (sea: Sea) => run(fogOn(run(swan(sea), 9), EMPTY), 1);
    expect(dots(gone(start), "admiral").some((m) => m.late)).toBe(false);
    const books = play(start, { type: "books", now: false });
    const late = dots(gone(books), "admiral").filter((m) => m.late);
    expect(late).toHaveLength(9);
    expect(late.map((m) => m.at)).toEqual(late.map((_, i) => late[0]!.at + i));
  });
});

describe("calls", () => {
  it("wait in the boat's own channel until it can hear", () => {
    let sea = call(swan(start));
    expect(waiting(sea, "admiral")).toBe("home");
    sea = run(sea, 12);
    expect(sea.ships.admiral.mode).toBe("course");
    sea = run(fogOn(sea, EMPTY), 1);
    expect(sea.ships.admiral.mode).toBe("home");
    expect(sea.caption).toContain("waited in the channel");
    expect(run(sea, 40).ships.admiral.mode).toBe("moored");
  });

  it("are pushed out of a shared channel by the others", () => {
    let sea = play(start, { type: "channels", now: false });
    sea = run(call(swan(sea)), 5);
    expect(waiting(sea, "admiral")).toBeNull();
    expect(sea.caption).toContain("is gone");
    expect(told(sea, "admiral")).toBe("out");
  });

  it("follow the newest when two are waiting", () => {
    let sea = call(call(swan(start)), "out");
    sea = run(fogOn(sea, EMPTY), 1);
    expect(sea.ships.admiral.mode).toBe("course");
  });
});

describe("one channel for all", () => {
  it("shares thirty messages between ten boats", () => {
    const sea = run(play(start, { type: "channels", now: false }), 1);
    expect(sea.shared).toHaveLength(KEEPS);
    expect(dots(sea, "cod").length).toBeLessThan(5);
  });

  it("lets the swan give orders, and one boat believes her", () => {
    const sea = run(play(start, { type: "channels", now: false }), 4);
    expect(sea.ships.dear).toMatchObject({ mode: "home", by: "admiral" });
  });
});

it("moves the monster only under the fog", () => {
  let sea = run(fogOn(start, lairs[0]!), 5);
  expect(sea.lair).toBe(0);
  sea = run(fogOn(sea, EMPTY), 1);
  expect(sea.lair).toBe(1);
  expect(sea.caption).toContain("monster");
});

it("shows results at once when nothing may move", () => {
  const home = play(start, { type: "callAll", order: "home", now: true });
  const out = fleet.filter(
    ({ id }) => home.ships[id].mode !== "moored" && !cutOff(home, id),
  );
  expect(out).toEqual([]);
  expect(play(start, { type: "cover", now: true }).caption).toContain("hollow");
});

it("survives any amount of clicking", () => {
  let n = 7;
  const roll = (max: number) => (n = (n * 16807) % 2147483647) % max;
  for (let game = 0; game < 20; game++) {
    let sea = start;
    for (let i = 0; i < 120; i++) {
      const now = roll(40) === 0;
      const at = { x: 60 + roll(1000), y: 30 + roll(700) };
      const order = roll(2) ? "home" : "out";
      const actions: Action[] = [
        { type: "fog", at, now },
        { type: "cover", now },
        { type: "blow", now },
        { type: "call", order, now },
        { type: "callAll", order, now },
        { type: "channels", now },
        { type: "books", now },
        { type: "worry", steps: [3, 6, 18][roll(3)]!, now },
        { type: "pick", boat: fleet[roll(10)]!.id },
        { type: "minute" },
      ];
      sea = play(sea, roll(3) ? { type: "step" } : actions[roll(10)]!);
      expect(sea.shared.length).toBeLessThanOrEqual(KEEPS);
      expect(sea.caption).not.toMatch(/undefined|NaN|\b0 late/);
      for (const { id } of fleet) {
        const ship = sea.ships[id];
        expect(sea.own[id].length).toBeLessThanOrEqual(KEEPS);
        expect(quietFor(sea, id)).toBeGreaterThanOrEqual(0);
        expect(depthAt(ship.at.x, ship.at.y), boats[id].name).toBeGreaterThan(
          0,
        );
      }
    }
    // Nobody is ever stuck: clear the fog, call, and they come.
    // In a shared channel a call can get lost, so give them their own.
    if (sea.oneForAll) sea = play(sea, { type: "channels", now: false });
    sea = fogOn(run(sea, 15), EMPTY);
    sea = play(sea, { type: "callAll", order: "home", now: false });
    sea = run(sea, 90);
    for (const { id } of fleet)
      expect(sea.ships[id].mode, boats[id].name).toBe("moored");
  }
});
