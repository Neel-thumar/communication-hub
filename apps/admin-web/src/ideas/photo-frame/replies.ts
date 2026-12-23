import {
  cover,
  LENS,
  sights,
  TATTOO,
  type Crop,
  type Look,
  type Thing,
} from "./map";

/** The two keys next to grandma's chair. */
export type Key = "heart" | "ring";
export type Mood = "smug" | "shocked" | "suspicious" | "soft" | "laughing";

export interface Reply {
  readonly says: string;
  readonly key: Key;
  readonly mood: Mood;
  /** Goes on her list of things to ask about. */
  readonly topic?: Topic;
  /** Counts how often this kind of reply was given, to pick the next line. */
  readonly kind: string;
}

export const topics = {
  cloth: "my tablecloth",
  trunks: "Ron’s trunks",
  salad: "Arthur’s “salad”",
  fire: "the smoke",
  cake: "the cake",
  tent: "Jo’s tent",
  arm: "Ben’s arm",
  gnome: "my gnome",
  car: "the car",
  jumper: "the jumper",
  margaret: "Margaret!",
} as const;
export type Topic = keyof typeof topics;

export interface Photo {
  readonly id: number;
  readonly crop: Crop;
  readonly look: Look;
  /** Things that are on the camera rather than in the scene. */
  readonly goose: boolean;
}

export const hasThumb = (crop: Crop) => crop.w >= LENS.thumb;

export interface Memory {
  readonly noticed: readonly Topic[];
  readonly told: Readonly<Record<string, number>>;
  /** She has seen the cake while it was whole. */
  readonly sawCake: boolean;
}

type Line = readonly [says: string, key: Key, mood: Mood];

/** What she says when she first notices it, for the way it looks now. */
function first(topic: Topic, look: Look, memory: Memory): Line {
  switch (topic) {
    case "cloth":
      return ["Is that my good tablecloth? On a boat?", "ring", "shocked"];
    case "trunks":
      return ["Oh, Ron. That duck has your trunks.", "ring", "shocked"];
    case "salad":
      return look.ice === 2
        ? ["Is that ice cream on Arthur’s hat? Good.", "heart", "laughing"]
        : look.ice === 1
          ? ["Five scoops. He told me it was a salad.", "ring", "suspicious"]
          : ["Arthur told me he was having a salad.", "ring", "suspicious"];
    case "fire":
      return look.fire === 3
        ? ["Where are his eyebrows?", "ring", "shocked"]
        : look.fire === 2
          ? ["The fire goes under the sausages, dear.", "ring", "shocked"]
          : ["That’s a lot of smoke for one sausage.", "ring", "suspicious"];
    case "cake":
      return memory.sawCake
        ? [
            "There was a whole cake in the other picture. And a thinner dog.",
            "ring",
            "suspicious",
          ]
        : look.cake === 3
          ? ["Whose birthday was it? The dog’s?", "ring", "suspicious"]
          : [
              "The dog is eating the cake. Is nobody looking?",
              "ring",
              "shocked",
            ];
    case "tent":
      return look.tentUp
        ? [
            "Jo’s tent is standing up. That can’t be right.",
            "ring",
            "suspicious",
          ]
        : [
            "Is that Jo’s tent, or did something land on Jo?",
            "ring",
            "shocked",
          ];
    case "arm":
      return ["It says GRAN. Oh, Ben.", "heart", "soft"];
    case "gnome":
      return [
        "That’s my gnome! He’s been missing since May.",
        "ring",
        "shocked",
      ];
    case "car":
      return look.car === 2
        ? ["Where is the car? Oh. There is the car.", "ring", "shocked"]
        : ["Is the car meant to be in the lake?", "ring", "suspicious"];
    case "jumper":
      return [
        "I knitted that for Ben. All winter. Is it a flag now?",
        "ring",
        "suspicious",
      ];
    case "margaret":
      return ["Margaret! We were at school together.", "heart", "laughing"];
  }
}

/** Later pictures of things already on her list. */
const again: Record<Topic, readonly Line[]> = {
  cloth: [
    ["Forty years without a stain. And now fish.", "ring", "suspicious"],
    ["It does make a good sail. Don’t tell them.", "heart", "smug"],
  ],
  trunks: [
    ["They suit the duck better.", "heart", "laughing"],
    ["Somebody throw Ron a towel.", "ring", "smug"],
  ],
  salad: [
    ["Still the same salad, I see.", "ring", "suspicious"],
    ["He has some on his chin. He always does.", "heart", "smug"],
  ],
  fire: [
    ["His father cooked like that too.", "heart", "smug"],
    ["I’ll post them a sandwich.", "heart", "laughing"],
  ],
  cake: [
    ["He looks very pleased, that dog.", "heart", "smug"],
    ["I’ll bake another one. With a lock.", "heart", "laughing"],
  ],
  tent: [
    ["Is she all right in there? She’s waving.", "heart", "smug"],
    ["It’s the same tent as last year. Same Jo, too.", "heart", "laughing"],
  ],
  arm: [
    ["Right there, on his arm. Forever.", "heart", "soft"],
    ["I’m not crying. It’s the wool.", "heart", "soft"],
  ],
  gnome: [
    ["He’s moved! He never moved for me.", "heart", "laughing"],
    ["He looks well. Let him finish his holiday.", "heart", "soft"],
  ],
  car: [
    ["It’s deeper than last time.", "ring", "suspicious"],
    ["Tell them to take the bus.", "heart", "smug"],
  ],
  jumper: [
    ["At least it’s getting some air.", "heart", "smug"],
    ["I’m knitting him another one. Itchier.", "heart", "smug"],
  ],
  margaret: [
    ["She hasn’t changed. Same neck.", "heart", "soft"],
    ["Tell Margaret she still has my ruler.", "heart", "laughing"],
  ],
};

/** Everything that isn't worth a place on the list. */
const small: Record<string, readonly Line[]> = {
  goose: [
    ["I don’t trust that goose.", "ring", "suspicious"],
    ["It’s looking at me.", "ring", "suspicious"],
    ["Has anybody fed it? Don’t feed it.", "ring", "smug"],
  ],
  lens: [
    ["I can see right down its throat.", "ring", "shocked"],
    ["That’s a goose. That’s only goose.", "ring", "shocked"],
  ],
  thumb: [
    ["Is that your thumb? I’d know it anywhere.", "heart", "soft"],
    ["The thumb again. Lovely nail.", "heart", "smug"],
  ],
  far: [
    ["It’s all very small, dear. Go closer.", "ring", "suspicious"],
    ["I’ve got my glasses on. It isn’t the glasses.", "ring", "smug"],
  ],
  headless: [
    ["You’ve cut the head off.", "ring", "suspicious"],
    ["Nice shoes. Who is it?", "ring", "smug"],
  ],
  ron: [
    ["Ron’s waving. How nice. He never waves.", "heart", "smug"],
    ["Is he all right? He’s standing very still.", "ring", "suspicious"],
  ],
  snorkel: [["Is that a pipe? In a lake?", "ring", "suspicious"]],
  duck: [
    [
      "That duck is wearing trunks. I’ve seen those trunks.",
      "ring",
      "suspicious",
    ],
    ["He has nice legs, for a duck.", "heart", "smug"],
  ],
  temptation: [
    ["Somebody move that cake away from the dog.", "ring", "suspicious"],
    ["I can see what that dog is thinking.", "ring", "smug"],
  ],
  grill: [["No smoke? Is it even on?", "ring", "suspicious"]],
  ben: [
    [
      "What’s that on Ben’s arm? Closer. Closer than that.",
      "ring",
      "suspicious",
    ],
    ["The arm, dear. Not the feet.", "ring", "smug"],
  ],
  caravan: [
    ["We had one just like it. We still do. That’s ours.", "heart", "smug"],
    ["Who closed those curtains? Arthur?", "ring", "suspicious"],
  ],
  gull: [
    [
      "That gull has a sausage. That gull has done this before.",
      "heart",
      "laughing",
    ],
  ],
  bubbles: [["Something is breathing down there.", "ring", "suspicious"]],
  sky: [
    ["Very nice sky. Now turn the thing down a bit.", "heart", "smug"],
    ["I have a sky here too, dear.", "heart", "smug"],
  ],
  water: [["Water. Yes.", "heart", "smug"]],
  grass: [
    ["Lovely grass. Did you mean to press it?", "heart", "smug"],
    ["I’ll put it next to the other grass.", "heart", "laughing"],
  ],
};

const topicOf = (
  thing: Thing,
  photo: Photo,
  has: (t: Thing) => boolean,
): Topic | null => {
  const { look, crop } = photo;
  switch (thing) {
    case "raft":
      return "cloth";
    case "ron":
    case "duck":
      return has("ron") && has("duck") && !look.ronUnder ? "trunks" : null;
    case "arthur":
      return look.ice === 3 ? null : "salad";
    case "dad":
      return look.fire > 0 ? "fire" : null;
    case "table":
      return look.cake > 0 ? "cake" : null;
    case "ben":
      return crop.w <= TATTOO.near && cover(TATTOO.box, crop) > 0.95
        ? "arm"
        : null;
    case "monster":
      return look.monster ? "margaret" : null;
    case "tent":
    case "gnome":
    case "car":
    case "jumper":
      return thing;
    default:
      return null;
  }
};

const kindOf = (thing: Thing, look: Look): string => {
  switch (thing) {
    case "ron":
      return look.ronUnder ? "snorkel" : "ron";
    case "table":
      return "temptation";
    case "dad":
      return "grill";
    case "monster":
      return "bubbles";
    default:
      return thing;
  }
};

/** What grandma makes of a picture. Decided only by what is really in it. */
export function reply(photo: Photo, memory: Memory): Reply {
  const { crop, look } = photo;
  const line = (kind: string, lines: readonly Line[], topic?: Topic): Reply => {
    const [says, key, mood] = lines[(memory.told[kind] ?? 0) % lines.length]!;
    return { says, key, mood, kind, ...(topic && { topic }) };
  };
  if (photo.goose) return line("lens", small.lens!);

  const all = sights(crop, look);
  const clear = all.filter((s) => s.near && s.how !== "headless");
  const has = (t: Thing) => clear.some((s) => s.thing === t);
  const about = clear.map((s) => topicOf(s.thing, photo, has));

  const fresh = about.find((t) => t !== null && !memory.noticed.includes(t));
  if (fresh) return line(`new-${fresh}`, [first(fresh, look, memory)], fresh);
  // From here the most prominent thing decides.
  const main = clear[0];
  if (main) {
    const known = about[0];
    if (known) return line(known, again[known]);
    const kind = kindOf(main.thing, look);
    if (small[kind]) return line(kind, small[kind]);
  }
  if (all.some((s) => s.near && s.how === "headless"))
    return line("headless", small.headless!);
  if (hasThumb(crop) && !memory.told.thumb) return line("thumb", small.thumb!);
  if (all.length > 0) return line("far", small.far!);
  if (hasThumb(crop)) return line("thumb", small.thumb!);
  const middle = crop.y + crop.w * 0.375;
  const nothing = middle < 250 ? "sky" : middle < 560 ? "water" : "grass";
  return line(nothing, small[nothing]!);
}
