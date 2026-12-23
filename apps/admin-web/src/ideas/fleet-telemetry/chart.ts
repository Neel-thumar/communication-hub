/**
 * The geography, as plain numbers. Everything is in chart units with north
 * up; the tall chart of a phone is the same sea turned a quarter to the right.
 */
export interface Point {
  readonly x: number;
  readonly y: number;
}
type Pair = readonly [number, number];

/** Boats stay inside this. The drawing goes on far beyond it on every side. */
export const W = 1100;
export const H = 760;

const mainland: readonly Pair[] = [
  [-900, -700],
  [560, -700],
  [545, -320],
  [595, -170],
  [560, -60],
  [585, 20],
  [562, 80],
  [590, 128],
  [556, 170],
  [520, 186],
  [512, 238],
  [466, 268],
  [462, 318],
  [428, 352],
  [418, 392],
  [340, 402],
  [250, 398],
  [176, 404],
  [140, 440],
  [150, 500],
  [128, 556],
  [80, 590],
  [96, 650],
  [60, 700],
  [74, 780],
  [30, 900],
  [60, 1100],
  [-20, 1700],
  [-900, 1700],
];
const maybe: readonly Pair[] = [
  [762, 338],
  [790, 306],
  [838, 300],
  [872, 318],
  [908, 322],
  [922, 356],
  [900, 392],
  [858, 398],
  [834, 420],
  [792, 412],
  [770, 380],
];
const notGreenland: readonly Pair[] = [
  [930, -700],
  [915, -300],
  [945, -120],
  [930, -30],
  [968, 24],
  [960, 70],
  [1010, 96],
  [1030, 142],
  [1078, 150],
  [1104, 196],
  [1160, 204],
  [1240, 260],
  [1500, 240],
  [2000, 300],
  [2000, -700],
];
const lunch: readonly Pair[] = [
  [943, 620],
  [961, 601],
  [988, 602],
  [1004, 620],
  [992, 642],
  [960, 643],
];
export const lands = [mainland, maybe, notGreenland, lunch];

/** Always the same "random" numbers, so the coast never changes. */
function dice(seed: number) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

/** Rubs a rough outline along the sea until it looks like a coast. */
export function coast(points: readonly Pair[], seed: number): string {
  const roll = dice(seed);
  let line = [...points];
  for (let round = 0; round < 4; round++)
    line = line.flatMap(([x, y], i) => {
      const [x2, y2] = line[(i + 1) % line.length]!;
      const long = Math.hypot(x2 - x, y2 - y);
      if (long < 5) return [[x, y] as const];
      const push = (roll() - 0.5) * Math.min(long * 0.36, 26);
      return [
        [x, y] as const,
        [
          (x + x2) / 2 + ((y2 - y) / long) * push,
          (y + y2) / 2 - ((x2 - x) / long) * push,
        ] as const,
      ];
    });
  return `M${line.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
}

/** Distance to the nearest coast; below zero on land. */
export function depthAt(x: number, y: number): number {
  let near = Infinity;
  let dry = false;
  for (const land of lands)
    for (let i = 0, j = land.length - 1; i < land.length; j = i++) {
      const [x1, y1] = land[i]!;
      const [x2, y2] = land[j]!;
      if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1)
        dry = !dry;
      const t = Math.min(
        1,
        Math.max(
          0,
          ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) /
            ((x2 - x1) ** 2 + (y2 - y1) ** 2),
        ),
      );
      near = Math.min(
        near,
        Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1)),
      );
    }
  return dry ? -near : near;
}

/** The compass rose. One boat has been going round it for years. */
export const rose: Point = { x: 590, y: 570 };
export const harbour: Point = { x: 330, y: 470 };
/** Ten places at the quay, in the order of the fleet. */
export const berths: readonly Point[] = [
  { x: 398, y: 446 },
  { x: 342, y: 452 },
  { x: 286, y: 450 },
  { x: 230, y: 454 },
  { x: 196, y: 506 },
  { x: 254, y: 510 },
  { x: 312, y: 512 },
  { x: 370, y: 508 },
  { x: 428, y: 502 },
  { x: 486, y: 470 },
];

/** Where the chart has a monster printed. It is meant to have one. */
export const lairs: readonly Point[] = [
  { x: 1004, y: 222 },
  { x: 184, y: 636 },
  { x: 694, y: 706 },
  { x: 664, y: 24 },
];

/** Made up, like the sea. North of it is more sea. */
export const latOf = (p: Point) => (57.9 - p.y / 1500).toFixed(4);
export const lonOf = (p: Point) => (-9.2 + p.x / 800).toFixed(4);

/**
 * Two ways to lay the chart on a screen. Tall is the wide one turned a quarter
 * to the right, so north is on the right; the empty west is left out.
 */
export interface Plan {
  readonly w: number;
  readonly h: number;
  /** Boats, fog and signs are bigger on a small screen. */
  readonly size: number;
  readonly spot: (p: Point) => Point;
  readonly back: (p: Point) => Point;
  /** The same turn for whole drawings. */
  readonly turn: string | undefined;
  readonly wind: Point & { readonly face: number };
}
const CUT = 124;
export const wide: Plan = {
  w: W,
  h: H,
  size: 1,
  spot: (p) => p,
  back: (p) => p,
  turn: undefined,
  wind: { x: 66, y: 500, face: 0 },
};
export const tall: Plan = {
  w: H,
  h: W - CUT,
  size: 1.5,
  spot: ({ x, y }) => ({ x: H - y, y: x - CUT }),
  back: ({ x, y }) => ({ x: y + CUT, y: H - x }),
  turn: `matrix(0 1 -1 0 ${H} ${-CUT})`,
  wind: { x: 650, y: 96, face: 90 },
};

// ---- Finding a way round the land ----

const CELL = 14;
const COLS = Math.floor(W / CELL);
const ROWS = Math.floor(H / CELL);
let open: boolean[] | null = null;
function water(): boolean[] {
  open ??= Array.from(
    { length: COLS * ROWS },
    (_, i) =>
      depthAt(((i % COLS) + 0.5) * CELL, (Math.floor(i / COLS) + 0.5) * CELL) >
      20,
  );
  return open;
}
const centre = (i: number): Point => ({
  x: ((i % COLS) + 0.5) * CELL,
  y: (Math.floor(i / COLS) + 0.5) * CELL,
});
function cellAt(p: Point) {
  const c = Math.min(COLS - 1, Math.max(0, Math.floor(p.x / CELL)));
  const r = Math.min(ROWS - 1, Math.max(0, Math.floor(p.y / CELL)));
  return r * COLS + c;
}
function clear(a: Point, b: Point) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6);
  for (let i = 1; i < steps; i++) {
    const p = {
      x: a.x + ((b.x - a.x) * i) / steps,
      y: a.y + ((b.y - a.y) * i) / steps,
    };
    if (!water()[cellAt(p)]) return false;
  }
  return true;
}

/** A way by sea from a to b, without a itself. */
export function route(a: Point, b: Point): Point[] {
  if (clear(a, b)) return [b];
  const sea = water();
  // From the goal outwards, so the way can be read off from the start.
  const goal = cellAt(b);
  const from = cellAt(a);
  const next = new Map<number, number>([[goal, goal]]);
  let edge = [goal];
  while (edge.length && !next.has(from)) {
    const wider: number[] = [];
    for (const i of edge)
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ] as const) {
        const c = (i % COLS) + dc;
        const r = Math.floor(i / COLS) + dr;
        const j = r * COLS + c;
        if (c < 0 || r < 0 || c >= COLS || r >= ROWS || next.has(j)) continue;
        if (!sea[j] && j !== from) continue;
        next.set(j, i);
        wider.push(j);
      }
    edge = wider;
  }
  if (!next.has(from)) return [b];
  const cells: Point[] = [];
  for (let i = from; i !== goal; i = next.get(i)!) cells.push(centre(i));
  cells.push(b);
  // Pull the string tight: skip every corner that isn't needed.
  const way: Point[] = [];
  let here = a;
  for (let i = 0; i < cells.length;) {
    let far = i;
    for (let j = cells.length - 1; j > i; j--)
      if (clear(here, cells[j]!)) {
        far = j;
        break;
      }
    here = cells[far]!;
    way.push(here);
    i = far + 1;
  }
  return way;
}
