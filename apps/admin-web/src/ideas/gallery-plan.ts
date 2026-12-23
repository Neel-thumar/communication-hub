import type { Idea, Tier } from "./types";

/**
 * What the gallery knows about each idea that the idea's own page doesn't
 * need: both halves of its sentence, and what you should have at home for it.
 * An idea that isn't in here still gets its place, only not in the flip book.
 */
export type Have =
  | "computer"
  | "family"
  | "friends"
  | "pi"
  | "tablet"
  | "server"
  | "agent"
  | "website"
  | "moving";

export const haves: Record<Have, string> = {
  computer: "just a phone and a laptop",
  family: "a family",
  friends: "a few good friends",
  pi: "a Raspberry Pi",
  tablet: "an old tablet",
  server: "a server to look after",
  agent: "an AI agent",
  website: "a website",
  moving: "things that move",
};
export const times: Record<Tier, string> = {
  quick: "ten minutes",
  weekend: "a weekend",
  ambitious: "a long winter",
};

export interface Halves {
  /** "When …," without the comma. */
  readonly when: string;
  /** What happens then, without the full stop. */
  readonly then: string;
  readonly have: readonly Have[];
}
export const halves: Readonly<Record<string, Halves>> = {
  "dinner-bell": {
    when: "dinner is ready",
    then: "a list by the stairs shows who has noticed",
    have: ["family", "tablet"],
  },
  "job-notifier": {
    when: "the oven is done",
    then: "your phone knows, and you can stop staring",
    have: ["computer", "server"],
  },
  "terminal-remote": {
    when: "you whistle from the park",
    then: "the computer at home does the one trick it knows",
    have: ["computer", "server", "pi"],
  },
  handoff: {
    when: "you copy something on the laptop",
    then: "it drops out at the other end of the desk",
    have: ["computer", "pi"],
  },
  "photo-frame": {
    when: "somebody takes a photo",
    then: "it hangs on Grandma’s wall",
    have: ["family", "tablet", "pi"],
  },
  "game-lobby": {
    when: "you’re losing",
    then: "somebody flips the table",
    have: ["friends", "family", "tablet"],
  },
  "approval-inbox": {
    when: "a robot wants the password for everything",
    then: "it fills in a form, and silence means no",
    have: ["agent", "computer"],
  },
  "home-control": {
    when: "it gets dark",
    then: "the door shuts and somebody counts the hens",
    have: ["pi", "moving"],
  },
  "support-widget": {
    when: "a customer wants a right sock",
    then: "you talk them out of it from the bathtub",
    have: ["website"],
  },
  "agent-war-room": {
    when: "three robots can’t agree",
    then: "three robots discuss it, eight turns at most",
    have: ["agent"],
  },
  "server-pager": {
    when: "the server says it’s fine",
    then: "a bird checks the real number and calls you once",
    have: ["server", "tablet"],
  },
  "private-messenger": {
    when: "somebody climbs the ladder",
    then: "only your friends hear about it",
    have: ["friends", "family"],
  },
  "audit-notary": {
    when: "somebody touches an old line",
    then: "it’s knitted into the scarf for everyone to see",
    have: ["server", "agent"],
  },
  chatops: {
    when: "all the tests pass",
    then: "it still waits until two people say go",
    have: ["server", "website"],
  },
  "fleet-telemetry": {
    when: "a boat goes quiet",
    then: "everything you own comes home",
    have: ["moving", "pi"],
  },
  "second-brain": {
    when: "you have half a thought at night",
    then: "a mole files it where you’ll find it",
    have: ["agent", "computer"],
  },
};

/** The time and the things somebody picked; null: they didn't say. */
export interface Wish {
  readonly time: Tier | null;
  readonly have: Have | null;
}
export interface Choice {
  readonly fit: readonly Idea[];
  readonly rest: readonly Idea[];
  /** Nothing fitted both, so the time was let go. */
  readonly loose: boolean;
}

export function choose(ideas: readonly Idea[], { time, have }: Wish): Choice {
  const owns = (i: Idea) =>
    have === null || (halves[i.id]?.have.includes(have) ?? false);
  const fits = (i: Idea) => owns(i) && (time === null || i.tier === time);
  const split = (test: (i: Idea) => boolean, loose: boolean): Choice => ({
    fit: ideas.filter(test),
    rest: ideas.filter((i) => !test(i)),
    loose,
  });
  if (ideas.some(fits)) return split(fits, false);
  if (ideas.some(owns)) return split(owns, true);
  // Nobody has written down what these need. Better all than none.
  return { fit: ideas, rest: [], loose: true };
}

/** Reads a wish from the address, and ignores what it doesn't know. */
export function readWish(params: URLSearchParams): Wish {
  const time = params.get("time") ?? "";
  const have = params.get("have") ?? "";
  return {
    time: Object.hasOwn(times, time) ? (time as Tier) : null,
    have: Object.hasOwn(haves, have) ? (have as Have) : null,
  };
}

export const writeWish = ({ time, have }: Wish): Record<string, string> => ({
  ...(time && { time }),
  ...(have && { have }),
});

/**
 * How wide each world is, in twelfths. Rows are always full, whatever the
 * count, and no two rows in a row are cut in the same place.
 */
export function quilt(count: number): number[] {
  const rows = [[7, 5], [4, 8], [12], [5, 7], [8, 4], [12]];
  const spans: number[] = [];
  for (let r = 0; spans.length < count; r++) {
    let row = rows[r % rows.length]!;
    // Better a pair at the end than two big ones under each other.
    if (row.length === 1 && count - spans.length === 2) row = rows[0]!;
    spans.push(...(count - spans.length < row.length ? [12] : row));
  }
  return spans;
}

const words =
  "no one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
export const inWords = (n: number) => words[n] ?? String(n);

/** Somebody's own sentence as an idea, for the prompt. */
export function ownIdea(
  when: string,
  then: string,
  colors: Idea["colors"],
): Idea {
  const clean = (text: string, empty: string) =>
    text
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[.,;]+$/, "") || empty;
  const a = clean(when, "something happens here");
  const b = clean(then, "something happens there");
  return {
    id: "own",
    order: 0,
    tier: "quick",
    title: `When ${a}, ${b}`,
    pitch: "",
    uses: [],
    encrypt: true,
    colors,
    task: `That sentence is my whole idea so far, and it may be a silly one. Take it seriously anyway.
1. Ask me at most three short questions first: what tells us that "${a}", what exactly should happen when "${b}", and which machines I have. If the sentence asks for something impossible, offer the nearest thing that works.
2. Then make a plan with two small programs. The sender notices the first half and posts one message to a channel. The receiver waits for that message and does the second half. Each gets its own device and token. Tell me exactly which channels and devices to create in the console, because a token can't do that.
3. Decide on the message before the code: a few JSON fields with a "kind", the time it happened, and nothing secret.
4. The receiver waits with GET /devices/me/changes and wait=25, saves its cursor after each message, does nothing twice, and ignores messages that are too old to matter. On 429 it waits for Retry-After.
5. Never run text from a message as a command. The receiver knows a short list of things it can do, and checks senderDeviceId before it does one.
6. If it needs a web page, give it a small server of its own: browsers on other sites can't call Linkwell, and the token must not be in the page.
7. Build the smallest version that works today, and let me try it with a fake first half. After that, suggest two things that would make it better, and one that would make it funnier.`,
  };
}
