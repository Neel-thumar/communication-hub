import { describe, expect, test } from "vitest";
import {
  failed,
  pace,
  parts,
  play,
  review,
  shipped,
  start,
  type Action,
  type Evening,
} from "./curtain-state";

const go = (who: "ada" | "boris", now = true): Action => ({
  type: "go",
  who,
  now,
});
const ask: Action = { type: "ask" };
const fix: Action = { type: "test", part: "horse" };
const does = (...actions: Action[]) => actions.reduce(play, start);

describe("curtain up", () => {
  test("two different people open the show", () => {
    expect(does(fix, ask, go("ada"), go("ada")).phase).toBe("closed");
    expect(does(fix, ask, go("ada"), go("boris")).phase).toBe("over");
  });

  test("a failed test has to be insisted on, and is shipped as it is", () => {
    expect(does(ask).request).toBeNull();
    const e = does(ask, ask, go("boris"), go("ada"));
    expect(e.phase).toBe("over");
    expect(e.caption).toContain(shipped(e.tests));
    expect(e.caption).toContain("two halves of a horse");
  });

  test("a go before the question doesn't count", () => {
    const e = does(fix, go("ada"), ask, go("boris"));
    expect(e.request?.go).toEqual(["boris"]);
  });

  test("a change makes a new version and the old go's are gone", () => {
    const e = does(fix, ask, go("ada"), { type: "test", part: "music" });
    expect(e.request).toBeNull();
    expect(e.version).toBe(start.version + 2);
    expect(play(e, go("boris")).phase).toBe("closed");
  });

  test("silence is a no", () => {
    let e = does(fix, ask, go("ada"));
    for (let i = 0; i < 40 && pace(e) !== null; i++)
      e = play(e, { type: "step" });
    expect(e.phase).toBe("cancelled");
    expect(play(e, go("boris")).phase).toBe("cancelled");
  });

  test("the read-only member never counts", () => {
    const e = does(fix, ask, { type: "intern" }, { type: "intern" });
    expect(e.request?.go).toHaveLength(0);
    expect(e.log.at(-1)?.kind).toBe("refused");
  });

  test("every possible show has its own review", () => {
    const texts = new Set<string>();
    for (let bits = 0; bits < 16; bits++) {
      const [lights, set, horse, music] = parts.map(
        (_, i) => (bits & (1 << i)) !== 0,
      ) as [boolean, boolean, boolean, boolean];
      const tests = { lights, set, horse, music };
      const { stars, text } = review(tests);
      expect(stars).toBeGreaterThan(0);
      if (failed(tests).length === 4) expect(stars).toBe(5);
      texts.add(text);
    }
    expect(texts.size).toBe(16);
  });

  test("random clicking always leads to another evening", () => {
    let seed = 5;
    const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let run = 0; run < 200; run++) {
      let e: Evening = start;
      for (let i = 0; i < 80; i++) {
        const before = e;
        const actions: Action[] = [
          { type: "step" },
          { type: "step" },
          { type: "test", part: parts[pick(4)]! },
          ask,
          go("ada", pick(2) === 0),
          go("boris", pick(2) === 0),
          { type: "intern" },
          { type: "peek" },
          { type: "friday" },
          { type: "wait" },
          pick(4) ? ask : { type: "next" },
        ];
        e = play(e, actions[pick(actions.length)]!);
        const fine =
          e.caption !== "" &&
          e.log.length <= 8 &&
          e.beat <= 5 &&
          (e.request === null || e.phase === "closed") &&
          // Nobody opens the curtain alone.
          !(e.phase === "show" && before.phase === "closed" && !before.request);
        if (!fine) expect(e).toBe("a proper evening");
      }
      for (let i = 0; i < 40 && pace(e) !== null; i++)
        e = play(e, { type: "step" });
      if (e.phase !== "closed") e = play(e, { type: "next" });
      e = [ask, ask, go("ada"), go("boris")].reduce(play, e);
      if (e.phase !== "over") expect(e.phase).toBe("over");
    }
  });
});
