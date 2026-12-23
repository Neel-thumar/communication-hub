import type { Point } from "./chart";

export type BoatId =
  | "unsinkable"
  | "smuggler"
  | "left"
  | "dear"
  | "admiral"
  | "cod"
  | "angry"
  | "nobody"
  | "song"
  | "greenland";

export interface Boat {
  readonly id: BoatId;
  readonly name: string;
  readonly kind: string;
  /** Corners of its usual round. The boat cuts them smoothly. */
  readonly round: readonly (readonly [number, number])[];
  /** Chart units between two messages. */
  readonly speed: number;
  /** The colour of its dots. */
  readonly ink: string;
  /** What it does when nobody can see it, as steps away from its course. */
  readonly secret: readonly (readonly [number, number])[];
  readonly chat: readonly string[];
  /** Out of the fog, and nobody knows a thing. */
  readonly story: readonly string[];
  /** Out of the fog, and its log book has just told everybody. */
  readonly truth: string;
  readonly yes: string;
  readonly out: string;
}

const around = (n: number, r: number, turn = 1) =>
  Array.from({ length: n }, (_, i) => {
    const a = ((i + 1) / n) * Math.PI * 2 * turn;
    return [Math.sin(a) * r, r - Math.cos(a) * r] as const;
  });

export const fleet: readonly Boat[] = [
  {
    id: "unsinkable",
    name: "Unsinkable II",
    kind: "ocean liner, small",
    round: [
      [716, 262],
      [820, 238],
      [930, 256],
      [986, 330],
      [968, 430],
      [880, 474],
      [764, 484],
      [704, 430],
      [690, 340],
    ],
    speed: 11,
    ink: "#243b53",
    secret: [
      [10, -12],
      [24, -20],
      [40, -20],
      [54, -12],
      [60, 2],
      [54, 16],
      [38, 22],
      [20, 18],
      [6, 8],
    ],
    chat: [
      "Please don’t compare me with the first one.",
      "Still up.",
      "That was ice. I went round it. Twice.",
      "Lifeboats: 9. Passengers: 4.",
    ],
    story: [
      "You looked at the seabed first, didn’t you?",
      "Upright. You may tell people.",
      "Three fogs, no sinking. It’s a record in my family.",
    ],
    truth: "I met something large and white. It was a cow on a raft.",
    yes: "Coming home. On top of the water.",
    out: "Fine. No icebergs this time.",
  },
  {
    id: "smuggler",
    name: "Not Smuggling",
    kind: "cargo, don’t ask",
    round: [
      [668, 40],
      [640, 96],
      [650, 150],
      [588, 212],
      [566, 268],
      [512, 316],
      [500, 372],
      [548, 384],
      [590, 330],
      [640, 262],
      [682, 180],
      [716, 100],
    ],
    speed: 12,
    ink: "#8a2656",
    secret: [
      [14, 6],
      [30, 8],
      [44, 0],
      [48, -14],
      [48, -14],
      [48, -14],
      [38, -26],
      [22, -24],
      [8, -10],
    ],
    chat: [
      "Nothing on board. Heavy nothing.",
      "It’s cheese.",
      "I just like coves.",
      "Those crates were here when I bought it.",
    ],
    story: [
      "I went straight on. These crates are old crates.",
      "More cheese. From the sea. It happens.",
      "Who counts crates? Do you count crates?",
    ],
    truth: "Why would you write that down? Who wrote that down?",
    yes: "Home? With all this cheese?",
    out: "Finally. The cheese is getting warm.",
  },
  {
    id: "left",
    name: "Slightly Left",
    kind: "dinghy, one opinion",
    round: [
      [590, 474],
      [522, 502],
      [494, 570],
      [522, 638],
      [590, 666],
      [658, 638],
      [686, 570],
      [658, 502],
    ],
    speed: 11,
    ink: "#9c3f2b",
    secret: around(9, 24, -1),
    chat: [
      "There’s that compass again.",
      "I can see where I’m going. It’s where I’ve been.",
      "Lap 411.",
      "Straight on is just left with no courage.",
    ],
    story: [
      "Still turning left. Why, what did you hear?",
      "Left, left, left. Nothing else.",
      "I have an alibi. It’s round.",
    ],
    truth: "I turned right. Once. I was young.",
    yes: "On my way. It’s three lefts.",
    out: "Back to my compass.",
  },
  {
    id: "dear",
    name: "Yes Dear",
    kind: "sailing boat, two captains",
    round: [
      [160, 684],
      [270, 700],
      [390, 712],
      [500, 726],
      [610, 726],
      [520, 704],
      [400, 688],
      [280, 676],
    ],
    speed: 13,
    ink: "#3e6350",
    secret: [
      [16, 10],
      [4, -14],
      [22, 12],
      [8, -12],
      [28, 10],
      [14, -14],
      [20, 6],
      [8, 2],
    ],
    chat: [
      "She steers. I also steer.",
      "We are not lost. We are discussing.",
      "He says west. So, east.",
      "Lovely day. Ask anybody but him.",
    ],
    story: [
      "We hardly spoke. It was lovely.",
      "Fog? We thought we were just ignoring each other.",
      "We agreed on everything. No witnesses.",
    ],
    truth: "Fine. We had one small argument about north.",
    yes: "Yes, dear.",
    out: "Yes, dear. Again, dear.",
  },
  {
    id: "admiral",
    name: "The Admiral",
    kind: "pedal swan, rented until 3",
    round: [
      [236, 572],
      [310, 556],
      [392, 570],
      [430, 610],
      [372, 642],
      [286, 640],
      [222, 614],
    ],
    speed: 6,
    ink: "#243b53",
    secret: around(8, 20),
    chat: [
      "Everybody, home!",
      "I said home! Hello?",
      "This is an order. From a swan.",
      "Ram the ferry! We have no ferry? Get one.",
    ],
    story: [
      "I have taken the fog. It is ours now.",
      "I won a battle in there. You had to be there.",
      "The fog surrendered. Write that down.",
    ],
    truth: "That was a victory lap. Admirals do those.",
    yes: "I was going home anyway. I decided it first.",
    out: "At last, somebody asks for the navy.",
  },
  {
    id: "cod",
    name: "Cod Almighty",
    kind: "fishing boat",
    round: [
      [742, 560],
      [800, 536],
      [862, 548],
      [890, 604],
      [868, 672],
      [800, 700],
      [742, 676],
      [716, 616],
    ],
    speed: 9,
    ink: "#9c3f2b",
    secret: [
      [4, 2],
      [6, 4],
      [6, 4],
      [6, 4],
      [6, 4],
      [6, 4],
      [6, 4],
      [2, 2],
    ],
    chat: [
      "Caught a boot. Size 43.",
      "They’re laughing down there. I can hear it.",
      "Caught the other boot.",
      "Good place, this. Don’t tell the dots.",
    ],
    story: [
      "You should have seen it. No, really, I mean it this time.",
      "It was this big. My arms are short, so: bigger.",
      "The fish are fine with not being photographed.",
    ],
    truth: "Now everybody knows my best spot. Thank you, log book.",
    yes: "Nets up. The boots are coming too.",
    out: "There must be a third boot out there.",
  },
  {
    id: "angry",
    name: "Small but Angry",
    kind: "tugboat",
    round: [
      [744, 40],
      [880, 34],
      [892, 74],
      [800, 120],
      [900, 158],
      [872, 196],
      [748, 188],
      [730, 110],
    ],
    speed: 19,
    ink: "#8a2656",
    secret: [
      [26, 0],
      [-10, 6],
      [28, 10],
      [-8, 16],
      [26, 20],
      [0, 14],
      [18, 4],
    ],
    chat: [
      "WHO PARKED THIS ISLAND HERE",
      "I pull things. Give me a thing.",
      "I am not small. You are far away.",
      "Move, wave.",
    ],
    story: [
      "I hit the fog. It started it.",
      "It’s gone because I shouted at it.",
      "Who turned off the sea?",
    ],
    truth: "I charged it five times. Look at the dots. LOOK AT THEM.",
    yes: "FINE.",
    out: "GOOD.",
  },
  {
    id: "nobody",
    name: "Nobody",
    kind: "submarine",
    round: [
      [1046, 272],
      [1066, 340],
      [1050, 420],
      [1064, 490],
      [1050, 560],
      [1014, 510],
      [1006, 430],
      [1020, 340],
    ],
    speed: 9,
    ink: "#3e6350",
    secret: [
      [0, 0],
      [0, 0],
      [0, 0],
    ],
    chat: [
      "I was never here.",
      "Nobody is on deck.",
      "Down there it’s nice. Nobody calls.",
      "Shh.",
    ],
    story: [
      "I was quiet before it was foggy.",
      "Nobody missed me. That’s my wife.",
      "I came up in the fog. It felt safe.",
    ],
    truth: "I sat still the whole time. It’s my hobby.",
    yes: "Nobody is coming home.",
    out: "Nobody is leaving.",
  },
  {
    id: "song",
    name: "One More Song",
    kind: "party barge",
    round: [
      [900, 700],
      [940, 684],
      [982, 706],
      [1026, 686],
      [1062, 704],
      [1068, 640],
      [1052, 590],
      [1030, 562],
      [978, 548],
      [930, 562],
      [896, 552],
      [896, 604],
      [884, 652],
    ],
    speed: 10,
    ink: "#8a2656",
    // A heart, if you let it finish.
    secret: [
      [-15, -13],
      [-26, -27],
      [-21, -41],
      [-8, -43],
      [0, -33],
      [8, -43],
      [21, -41],
      [26, -27],
      [15, -13],
      [0, 0],
    ],
    chat: [
      "This is the last one. We mean it.",
      "Does anybody know the words? Any words?",
      "Dave is dancing. Send help.",
      "Requests? No? Good, that one again.",
    ],
    story: [
      "Best fog machine we ever had.",
      "Somebody new is dancing. We don’t know when he got on.",
      "We couldn’t see the exit, so we stayed.",
    ],
    truth: "Dave steered. He says it’s a heart.",
    yes: "One more song. Then home.",
    out: "Encore!",
  },
  {
    id: "greenland",
    name: "Is This Greenland",
    kind: "longship, a bit late",
    round: [
      [470, 430],
      [540, 440],
      [640, 440],
      [690, 520],
      [780, 508],
      [900, 516],
      [1000, 490],
      [1012, 390],
      [1010, 300],
      [946, 232],
      [846, 214],
      [724, 226],
      [640, 330],
      [580, 410],
      [520, 450],
      [450, 560],
      [460, 640],
      [440, 560],
      [440, 470],
    ],
    speed: 14,
    ink: "#243b53",
    secret: [
      [14, -8],
      [22, -24],
      [10, -36],
      [-10, -34],
      [-18, -18],
      [-6, -4],
      [14, 4],
      [18, 18],
      [4, 24],
      [-6, 12],
    ],
    chat: [
      "Is this Greenland?",
      "It says NOT Greenland. That’s what Greenland would say.",
      "We left in the year 1021. Any news?",
      "The one with the map is seasick. On the map.",
    ],
    story: [
      "We landed! It was fog.",
      "This sheep says it isn’t Greenland either.",
      "We asked the fog for directions. It was vague.",
    ],
    truth: "We were looking for a place to turn round.",
    yes: "Home? Is that Greenland?",
    out: "This time we’ll ask somebody.",
  },
];

export const boats = Object.fromEntries(fleet.map((b) => [b.id, b])) as Record<
  BoatId,
  Boat
>;

/** In one shared channel somebody always answers. */
export const gossip: readonly (readonly [BoatId, string, BoatId, string])[] = [
  ["admiral", "Everybody, home!", "dear", "Yes, Admiral."],
  ["unsinkable", "Still up.", "cod", "Like the first one, at the start."],
  ["admiral", "I said everybody!", "angry", "YOU ARE A SWAN"],
  ["greenland", "Is this Greenland?", "nobody", "Nobody knows."],
  ["smuggler", "It’s cheese.", "cod", "What kind?"],
  [
    "cod",
    "Good fish here. Oh. This is the shared one.",
    "song",
    "Party at Cod’s!",
  ],
  ["left", "There’s that compass again.", "angry", "TRY RIGHT"],
  ["dear", "We are not lost.", "greenland", "Then where is Greenland?"],
];

/** Points along a closed round, one for each message. */
function sample({ round, speed }: Boat): Point[] {
  const fine: Point[] = [];
  const n = round.length;
  const at = (i: number) => round[(i + n) % n]!;
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 24; k++) {
      const t = k / 24;
      const curve = (axis: 0 | 1) => {
        const a = at(i - 1)[axis];
        const b = at(i)[axis];
        const c = at(i + 1)[axis];
        const d = at(i + 2)[axis];
        return (
          0.5 *
          (2 * b +
            (c - a) * t +
            (2 * a - 5 * b + 4 * c - d) * t * t +
            (3 * b - a - 3 * c + d) * t ** 3)
        );
      };
      fine.push({ x: curve(0), y: curve(1) });
    }
  const out = [fine[0]!];
  let left = speed;
  for (let i = 1; i <= fine.length; i++) {
    const a = fine[i - 1]!;
    const b = fine[i % fine.length]!;
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    let gone = 0;
    while (long - gone >= left) {
      gone += left;
      left = speed;
      out.push({
        x: a.x + ((b.x - a.x) * gone) / long,
        y: a.y + ((b.y - a.y) * gone) / long,
      });
    }
    left -= long - gone;
  }
  // The last step would be a short one, right on top of the first.
  out.pop();
  return out;
}
export const courses = Object.fromEntries(
  fleet.map((b) => [b.id, sample(b)]),
) as Record<BoatId, Point[]>;
