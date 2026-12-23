import { describe, expect, test } from "vitest";
import { evenings } from "./coop-lines";
import {
  asleep,
  goodNight,
  hens,
  isIn,
  online,
  pace,
  play,
  start,
  tonight,
  type Action,
  type Command,
  type Coop,
  type Light,
} from "./coop-state";

const now = { now: true } as const;
const sun = (to: Light): Action => ({ type: "sun", to, ...now });
const send = (command: Command): Action => ({ type: "send", command, ...now });
const corn: Action = { type: "corn", ...now };
const wifi: Action = { type: "wifi", ...now };
const from = (c: Coop, ...actions: Action[]) => actions.reduce(play, c);
const last = (c: Coop) => c.notes.at(-1)!;
const run = (c: Coop, steps = 60) => {
  for (let i = 0; i < steps; i++) c = play(c, { type: "step" });
  return c;
};
/** The night with this number, before anything was done about it. */
const night = (n: number) => {
  let c = start;
  for (let i = 0; i < n; i++) c = from(c, sun(4), sun(0));
  return play(c, sun(3));
};

describe("the coop", () => {
  test("a close on Brenda is blocked, not closed", () => {
    const c = from(night(0), send("close"));
    expect(last(c).text).toMatch(/^blocked/);
    expect(c.door).toBe("open");
    expect(isIn(c, "brenda")).toBe(false);
  });

  test("closed is not the same as everybody in", () => {
    const c = from(night(1), send("close"));
    expect(c.door).toBe("closed");
    expect(last(c).text).toBe("closed. 5 of 6 in. Not in: Brenda.");
    expect(goodNight(c)).toBe(false);
  });

  test.each(evenings.map((e, i) => [i, e.cure] as const))(
    "evening %i can be solved with %s",
    (n, cure) => {
      let c = night(n);
      expect(c.hens[tonight(c).who].at).toBe(tonight(c).spot);
      c = play(c, cure === "corn" ? corn : send(cure));
      c = play(c, send("close"));
      expect(last(c).text).toMatch(/^closed. 6 of 6 in/);
      c = play(c, send("light_off"));
      expect(hens.every((who) => asleep(c, who))).toBe(true);
    },
  );

  test("the hub keeps a command, but the Pi doesn't obey an old one", () => {
    let c = from(night(0), wifi, send("light_on"));
    expect(c.lamp).toBe(false);
    expect(last(c)).toMatchObject({ from: "you", state: "hub" });
    expect(play(c, wifi).lamp).toBe(true);
    c = from(c, sun(4), wifi);
    expect(c.lamp).toBe(false);
    expect(c.notes.some((n) => /Ignored/.test(n.text))).toBe(true);
  });

  test("an answer that couldn't be sent arrives later", () => {
    let c = play(night(1), { type: "send", command: "close", now: false });
    c = run(c, 3);
    expect(c.door).toBe("closed");
    c = run(play(c, { type: "wifi", now: false }), 3);
    expect(c.notes.some((n) => n.re === 4)).toBe(false);
    c = play(c, wifi);
    expect(last(c).text).toMatch(/^closed/);
  });

  test("Brenda on the Pi means no network until there is corn", () => {
    const c = night(2);
    expect(online(c)).toBe(false);
    expect(online(play(c, wifi))).toBe(false);
    expect(online(play(c, corn))).toBe(true);
  });

  test("an unknown word is refused and changes nothing", () => {
    const c = from(start, send("disco"));
    expect(last(c).text).toMatch(/^refused/);
    expect([c.door, c.lamp]).toEqual([start.door, start.lamp]);
  });

  test("a fox in an open coop makes seven", () => {
    let c = run(from(night(0), send("light_on"), sun(4)), 40);
    expect(c.fox).toBe("in");
    c = play(c, send("close"));
    expect(last(c).text).toBe("closed. 7 in, but only 6 rings.");
    expect(goodNight(c)).toBe(false);
    c = play(c, send("open"));
    expect(c.fox).not.toBe("in");
  });

  test("a hen in the doorway keeps the fox out", () => {
    const c = run(from(night(0), sun(4)), 40);
    expect([c.fox, c.foxDone]).toEqual(["away", true]);
  });

  test("random clicking never gets stuck, and a new day always works", () => {
    let seed = 7;
    const dice = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const commands = ["close", "open", "light_on", "light_off", "who", "disco"];
    for (let game = 0; game < 400; game++) {
      let c = start;
      for (let i = 0; i < 80; i++) {
        const base = { now: dice(4) === 0, after: dice(900) };
        const action: Action = [
          { type: "step" } as const,
          { type: "step" } as const,
          { type: "sun", to: dice(5) as Light, ...base } as const,
          {
            type: "send",
            command: commands[dice(6)] as Command,
            ...base,
          } as const,
          { type: "corn", ...base } as const,
          { type: "wifi", ...base } as const,
          { type: "hen", who: hens[dice(6)]!, ...base } as const,
        ][dice(7)]!;
        c = play(c, action);
        expect(c.notes.length).toBeLessThanOrEqual(12);
        expect(c.caption).not.toMatch(/undefined|NaN/);
        expect(c.events.length).toBeLessThan(40);
        expect(pace(c) ?? 0).toBeGreaterThanOrEqual(0);
        // Nobody walks without an arrival, and nobody stands in a shut door.
        for (const who of hens) {
          const hen = c.hens[who];
          if (hen.walks)
            expect(
              c.events.some((e) => e.do === "arrive" && e.who === who),
            ).toBe(true);
          else if (c.door === "closed") expect(hen.at).not.toBe("door");
        }
      }
      if (!c.wifi) c = play(c, wifi);
      c = from(c, sun(3), sun(0), sun(3));
      const { cure } = tonight(c);
      if (cure === "corn") c = play(c, corn);
      if (!online(c)) c = play(c, wifi);
      if (cure !== "corn") c = play(c, send(cure));
      c = play(c, send("close"));
      expect(goodNight(c)).toBe(true);
    }
  });
});
