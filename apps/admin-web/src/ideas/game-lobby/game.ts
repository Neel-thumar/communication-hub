/**
 * Four in a row: the rules, the replay and the opponent. Pure functions, so
 * the page can prove its point: a board is only what the moves add up to.
 */
export const COLS = 7;
export const ROWS = 6;

export type Side = "you" | "vera";
export interface Spot {
  readonly col: number;
  /** 0 is the bottom row. */
  readonly row: number;
}
export interface Position {
  /** Every column from the bottom up. */
  readonly cols: readonly (readonly Side[])[];
  /** null: nobody has moved, so anybody may start. */
  readonly turn: Side | null;
  /** The winning four. */
  readonly line: readonly Spot[] | null;
}
export type Verdict = "ok" | "turn" | "full" | "over";

export const empty: Position = {
  cols: Array.from({ length: COLS }, () => []),
  turn: null,
  line: null,
};
export const other = (side: Side): Side => (side === "you" ? "vera" : "you");
export const count = (p: Position) =>
  p.cols.reduce((sum, col) => sum + col.length, 0);
export const isFull = (p: Position) => count(p) === COLS * ROWS;
export const winner = (p: Position): Side | null => {
  const spot = p.line?.[0];
  return spot ? p.cols[spot.col]![spot.row]! : null;
};

/** What every player's own copy of the rules says about a move. */
export function judge(p: Position, by: Side, col: number): Verdict {
  if (p.line || isFull(p)) return "over";
  if (p.turn && p.turn !== by) return "turn";
  return p.cols[col]!.length < ROWS ? "ok" : "full";
}

const directions = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
] as const;

function lineThrough(
  cols: Position["cols"],
  col: number,
  row: number,
): Spot[] | null {
  const side = cols[col]![row];
  for (const [dc, dr] of directions) {
    const spots: Spot[] = [{ col, row }];
    for (const way of [1, -1])
      for (let i = way; cols[col + dc * i]?.[row + dr * i] === side; i += way)
        spots.push({ col: col + dc * i, row: row + dr * i });
    if (spots.length >= 4) return spots;
  }
  return null;
}

/** Only for a move that `judge` calls ok. */
export function place(p: Position, by: Side, col: number): Position {
  const cols = p.cols.map((c, i) => (i === col ? [...c, by] : c));
  return {
    cols,
    turn: other(by),
    line: lineThrough(cols, col, cols[col]!.length - 1),
  };
}

export const same = (a: Position, b: Position) =>
  a.cols.every((c, i) => c.join() === b.cols[i]!.join());

/* ---- Vera ---- */

/* She thinks on one flat list of 42 numbers that is changed and changed back,
   because a click must not wait for thousands of copied boards. */
type Grid = Int8Array; // 1 for the side that is thinking, -1 for the other
const cell = (col: number, row: number) => col * ROWS + row;

const windows: number[][] = [];
for (let col = 0; col < COLS; col++)
  for (let row = 0; row < ROWS; row++)
    for (const [dc, dr] of directions) {
      const endCol = col + dc * 3;
      const endRow = row + dr * 3;
      if (endCol < COLS && endRow < ROWS && endRow >= 0)
        windows.push([0, 1, 2, 3].map((i) => cell(col + dc * i, row + dr * i)));
    }
/** For every cell, the fours it can be part of. */
const through = Array.from({ length: COLS * ROWS }, (_, i) =>
  windows.filter((w) => w.includes(i)),
);

function toGrid(p: Position, side: Side): Grid {
  const grid = new Int8Array(COLS * ROWS);
  p.cols.forEach((col, c) =>
    col.forEach((by, row) => {
      grid[cell(c, row)] = by === side ? 1 : -1;
    }),
  );
  return grid;
}
const wins = (grid: Grid, at: number) =>
  through[at]!.some(
    (w) =>
      Math.abs(grid[w[0]!]! + grid[w[1]!]! + grid[w[2]!]! + grid[w[3]!]!) === 4,
  );

function score(grid: Grid) {
  let sum = 0;
  for (const w of windows) {
    let mine = 0;
    let theirs = 0;
    for (let i = 0; i < 4; i++) {
      const v = grid[w[i]!]!;
      if (v > 0) mine++;
      else if (v < 0) theirs++;
    }
    if (!theirs) sum += mine * mine;
    if (!mine) sum -= theirs * theirs;
  }
  return sum;
}

/** Above zero: better for `side`. A rough look, no thinking ahead. */
export function weigh(p: Position, side: Side): number {
  const won = winner(p);
  if (won) return won === side ? 1000 : -1000;
  return score(toGrid(p, side));
}

const middleFirst = [3, 2, 4, 1, 5, 0, 6];
const WIN = 1000;
const WOBBLE = 8;

/** The best result for whoever moves now (`who` is 1 or -1). */
function look(
  grid: Grid,
  heights: number[],
  who: number,
  depth: number,
  low: number,
  high: number,
): number {
  if (depth === 0) return who * score(grid);
  let best = -Infinity;
  for (const col of middleFirst) {
    const row = heights[col]!;
    if (row >= ROWS) continue;
    const at = cell(col, row);
    grid[at] = who;
    heights[col] = row + 1;
    const result = wins(grid, at)
      ? WIN + depth
      : -look(grid, heights, -who, depth - 1, -high, -Math.max(low, best));
    grid[at] = 0;
    heights[col] = row;
    best = Math.max(best, result);
    if (best >= high) break;
  }
  return best === -Infinity ? 0 : best; // full: a draw
}

/** A small repeatable dice, so the same state always gives the same move. */
export const roll = (seed: number) => (seed * 48271) % 2147483647;

/**
 * She takes a win, blocks yours and looks a few moves ahead, but not far
 * enough to see a good trap coming. With cake she only looks at her own discs.
 */
export function choose(
  p: Position,
  side: Side,
  seed: number,
  { cake = false, ahead = 2 } = {},
): number {
  const grid = toGrid(p, side);
  const heights = p.cols.map((c) => c.length);
  let best = 3;
  let top = -Infinity;
  let dice = seed;
  for (const col of middleFirst) {
    const row = heights[col]!;
    if (row >= ROWS) continue;
    dice = roll(dice);
    const mood = (dice % 1000) / 1000;
    const at = cell(col, row);
    grid[at] = 1;
    heights[col] = row + 1;
    let value: number;
    if (wins(grid, at)) value = 5 * WIN;
    else if (cake) value = mood * 10 - Math.abs(3 - col);
    else
      value =
        mood * WOBBLE -
        // Worse than the best so far by more than her mood: don't look closer.
        look(grid, heights, -1, ahead, -Infinity, WOBBLE - top);
    grid[at] = 0;
    heights[col] = row;
    if (value > top) {
      top = value;
      best = col;
    }
  }
  return best;
}
