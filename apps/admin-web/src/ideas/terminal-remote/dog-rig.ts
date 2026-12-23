/**
 * The dog's skeleton: a pose is a set of numbers, `draw` turns it into svg
 * attributes. No React and no time in here, so the page, the cover and the
 * poster all share the same dog.
 *
 * Units: his feet stand on (0,0), he looks to the right and is about 165 high.
 * Angles are degrees, clockwise.
 */
export interface Pose {
  /** Where the body hangs: hips and shoulders. The legs follow. */
  hipX: number;
  hipY: number;
  shoX: number;
  shoY: number;
  /** Middle of the head, from the shoulders. */
  headX: number;
  headY: number;
  tilt: number;
  /** The face slides over the head: -1 looks back, 1 looks ahead. */
  turn: number;
  /** -1 looks up, 1 looks down. */
  nod: number;
  /** 0 shut to 1 wide open. */
  jaw: number;
  tongue: number;
  /** -1 to 1. */
  smile: number;
  /** Open eyes: 1 is awake, 0.5 is unimpressed, 0 is shut. */
  lid: number;
  /** Shut eyes curve up when he is pleased. */
  joy: number;
  /** Height and slant of the brows; the left one can rise alone. */
  brow: number;
  browL: number;
  frown: number;
  lookX: number;
  lookY: number;
  /** 0 hangs, 90 is straight out, 150 points up. */
  earL: number;
  earR: number;
  tag: number;
  /** 0 is straight up, minus is backwards. */
  tail: number;
  curl: number;
  wag: number;
  /** Paws: near and far, behind and in front. */
  hnX: number;
  hnY: number;
  hfX: number;
  hfY: number;
  fnX: number;
  fnY: number;
  ffX: number;
  ffY: number;
  /** The whole dog: turn around his middle, jump, squash. */
  spin: number;
  hop: number;
  squash: number;
  /** The light on his side: 0 green, 1 amber. */
  led: number;
}

export const stand: Pose = {
  hipX: -44,
  hipY: -64,
  shoX: 32,
  shoY: -68,
  headX: 26,
  headY: -56,
  tilt: 0,
  turn: 0.35,
  nod: 0,
  jaw: 0,
  tongue: 0,
  smile: 0.6,
  lid: 1,
  joy: 1,
  brow: 0,
  browL: 0,
  frown: 0,
  lookX: 0.2,
  lookY: 0,
  earL: 22,
  earR: 22,
  tag: 0,
  tail: -38,
  curl: 26,
  wag: 5,
  hnX: -52,
  hnY: 0,
  hfX: -34,
  hfY: 0,
  fnX: 28,
  fnY: 0,
  ffX: 46,
  ffY: 0,
  spin: 0,
  hop: 0,
  squash: 0,
  led: 0,
};

export const sit: Partial<Pose> = {
  hipX: -30,
  hipY: -31,
  shoX: 14,
  shoY: -72,
  headX: 20,
  headY: -54,
  hnX: -4,
  hfX: 6,
  fnX: 24,
  ffX: 38,
  tail: -82,
  curl: 40,
};

export const lie: Partial<Pose> = {
  hipX: -44,
  hipY: -28,
  shoX: 28,
  shoY: -30,
  headX: 30,
  headY: -30,
  hnX: -18,
  hfX: -8,
  fnX: 64,
  ffX: 72,
  tail: -96,
  curl: 30,
  wag: 2,
};

const rad = Math.PI / 180;
const f = (n: number) => Math.round(n * 10) / 10;

/** Where the knee goes, for two bones of `bone` between hip and paw. */
function knee(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bone: number,
  side: 1 | -1,
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const far = Math.hypot(dx, dy) || 1;
  const out = Math.sqrt(Math.max(0, bone * bone - (far * far) / 4)) * side;
  return [
    (x1 + x2) / 2 + (dy / far) * out,
    // A knee rests on the sand at the lowest.
    Math.min((y1 + y2) / 2 - (dx / far) * out, Math.max(y1, y2) - 2),
  ] as const;
}

const leg = (
  x: number,
  y: number,
  px: number,
  py: number,
  side: 1 | -1,
): Attrs => {
  const [kx, ky] = knee(x, y, px, py - 7, 29, side);
  return {
    d: `M${f(x)} ${f(y)}L${f(kx)} ${f(ky)}L${f(px)} ${f(py - 7)}h7`,
  };
};

type Attrs = Record<string, string | number>;
export type Part =
  | "all"
  | "tail"
  | "plug"
  | "hindFar"
  | "hindNear"
  | "foreFar"
  | "foreNear"
  | "torso"
  | "led"
  | "neck"
  | "collar"
  | "tag"
  | "head"
  | "earL"
  | "earR"
  | "face"
  | "eyeL"
  | "eyeR"
  | "pupilL"
  | "pupilR"
  | "lidL"
  | "lidR"
  | "shutL"
  | "shutR"
  | "browL"
  | "browR"
  | "muzzle"
  | "throat"
  | "chin"
  | "tongueIn"
  | "tongueOut"
  | "mouth";

/** An eye with the top cut off by the lid, and the line of that lid. */
function eye(lid: number) {
  const rx = 10.5;
  const ry = 12.5;
  const open = Math.max(0, Math.min(1, lid));
  const cut = ry - 2 * ry * Math.min(open, 0.995);
  const x = rx * Math.sqrt(Math.max(0, 1 - (cut / ry) ** 2));
  return {
    white: {
      d: `M${f(-x)} ${f(cut)}A${rx} ${ry} 0 ${open > 0.5 ? 1 : 0} 0 ${f(x)} ${f(cut)}Z`,
      opacity: open > 0.14 ? 1 : 0,
    },
    lid: {
      d: `M${f(-x - 1.5)} ${f(cut)}H${f(x + 1.5)}`,
      opacity: open > 0.14 && open < 0.93 ? 1 : 0,
    },
    cut,
    shut: open <= 0.14,
  };
}

/** `beat` is the phase of the wagging tail, in radians. */
export function draw(p: Pose, beat = 0): Record<Part, Attrs> {
  const angle = Math.atan2(p.shoY - p.hipY, p.shoX - p.hipX);
  const long = Math.hypot(p.shoX - p.hipX, p.shoY - p.hipY) / 76;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // A point on the body, from the hips along the back.
  const on = (x: number, y: number) =>
    [p.hipX + x * cos - y * sin, p.hipY + x * sin + y * cos] as const;

  const [tx, ty] = on(-20, -12);
  const swing = Math.sin(beat) * p.wag;
  const a1 = (p.tail + swing - 90) * rad;
  const a2 = (p.tail + p.curl + Math.sin(beat - 0.9) * p.wag * 1.9 - 90) * rad;
  const cx = tx + Math.cos(a1) * 34;
  const cy = ty + Math.sin(a1) * 34;
  const ex = cx + Math.cos(a2) * 26;
  const ey = cy + Math.sin(a2) * 26;

  const headX = p.shoX + p.headX;
  const headY = p.shoY + p.headY;
  const e = eye(p.lid);
  const pupil = (x: number) => ({
    transform: `translate(${f(x + p.lookX * 4.5)} ${f(Math.max(-6 + p.lookY * 5, -6 + e.cut + 3.5))})`,
    opacity: e.shut ? 0 : 1,
  });
  const at = (x: number): Attrs => ({
    transform: `translate(${x} -6)`,
  });
  const shut = (x: number): Attrs => ({
    d: `M${x - 9} -5q9 ${f(p.joy * -11)} 18 0`,
    opacity: e.shut ? 1 : 0,
  });
  const brow = (x: number, up: number, side: 1 | -1): Attrs => ({
    transform: `translate(${x} ${f(-25 - up * 7)}) rotate(${f(side * p.frown * 20)})`,
  });
  const drop = p.jaw * 31;
  const chin = `M-19 3L-17 ${f(8 + drop)}Q0 ${f(21 + drop * 1.15)} 17 ${f(8 + drop)}L19 3`;

  return {
    all: {
      transform: `translate(0 ${f(-p.hop)}) rotate(${f(p.spin)} 0 -52) translate(0 0) scale(${f((1 + p.squash) * 100) / 100} ${f((1 - p.squash) * 100) / 100})`,
    },
    tail: {
      d: `M${f(tx)} ${f(ty)}Q${f(cx)} ${f(cy)} ${f(ex)} ${f(ey)}`,
    },
    plug: {
      transform: `translate(${f(ex)} ${f(ey)}) rotate(${f(a2 / rad + 90)})`,
    },
    hindFar: leg(...on(6, 4), p.hfX, p.hfY, -1),
    hindNear: leg(...on(-4, 6), p.hnX, p.hnY, -1),
    foreFar: leg(...on(76 * long + 4, 4), p.ffX, p.ffY, 1),
    foreNear: leg(...on(76 * long - 6, 6), p.fnX, p.fnY, 1),
    torso: {
      transform: `translate(${f((p.hipX + p.shoX) / 2)} ${f((p.hipY + p.shoY) / 2)}) rotate(${f(angle / rad)}) scale(${f(long * 100) / 100} 1)`,
    },
    led: { fill: p.led > 0.5 ? "#e8a33d" : "#5fae74" },
    neck: { d: `M${f(p.shoX - 2)} ${f(p.shoY)}L${f(headX - 6)} ${f(headY)}` },
    collar: {
      transform: `translate(${f(headX - 7 - p.tilt * 0.1)} ${f(headY + 35)}) rotate(${f(p.tilt * 0.45 - 6)})`,
    },
    tag: { transform: `rotate(${f(p.tag)})` },
    head: {
      transform: `translate(${f(headX)} ${f(headY)}) rotate(${f(p.tilt)})`,
    },
    earL: {
      transform: `translate(${f(-37 - p.turn * 3)} -24) rotate(${f(p.earL)})`,
    },
    earR: {
      transform: `translate(${f(37 - p.turn * 3)} -24) rotate(${f(-p.earR)})`,
    },
    face: { transform: `translate(${f(p.turn * 7)} ${f(p.nod * 7)})` },
    eyeL: { ...at(-15), ...e.white },
    eyeR: { ...at(15), ...e.white },
    pupilL: pupil(-15),
    pupilR: pupil(15),
    lidL: { ...at(-15), ...e.lid },
    lidR: { ...at(15), ...e.lid },
    shutL: shut(-15),
    shutR: shut(15),
    browL: brow(-15, p.brow + p.browL, 1),
    browR: brow(15, p.brow, -1),
    muzzle: {
      transform: `translate(${f(p.turn * 12)} ${f(p.nod * 9 + 16 - p.jaw * 7)})`,
    },
    throat: { d: `${chin}Z` },
    chin: { d: chin },
    tongueIn: {
      transform: `translate(0 ${f(8 + drop * 0.95)})`,
      opacity: p.jaw > 0.12 ? 1 : 0,
    },
    tongueOut: {
      transform: `translate(4 ${f(6 + p.jaw * 6)}) scale(1 ${f(Math.max(0, p.tongue) * 100) / 100})`,
      opacity: p.tongue > 0.05 ? 1 : 0,
    },
    mouth: {
      d: `M-12 4.5Q-6 ${f(5 + p.smile * 7)} 0 4.5Q6 ${f(5 + p.smile * 7)} 12 4.5`,
    },
  };
}
