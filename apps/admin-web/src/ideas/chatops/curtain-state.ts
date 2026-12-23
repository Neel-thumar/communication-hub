/**
 * One evening at the theatre is one deploy. The hub only carries messages;
 * the house manager (the deploy script) keeps the rules:
 * - a go counts for one request, and a request is for one exact version;
 * - two different people are needed, not two messages;
 * - silence cancels;
 * - what opens is what was asked for, broken parts included.
 * The intern is a read-only member: the hub refuses him with a 403, so his go
 * never becomes a message at all.
 */
export type Part = "lights" | "set" | "horse" | "music";
export const parts: readonly Part[] = ["lights", "set", "horse", "music"];
export type Person = "ada" | "boris";
export const people: Record<Person, string> = { ada: "Ada", boris: "Boris" };
export type Tests = Readonly<Record<Part, boolean>>;

/** Seconds of the toy; the clock on the page shows ten minutes. */
export const PATIENCE = 20;
/** Lights, set, horse, music, and then the applause. */
export const BEATS = 5;

export interface Line {
  readonly id: number;
  readonly who: string;
  readonly text: string;
  /** What the script made of it. */
  readonly note: string;
  readonly kind: "ok" | "ignored" | "refused";
}
export interface Request {
  readonly id: number;
  readonly version: number;
  readonly go: readonly Person[];
  readonly left: number;
}
export interface Evening {
  readonly no: number;
  readonly friday: boolean;
  readonly tests: Tests;
  readonly version: number;
  readonly phase: "closed" | "show" | "over" | "cancelled";
  readonly beat: number;
  readonly request: Request | null;
  readonly asked: number;
  /** The manager has said no once; asking again means force. */
  readonly insist: boolean;
  readonly intern: number;
  /** Looks through the curtain; odd is not special, it only restarts it. */
  readonly peeks: number;
  readonly log: readonly Line[];
  readonly lines: number;
  readonly caption: string;
}

export const failed = (tests: Tests) => parts.filter((p) => !tests[p]);

const opening = (no: number, broken: Part): Evening => ({
  no,
  friday: false,
  tests: {
    lights: broken !== "lights",
    set: broken !== "set",
    horse: broken !== "horse",
    music: broken !== "music",
  },
  version: 40 + no * 7,
  phase: "closed",
  beat: 0,
  request: null,
  asked: 0,
  insist: false,
  intern: 0,
  peeks: 0,
  log: [],
  lines: 0,
  caption:
    no === 1
      ? "The house is full. Everything passed its test, except the horse."
      : `A new evening. Tonight it’s ${{ lights: "the lights that don’t", set: "the castle that doesn’t", horse: "the horse again that doesn’t", music: "the music that doesn’t" }[broken]} work.`,
});
export const start = opening(1, "horse");

const list = (words: readonly string[]) =>
  words.length < 2
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

const write = (
  e: Evening,
  who: string,
  text: string,
  note: string,
  kind: Line["kind"] = "ok",
): Evening => ({
  ...e,
  lines: e.lines + 1,
  log: [...e.log, { id: e.lines, who, text, note, kind }].slice(-8),
});
const say = (e: Evening, caption: string): Evening => ({ ...e, caption });

/* ---- The show ---- */

const acts: Record<Part, readonly [passed: string, failed: string]> = {
  lights: [
    "The moon rises over the castle.",
    "The moon was a lamp. The lamp failed its test.",
  ],
  set: [
    "The castle stands. The flag goes up.",
    "The castle would like to lie down.",
  ],
  horse: [
    "Enter a horse, noble and in one piece.",
    "Enter a horse. And, from the other side, the rest of the horse.",
  ],
  music: [
    "The orchestra plays, and everybody sings.",
    "The orchestra has one note. It is not this one.",
  ],
};

export interface Review {
  readonly stars: number;
  readonly text: string;
}
export function review(tests: Tests): Review {
  const bad = failed(tests);
  switch (bad.join(" ")) {
    case "":
      return {
        stars: 4,
        text: "Everything worked. I was almost disappointed.",
      };
    case "lights":
      return { stars: 2, text: "I am told there was a play." };
    case "set":
      return { stars: 3, text: "The castle lay down. So did I." };
    case "horse":
      return { stars: 3, text: "Two halves of a horse, two great careers." };
    case "music":
      return { stars: 2, text: "One note, held with real courage." };
    case "lights set":
      return { stars: 1, text: "Something fell. I didn’t see what." };
    case "lights horse":
      return { stars: 1, text: "Hooves in the dark, from both sides." };
    case "lights music":
      return { stars: 1, text: "Dark, with a honk. Like my street." };
    case "set horse":
      return { stars: 2, text: "Nothing on this stage stays together." };
    case "set music":
      return { stars: 2, text: "The castle left before the music did." };
    case "horse music":
      return { stars: 2, text: "The back half of the horse sang best." };
    case "lights set horse music":
      return { stars: 5, text: "At last, somebody dares. I wept. Again!" };
    default: {
      const good = parts.find((p) => tests[p])!;
      return {
        stars: 1,
        text: `Only the ${good} came prepared. I shook ${good === "horse" ? "its hoof" : "hands with it"}.`,
      };
    }
  }
}

const things: Record<Part, readonly [string, string]> = {
  lights: ["a moon", "no light at all"],
  set: ["a castle", "a flat castle"],
  horse: ["a horse", "two halves of a horse"],
  music: ["music", "one wrong note"],
};
export const shipped = (tests: Tests) =>
  list(parts.map((p) => things[p][tests[p] ? 0 : 1]));

function next(e: Evening): Evening {
  if (e.phase === "show") {
    const beat = e.beat + 1;
    const part = parts[beat - 1];
    if (part) return say({ ...e, beat }, acts[part][e.tests[part] ? 0 : 1]);
    const bad = failed(e.tests).length;
    const over = write(
      { ...e, beat, phase: "over" },
      "Manager",
      `version ${e.version} is live`,
      "said go: Ada and Boris",
    );
    return say(
      over,
      bad === 4
        ? "Nothing worked, and nobody has ever clapped like this. Don’t learn from it."
        : `Version ${e.version} is live, exactly as you sent it: ${shipped(e.tests)}.`,
    );
  }
  if (!e.request) return e;
  const left = e.request.left - 1;
  if (left > 0) {
    const waiting = { ...e, request: { ...e.request, left } };
    if (left !== PATIENCE / 2) return waiting;
    return say(
      waiting,
      "Five minutes left. Somebody coughs, and now everybody does.",
    );
  }
  return say(
    write(
      { ...e, request: null, phase: "cancelled" },
      "Manager",
      `request ${e.request.id} is cancelled`,
      "not enough go’s in time",
    ),
    "Nobody answered in time, and silence is a no. The show is cancelled. Everybody gets their coat.",
  );
}

/* ---- What you can do ---- */

export type Action =
  | { type: "step" }
  | { type: "next" }
  | { type: "test"; part: Part }
  | { type: "ask" }
  | { type: "go"; who: Person; now: boolean }
  | { type: "intern" }
  | { type: "peek" }
  | { type: "friday" }
  | { type: "wait" };

const names: Record<Part, string> = {
  lights: "The lights",
  set: "The castle",
  horse: "The horse",
  music: "The music",
};

function test(e: Evening, part: Part): Evening {
  if (e.phase === "show")
    return say(e, `Too late to touch the ${part}. There are people on it.`);
  if (e.phase !== "closed")
    return say(e, "This evening is over. Try it on the next one.");
  const passes = !e.tests[part];
  const version = e.version + 1;
  const changed = write(
    {
      ...e,
      version,
      insist: false,
      tests: { ...e.tests, [part]: passes },
      request: null,
    },
    "Workshop",
    `${part} ${passes ? "passed" : "failed"}, version ${version}`,
    "noted",
  );
  if (e.request)
    return say(
      changed,
      `${names[part]} changed, so this is version ${version} now. The question was about ${e.version}. It has to be asked again.`,
    );
  return say(
    changed,
    passes
      ? {
          lights: "New bulb, new test: the lights pass.",
          set: "Four nails and a prayer. The castle passes.",
          horse: "The two halves of the horse are speaking again. It passes.",
          music: "They found the other notes. The music passes.",
        }[part]
      : {
          lights: "You unscrewed one bulb. The lights fail.",
          set: "You took one nail. The castle fails.",
          horse: "You told the front what the back said. The horse fails.",
          music: "You sat on the violin. The music fails.",
        }[part],
  );
}

function ask(e: Evening): Evening {
  if (e.phase !== "closed") return say(e, "Not tonight any more.");
  if (e.request)
    return say(
      e,
      `Asked already. ${2 - e.request.go.length === 1 ? "One more person has" : "Two people have"} to say go.`,
    );
  const bad = failed(e.tests);
  if (bad.length && !e.insist)
    return say(
      { ...e, insist: true },
      `The manager looks at his list. ${bad.length === 4 ? "Nothing passed." : `Failed: ${list(bad.map((p) => (p === "set" ? "castle" : p)))}.`} He won’t ask, unless you insist.`,
    );
  const id = e.asked + 1;
  return say(
    write(
      {
        ...e,
        asked: id,
        insist: false,
        request: { id, version: e.version, go: [], left: PATIENCE },
      },
      "Manager",
      `request ${id}: open with version ${e.version}?${bad.length ? " Forced." : ""}`,
      bad.length ? `failed: ${bad.join(", ")}` : "all tests passed",
    ),
    e.friday
      ? "He asks. On a Friday. He takes off his hat first."
      : `He asks: version ${e.version}, yes or no? Two different people have to say go.`,
  );
}

function go(e: Evening, who: Person): Evening {
  const name = people[who];
  if (e.phase === "show" || e.phase === "over")
    return say(e, `“It’s open, ${name}. You can sit down.”`);
  if (e.phase === "cancelled")
    return say(
      write(e, name, "go", "too late", "ignored"),
      `${name} says go to an empty room. Too late doesn’t count.`,
    );
  if (!e.request)
    return say(
      write(e, name, "go", "nobody asked", "ignored"),
      `${name} says go. Go for what? A go only counts for a question.`,
    );
  if (e.request.go.includes(who))
    return say(
      write(
        e,
        name,
        `go for request ${e.request.id}`,
        "same person",
        "ignored",
      ),
      `${name} says go again, louder. That’s still one person.`,
    );
  const both = [...e.request.go, who];
  const heard = write(
    { ...e, request: { ...e.request, go: both } },
    name,
    `go for request ${e.request.id}`,
    `${both.length} of 2`,
  );
  if (both.length < 2)
    return say(
      heard,
      `${name} says go. That’s one. ${people[who === "ada" ? "boris" : "ada"]} is looking at the ceiling.`,
    );
  return say(
    { ...heard, request: null, phase: "show", beat: 0 },
    "Two people, two go’s. Curtain up!",
  );
}

function intern(e: Evening): Evening {
  const count = e.intern + 1;
  return say(
    write(
      { ...e, intern: count },
      "Pip",
      "GO!!!",
      "403, never reached the channel",
      "refused",
    ),
    count === 1
      ? "Pip shouts GO from the balcony. He may read everything and send nothing: 403."
      : count === 2
        ? "403 again. Pip’s place is read-only. It says so on his chair."
        : "403. Pip has drawn a small crowd, but not a curtain.",
  );
}

function peek(e: Evening): Evening {
  if (e.phase !== "closed") return e;
  const bad = failed(e.tests);
  return say(
    { ...e, peeks: e.peeks + 1 },
    bad.includes("horse")
      ? "You peek. The two halves of the horse are not speaking."
      : bad.includes("music")
        ? "You peek. The singer has cotton in her ears. She knows."
        : bad.includes("set")
          ? "You peek. The castle is held up by a man with a sandwich."
          : bad.includes("lights")
            ? "You peek. It’s dark. Something looks back."
            : "You peek. Everybody is ready, and pretends not to see you.",
  );
}

/** Which part is broken on a new evening. */
const troubles: readonly Part[] = ["horse", "set", "music", "lights"];

function finish(e: Evening): Evening {
  for (let i = 0; i < PATIENCE + BEATS + 1; i++) {
    if (pace(e) === null) break;
    e = next(e);
  }
  return e;
}

export function play(e: Evening, action: Action): Evening {
  switch (action.type) {
    case "step":
      return next(e);
    case "next":
      return opening(e.no + 1, troubles[e.no % 4]!);
    case "test":
      return test(e, action.part);
    case "ask":
      return ask(e);
    case "go": {
      const after = go(e, action.who);
      return action.now && after.phase === "show" ? finish(after) : after;
    }
    case "intern":
      return intern(e);
    case "peek":
      return peek(e);
    case "friday":
      return say(
        { ...e, friday: !e.friday },
        e.friday
          ? "Thursday again. Everybody breathes out."
          : e.phase === "over"
            ? "It was a Friday all along. If something breaks now, everybody has gone home."
            : "It’s Friday evening. The manager looks at you for a long time.",
      );
    // Let the time run out, for people who don't see it running.
    case "wait":
      return e.request ? finish(e) : e;
  }
}

/** Milliseconds to the next step, or null when nothing happens by itself. */
export function pace(e: Evening): number | null {
  if (e.phase === "show") return e.beat === 0 ? 1900 : 2300;
  return e.request ? 1000 : null;
}
