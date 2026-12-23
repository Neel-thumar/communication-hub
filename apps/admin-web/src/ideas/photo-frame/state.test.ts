import { describe, expect, it } from "vitest";
import { centred, firstLook, order, place, sights, type Crop } from "./map";
import { reply, topics, type Photo } from "./replies";
import {
  busy,
  ENOUGH,
  LIMIT_DAYS,
  play,
  ROOM,
  settle,
  start,
  type Action,
  type Toy,
} from "./state";

const now = true;
const fresh = settle(start);
const at = (thing: (typeof order)[number], w: number, toy = fresh): Crop =>
  centred(place(thing, toy.look).box!, w);
const run = (toy: Toy, ...actions: Action[]) => actions.reduce(play, toy);
const send = (toy: Toy, crop: Crop) => play(toy, { type: "shoot", crop, now });
const memory = { noticed: [], told: {}, sawCake: false };
const photo = (crop: Crop, look = firstLook): Photo => ({
  id: 9,
  crop,
  look,
  goose: false,
});

describe("the relay", () => {
  it("deletes a file when everyone has it, and the frame keeps a copy", () => {
    const toy = send(fresh, at("raft", 320));
    expect(toy.parcels).toEqual([]);
    expect(toy.saved.at(-1)?.crop).toEqual(at("raft", 320));
    expect(toy.showing).toBe(toy.saved.at(-1)?.id);
  });

  it("holds a file for whoever is away, then answers 410", () => {
    let toy = send(play(fresh, { type: "ben", now }), at("raft", 320));
    expect(toy.parcels[0]?.waiting).toEqual(["ben"]);
    toy = run(toy, { type: "week", now }, { type: "week", now });
    expect(toy.parcels).toEqual([]);
    expect(play(toy, { type: "ben", now }).caption).toContain("410");
    expect(toy.saved).toHaveLength(2);
  });

  it("delivers what waited once the frame is back", () => {
    const off = send(play(fresh, { type: "hoover", now }), at("car", 320));
    expect(off.saved).toEqual(fresh.saved);
    const on = play(off, { type: "hoover", now });
    expect(on.parcels).toEqual([]);
    expect(on.noticed).toEqual(["car"]);
  });

  it("refuses one file too many", () => {
    let toy = play(fresh, { type: "ben", now });
    for (let i = 0; i <= ROOM; i++) toy = send(toy, at("raft", 320));
    expect(toy.parcels).toHaveLength(ROOM);
    expect(toy.caption).toContain("403");
  });
});

describe("what she sees", () => {
  it("depends on the crop", () => {
    expect(reply(photo(at("raft", 320)), memory).topic).toBe("cloth");
    expect(reply(photo({ x: 0, y: 0, w: 200 }), memory).kind).toBe("sky");
    expect(reply(photo({ x: 200, y: 400, w: 620 }), memory).kind).toBe("thumb");
  });

  it("needs both Ron and the duck to understand", () => {
    const [ron, both] = [at("ron", 180), { x: 380, y: 330, w: 320 }];
    expect(reply(photo(ron), memory).kind).toBe("ron");
    expect(reply(photo(both), memory).topic).toBe("trunks");
  });

  it("reads Ben’s arm only from close by", () => {
    const knows = { ...memory, noticed: ["tent" as const] };
    expect(reply(photo(at("ben", 440)), knows).kind).toBe("ben");
    expect(reply(photo(at("ben", 320)), memory).topic).toBe("arm");
  });

  it("notices a missing head", () => {
    const { box } = place("arthur", firstLook);
    const crop = { x: box![0] - 50, y: box![1] + 85, w: 200 };
    expect(sights(crop, firstLook).find((s) => s.thing === "arthur")?.how).toBe(
      "headless",
    );
  });

  it("compares the cake with the earlier picture", () => {
    const look = { ...firstLook, cake: 3 as const };
    const says = (sawCake: boolean) =>
      reply(photo(at("table", 400), look), { ...memory, sawCake }).says;
    expect(says(true)).toContain("other picture");
    expect(says(false)).not.toContain("other picture");
  });
});

it("she comes over after enough questions", () => {
  let toy = fresh;
  for (const thing of [
    "raft",
    "arthur",
    "dad",
    "tent",
    "jumper",
    "car",
    "gnome",
  ] as const)
    toy = send(toy, at(thing, 220, toy));
  expect(toy.noticed).toHaveLength(ENOUGH);
  expect(toy.gone).toBe(true);
  toy = send(toy, at("gran", 320, toy));
  expect(toy.caption).toContain("Grandma on it");
});

it("survives anything", () => {
  let seed = 7;
  const random = (n: number) => {
    seed = (seed * 16807) % 2147483647;
    return seed % n;
  };
  const any = (): Action => {
    const done = random(4) === 0;
    switch (random(9)) {
      case 0:
      case 1:
        return { type: "poke", thing: order[random(order.length)]!, now: done };
      case 2:
      case 3: {
        const w = 180 + random(441);
        const crop = { x: random(1100 - w), y: random(1000 - w * 0.75), w };
        return { type: "shoot", crop, now: done };
      }
      case 4:
        return { type: "show", id: random(12), now: done };
      case 5:
        return {
          type: (["hoover", "ben", "week", "nudge"] as const)[random(4)]!,
          now: done,
        };
      default:
        return { type: "step" };
    }
  };
  const seen = new Set<string>();
  for (let game = 0; game < 400; game++) {
    let toy = start;
    for (let i = 0; i < 120; i++) {
      const action = any();
      toy = play(toy, action);
      expect(
        toy.parcels.filter((p) => p.stage !== "done").length,
      ).toBeLessThanOrEqual(ROOM);
      expect(toy.saved.length).toBeLessThanOrEqual(4);
      expect(toy.parcels.every((p) => p.days < LIMIT_DAYS)).toBe(true);
      expect(new Set(toy.noticed).size).toBe(toy.noticed.length);
      expect(toy.caption && toy.says).toBeTruthy();
      expect(toy.caption).not.toMatch(/undefined|NaN/);
      if ("now" in action && action.now) expect(busy(toy)).toBe(false);
    }
    toy.noticed.forEach((t) => seen.add(t));
    expect(busy(settle(toy))).toBe(false);
  }
  // Everything on her list can really happen.
  expect([...seen].sort()).toEqual(Object.keys(topics).sort());
});
