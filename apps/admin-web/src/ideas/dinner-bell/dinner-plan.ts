/**
 * The floor plan. One unit is `--u` (see Dinner.css), so the whole house
 * scales and its parts stay joined. Two plans: a wide house and, on phones, a
 * tall one with the kitchen across the bottom.
 */
import type { DogSpot, Spot, Who } from "./dinner-state";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
/** Where feet stand: the middle of a person, on the floor. */
export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Plan {
  readonly w: number;
  readonly h: number;
  /** Units per unit of the drawings; people are 150 high in theirs. */
  readonly scale: number;
  readonly rooms: Readonly<Record<Who, Rect>>;
  readonly shaft: Rect;
  readonly kitchen: Rect;
  readonly router: Rect;
  readonly pan: Rect;
  readonly table: Rect;
  readonly doors: readonly Rect[];
  readonly home: Readonly<Record<Who, Point>>;
  readonly landing: Point;
  readonly hall: Point;
  /** In the order they fill: farthest first, so nobody squeezes past. */
  readonly seats: readonly Point[];
  readonly dog: Readonly<Record<DogSpot, Point>>;
}

const row = (xs: readonly number[], y: number): readonly Point[] =>
  xs.map((x) => ({ x, y }));

export const wide: Plan = {
  w: 1360,
  h: 720,
  scale: 1.05,
  rooms: {
    leo: { x: 660, y: 0, w: 400, h: 214 },
    mia: { x: 0, y: 240, w: 480, h: 214 },
    dad: { x: 660, y: 240, w: 400, h: 214 },
    gran: { x: 0, y: 480, w: 230, h: 214 },
    mum: { x: 250, y: 480, w: 230, h: 214 },
  },
  shaft: { x: 500, y: 0, w: 140, h: 694 },
  kitchen: { x: 660, y: 480, w: 700, h: 214 },
  router: { x: 520, y: 20, w: 100, h: 90 },
  pan: { x: 1160, y: 486, w: 190, h: 204 },
  table: { x: 676, y: 606, w: 470, h: 84 },
  doors: [
    { x: 638, y: 44, w: 24, h: 170 },
    { x: 478, y: 284, w: 24, h: 170 },
    { x: 638, y: 284, w: 24, h: 170 },
    { x: 228, y: 524, w: 24, h: 170 },
    { x: 478, y: 524, w: 24, h: 170 },
    { x: 638, y: 524, w: 24, h: 170 },
  ],
  home: {
    leo: { x: 860, y: 208 },
    mia: { x: 200, y: 448 },
    dad: { x: 860, y: 448 },
    gran: { x: 115, y: 688 },
    mum: { x: 365, y: 688 },
  },
  landing: { x: 570, y: 448 },
  hall: { x: 570, y: 688 },
  seats: row([1090, 1000, 910, 820, 730], 676),
  dog: {
    bath: { x: 725, y: 448 },
    landing: { x: 570, y: 448 },
    basket: { x: 570, y: 688 },
    table: { x: 1120, y: 690 },
  },
};

export const tall: Plan = {
  w: 360,
  h: 602,
  scale: 0.58,
  rooms: {
    leo: { x: 0, y: 0, w: 146, h: 112 },
    mia: { x: 0, y: 136, w: 146, h: 112 },
    dad: { x: 214, y: 136, w: 146, h: 112 },
    gran: { x: 0, y: 272, w: 146, h: 112 },
    mum: { x: 214, y: 272, w: 146, h: 112 },
  },
  // Down through the kitchen ceiling.
  shaft: { x: 152, y: 0, w: 56, h: 410 },
  kitchen: { x: 0, y: 408, w: 360, h: 170 },
  router: { x: 214, y: 0, w: 146, h: 112 },
  pan: { x: 244, y: 414, w: 112, h: 160 },
  table: { x: 6, y: 528, w: 236, h: 48 },
  doors: [
    { x: 144, y: 22, w: 10, h: 90 },
    { x: 144, y: 158, w: 10, h: 90 },
    { x: 206, y: 158, w: 10, h: 90 },
    { x: 144, y: 294, w: 10, h: 90 },
    { x: 206, y: 294, w: 10, h: 90 },
  ],
  home: {
    leo: { x: 73, y: 109 },
    mia: { x: 73, y: 245 },
    dad: { x: 287, y: 245 },
    gran: { x: 73, y: 381 },
    mum: { x: 287, y: 381 },
  },
  landing: { x: 180, y: 245 },
  hall: { x: 180, y: 381 },
  seats: row([216, 32, 78, 124, 170], 568),
  dog: {
    bath: { x: 234, y: 246 },
    landing: { x: 180, y: 246 },
    basket: { x: 180, y: 382 },
    table: { x: 212, y: 576 },
  },
};

export const place = (plan: Plan, who: Who, at: Spot, seat: number): Point =>
  at === "room" ? plan.home[who] : at === "seat" ? plan.seats[seat]! : plan[at];

const before: Record<Who, readonly Spot[]> = {
  leo: ["room", "landing", "hall", "seat"],
  mia: ["room", "landing", "hall", "seat"],
  dad: ["room", "landing", "hall", "seat"],
  gran: ["room", "hall", "seat"],
  mum: ["room", "hall", "seat"],
};

/**
 * How a walk is split: people go along the floor and down the stairs, never
 * diagonally through a ceiling. Stairs first on the way to the table.
 */
export function walk(plan: Plan, who: Who, at: Spot, seat: number, ms: number) {
  const spots = before[who];
  const from = place(
    plan,
    who,
    spots[Math.max(0, spots.indexOf(at) - 1)]!,
    seat,
  );
  const to = place(plan, who, at, seat);
  const along = Math.abs(to.x - from.x);
  const down = Math.abs(to.y - from.y);
  const x = Math.round((ms * along) / (along + down || 1));
  const y = ms - x;
  return at === "seat"
    ? { x, y, xWait: y, yWait: 0 }
    : { x, y, xWait: 0, yWait: x };
}
