import { describe, expect, test } from "vitest";
import {
  claimed,
  faultOf,
  firstFault,
  play,
  ROOM,
  start,
  stitches,
  type Action,
  type Scarf,
} from "./scarf-state";
import { sha256 } from "./sha256";

const does = (s: Scarf, ...actions: Action[]) => actions.reduce(play, s);
const check: Action = { type: "check", now: true };
const write = (text: string): Action => ({ type: "write", text });
const knit: Action = { type: "knit" };
const knitAll = (s: Scarf) => {
  while (firstFault(s) >= 0) s = play(s, knit);
  return s;
};

describe("sha256", () => {
  test("gives the published answers", () => {
    expect(sha256("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(sha256("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
  test("agrees with the platform for every length around a block", async () => {
    for (let n = 50; n < 140; n++) {
      const text = "é" + "x".repeat(n);
      const real = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(text),
      );
      const hex = [...new Uint8Array(real)]
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      expect(sha256(text)).toBe(hex);
    }
  });
});

describe("the scarf", () => {
  test("starts whole and agrees with the tin", () => {
    expect(firstFault(start)).toBe(-1);
    expect(claimed(start)).toBe(start.tin);
    expect(stitches(start.rows[0]!.hash)).toHaveLength(256);
  });

  test("changed words break their own patch, and the old words heal it", () => {
    const broken = does(start, write("You took 1."));
    expect(faultOf(broken, 2)).toBe("words");
    expect(firstFault(does(broken, write(start.rows[2]!.body)))).toBe(-1);
  });

  test("knitting again moves the hole one patch on, until the end", () => {
    let s = does(start, write("You took 1."));
    for (let hole = 2; hole < start.rows.length; hole++) {
      expect(firstFault(s)).toBe(hole);
      s = play(s, knit);
    }
    expect(firstFault(s)).toBe(-1);
  });

  test("only the pigeon catches a scarf that was knitted again", () => {
    const cheat = (s: Scarf) =>
      play(knitAll(play(s, write("You took 1."))), check);
    expect(cheat(start).mood).toBe("happy");
    expect(cheat({ ...play(start, { type: "swatch" }) }).mood).toBe("stern");
  });

  test("only the pigeon misses an end that was cut off", () => {
    const last: Action = { type: "select", index: start.rows.length - 1 };
    expect(does(start, last, { type: "cut" }, check).mood).toBe("happy");
    expect(
      does(start, { type: "swatch" }, last, { type: "cut" }, check).mood,
    ).toBe("stern");
  });

  test("a patch cut from the middle leaves a loose thread", () => {
    const s = does(start, { type: "cut" });
    expect(faultOf(s, 2)).toBe("link");
  });

  test("the box makes it possible to check from the very start", () => {
    const many = Array<Action>(4).fill({ type: "take" });
    const without = does(start, ...many, check);
    expect(without.rows).toHaveLength(ROOM);
    expect(without.caption).toContain("can’t swear");
    const withBox = does(start, { type: "box" }, ...many, check);
    expect(withBox.box).toHaveLength(3);
    expect(withBox.mood).toBe("happy");
  });

  test("the moth eats one stitch, and knitting it again heals everything", () => {
    const poke: Action = { type: "poke" };
    const bitten = does(start, poke, poke, poke);
    expect(faultOf(bitten, 0)).toBe("words");
    expect(does(bitten, knit).rows.map((r) => r.hash)).toEqual(
      start.rows.map((r) => r.hash),
    );
  });

  test("random clicking can always be knitted whole again", () => {
    let seed = 11;
    const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let run = 0; run < 150; run++) {
      let s = start;
      for (let i = 0; i < 60; i++) {
        const actions: Action[] = [
          { type: "step" },
          { type: "select", index: pick(ROOM) },
          write(["", "You took 1.", "x".repeat(80), "New tin. 3"][pick(4)]!),
          knit,
          { type: "cut" },
          { type: "take" },
          { type: "swatch" },
          { type: "box" },
          { type: "poke" },
          { type: "check", now: pick(2) === 0 },
        ];
        s = play(s, actions[pick(actions.length)]!);
        const fine =
          s.rows.length >= 1 &&
          s.rows.length <= ROOM &&
          s.selected < s.rows.length &&
          s.moth < s.rows.length &&
          s.tin >= 0 &&
          s.caption !== "";
        if (!fine) expect(s).toBe("a sound scarf");
      }
      let steps = 0;
      while (s.checking && steps++ < 20) s = play(s, { type: "step" });
      expect(s.checking).toBe(false);
      expect(firstFault(knitAll(s))).toBe(-1);
    }
  });
});
