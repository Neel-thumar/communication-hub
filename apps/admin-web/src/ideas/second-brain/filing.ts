/**
 * The mole's system. It is a real system: the same text always ends up in the
 * same drawer, and the reason always points at something you really wrote.
 */
type Say = (word: string) => string;
export interface Drawer {
  readonly id: string;
  readonly name: string;
  readonly tag: string;
  /** What he says for the first, the second, and every later card. */
  readonly says: readonly [Say, Say, Say];
}

const list = {
  overdue: {
    name: "Overdue",
    tag: "should-have",
    says: [
      (w) => `You wrote “${w}”. People who write that haven’t.`,
      (w) => `“${w}”. Next to the other one you haven’t done.`,
      (w) => `“${w}”. This drawer is getting heavy. That’s guilt.`,
    ],
  },
  urgent: {
    name: "Urgent, Allegedly",
    tag: "says-who",
    says: [
      (w) => `It says “${w}”. They all say that.`,
      (w) => `“${w}” again. I’ve put it under the last urgent one.`,
      (w) => `“${w}”. I’ll look at it in spring.`,
    ],
  },
  boats: {
    name: "Boats",
    tag: "possibly-wet",
    says: [
      (w) => `“${w}”. A boat is always a boat.`,
      (w) => `“${w}”. Two boats. We’re nearly a harbour.`,
      (w) => `“${w}”. I’ve had to hire a captain.`,
    ],
  },
  nearly: {
    name: "Nearly Boats",
    tag: "dry-so-far",
    says: [
      (w) => `A ${w} is a boat that hasn’t met water.`,
      (w) => `“${w}”. You sit in it and hope. Nearly a boat.`,
      (w) => `“${w}”. So close. So dry.`,
    ],
  },
  food: {
    name: "Food, Theory of",
    tag: "not-lunch",
    says: [
      (w) => `“${w}”. I read it twice, and now I’m hungry.`,
      (w) => `“${w}”. This drawer smells better every day.`,
      (w) => `“${w}”. I may have eaten a corner. The text is fine.`,
    ],
  },
  cats: {
    name: "Cats",
    tag: "has-opinions",
    says: [
      (w) => `“${w}”. All animals go under Cats. The cats insisted.`,
      (w) => `“${w}”. I’ve told the others to move over.`,
      (w) => `“${w}”. Something in there is purring.`,
    ],
  },
  moles: {
    name: "Moles",
    tag: "important",
    says: [
      (w) => `“${w}”. Finally, something serious.`,
      (w) => `“${w}”. You understand me.`,
      (w) => `“${w}”. I’ve underlined it. Twice.`,
    ],
  },
  money: {
    name: "Money, Imaginary",
    tag: "not-yet",
    says: [
      (w) => `“${w}”. I looked in the drawer. There’s none in there.`,
      (w) => `“${w}”. Now you have two ideas and still no money.`,
      (w) => `“${w}”. On paper, you’re rich. On this paper.`,
    ],
  },
  love: {
    name: "Love, Etc.",
    tag: "handle-with-care",
    says: [
      (w) => `“${w}”. I didn’t read the rest. I did.`,
      (w) => `“${w}”. I’ve put a tissue between them.`,
      (w) => `“${w}”. This drawer doesn’t close quite right any more.`,
    ],
  },
  night: {
    name: "3 a.m.",
    tag: "ask-again-at-breakfast",
    says: [
      (w) => `“${w}”. I know what time you thought this.`,
      (w) => `“${w}”. Go to bed. I’ll still be here.`,
      (w) => `“${w}”. You and I keep the same hours.`,
    ],
  },
  weather: {
    name: "Weather",
    tag: "look-outside",
    says: [
      (w) => `“${w}”. We don’t get that down here.`,
      (w) => `“${w}”. Heard of it.`,
      (w) => `“${w}”. The drawer is damp now. Thank you.`,
    ],
  },
  links: {
    name: "Links, Unread",
    tag: "later-means-never",
    says: [
      () => "A link. You won’t read it. It’s in good company.",
      () => "Another link. The first one asked about you.",
      () => "A link. Nobody has ever opened this drawer from the outside.",
    ],
  },
  shouting: {
    name: "Shouting",
    tag: "loud",
    says: [
      () => "No need to shout. I live in a hole, not far away.",
      () => "I’ve lined this drawer with felt.",
      () => "The other drawers have complained.",
    ],
  },
  rude: {
    name: "Rude Questions",
    tag: "unanswered",
    says: [
      (w) => `It starts with “${w}”. That’s no way to talk to a librarian.`,
      (w) => `“${w}”, “${w}”. Because.`,
      (w) => `“${w}”. I’ve stopped answering these. I’ve never started.`,
    ],
  },
  polite: {
    name: "Polite Questions",
    tag: "unanswered",
    says: [
      () => "A question mark, and no “why”. Lovely manners.",
      () => "Another question. I don’t know either.",
      () => "If you find the answers, they go in another drawer.",
    ],
  },
  numbers: {
    name: "Numbers",
    tag: "counts",
    says: [
      (w) => `There’s a ${w} in it. Numbers must stay together.`,
      (w) => `${w}. I’ve added it to the last one. Don’t ask.`,
      (w) => `${w}. They’re multiplying.`,
    ],
  },
  people: {
    name: "Suspects",
    tag: "knows-something",
    says: [
      (w) => `Who is ${w}? Never mind. I’ll find out.`,
      (w) => `${w}. So there are two of them.`,
      (w) => `${w}. I’m drawing lines between these with red string.`,
    ],
  },
  short: {
    name: "Very Short",
    tag: "that-was-it",
    says: [
      (w) => `“${w}”. That’s all? I respect that.`,
      (w) => `“${w}”. It took me longer to open the drawer.`,
      (w) => `“${w}”. You’ll have no idea what this meant.`,
    ],
  },
  long: {
    name: "Very Long",
    tag: "sat-down-for-it",
    says: [
      (w) => `${w} words. I sat down halfway.`,
      (w) => `${w} words. Folded twice.`,
      (w) => `${w} words. Have you thought about a book?`,
    ],
  },
  am: {
    name: "Begins A to M",
    tag: "miscellaneous",
    says: [
      (w) => `Nothing to hold on to, but it begins with ${w}. That’ll do.`,
      (w) => `It begins with ${w}. Science.`,
      (w) => `${w}. Next.`,
    ],
  },
  nz: {
    name: "Begins N to Z",
    tag: "miscellaneous",
    says: [
      (w) => `Nothing to hold on to, but it begins with ${w}. That’ll do.`,
      (w) => `It begins with ${w}. I have a system.`,
      (w) => `${w}. Next.`,
    ],
  },
} satisfies Record<string, Omit<Drawer, "id">>;

export type DrawerId = keyof typeof list;
/** In the order they hang on the wall. */
export const drawers: readonly (Drawer & { id: DrawerId })[] = (
  [
    ["boats", "nearly", "food", "overdue", "love", "cats", "moles"],
    ["rude", "polite", "night", "weather", "people", "money", "urgent"],
    ["links", "shouting", "numbers", "short", "long", "am", "nz"],
  ] as const
)
  .flat()
  .map((id) => ({ id, ...list[id] }));

/** Words he recognises. The first group that finds one wins. */
const words: readonly [DrawerId, string][] = [
  ["urgent", "urgent|urgently|asap|important|immediately|deadline"],
  [
    "moles",
    "moles?|tunnels?|dig|digging|underground|worms?|soil|librar(?:y|ian)|bookmarks?",
  ],
  [
    "boats",
    "boats?|ships?|sail|sailing|yacht|ferry|canoe|kayak|harbou?r|submarine|captain|titanic",
  ],
  [
    "cats",
    "cats?|kittens?|dogs?|puppy|hens?|chickens?|birds?|geese|goose|ducks?|swans?|horses?|cows?|fish|mouse|mice|moths?|pigeons?|owls?|elephants?|monkeys?|tigers?|lions?|spiders?",
  ],
  [
    "food",
    "foods?|eat|eating|breads?|loaf|cakes?|cheese|soup|pizza|pasta|eggs?|pancakes?|potato(?:es)?|rice|curry|roti|samosas?|chai|tea|coffee|banana|apple|mango|chocolate|biscuits?|cookies?|recipe|dinner|lunch|breakfast|cook|cooking|sausages?|butter",
  ],
  [
    "overdue",
    "call|phone|reply|answer|pay|tax(?:es)?|bills?|dentist|doctor|clean|return|remember|forgot|buy|fix|finish|e-?mail|write to|should|must|need to|have to|todo|homework|gym",
  ],
  [
    "love",
    "love|loves|kiss|heart|marry|wedding|birthday|sorry|miss you|hug|crush|date",
  ],
  [
    "night",
    "sleep|asleep|night|dream(?:s|t)?|dreams|tired|awake|midnight|insomnia",
  ],
  [
    "weather",
    "rain|raining|rains|sun|sunny|snow|cloud(?:s|y)?|wind|windy|storm|fog|hot|cold|umbrella|monsoon",
  ],
  [
    "nearly",
    "car|cars|bike|bicycle|train|bus|plane|bath|bathtub|sofa|bed|chair|suitcase|lift|tractor|taxi|rocket",
  ],
  [
    "money",
    "money|rich|million|billion|start-?up|business|invest|crypto|bitcoin|sell|price|salary|lottery|app",
  ],
];
const matchers = words.map(
  ([id, any]) =>
    [
      id,
      new RegExp(`(?:^|[^\\p{L}\\p{N}])(${any})(?![\\p{L}\\p{N}])`, "iu"),
    ] as const,
);

const count = (text: string) => text.split(/\s+/).filter(Boolean).length;
const clip = (text: string, max: number) => {
  const chars = [...text];
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : text;
};

/** Which drawer, and the word that decided it. */
export function sort(text: string): { drawer: DrawerId; word: string } {
  const found = (drawer: DrawerId, word: string) => ({
    drawer,
    word: clip(word, 24),
  });
  if (/https?:\/\/|\bwww\./i.test(text)) return found("links", "link");
  const letters = text.replace(/[^\p{L}]/gu, "");
  if (
    /!{2,}/.test(text) ||
    (letters.length > 3 &&
      letters === letters.toUpperCase() &&
      letters !== letters.toLowerCase())
  )
    return found("shouting", "!");
  for (const [id, matcher] of matchers) {
    const hit = matcher.exec(text);
    if (hit) return found(id, hit[1]!.toLowerCase());
  }
  const rude = /^\W*(why|what|who|how)(?!\p{L})/iu.exec(text);
  if (rude) return found("rude", rude[1]!);
  if (/[?？؟]/.test(text)) return found("polite", "?");
  const number = /\p{N}+/u.exec(text);
  if (number) return found("numbers", number[0]);
  const n = count(text);
  if (n > 18) return found("long", String(n));
  // A capital letter in the middle of a sentence is somebody.
  const name = /[\p{Ll},]\s+(\p{Lu}\p{Ll}+)/u.exec(text);
  if (name) return found("people", name[1]!);
  if (n <= 2) return found("short", text.trim());
  const first = (letters[0] ?? "?").toUpperCase();
  const plain = first.normalize("NFD")[0]!;
  return found(plain >= "A" && plain <= "M" ? "am" : "nz", first);
}

export const nameOf = (id: DrawerId) => list[id].name;
export const reason = (id: DrawerId, word: string, nth: number) =>
  list[id].says[Math.min(nth, 2)]!(word);

/** At most three, all of them true in some way. */
export function tags(text: string, drawer: DrawerId): string[] {
  const n = count(text);
  return [
    drawer === "am" || drawer === "nz" ? "loose" : drawer,
    list[drawer].tag,
    n === 1 ? "one-word" : `${n}-words`,
  ];
}

export function titleOf(text: string): string {
  const line = text.trim().split("\n")[0]!.replace(/\s+/g, " ");
  const start = line.split(" ").slice(0, 8).join(" ");
  return clip(start.length < line.length ? `${start} …` : start, 60);
}

/** A name that any computer takes; doubles get -2, -3. */
export function fileName(text: string, taken: ReadonlySet<string>): string {
  const slug =
    text
      .replace(/https?:\/\/(www\.)?/gi, "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f'’]/g, "")
      .split(/[^\p{L}\p{M}\p{N}]+/u)
      .filter(Boolean)
      .slice(0, 5)
      .join("-")
      .slice(0, 40)
      .replace(/-$/, "") || "thought";
  let name = `${slug}.md`;
  for (let i = 2; taken.has(name); i++) name = `${slug}-${i}.md`;
  return name;
}
