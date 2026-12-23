import { lie, sit, stand, type Pose } from "./dog-rig";
import type { Act } from "./show-state";

/** What he looks at; `you` is straight out of the picture. */
export type Gaze = "you" | "stranger" | "jury" | "queue" | "barrel" | "free";

export interface Routine {
  /** How he starts, on top of `stand`. */
  pose?: Partial<Pose>;
  gaze?: Gaze;
  /** From this many ms on, these joints go somewhere else. Springs do the rest. */
  cues?: readonly (readonly [at: number, to: Partial<Pose>, gaze?: Gaze])[];
  /** Shaking: joint, from, to, how far, how often a second. */
  shakes?: readonly (readonly [
    keyof Pose,
    from: number,
    to: number,
    size: number,
    hertz: number,
  ])[];
  /** Which way to face; otherwise as he came. */
  face?: 1 | -1;
  /** The moment that tells the story in one picture. */
  still: number;
}

const shutHappy = { lid: 0, joy: 1 };
const wideEyes = { lid: 1, brow: 1, earL: 62, earR: 62 };

export const routines: Record<Act, Routine> = {
  // Between two jobs: he sits and watches you. Dog.tsx adds the small things.
  wait: { pose: { ...sit, wag: 7 }, gaze: "free", still: 0 },
  listen: {
    pose: { ...wideEyes, headY: -62, tail: -14, wag: 12, led: 1 },
    gaze: "you",
    still: 300,
  },
  trot: { pose: { led: 1, headY: -58, wag: 9, earL: 38, earR: 38 }, still: 0 },
  bark: {
    pose: { earL: 40, earR: 40, wag: 16, tail: -16, led: 1 },
    gaze: "you",
    cues: [0, 420, 840].flatMap((t) => [
      [
        t + 60,
        { jaw: 0.85, tilt: -15, nod: -0.7, hop: 9, brow: 0.9, headY: -62 },
      ] as const,
      [
        t + 210,
        { jaw: 0, tilt: 3, nod: 0.2, hop: 0, brow: 0.2, headY: -52 },
      ] as const,
    ]),
    still: 120,
  },
  grab: {
    pose: { shoY: -50, headY: -18, headX: 40, nod: 0.8, jaw: 0.6, tail: -20 },
    cues: [
      [140, { jaw: 0.12 }],
      [220, { shoY: -72, headY: -58, headX: 28, nod: -0.2, tail: -6, wag: 14 }],
    ],
    still: 400,
  },
  drop: {
    pose: { shoY: -52, headY: -22, headX: 40, nod: 0.9, jaw: 0.6, wag: 18 },
    cues: [[150, { jaw: 0, shoY: -68, headY: -56, headX: 26, nod: 0 }]],
    still: 100,
  },
  // Into the gate posts, or into a barrel. A short silence, then the ears.
  bonk: {
    pose: {
      squash: -0.16,
      headX: 8,
      headY: -46,
      lid: 0,
      joy: -0.7,
      earL: 110,
      earR: 110,
      tail: -70,
      hop: 8,
    },
    cues: [
      [130, { squash: 0.05, hop: 0, headX: 24, headY: -56 }],
      [330, { earL: 30, earR: 30 }],
      [820, { lid: 1, brow: 0.5, smile: -0.3 }],
    ],
    shakes: [["tilt", 360, 800, 17, 6.5]],
    still: 60,
  },
  // One end of the log. The other end of the log. You.
  puzzled: {
    pose: { smile: -0.3, brow: 0.3, wag: 0, tail: -60 },
    cues: [
      [40, { turn: -0.9, lookX: -1, tilt: -5 }],
      [560, { turn: 1, lookX: 1, tilt: 6 }],
      [1060, { turn: 0.1, lookX: 0, tilt: 15, browL: 0.9, earL: 80 }, "you"],
    ],
    still: 1400,
  },
  crunch: {
    pose: { shoY: -56, headY: -30, headX: 34, jaw: 0.5, frown: 0.8, lid: 0.6 },
    cues: [
      [170, { jaw: 0, squash: 0.06, headY: -22 }],
      [300, { jaw: 0.4 }],
      [390, { jaw: 0, squash: 0 }],
      [560, { shoY: -68, headY: -56, headX: 26, frown: 0, lid: 1, smile: 1 }],
    ],
    still: 180,
  },
  // Chest out, chin up, and he marches on the spot.
  pride: {
    pose: {
      hipY: -65,
      shoX: 33,
      shoY: -80,
      headX: 18,
      headY: -62,
      tilt: -13,
      nod: -0.7,
      ...shutHappy,
      smile: 1,
      brow: 1,
      tail: 8,
      curl: 12,
      wag: 13,
      earL: 34,
      earR: 34,
    },
    gaze: "you",
    cues: [
      [240, { fnY: -26, fnX: 40 }],
      [520, { fnY: 0, fnX: 28, ffY: -26, ffX: 56 }],
      [800, { ffY: 0, ffX: 46, fnY: -26, fnX: 40 }],
      [1080, { fnY: 0, fnX: 28 }],
      // Is anybody looking?
      [1420, { lid: 0.75, turn: 0.9, lookX: 0.9 }],
      [1800, { lid: 0, turn: 0.2 }],
    ],
    still: 900,
  },
  // He has sat down on a hedgehog.
  ouch: {
    pose: { ...sit, tail: -60 },
    cues: [
      [
        230,
        {
          ...wideEyes,
          hop: 26,
          hipY: -44,
          earL: 125,
          earR: 125,
          jaw: 0.35,
          smile: -0.8,
          turn: 0,
          tail: 0,
        },
        "you",
      ],
      [520, { ...sit, hipY: -44, hop: 0, lid: 1, jaw: 0, earL: 50, earR: 50 }],
      [900, { turn: -1, nod: 0.8, lookX: -1, lookY: 1 }],
    ],
    still: 300,
  },
  // And decides to go through with it.
  dignity: {
    pose: {
      ...sit,
      hipY: -42,
      headY: -62,
      nod: -0.6,
      tilt: -7,
      lid: 0.42,
      brow: 0.7,
      smile: -0.35,
      wag: 0,
    },
    gaze: "you",
    cues: [
      [1000, { lookX: -1, lid: 0.7 }],
      [1250, { lookX: 0, lid: 0.42 }],
    ],
    still: 600,
  },
  reverse: {
    pose: {
      turn: -1,
      lookX: -1,
      smile: 0.9,
      tilt: -6,
      tail: -80,
      wag: 0,
      earL: 60,
      earR: 14,
      led: 1,
    },
    face: -1,
    still: 0,
  },
  // Over, stay there a while because it feels good, and round again.
  roll: {
    pose: { ...lie, hipY: -34, shoY: -34, headY: -34 },
    face: 1,
    cues: [
      [
        230,
        {
          spin: 180,
          hop: 6,
          hipY: -58,
          shoY: -56,
          headX: 56,
          headY: 6,
          hnX: -46,
          hnY: -6,
          hfX: -24,
          hfY: 2,
          fnX: 22,
          fnY: -2,
          ffX: 46,
          ffY: 6,
          jaw: 0.35,
          tongue: 1,
          smile: 1,
          earL: 150,
          earR: 150,
          tail: -110,
          wag: 16,
        },
        "you",
      ],
      [
        1300,
        {
          ...lie,
          spin: 360,
          hop: 0,
          hnY: 0,
          hfY: 0,
          fnY: 0,
          ffY: 0,
          jaw: 0,
          tongue: 0,
          earL: 50,
          earR: 50,
        },
      ],
    ],
    shakes: [
      ["hnY", 520, 1300, 9, 3.2],
      ["hfY", 520, 1300, -9, 3.2],
      ["fnY", 520, 1300, -8, 3.6],
      ["ffY", 520, 1300, 8, 3.6],
      ["tilt", 520, 1300, 7, 1.8],
    ],
    still: 900,
  },
  tiltR: {
    pose: { ...sit, wag: 0, turn: 0.15, smile: -0.15 },
    gaze: "you",
    cues: [
      [180, { tilt: 25, earL: 98, earR: 12, brow: 0.3, browL: 1, headY: -58 }],
      [1300, { tilt: 31, browL: 1.3 }],
    ],
    still: 900,
  },
  // One way, then the other: maybe it makes sense from there.
  tiltL: {
    pose: { ...sit, wag: 0, turn: 0, smile: -0.15 },
    gaze: "you",
    cues: [
      [150, { tilt: 22, earL: 90, earR: 12, browL: 0.9 }],
      [900, { tilt: -27, earL: 12, earR: 98, brow: 0.8, browL: -0.8 }],
    ],
    still: 1700,
  },
  topple: {
    pose: { ...sit, wag: 0, turn: 0, smile: -0.2 },
    gaze: "you",
    cues: [
      [150, { tilt: 24, earL: 90, browL: 1 }],
      [600, { tilt: 40, earL: 105, headX: 28 }],
      [1000, { tilt: 56, headX: 40, shoX: 24, ...wideEyes }],
      // Face down, the rest of him still up. Nobody helps.
      [
        1230,
        {
          ...stand,
          hipX: -40,
          hipY: -70,
          shoX: 22,
          shoY: -30,
          headX: 44,
          headY: -6,
          tilt: 90,
          turn: 0,
          lookX: 0,
          fnX: -2,
          ffX: 8,
          tail: 10,
          wag: 0,
          smile: -0.3,
          brow: 0.6,
        },
      ],
      [1700, { lookX: -0.9, wag: 5 }],
      [2050, { lookX: 0 }],
    ],
    still: 1500,
  },
  // First the sender. The text comes later, if at all.
  look: {
    pose: { ...sit, earL: 70, earR: 70, wag: 0, brow: 0.8, headY: -60 },
    gaze: "stranger",
    cues: [
      [420, { lid: 0.6, brow: 0, headX: 28, nod: 0.3 }],
      [820, { lid: 0.45, smile: -0.5, earL: 24, earR: 24, headX: 20 }],
    ],
    still: 700,
  },
  yawn: {
    pose: { ...sit, lid: 0.45, smile: -0.4, wag: 0 },
    cues: [
      // Down in front, up behind, and everything opens.
      [
        160,
        {
          hipX: -50,
          hipY: -74,
          shoX: 34,
          shoY: -42,
          headX: 30,
          headY: -50,
          hnX: -58,
          hfX: -42,
          fnX: 70,
          ffX: 84,
          tail: 4,
          curl: 20,
          turn: 0.5,
          jaw: 0.35,
          lid: 0.2,
        },
      ],
      [
        480,
        {
          jaw: 1.12,
          tilt: -27,
          nod: -1,
          lid: 0,
          joy: -0.7,
          brow: 1,
          earL: 4,
          earR: 4,
          tongue: 0.45,
        },
      ],
      [1450, { jaw: 0.1, tongue: 0, tilt: -4, nod: 0, headY: -46 }],
      [1620, { jaw: 0.22 }],
      [1760, { jaw: 0 }],
      [1900, { ...sit, jaw: 0.18, lid: 0.4, smile: -0.2, brow: 0 }, "you"],
      [2020, { jaw: 0 }],
    ],
    shakes: [["tilt", 700, 1350, 2.5, 7]],
    still: 1100,
  },
  // He yawns, turns round and sits with his back to it.
  turnaway: {
    pose: { ...sit, lid: 0.4, smile: -0.4, wag: 0 },
    cues: [
      [120, { jaw: 0.95, tilt: -22, nod: -1, lid: 0, joy: -0.6, brow: 0.9 }],
      [820, { jaw: 0, tilt: 0, nod: 0, lid: 0.45, brow: 0 }],
      [
        1150,
        {
          headY: -62,
          nod: -0.7,
          tilt: -8,
          ...shutHappy,
          smile: 0.1,
          turn: 0.9,
        },
      ],
      [2100, { lid: 0.4, turn: -0.7, lookX: -1 }],
    ],
    face: 1,
    still: 1700,
  },
  scratch: {
    pose: { ...sit, lid: 0.45, wag: 0, smile: -0.3 },
    cues: [
      [
        250,
        {
          hipX: -26,
          shoX: 8,
          headX: 4,
          headY: -48,
          tilt: -24,
          earL: 60,
          hnX: -26,
          hnY: -74,
          ...shutHappy,
          smile: 0.8,
          turn: 0.2,
        },
      ],
      [1900, { ...sit, hnY: 0, tilt: 0, earL: 22, lid: 0.5, smile: 0 }],
    ],
    shakes: [
      ["hnY", 350, 1850, 11, 8],
      ["hnX", 350, 1850, 4, 8],
      ["earL", 350, 1850, 14, 8],
      ["shoX", 350, 1850, 1.5, 8],
    ],
    still: 1000,
  },
  nap: {
    pose: { ...sit, lid: 0.3, wag: 0, smile: -0.2 },
    cues: [
      [300, { ...lie, headY: -26, lid: 0.15, nod: 0.5, earL: 8, earR: 8 }],
      [
        750,
        {
          shoY: -26,
          headX: 38,
          headY: -8,
          lid: 0,
          joy: -0.7,
          smile: 0.5,
          brow: 0,
        },
      ],
      // One eye, to see whether he is still there.
      [2050, { lid: 0.4, lookX: -1 }],
      [2350, { lid: 0 }],
    ],
    shakes: [["squash", 800, 2600, -0.025, 0.8]],
    still: 1300,
  },
  // A dog who has heard the word cat.
  stare: {
    pose: {
      hipX: -50,
      hipY: -62,
      shoX: 40,
      shoY: -62,
      headX: 34,
      headY: -54,
      fnX: 40,
      fnY: -28,
      tail: -88,
      curl: 0,
      wag: 0,
      earL: 112,
      earR: 112,
      lid: 1,
      brow: 1,
      smile: -0.1,
    },
    gaze: "jury",
    still: 700,
  },
  hide: {
    pose: {
      ...lie,
      earL: 4,
      earR: 4,
      tail: -112,
      wag: 0,
      smile: -0.7,
      brow: 0.7,
    },
    gaze: "you",
    cues: [
      [500, { headY: -8, lid: 0.8 }],
      [1100, { turn: -0.8, lookX: -1 }],
      [1700, { turn: 0.8, lookX: 1 }],
      [2200, { turn: 0, lookX: 0, headY: -30 }],
    ],
    shakes: [["shoX", 300, 2800, 0.8, 11]],
    still: 600,
  },
  zoom: {
    pose: {
      ...wideEyes,
      jaw: 0.4,
      tongue: 1,
      smile: 1,
      wag: 34,
      tail: -10,
      hipY: -58,
    },
    gaze: "you",
    cues: [
      [0, { hop: 30 }],
      [170, { hop: 0 }],
      [340, { hop: 34 }],
      [510, { hop: 0 }],
      [
        900,
        {
          shoY: -38,
          shoX: 36,
          headY: -48,
          hipY: -76,
          fnX: 72,
          ffX: 84,
          hop: 0,
        },
      ],
      [1500, { ...stand, ...wideEyes, jaw: 0.4, tongue: 1, wag: 34, hop: 32 }],
      [1680, { hop: 0 }],
    ],
    still: 1200,
  },
  blush: {
    pose: { ...sit, ...shutHappy, smile: 1, wag: 26, tail: -60, brow: 0.7 },
    gaze: "you",
    cues: [
      [350, { tilt: -14, nod: 0.6, headX: 14 }],
      [1100, { tilt: 12, headX: 24, lid: 0.8 }],
      [1500, { lid: 0 }],
    ],
    still: 700,
  },
  pat: {
    pose: {
      ...sit,
      ...shutHappy,
      headY: -44,
      smile: 1,
      jaw: 0.2,
      tongue: 0.8,
      wag: 32,
      tail: -64,
      earL: 6,
      earR: 6,
    },
    gaze: "you",
    // The hind leg has always wanted to join in.
    shakes: [
      ["hnY", 300, 1600, -7, 7],
      ["tilt", 0, 1500, 7, 2.2],
    ],
    still: 600,
  },
};
