/**
 * The tube post. The hub is the sorting office halfway down: it stores and
 * passes on what it gets, and knows only what it can read. Sealing and opening
 * are done for real elsewhere (`lib/crypto.ts`); here a seal is only known by
 * its key id, the same way a real client tells keys apart.
 */
export interface Key {
  readonly key: string;
  readonly kid: string;
}
export type Kind = "link" | "recipe" | "password" | "key" | "own";
export interface Letter {
  readonly id: number;
  readonly kind: Kind;
  readonly at: string;
  /** Exactly what was sent. */
  readonly payload: string;
  /** What the office passed on; differs only if the clerk "improved" it. */
  readonly onward: string;
  readonly bytes: number;
  /** Key id of the seal, or null for an open letter. */
  readonly kid: string | null;
  readonly place: "office" | "pi";
}
export interface Flight {
  readonly letter: Letter;
  readonly leg: "down" | "window" | "on" | "back";
}
export interface Post {
  readonly key: Key;
  /** The key hangs on a string outside the building. */
  readonly string: "up" | "moving" | "down";
  readonly piKey: Key | null;
  readonly clerkKeys: readonly Key[];
  /** The channel setting `encrypted`. */
  readonly sealedOnly: boolean;
  readonly letters: readonly Letter[];
  readonly flight: Flight | null;
  /** Counts everything that flew, to restart the animation. */
  readonly flown: number;
  readonly refused: boolean;
  readonly caption: string;
}

export type Action =
  | {
      type: "send";
      kind: Kind;
      payload: string;
      bytes: number;
      kid: string | null;
      at: string;
      now: boolean;
    }
  | { type: "empty" }
  | { type: "failed" }
  | { type: "step" }
  | { type: "lower"; now: boolean }
  | { type: "landed" }
  | { type: "newKey"; key: Key }
  | { type: "improve"; now: boolean }
  | { type: "sealedOnly" }
  | { type: "clear" };

export const begin = (key: Key): Post => ({
  key,
  string: "up",
  piKey: null,
  clerkKeys: [],
  sealedOnly: false,
  letters: [],
  flight: null,
  flown: 0,
  refused: false,
  caption: "Pick something, or write your own. Then let go.",
});

const PS = " P.S. Greetings from the office.";

/** One small change on the way. */
export function improve(letter: Letter): string {
  if (letter.kid === null) return letter.payload + PS;
  // Not one of the last characters: they can hold bits that mean nothing.
  const i = letter.payload.length - 12;
  const other = letter.payload[i] === "A" ? "B" : "A";
  return letter.payload.slice(0, i) + other + letter.payload.slice(i + 1);
}

function arrival(post: Post, letter: Letter): string {
  const changed = letter.onward !== letter.payload;
  if (letter.kid === null) {
    if (letter.kind === "key")
      return "The key is there. The office has it too now, and that can’t be undone. Make a new one.";
    return changed
      ? "Arrived, with a line you never wrote. The Pi can’t tell."
      : "Arrived. The office has read it, and keeps a copy until retention clears it.";
  }
  if (!post.piKey)
    return "It arrived, but the Pi can’t open it. The key is still up at the desk.";
  if (post.piKey.kid !== letter.kid)
    return "It arrived, but it was sealed with another key. The Pi has the wrong one.";
  if (!changed && post.clerkKeys.some((k) => k.kid === letter.kid))
    return "Arrived. But you once sent the clerk this key, so he read it too. Make a new one.";
  return changed
    ? "One character was changed on the way, and the seal gives it away. The Pi refuses it."
    : "Arrived, and only the Pi could open it.";
}

function step(post: Post): Post {
  const { flight } = post;
  if (!flight) return post;
  const { letter } = flight;
  switch (flight.leg) {
    case "down": {
      if (post.sealedOnly && letter.kid === null)
        return {
          ...post,
          flown: post.flown + 1,
          refused: true,
          flight: { letter, leg: "back" },
          caption:
            "Sealed post only! The office sends it back: 400. It isn’t stored, but it did leave your hands.",
        };
      const learned =
        letter.kind === "key" &&
        letter.kid === null &&
        !post.clerkKeys.some((k) => k.kid === post.key.kid);
      return {
        ...post,
        flown: post.flown + 1,
        refused: false,
        letters: [letter, ...post.letters].slice(0, 5),
        clerkKeys: learned ? [...post.clerkKeys, post.key] : post.clerkKeys,
        flight: { letter, leg: "window" },
        caption:
          letter.kid === null
            ? "Halfway. The clerk is reading it."
            : "Halfway. The clerk holds it against the lamp.",
      };
    }
    case "window":
      return {
        ...post,
        flown: post.flown + 1,
        flight: { letter, leg: "on" },
      };
    case "back":
      return { ...post, flight: null };
    case "on": {
      const there: Letter = { ...letter, place: "pi" };
      const open = there.kind === "key" && there.kid === null;
      const now: Post = {
        ...post,
        flight: null,
        letters: post.letters.map((l) => (l.id === there.id ? there : l)),
        piKey: open ? post.key : post.piKey,
        string: open ? "down" : post.string,
      };
      return { ...now, caption: arrival(now, there) };
    }
  }
}

function finish(post: Post): Post {
  while (post.flight) post = step(post);
  return post;
}

function landed(post: Post): Post {
  if (post.string !== "moving") return post;
  return {
    ...post,
    string: "down",
    piKey: post.key,
    caption: post.letters.some((l) => l.kid === post.key.kid)
      ? "The key is down, past the office on the outside. The Pi opens what was waiting."
      : "The key is down at the Pi. The office never saw it.",
  };
}

export function deliver(post: Post, action: Action): Post {
  switch (action.type) {
    case "send": {
      // One capsule at a time: a second one pushes the first to its end.
      const free = finish(post);
      const letter: Letter = {
        id: free.flown,
        kind: action.kind,
        at: action.at,
        payload: action.payload,
        onward: action.payload,
        bytes: action.bytes,
        kid: action.kid,
        place: "office",
      };
      const sent: Post = {
        ...free,
        flown: free.flown + 1,
        refused: false,
        flight: { letter, leg: "down" },
        caption: "Whoosh. First stop: the sorting office.",
      };
      return action.now ? finish(sent) : sent;
    }
    case "empty":
      return {
        ...post,
        caption: "An empty capsule? Even the clerk wants something to read.",
      };
    case "failed":
      return {
        ...post,
        caption: "Your browser won’t seal on this page. It needs https.",
      };
    case "step":
      return step(post);
    case "lower": {
      if (post.string === "down")
        return {
          ...post,
          caption: "The Pi already has this key. One trip is enough.",
        };
      const moving: Post = {
        ...post,
        string: "moving",
        caption: "Down it goes, on the outside of the building.",
      };
      return action.now ? landed(moving) : moving;
    }
    case "landed":
      return landed(post);
    case "newKey":
      return {
        ...post,
        key: action.key,
        string: "up",
        caption: post.clerkKeys.length
          ? "A new key. What the clerk has read he has read, but from now on he’s locked out."
          : "A new key. The Pi doesn’t have it yet, so let it down.",
      };
    case "improve": {
      const free = finish(post);
      const last = free.letters[0];
      if (!last)
        return { ...free, caption: "He’d love to, but there’s no letter yet." };
      const better: Letter = {
        ...last,
        onward: last.onward === last.payload ? improve(last) : last.payload,
        place: "office",
      };
      const sent: Post = {
        ...free,
        flown: free.flown + 1,
        letters: [better, ...free.letters.slice(1)],
        flight: { letter: better, leg: "on" },
        caption:
          better.onward === better.payload
            ? "He sends the original after all."
            : "He takes a pen, changes one thing, and sends it on.",
      };
      return action.now ? finish(sent) : sent;
    }
    case "sealedOnly":
      return {
        ...post,
        sealedOnly: !post.sealedOnly,
        refused: false,
        caption: post.sealedOnly
          ? "Open letters are welcome again. The clerk is relieved."
          : "The sign is up: sealed post only. Open letters are sent back.",
      };
    case "clear":
      return {
        ...begin(post.key),
        flown: post.flown,
        caption: "All files are burnt, and the key is back on the string.",
      };
  }
}

/** Milliseconds for each leg. Drawing and clock use the same numbers. */
export const legs: Record<Flight["leg"], number> = {
  down: 1700,
  window: 2000,
  on: 1700,
  back: 1300,
};
export const KEY_TIME = 1800;

/* ---- The clerk ---- */

export type Mood = "waits" | "reads" | "thrilled" | "puzzled";

/** `reading` is what he could really read, or null. */
export function clerk(
  post: Post,
  reading: string | null,
): { mood: Mood; text: string } {
  const [letter, before] = post.letters;
  if (post.refused)
    return {
      mood: "waits",
      text: "Rules are rules. I only saw it for a second.",
    };
  if (!letter)
    return { mood: "waits", text: "Slow day. Send me something to read." };
  if (letter.kid !== null) {
    if (reading !== null)
      return {
        mood: "thrilled",
        text: `Sealed! But I have this key. “${short(reading)}” Lovely.`,
      };
    if (before && before.kid !== null && before.bytes === letter.bytes)
      return {
        mood: "puzzled",
        text: "Same weight as the last one. Completely different scribbles. The same words twice? You tell me.",
      };
    return {
      mood: "puzzled",
      text: `From: laptop. ${letter.bytes} bytes. Heavy secrets.`,
    };
  }
  const text = reading ?? "";
  switch (letter.kind) {
    case "link":
      return {
        mood: "reads",
        text: "Oh, it’s about tubes! Finally somebody takes an interest in my work.",
      };
    case "recipe":
      return {
        mood: "reads",
        text: "No vanilla? I’d add vanilla. I’ve written it in the margin of my copy.",
      };
    case "password":
      return {
        mood: "thrilled",
        text: "“tuesday-again-4711”. I won’t tell anyone. I’ll just remember it for ever.",
      };
    case "key":
      return {
        mood: "thrilled",
        text: "A key! For me? Let me get those sealed ones out again.",
      };
    case "own":
      if (text.includes("?"))
        return {
          mood: "reads",
          text: `“${short(text)}” Good question. I’d say no.`,
        };
      if (/\d{3}/.test(text))
        return { mood: "thrilled", text: "Numbers! I collect those." };
      if (text.length > 120)
        return {
          mood: "reads",
          text: "I read it twice. The middle is a bit slow.",
        };
      return {
        mood: "reads",
        text: `“${short(text)}” Wait till I tell the others.`,
      };
  }
}

export function short(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > 34 ? `${line.slice(0, 32).trimEnd()}…` : line;
}
