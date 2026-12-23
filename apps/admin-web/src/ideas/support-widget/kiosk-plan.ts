import type { Side } from "./kiosk-state";

/**
 * The kiosk as a box on a turntable, in units of `--u`. Horizontal places are
 * measured from its middle, vertical ones from the top of the picture.
 *
 * `pose` is the whole trick of the turn. The camera backs off just as far as
 * the box needs (`push`), so whichever wall you end up facing sits exactly in
 * the plane of the screen: size 1, no perspective, sharp text. People and the
 * tub are flat drawings that never turn; they only travel round.
 */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
interface Spot {
  readonly x: number;
  readonly z: number;
  readonly fling: number;
}
export interface Plan {
  readonly w: number;
  readonly h: number;
  /** The kiosk: middle, top of the sign, floor, width and depth. */
  readonly cx: number;
  readonly top: number;
  readonly floor: number;
  readonly wide: number;
  readonly deep: number;
  /** Distance of the eye. */
  readonly eye: number;
  /** Middle and width of a bay, one per line. */
  readonly bays: readonly [number, number, number];
  readonly bay: number;
  /** From the top of the kiosk. */
  readonly awning: { readonly y: number; readonly h: number };
  readonly screen: { readonly y: number; readonly h: number };
  readonly glass: number;
  readonly person: number;
  readonly bath: number;
  /** How far in front of the wall customers stand, and the tub behind it. */
  readonly out: number;
  readonly back: number;
  /**
   * How far each customer drifts outwards while the kiosk stands sideways, or
   * they would all hide behind the first one.
   */
  readonly fling: readonly [number, number, number];
  readonly queue: readonly [Spot, Spot];
  readonly key: Box;
}

export const wide: Plan = {
  w: 1440,
  h: 764,
  cx: 720,
  top: 54,
  floor: 656,
  wide: 1040,
  deep: 300,
  eye: 2600,
  bays: [-318, 0, 318],
  bay: 272,
  awning: { y: 108, h: 60 },
  screen: { y: 186, h: 204 },
  glass: 404,
  person: 0.86,
  bath: 0.92,
  out: 250,
  back: -400,
  fling: [340, 40, 180],
  queue: [
    { x: 612, z: 170, fling: 130 },
    { x: 676, z: 40, fling: 460 },
  ],
  key: { x: 487, y: 214, w: 56, h: 128 },
};
export const tall: Plan = {
  w: 390,
  h: 548,
  cx: 184,
  top: 52,
  floor: 486,
  wide: 300,
  deep: 150,
  eye: 1100,
  bays: [-96, 0, 96],
  bay: 88,
  awning: { y: 92, h: 24 },
  screen: { y: 122, h: 184 },
  glass: 314,
  person: 0.49,
  bath: 0.56,
  out: 120,
  back: -170,
  fling: [65, 10, 50],
  queue: [
    { x: 172, z: 96, fling: 34 },
    { x: 196, z: 20, fling: 145 },
  ],
  key: { x: 48, y: 322, w: 44, h: 60 },
};

const rad = Math.PI / 180;
/** Each wall: where it looks when the kiosk stands at 0 degrees. */
const walls: Readonly<Record<Side, number>> = {
  front: 0,
  right: 90,
  back: 180,
  left: -90,
};
export const sides = Object.keys(walls) as Side[];

export interface Pose {
  readonly faces: Readonly<
    Record<Side, { readonly seen: boolean; readonly transform: string }>
  >;
  readonly place: (
    x: number,
    z: number,
    y: number,
    fling: number,
  ) => { x: number; y: number; scale: number; layer: number };
}

export function pose(p: Plan, angle: number): Pose {
  const cos = Math.cos(angle * rad);
  const sin = Math.sin(angle * rad);
  const push = (Math.abs(cos) * p.deep + Math.abs(sin) * p.wide) / 2;
  const reach = (side: Side) =>
    (side === "front" || side === "back" ? p.deep : p.wide) / 2;
  const looks = (side: Side) => Math.cos((angle + walls[side]) * rad);
  const seen = (side: Side) => (p.eye + push) * looks(side) > reach(side) + 1;
  const middle = (p.top + p.floor) / 2;
  return {
    faces: Object.fromEntries(
      sides.map((side) => {
        const turn = ((((angle + walls[side]) % 360) + 540) % 360) - 180;
        return [
          side,
          {
            seen: seen(side),
            transform:
              Math.abs(turn) < 0.01
                ? "none"
                : `perspective(calc(var(--u) * ${p.eye})) translateZ(calc(var(--u) * ${-push.toFixed(2)})) rotateY(${turn.toFixed(3)}deg) translateZ(calc(var(--u) * ${reach(side)}))`,
          },
        ];
      }),
    ) as Pose["faces"],
    place(x, zAtRest, y, fling) {
      const z = zAtRest + Math.abs(sin) * fling;
      const depth = -x * sin + z * cos - push;
      const scale = p.eye / (p.eye - depth);
      // Before the kiosk only if it stands outside a wall that we can see.
      const before =
        (seen("front") && z > p.deep / 2) ||
        (seen("back") && z < -p.deep / 2) ||
        (seen("right") && x > p.wide / 2) ||
        (seen("left") && x < -p.wide / 2);
      return {
        x: (x * cos + z * sin) * scale,
        y: middle + (y - middle) * scale,
        scale,
        // Walls are on 5000.
        layer: Math.round((before ? 8000 : 3000) + depth),
      };
    },
  };
}
