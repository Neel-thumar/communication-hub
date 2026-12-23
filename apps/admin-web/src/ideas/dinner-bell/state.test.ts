import { describe, expect, test } from "vitest";
import {
  family,
  hasRead,
  pace,
  play,
  seated,
  start,
  type Action,
  type House,
} from "./dinner-state";

const now = { now: true } as const;
const ring: Action = { type: "ring", ...now };
const say = (text: string): Action => ({ type: "say", text, ...now });
const room = (who: (typeof family)[number]): Action => ({
  type: "room",
  who,
  ...now,
});
const all = (...actions: Action[]) => actions.reduce(play, start);

describe("the dinner bell", () => {
  test("a normal read moves the read position, a peek does not", () => {
    const h = all(ring);
    expect(hasRead(h, "mia")).toBe(true);
    expect(hasRead(h, "leo")).toBe(false);
    expect(h.people.leo.knows).toBe(h.newest);
  });

  test("without his peek, Leo is on the list and comes down", () => {
    const h = all(ring, room("leo"), room("leo"));
    expect(hasRead(h, "leo")).toBe(true);
    expect(h.people.leo.at).toBe("seat");
  });

  test("read is not the same as coming", () => {
    const h = all(ring);
    expect(hasRead(h, "gran")).toBe(true);
    expect(h.people.gran.at).toBe("room");
  });

  test("without Wi-Fi nothing is sent, and what waited is read later", () => {
    const off = all(room("dad"), { type: "wifi", ...now }, ring);
    expect(off.newest).toBe(start.newest);
    const missed = all(ring, ring, room("dad"));
    expect(missed.people.dad.read).toBe(missed.newest);
  });

  test("pizza works once", () => {
    let h = all(say("It’s pizza"), room("gran"), room("dad"));
    expect(h.served).toBe(true);
    expect(h.lied).toBe(true);
    h = play(play(h, { type: "next" }), say("It’s pizza"));
    expect(h.people.mia.at).toBe("room");
    expect(h.people.mia.says).toBe("Is it, though?");
  });

  test("everybody at the table means dinner", () => {
    const h = all(ring, ...family.map(room), room("leo"));
    expect(seated(h)).toHaveLength(5);
    expect(new Set(family.map((who) => h.people[who].seat)).size).toBe(5);
    expect(h.served).toBe(true);
  });

  test("steps reach the same ending as doing it all at once", () => {
    let h = play(start, { type: "say", text: "It’s pizza", now: false });
    for (let i = 0; i < 300; i++) h = play(h, { type: "step" });
    expect(seated(h)).toEqual(["mia", "mum", "leo"]);
  });

  test("random clicking never breaks the rules or gets stuck", () => {
    let seed = 7;
    const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const texts = ["Dinner!", "Pizza", "please", "Wi-Fi off soon", "dog", "?"];
    // One assertion per step: thousands of them are slow on a busy machine.
    const sound = (h: House) =>
      h.events.length < 60 &&
      pace(h) >= 0 &&
      pace(h) <= 2500 &&
      h.caption !== "" &&
      (h.dadHasPhone || h.people.dad.read <= 1) &&
      family.every((who) => {
        const p = h.people[who];
        return p.read <= p.knows && p.knows <= h.newest;
      });
    for (let run = 0; run < 200; run++) {
      let h: House = start;
      for (let i = 0; i < 80; i++) {
        const now = pick(6) === 0;
        const actions: Action[] = [
          { type: "step" },
          { type: "step" },
          { type: "step" },
          { type: "ring", now },
          { type: "say", text: texts[pick(6)]!, now },
          { type: "wifi", now },
          { type: "eat", now },
          { type: "dog", now },
          { type: "room", who: family[pick(5)]!, now },
          { type: "room", who: family[pick(5)]!, now },
          pick(9) === 0 ? { type: "again" } : { type: "step" },
          pick(5) === 0 ? { type: "next" } : { type: "step" },
        ];
        h = play(h, actions[pick(actions.length)]!);
        if (!sound(h)) expect(h).toBe("a sound house");
      }
      // Whatever happened, everybody can still be brought to the table.
      if (h.served) h = play(h, { type: "next" });
      for (let i = 0; i < 3; i++)
        for (const who of family)
          if (h.people[who].at === "room")
            h = play(h, { type: "room", who, now: true });
      if (!h.wifi) h = play(h, { type: "wifi", now: true });
      for (let i = 0; i < 3; i++) h = play(h, { type: "ring", now: true });
      expect(h.served, h.caption).toBe(true);
    }
  });
});
