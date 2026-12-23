import { level, type Act, type Level, type Ward } from "./ward-state";

/**
 * Montague's acting: a pose is a handful of numbers, css moves him from one
 * to the next. Units and places are those of the bed scene (Montague.tsx).
 */
export type Mouth =
  | "smirk"
  | "cough"
  | "wail"
  | "talk"
  | "thin"
  | "grin"
  | "chew"
  | "sing"
  | "sulk"
  | "shut";

export interface Pose {
  /** The whole body leans, degrees. */
  lean: number;
  /** Where the hands are. */
  left: readonly [number, number];
  right: readonly [number, number];
  /** What the right hand does. */
  hand?: "thumb" | "point" | "paper";
  /** Lids: -14 is wide open, 12 is unimpressed; null is shut. */
  lid: number | null;
  /** Height and slant of each brow. Slant above 0 is worried. */
  browL: readonly [number, number];
  browR: readonly [number, number];
  look: readonly [number, number];
  /** The face slides sideways over the box when he looks away. */
  turn?: number;
  mouth: Mouth;
  blush?: boolean;
  /** Shows us his fans. */
  back?: boolean;
}

const folded = { left: [226, 304], right: [182, 318] } as const;

export const moods: Record<Level, Pose> = {
  proud: {
    ...folded,
    lean: -2,
    lid: 2,
    browL: [-2, -4],
    browR: [-14, -8],
    look: [6, 2],
    mouth: "smirk",
  },
  hint: {
    lean: 3,
    left: [168, 312],
    right: [236, 272],
    lid: -4,
    browL: [-10, 10],
    browR: [-2, -8],
    look: [9, 4],
    mouth: "cough",
  },
  dying: {
    lean: 9,
    left: [44, 372],
    right: [232, 132],
    lid: null,
    browL: [-10, 20],
    browR: [-10, 20],
    look: [0, 0],
    mouth: "wail",
    blush: true,
  },
  will: {
    lean: -5,
    left: [172, 306],
    right: [356, 178],
    hand: "point",
    lid: 7,
    browL: [-12, 14],
    browR: [-16, 10],
    look: [3, -8],
    mouth: "talk",
  },
  nothing: {
    lean: 0,
    left: [160, 300],
    right: [250, 300],
    lid: -10,
    browL: [-12, 6],
    browR: [-12, 6],
    look: [-10, 0],
    mouth: "thin",
  },
  brave: {
    lean: -4,
    left: [92, 322],
    right: [366, 214],
    hand: "thumb",
    lid: -14,
    browL: [-20, 9],
    browR: [-20, 9],
    look: [0, 0],
    mouth: "grin",
  },
};

const acts: Record<Act, Pose> = {
  eat: {
    lean: -4,
    left: [150, 276],
    right: [256, 274],
    hand: "paper",
    lid: null,
    browL: [-12, -8],
    browR: [-12, -8],
    look: [0, 0],
    mouth: "chew",
    blush: true,
  },
  full: {
    lean: -7,
    left: [172, 312],
    right: [350, 216],
    lid: 4,
    browL: [-14, 12],
    browR: [-14, 12],
    look: [9, 2],
    mouth: "thin",
  },
  run: {
    lean: 8,
    left: [92, 246],
    right: [330, 252],
    lid: -14,
    browL: [-15, 14],
    browR: [-15, 14],
    look: [8, 0],
    mouth: "wail",
    blush: true,
  },
  tell: {
    lean: -7,
    left: [170, 308],
    right: [364, 186],
    lid: 8,
    browL: [-12, 8],
    browR: [-18, 6],
    look: [7, -9],
    mouth: "talk",
  },
  forgot: {
    lean: 0,
    left: [40, 236],
    right: [370, 236],
    lid: -10,
    browL: [-16, 14],
    browR: [-4, 14],
    look: [-9, 3],
    mouth: "cough",
  },
  turn: { ...moods.proud, back: true },
  tempted: {
    lean: -8,
    left: [168, 304],
    right: [370, 206],
    lid: -2,
    browL: [-18, 10],
    browR: [-18, 10],
    look: [2, -9],
    mouth: "sing",
  },
  away: {
    ...folded,
    lean: -9,
    lid: 9,
    browL: [-6, -8],
    browR: [-6, -12],
    look: [-12, -3],
    turn: -24,
    mouth: "sulk",
  },
  back: { ...moods.proud, back: true, lean: 3 },
  read: {
    lean: 5,
    left: [168, 304],
    right: [382, 262],
    hand: "point",
    lid: -9,
    browL: [-5, -14],
    browR: [-5, -14],
    look: [12, 0],
    turn: 12,
    mouth: "talk",
  },
  found: {
    lean: -5,
    left: [150, 296],
    right: [238, 262],
    lid: -8,
    browL: [-16, 12],
    browR: [-16, 12],
    look: [11, -7],
    mouth: "cough",
    blush: true,
  },
  dropped: {
    lean: 4,
    left: [48, 226],
    right: [376, 226],
    lid: -14,
    browL: [-8, -16],
    browR: [-8, -16],
    look: [12, 4],
    turn: 12,
    mouth: "wail",
  },
  woken: {
    lean: 2,
    left: [172, 304],
    right: [352, 200],
    hand: "point",
    lid: -6,
    browL: [0, -22],
    browR: [0, -22],
    look: [0, 3],
    mouth: "talk",
  },
};

const off: Pose = {
  lean: 0,
  left: [160, 332],
  right: [250, 332],
  lid: null,
  browL: [2, 0],
  browR: [2, 0],
  look: [0, 0],
  mouth: "shut",
};

export const running = (w: Ward) => w.laps > 0 && !w.off;

export function poseOf(w: Ward): Pose {
  if (w.off) return off;
  if (running(w)) return acts.run;
  if (w.act) return acts[w.act.name];
  return w.telling ? acts.tell : moods[level(w)];
}

const UPPER = 66;
const FORE = 78;

/**
 * Two bones from the shoulder to the hand. Angles clockwise in degrees, 0
 * hangs down; the second one is measured from the first. `side` is -1 for the
 * elbow on the left.
 */
export function bend(
  shoulder: readonly [number, number],
  hand: readonly [number, number],
  side: 1 | -1,
) {
  const dx = hand[0] - shoulder[0];
  const dy = hand[1] - shoulder[1];
  const far = Math.min(UPPER + FORE - 1, Math.max(16, Math.hypot(dx, dy)));
  const deg = (rad: number) => (rad * 180) / Math.PI;
  const aim = deg(Math.atan2(-dx, dy));
  const inner = deg(
    Math.acos((UPPER ** 2 + far ** 2 - FORE ** 2) / (2 * UPPER * far)),
  );
  const elbow = deg(
    Math.acos((UPPER ** 2 + FORE ** 2 - far ** 2) / (2 * UPPER * FORE)),
  );
  return [aim - side * inner, side * (180 - elbow)] as const;
}
