import type { Place } from "./show-state";

export interface Spot {
  readonly x: number;
  readonly y: number;
}

/**
 * Two rings, both in units of `--u`: one for wide screens, one for phones.
 * y is also the depth: what stands lower is in front and a little bigger.
 */
export interface Plan {
  readonly w: number;
  readonly h: number;
  /** Size of a grown dog. */
  readonly scale: number;
  readonly dog: Readonly<Record<Place, Spot>>;
  /** What the dog can look at. */
  readonly stranger: Spot;
  readonly jury: Spot;
  readonly kennel: Spot;
  readonly wood: Spot;
  readonly barrel: Spot;
  /** Copies of the barrel, newest first. */
  readonly copies: readonly Spot[];
  /** First in line, and the way to the next one. */
  readonly queue: Spot & { readonly dx: number; readonly dy: number };
  /** Finished jobs leave here. */
  readonly exit: Spot;
  /** `gap` is in the gate's own units, before its scale. */
  readonly gate: Spot & { readonly gap: number };
  /** Where the pieces of log end up: outside, with you. */
  readonly pile: Spot;
  readonly ring: Spot & { readonly rx: number; readonly ry: number };
  /** The wall ends and the floor begins. */
  readonly horizon: number;
}

export const wide: Plan = {
  w: 1040,
  h: 610,
  scale: 1,
  dog: {
    mat: { x: 436, y: 500 },
    wood: { x: 362, y: 392 },
    gate: { x: 675, y: 536 },
    out: { x: 812, y: 598 },
    queue: { x: 594, y: 366 },
    drive: { x: 560, y: 426 },
    barrel: { x: 802, y: 426 },
    hide: { x: 872, y: 396 },
  },
  stranger: { x: 92, y: 420 },
  jury: { x: 806, y: 262 },
  kennel: { x: 268, y: 392 },
  wood: { x: 408, y: 326 },
  barrel: { x: 884, y: 422 },
  copies: [
    { x: 946, y: 452 },
    { x: 932, y: 404 },
    { x: 990, y: 420 },
  ],
  queue: { x: 622, y: 350, dx: 56, dy: -2 },
  exit: { x: 556, y: 346 },
  pile: { x: 926, y: 602 },
  gate: { x: 733, y: 577, gap: 164 },
  ring: { x: 590, y: 446, rx: 432, ry: 138 },
  horizon: 268,
};

export const tall: Plan = {
  w: 390,
  h: 436,
  scale: 0.74,
  dog: {
    mat: { x: 120, y: 336 },
    wood: { x: 104, y: 244 },
    gate: { x: 218, y: 378 },
    out: { x: 298, y: 424 },
    queue: { x: 212, y: 202 },
    drive: { x: 150, y: 272 },
    barrel: { x: 276, y: 272 },
    hide: { x: 316, y: 236 },
  },
  stranger: { x: 34, y: 428 },
  jury: { x: 290, y: 104 },
  kennel: { x: 58, y: 208 },
  wood: { x: 136, y: 172 },
  barrel: { x: 338, y: 266 },
  copies: [
    { x: 374, y: 284 },
    { x: 370, y: 240 },
    { x: 384, y: 262 },
  ],
  exit: { x: 206, y: 184 },
  pile: { x: 350, y: 429 },
  queue: { x: 244, y: 188, dx: 37, dy: 0 },
  gate: { x: 262, y: 404, gap: 164 },
  ring: { x: 200, y: 288, rx: 194, ry: 124 },
  horizon: 108,
};

/** Further away is higher up and a little smaller. */
export const depth = (plan: Plan, y: number) =>
  plan.scale * (0.93 + (0.14 * (y - plan.ring.y)) / plan.ring.ry);
