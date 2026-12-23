import { describe, expect, it } from "vitest";
import { COLS, count, empty, judge, place, winner, type Side } from "./game";
import {
  isOver,
  keeps,
  pace,
  play,
  script,
  start,
  turn,
  type Action,
  type Toy,
} from "./game-lobby-state";

const run = (toy: Toy, ...actions: Action[]) => actions.reduce(play, toy);
/** Lets time pass until nothing happens by itself. */
function wait(toy: Toy) {
  for (let i = 0; i < 500 && pace(toy) !== null; i++)
    toy = play(toy, { type: "step" });
  return toy;
}
const flip = { type: "table" } as const;
const board = (toy: Toy) => toy.position.cols;

describe("four in a row", () => {
  it("finds lines in all directions and refuses bad moves", () => {
    const games = [
      [0, 6, 1, 6, 2, 6, 3],
      [0, 1, 0, 1, 0, 1, 0],
      [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3],
      [6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3],
    ];
    for (const moves of games) {
      let p = empty;
      moves.forEach((col, i) => {
        const by: Side = i % 2 ? "vera" : "you";
        expect(judge(p, by, col)).toBe("ok");
        p = place(p, by, col);
      });
      expect(winner(p)).toBe("you");
      expect(judge(p, "vera", 5)).toBe("over");
    }
  });

  it("starts fair: nobody can win with the next disc", () => {
    for (const by of ["you", "vera"] as const)
      for (let col = 0; col < COLS; col++)
        expect(place(start.position, by, col).line).toBeNull();
  });
});

describe("the evening", () => {
  it("brings the same board back when the channel kept every move", () => {
    const down = run(start, flip);
    expect(count(down.position)).toBe(0);
    expect(down.discs.every((d) => d.at === "floor")).toBe(true);
    const back = wait(run(down, flip));
    expect(board(back)).toEqual(board(start));
    expect(turn(back)).toBe("you");
  });

  it("gets it wrong when the first moves are gone, and says so", () => {
    let toy = run(start, { type: "keep", keep: 10 });
    expect(toy.channel).toHaveLength(10); // nothing goes before the next move
    toy = run(toy, { type: "drop", col: 6, now: true });
    expect(toy.torn).toBeGreaterThanOrEqual(2);
    const before = board(toy);
    const back = run(toy, flip, { type: "table", now: true });
    expect(board(back)).not.toEqual(before);
    expect(back.caption).toContain("torn off");
    expect(back.discs.some((d) => d.at === "table")).toBe(true);
  });

  it("doesn't bring old moves back when it may keep more again", () => {
    let toy = run(start, { type: "keep", keep: 10 });
    toy = run(toy, { type: "drop", col: 6 }, { type: "keep", keep: 50 });
    expect(toy.channel[0]!.id).toBe(2);
  });

  it("stores moves out of turn, but no board counts them", () => {
    const toy = run(start, { type: "drop", col: 0 }, { type: "drop", col: 1 });
    expect(toy.channel).toHaveLength(12);
    expect(toy.channel.at(-1)!.verdict).toBe("turn");
    expect(count(toy.position)).toBe(11);
  });

  it("does not bring back the cake", () => {
    const toy = run(start, { type: "cake" }, flip, {
      type: "table",
      now: true,
    });
    expect(toy.bites).toBe(0);
    expect(toy.caption).toContain("Not the cake");
  });

  it("lets Vera flip the table when she loses, and she still lost", () => {
    let toy = start;
    // She plays both sides until your side wins; then she needs no help.
    for (let i = 0; i < 3000 && toy.flippedBy !== "vera"; i++)
      toy = play(
        toy,
        pace(toy) === null || (!toy.auto && !isOver(toy))
          ? { type: "auto" }
          : { type: "step" },
      );
    expect(toy.flippedBy).toBe("vera");
    if (toy.torn === 0) {
      const back = wait(run(toy, flip));
      expect(winner(back.position)).toBe("you");
    }
  });

  it("survives anybody clicking anything", () => {
    let seed = 7;
    const dice = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let game = 0; game < 60; game++) {
      let toy = start;
      for (let i = 0; i < 150; i++) {
        const now = game % 3 === 0;
        const what = dice(14);
        const action: Action =
          what < 6
            ? { type: "step" }
            : what < 10
              ? { type: "drop", col: dice(COLS), now }
              : what === 10
                ? { type: "table", now }
                : what === 11
                  ? { type: "keep", keep: keeps[dice(3)]! }
                  : what === 12
                    ? { type: "cake" }
                    : dice(4)
                      ? { type: "auto", now }
                      : { type: "again" };
        toy = play(toy, action);
        expect(toy.caption).not.toMatch(/undefined|NaN/);
        expect(toy.channel.length).toBeLessThanOrEqual(50);
        const onBoard = toy.discs.filter((d) => typeof d.at === "object");
        expect(onBoard).toHaveLength(count(toy.position));
        expect(new Set(toy.discs.map((d) => d.id)).size).toBe(toy.discs.length);
        if (toy.phase === "play") {
          const counted = script(toy).filter((m) => m.verdict === "ok");
          expect(counted.length).toBeLessThanOrEqual(count(toy.position));
        }
        // Without motion you are never left waiting for her.
        if (
          now &&
          action.type === "drop" &&
          toy.phase === "play" &&
          !isOver(toy)
        )
          expect(turn(toy)).toBe("you");
      }
      // It always comes to rest, and the big button always leads somewhere.
      toy = wait(toy);
      if (toy.phase !== "flipped") toy = play(toy, flip);
      expect(toy.phase).toBe("flipped");
      expect(play(toy, { ...flip, now: true }).phase).toBe("play");
    }
  }, 60_000);
});
