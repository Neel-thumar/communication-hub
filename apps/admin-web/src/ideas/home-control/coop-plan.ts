import type { HenId, Hen, Place } from "./coop-state";

export interface Point {
  readonly x: number;
  readonly y: number;
}
const at = (x: number, y: number): Point => ({ x, y });

/** Where things are, in units of --u. The yard is as wide as the page. */
export interface Plan {
  readonly w: number;
  readonly h: number;
  readonly horizon: number;
  /** The left end of the coop on the ground, and the size of everything. */
  readonly coop: Point;
  readonly scale: number;
  /** The sun moves on a quarter of an ellipse around this point. */
  readonly sky: Point & { readonly rx: number; readonly ry: number };
  /** Before `scale`. */
  readonly sunSize: number;
  readonly house: Point;
  readonly hub: Point;
  readonly pi: Point;
  readonly bucket: Point;
  /** Where your phone is, for the letters. */
  readonly phone: Point;
  readonly yard: Readonly<Record<HenId, Point>>;
  readonly wait: Readonly<Record<HenId, Point>>;
  readonly fox: { readonly from: Point; readonly near: Point };
}

export const wide: Plan = {
  w: 1440,
  h: 800,
  horizon: 590,
  coop: at(838, 742),
  scale: 1,
  sky: { x: 1190, y: 566, rx: 590, ry: 454 },
  sunSize: 92,
  house: at(486, 588),
  hub: at(462, 764),
  pi: at(1374, 752),
  bucket: at(664, 762),
  phone: at(380, 560),
  yard: {
    margaret: at(752, 676),
    ines: at(548, 652),
    agnes: at(646, 660),
    dot: at(966, 788),
    pam: at(560, 746),
    brenda: at(778, 772),
  },
  wait: {
    margaret: at(800, 742),
    ines: at(700, 700),
    agnes: at(644, 712),
    dot: at(890, 790),
    pam: at(734, 780),
    brenda: at(800, 792),
  },
  fox: { from: at(300, 690), near: at(716, 752) },
};

export const tall: Plan = {
  w: 390,
  h: 440,
  horizon: 258,
  coop: at(76, 372),
  scale: 0.56,
  sky: { x: 332, y: 246, rx: 292, ry: 186 },
  sunSize: 92,
  house: at(64, 260),
  hub: at(32, 412),
  pi: at(356, 400),
  bucket: at(226, 408),
  phone: at(195, 460),
  yard: {
    margaret: at(44, 316),
    ines: at(28, 342),
    agnes: at(56, 352),
    dot: at(188, 392),
    pam: at(156, 420),
    brenda: at(98, 422),
  },
  wait: {
    margaret: at(52, 384),
    ines: at(28, 362),
    agnes: at(58, 354),
    dot: at(206, 404),
    pam: at(158, 422),
    brenda: at(104, 424),
  },
  fox: { from: at(-70, 330), near: at(48, 372) },
};

/** Points on the coop, from its left end on the ground, at full size. */
export const door = at(84, -54);
const foot = at(-14, 16);
const roof = at(118, -424);
export const perch: Readonly<Record<HenId, Point>> = {
  margaret: at(232, -222),
  ines: at(328, -222),
  agnes: at(424, -222),
  pam: at(220, -84),
  dot: at(286, -84),
  brenda: at(364, -84),
};
export const foxPerch = at(446, -84);

export const onCoop = ({ coop, scale }: Plan, p: Point): Point =>
  at(coop.x + p.x * scale, coop.y + p.y * scale);

export function spot(plan: Plan, who: HenId, place: Place): Point {
  switch (place) {
    case "yard":
      return plan.yard[who];
    case "wait":
      return plan.wait[who];
    case "roof":
      return onCoop(plan, roof);
    case "pi":
      return at(plan.pi.x, plan.pi.y - 146 * plan.scale);
    default:
      return onCoop(plan, door);
  }
}

const up = (place: Place) => place === "in" || place === "door";

/** The way from one place to another: always over the ramp, never through it. */
export function route(
  plan: Plan,
  who: HenId,
  from: Place,
  to: Place,
): readonly Point[] {
  const way = [spot(plan, who, from)];
  const ramp = onCoop(plan, foot);
  if (who === "dot" && from === "yard" && to === "in")
    // Dot always starts the wrong way.
    way.push(at(way[0]!.x + 110 * plan.scale, way[0]!.y - 4));
  if (up(from) !== up(to)) way.push(ramp);
  way.push(spot(plan, who, to));
  return way;
}

/** Every step of the light has its place on the arc. */
export function sunAt({ sky }: Plan, t: number): Point {
  const angle = t * Math.PI * 0.52;
  return at(sky.x - sky.rx * Math.sin(angle), sky.y - sky.ry * Math.cos(angle));
}
/** The other way round: from a pointer to a place on the arc, 0 to 1. */
export function onArc({ sky }: Plan, p: Point): number {
  const angle = Math.atan2((sky.x - p.x) / sky.rx, (sky.y - p.y) / sky.ry);
  // Far below or behind the arc counts as its nearer end.
  const t = angle / (Math.PI * 0.52);
  return t < -0.8 ? 1 : Math.min(1, Math.max(0, t));
}

export const outside = (hen: Hen) => hen.walks || hen.at !== "in";
