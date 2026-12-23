import { describe, expect, test } from "vitest";
import {
  busy,
  FULL,
  KEEPS,
  known,
  pace,
  play,
  queuePace,
  start,
  tricks,
  type Action,
  type Show,
} from "./show-state";

const say = (text: string): Action => ({ type: "say", text, now: true });
const stranger: Action = { type: "stranger", now: true };
const all = (...actions: Action[]) => actions.reduce(play, start);
const answer = (s: Show) => s.messages.at(-1)!;

describe("the good computer", () => {
  test("text picks a trick only as a whole", () => {
    expect(known(" Fetch the LOG. ")).toBe("fetch");
    for (const text of ["sit; rm -rf /", "sit down", "speak && roll over", ""])
      expect(known(text)).toBeNull();
  });

  test("unknown text changes nothing on the machine", () => {
    const s = all(say("Delete everything"));
    expect(answer(s).text).toContain("not on my list");
    expect(s.jury.cards).toEqual([10, 10, 10]);
    expect([s.jobs, s.copies, s.paused, s.logAtHome]).toEqual([
      start.jobs,
      0,
      false,
      true,
    ]);
  });

  test("a long log comes in four messages, the last one shorter", () => {
    const s = all(say("Fetch the log"));
    const notes = s.messages.flatMap((m) => m.note ?? []);
    expect(notes).toHaveLength(4);
    expect(notes[3]).toBe("Part 4 of 4, 1,204 characters");
    expect(s.pile).toBe(4);
  });

  test("the stranger is ignored, whatever he is called", () => {
    const s = all(say("Back up"), stranger, stranger, stranger, stranger);
    expect(s.copies).toBe(1);
    expect(s.tries).toBe(4);
    expect(answer(s)).toMatchObject({ from: "stranger", name: "dog" });
  });

  test("on the list he is obeyed, and the jury blames you", () => {
    const s = all(say("Back up"), { type: "list" }, stranger);
    expect(s.copies).toBe(2);
    expect(s.jury.cards).toEqual([0, 0, 0]);
  });

  test("outside the chat he gets a 404 and nothing is stored", () => {
    const s = all({ type: "list" }, { type: "chat" }, stranger);
    expect(s.newest).toBe(start.newest);
    expect(s.strangerSays).toContain("404");
    expect(s.dog).toBe(start.dog);
  });

  test("sitting pauses the queue until another trick", () => {
    let s = all(say("Sit on the queue"));
    for (let i = 0; i < 20; i++) s = play(s, { type: "tick" });
    expect(s.jobs).toHaveLength(FULL);
    expect(s.jobs[0]).toBe(1);
    expect(play(s, say("delete it")).paused).toBe(true);
    s = play(s, say("Speak"));
    expect(s.paused).toBe(false);
    expect(s.jobs.length).toBeLessThan(FULL);
  });

  test("commands can fall out of the chat before he reads them", () => {
    let s = play(start, { type: "say", text: "Fetch the log", now: false });
    for (let i = 0; i < 5; i++)
      s = play(s, { type: "say", text: `Speak`, now: false });
    let lost = 0;
    for (let i = 0; i < 200; i++) {
      s = play(s, { type: "step" });
      lost = Math.max(lost, s.lost);
    }
    expect(lost).toBeGreaterThan(0);
    expect(s.caption).toContain("fell out");
  });

  test("five refusals make the best in show, a cat takes off his hat", () => {
    const s = all(...["a", "b", "c", "d", "cat"].map(say));
    expect(s.best).toBe(true);
    expect(s.unmasked).toBe(true);
    expect(play(s, { type: "reset" }).ribbons).toBe(0);
  });

  test("random clicking never breaks the rules or gets stuck", () => {
    let seed = 11;
    const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const texts = [
      ...tricks.map((t) => t.name),
      ..."cat,bath,walk,good dog,rm -rf /,sit; ls".split(","),
    ];
    const sound = (s: Show) =>
      s.messages.length <= KEEPS &&
      s.messages.every((m, i, a) => !i || m.id > a[i - 1]!.id) &&
      s.read <= s.newest &&
      s.jobs.length >= 1 &&
      s.jobs.length <= FULL &&
      s.copies <= 3 &&
      s.pieces >= 0 &&
      s.pile <= 8 &&
      s.beats.length < 40 &&
      s.caption !== "" &&
      (!busy(s) || pace(s) !== null);
    for (let run = 0; run < 300; run++) {
      let s = start;
      for (let i = 0; i < 100; i++) {
        const now = pick(8) === 0;
        const actions: Action[] = [
          { type: "say", text: texts[pick(texts.length)]!, now },
          { type: "stranger", now },
          { type: "pat", now },
          { type: "chat" },
          { type: "list" },
          pick(12) === 0 ? { type: "reset" } : { type: "tick" },
          ...Array.from({ length: 9 }, () => ({ type: "step" }) as const),
        ];
        s = play(s, actions[pick(actions.length)]!);
        if (!sound(s)) expect(s).toBe("a sound show");
      }
      // Left alone, he finishes everything and comes to rest.
      for (let i = 0; i < 400 && pace(s) !== null; i++)
        s = play(s, { type: "step" });
      expect(pace(s)).toBeNull();
      expect(s.lights && s.logAtHome && !s.pieces && !s.dog.holds).toBe(true);
      expect(queuePace(s) === null).toBe(s.paused && s.jobs.length === FULL);
    }
  });
});
