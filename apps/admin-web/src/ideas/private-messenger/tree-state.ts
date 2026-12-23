import {
  aliases,
  badLink,
  confession,
  days,
  hello,
  honestAgain,
  jokes,
  meaning,
  names,
  owlSays,
  refused,
  shownOut,
  signIn,
  spots,
  stories,
} from "./tree-lines";

/**
 * The toy's rules, without React. The ladder is an invitation link and behaves
 * like one: fixed once it's out, counted per person, the same answer for every
 * bad link. Nothing here talks to the API.
 */
export type Visitor = "mo" | "bea" | "ollie" | "pim" | "kevin";
export type Who = Visitor | "you";
export const visitors: readonly Visitor[] = [
  "bea",
  "ollie",
  "mo",
  "pim",
  "kevin",
];
const hasAccount = (who: Visitor) => who === "mo" || who === "bea";

/** The body of POST /channels/{id}/invites. */
export interface Rules {
  readonly audience: "account" | "anyone";
  readonly role: "member" | "readonly";
  readonly ttlDays: number;
  /** null = unlimited */
  readonly maxUses: number | null;
  readonly history: "from_join" | "all";
  readonly requireApproval: boolean;
}
const choices: { [K in keyof Rules]: readonly Rules[K][] } = {
  audience: ["account", "anyone"],
  role: ["member", "readonly"],
  ttlDays: [1, 7, 90],
  maxUses: [1, 3, null],
  history: ["from_join", "all"],
  requireApproval: [false, true],
};

/** ground > foot (asks the owl) > up > waits (for your nod) > in > falls > ground */
export type Place = "ground" | "foot" | "up" | "waits" | "in" | "falls";
export interface Person {
  readonly at: Place;
  readonly role: Rules["role"];
  /** Reads only notes after this one, like the hub's history floor. */
  readonly since: number;
  /** What the ladder promised when it was used. */
  readonly pass: Pick<Rules, "role" | "history" | "requireApproval"> | null;
  /** Counts refusals and picks the next line. */
  readonly tries: number;
}

export interface Note {
  readonly id: number;
  readonly from: Who;
  readonly text: string;
  readonly re?: Who;
  /** Says where the biscuits are. */
  readonly secret?: boolean;
}
export const KEEPS = 8;

interface Todo {
  readonly type: "try" | "check" | "arrive" | "hello" | "eat" | "land";
  readonly who: Visitor;
  readonly ms: number;
  readonly night?: boolean;
}
export interface Bubble {
  readonly who: Who;
  readonly text: string;
}

export interface Tree {
  readonly rules: Rules;
  /** The link can be used, or somebody is still on it. */
  readonly hangs: boolean;
  readonly left: number | null;
  readonly daysLeft: number;
  readonly over: "used" | "expired" | "revoked" | null;
  readonly day: number;
  readonly people: Readonly<Record<Visitor, Person>>;
  /** Oldest first, never more than KEEPS. */
  readonly log: readonly Note[];
  readonly nextId: number;
  readonly joke: number;
  readonly laughs: number;
  /** They are still laughing: until you do something else. */
  readonly merry: boolean;
  readonly spot: number;
  readonly biscuits: boolean;
  readonly crumbs: boolean;
  /** Whose eyes the notes are seen through. */
  readonly eyes: Who;
  readonly ground: Bubble | null;
  readonly house: Bubble | null;
  readonly owl: string | null;
  readonly owlAsked: number;
  readonly nod: { readonly yes: boolean; readonly n: number };
  /** The name in the bark was found. */
  readonly carving: boolean;
  /** Kevin came in as himself: the lights are on and the sign has a new line. */
  readonly kept: boolean;
  /** Kevin tries every new ladder once, if you leave it hanging. */
  readonly lurked: boolean;
  readonly touched: boolean;
  readonly falls: number;
  /** Moustaches lost on the way down. */
  readonly lost: number;
  readonly todo: readonly Todo[];
  readonly caption: string;
}

const down: Person = {
  at: "ground",
  role: "member",
  since: 0,
  pass: null,
  tries: 0,
};
const rules: Rules = {
  audience: "account",
  role: "member",
  ttlDays: 7,
  maxUses: 1,
  history: "from_join",
  requireApproval: false,
};
export const start: Tree = {
  rules,
  hangs: true,
  left: 1,
  daysLeft: 7,
  over: null,
  day: 1,
  people: {
    mo: { ...down, at: "in" },
    bea: down,
    ollie: down,
    pim: down,
    kevin: down,
  },
  log: [
    { id: 1, from: "mo", text: jokes[0].text },
    {
      id: 2,
      from: "you",
      text: "Ha. Biscuits are behind the paint tins.",
      secret: true,
    },
    { id: 3, from: "mo", text: "Nobody tell Kevin." },
  ],
  nextId: 4,
  joke: 0,
  laughs: 0,
  merry: false,
  spot: 0,
  biscuits: true,
  crumbs: false,
  eyes: "you",
  ground: null,
  house: null,
  owl: null,
  owlAsked: 0,
  nod: { yes: true, n: 0 },
  carving: false,
  kept: false,
  lurked: false,
  touched: false,
  falls: 0,
  lost: 0,
  todo: [
    { type: "try", who: "bea", ms: 1400 },
    { type: "try", who: "kevin", ms: 1500 },
  ],
  caption:
    "The rope ladder is an invitation link, good for one person. Bea has it. Kevin read it over her shoulder.",
};

export const isIn = (t: Tree, who: Visitor) => t.people[who].at === "in";
export const inside = (t: Tree) => visitors.filter((who) => isIn(t, who));
export const waiting = (t: Tree) =>
  visitors.filter((who) => t.people[who].at === "waits");
export const honest = (t: Tree) =>
  t.carving || t.people.kevin.tries >= stories.length;
/** Which outfit he wears; the last one is no outfit. */
export const outfit = (t: Tree) =>
  honest(t) ? stories.length : t.people.kevin.tries;
export const alias = (t: Tree, who: Visitor) =>
  who === "kevin" ? aliases[outfit(t)]! : names[who];
/** An unknown grown-up is in: nobody says anything. */
export const awkward = (t: Tree) => isIn(t, "kevin") && !t.kept;
export const canRead = (t: Tree, who: Who, note: Note) =>
  who === "you" || (isIn(t, who) && note.id > t.people[who].since);

const person = (t: Tree, who: Visitor, change: Partial<Person>): Tree => ({
  ...t,
  people: { ...t.people, [who]: { ...t.people[who], ...change } },
});
const first = (t: Tree, ...todo: Todo[]): Tree => ({
  ...t,
  todo: [...todo, ...t.todo],
});
const last = (t: Tree, ...todo: Todo[]): Tree => ({
  ...t,
  todo: [...t.todo, ...todo],
});
const newest = (t: Tree) => t.nextId - 1;

function write(
  t: Tree,
  from: Who,
  text: string,
  more: Pick<Note, "re" | "secret"> = {},
): Tree {
  return {
    ...t,
    nextId: t.nextId + 1,
    house: { who: from, text },
    log: [...t.log, { id: t.nextId, from, text, ...more }].slice(-KEEPS),
  };
}

/** Kevin found the note. Give him a moment. */
function tempt(t: Tree): Tree {
  const knows = t.log.some((n) => n.secret && canRead(t, "kevin", n));
  return awkward(t) &&
    t.biscuits &&
    knows &&
    !t.todo.some((step) => step.type === "eat")
    ? last(t, { type: "eat", who: "kevin", ms: 1700 })
    : t;
}

/** Turned away, declined or thrown out: he comes back as somebody else. */
function away(t: Tree, who: Visitor): Tree {
  return person(t, who, {
    at: "ground",
    pass: null,
    tries: t.people[who].tries + 1,
  });
}

const why = {
  used: "The ladder is used up",
  expired: "The ladder has expired",
  revoked: "You pulled that ladder up",
} as const;

function check(t: Tree, who: Visitor, night = false): Tree {
  const { tries } = t.people[who];
  const name = names[who];
  const wasHonest = who === "kevin" && honest(t);
  const line =
    who !== "kevin"
      ? refused[who][tries % refused[who].length]!
      : !wasHonest
        ? stories[tries]!
        : tries > stories.length
          ? honestAgain
          : confession;
  const usable = t.hangs && t.left !== 0;
  const mayGuest = hasAccount(who) || t.rules.audience === "anyone";
  if (!usable || !mayGuest) {
    return {
      ...away(t, who),
      ground: { who, text: line },
      owl: usable ? signIn : badLink,
      caption: usable
        ? wasHonest
          ? "Kevin has no account, and this ladder is for people who have one. “Anyone” would let him climb."
          : `${night ? "In the night, Kevin tried it. " : ""}This ladder needs an account, and ${name} has none. The ladder isn’t used up by that.`
        : `${why[t.over ?? "used"]}. The owl only says it isn’t valid. Every bad link gets the same answer.`,
    };
  }
  const left = t.left === null ? null : t.left - 1;
  const { role, history, requireApproval } = t.rules;
  return first(
    {
      ...person(t, who, { at: "up", pass: { role, history, requireApproval } }),
      left,
      over: left === 0 ? "used" : t.over,
      owl: null,
      ground: null,
      caption:
        who === "kevin"
          ? `${night ? "In the night, somebody" : "Somebody"} called “${alias(t, who)}” is on your ladder. It works for whoever holds it.`
          : `${name} is on the way up. ${left === null ? "The pegs never run out." : left === 0 ? "That was the last peg." : `${left} ${left === 1 ? "peg" : "pegs"} left.`}`,
    },
    { type: "arrive", who, ms: 1750 },
  );
}

/** Nobody can use it any more. It rolls up once nobody is on it. */
const rollUp = (t: Tree, over: NonNullable<Tree["over"]>): Tree => ({
  ...t,
  hangs: false,
  left: 0,
  over,
});

function join(t: Tree, who: Visitor): Tree {
  const { pass } = t.people[who];
  const role = pass?.role ?? "member";
  const since = pass?.history === "all" ? 0 : newest(t);
  return first(person(t, who, { at: "in", role, since, pass: null }), {
    type: "hello",
    who,
    ms: 750,
  });
}

function arrive(t: Tree, who: Visitor): Tree {
  const rolled = t.hangs && t.left === 0 ? rollUp(t, "used") : t;
  if (!t.people[who].pass?.requireApproval) return join(rolled, who);
  return {
    ...person(rolled, who, { at: "waits" }),
    caption: `“${alias(t, who)}” is waiting for you to say yes. Asking already counts as a use.`,
  };
}

function greet(t: Tree, who: Visitor): Tree {
  if (!isIn(t, who)) return t;
  const { role, since } = t.people[who];
  const older = t.log.filter((n) => n.id <= since).length;
  if (who === "kevin") {
    if (honest(t))
      return {
        ...(role === "member"
          ? write(t, who, "You kept my lights! Hold this.")
          : { ...t, house: { who, text: "Mmf!" } }),
        kept: true,
        laughs: t.laughs + 1,
        merry: true,
        caption:
          "Kevin built this tree house when he was ten. He has repaired his old lights, and the sign.",
      };
    const line = "Hello, fellow children.";
    const said: Tree =
      role === "member"
        ? write(t, who, line)
        : { ...t, house: { who, text: "Mmf mmf mortgage." } };
    return tempt({
      ...said,
      caption:
        since === 0
          ? "A grown-up is in, and he can read every old note. Press his face and open the hatch."
          : "A grown-up is in. Everybody is suddenly very quiet. Press his face and open the hatch.",
    });
  }
  const name = names[who];
  if (role === "readonly")
    return {
      ...t,
      house: { who, text: "Mmf." },
      caption: `${name} is in, with a toffee. Reading works. Sending gets a 403: read-only.`,
    };
  const lines = hello[who];
  if (since === 0)
    return {
      ...write(t, who, lines.caughtUp),
      caption: `${name} is in, and has read all ${t.log.length} notes that were still there.`,
    };
  const asks = write(t, who, lines.missed);
  const answers = who !== "mo" && isIn(t, "mo") && !awkward(t);
  const by: Who = answers && t.people.mo.role === "member" ? "mo" : "you";
  return {
    ...write(asks, by, lines.answer, { re: who }),
    house: { who, text: lines.missed },
    laughs: t.laughs + 1,
    merry: true,
    caption: `${name} is in, but sees nothing from before. ${older} older ${older === 1 ? "note" : "notes"} hidden.`,
  };
}

function step(t: Tree): Tree {
  const [now, ...todo] = t.todo;
  if (!now)
    // Nobody else came, so he takes his chance.
    return lurks(t) ? approach({ ...t, lurked: true }, "kevin") : t;
  const rest = { ...t, todo };
  const { who } = now;
  switch (now.type) {
    case "try":
      return approach(rest, who);
    case "check":
      return check(rest, who, now.night);
    case "arrive":
      return arrive(rest, who);
    case "hello":
      return greet(rest, who);
    case "eat":
      return awkward(rest)
        ? {
            ...rest,
            biscuits: false,
            crumbs: true,
            house: { who, text: "What biscuits?" },
            caption:
              "Kevin has read where the biscuits were. Were. There are crumbs in the moustache.",
          }
        : rest;
    case "land":
      return {
        ...away(rest, who),
        ground: {
          who,
          text:
            who === "kevin"
              ? t.kept
                ? "Fair enough. Leave the lights on."
                : "Ow. My back. My ten-year-old back."
              : shownOut[who],
        },
      };
  }
}

const lurks = (t: Tree) =>
  t.touched &&
  !t.lurked &&
  !t.kept &&
  t.hangs &&
  t.left !== 0 &&
  t.people.kevin.at === "ground";

/** Milliseconds until something happens by itself, or null. */
export const pace = (t: Tree): number | null =>
  t.todo[0]?.ms ?? (lurks(t) ? 9000 : null);

function approach(t: Tree, who: Visitor, night = false): Tree {
  if (t.people[who].at !== "ground") return t;
  return last(
    { ...person(t, who, { at: "foot" }), owl: null, ground: null },
    { type: "check", who, ms: 700, night },
  );
}

export type Deed =
  | { type: "turn"; field: keyof Rules }
  | { type: "ladder" }
  | { type: "send"; who: Visitor }
  | { type: "nod"; yes: boolean }
  | { type: "face"; who: Who }
  | { type: "out"; who: Visitor }
  | { type: "joke" }
  | { type: "hide" }
  | { type: "day" }
  | { type: "owl" }
  | { type: "carving" };
export type Action =
  | { type: "step" }
  | { type: "again" }
  /** `now`: nothing moves, finish everything. `after`: ms since the last change. */
  | (Deed & { now: boolean; after: number });

function dropped({ rules: r }: Tree): string {
  const who =
    r.maxUses === null
      ? "as many people as like"
      : r.maxUses === 1
        ? "one person"
        : `${r.maxUses} people`;
  const open = r.audience === "anyone" && !r.requireApproval;
  return `Down it goes: good for ${who}, for ${days(r.ttlDays)}. ${
    open
      ? "Pick somebody, or Kevin will."
      : "Pick somebody on the ground to climb it."
  }`;
}

function turn(t: Tree, field: keyof Rules): Tree {
  const options = choices[field] as readonly unknown[];
  const next = options[(options.indexOf(t.rules[field]) + 1) % options.length];
  const changed = { ...t.rules, [field]: next } as Rules;
  const live = t.hangs && t.left !== 0;
  return {
    ...(live ? rollUp(t, "revoked") : t),
    rules: changed,
    caption: live
      ? `A link can’t be changed once it’s out, so you pulled it up. ${meaning(changed, field)}`
      : meaning(changed, field),
  };
}

function send(t: Tree, who: Visitor): Tree {
  const { at } = t.people[who];
  if (at === "ground")
    return {
      ...approach(t, who),
      caption: `${names[who]} shows the link to the owl.`,
    };
  return {
    ...t,
    caption:
      at === "in"
        ? `${names[who]} is already up there. Press the face in the house to see more.`
        : at === "waits"
          ? `${names[who]} is hanging under the floor, waiting for your nod.`
          : `${names[who]} is on the way.`,
  };
}

function nod(t: Tree, yes: boolean): Tree {
  const who = waiting(t)[0];
  if (!who) return { ...t, caption: "Nobody is waiting." };
  const nodded = { ...t, nod: { yes, n: t.nod.n + 1 } };
  if (yes)
    return {
      ...join(nodded, who),
      caption: `You nodded. “${alias(t, who)}” is in.`,
    };
  return first(
    {
      ...person(nodded, who, { at: "falls" }),
      falls: t.falls + 1,
      lost: t.lost + Number(who === "kevin" && !honest(t)),
      caption: `“Your request was declined.” ${names[who]} goes down the short way.`,
    },
    { type: "land", who, ms: 1000 },
  );
}

function out(t: Tree, who: Visitor): Tree {
  if (!isIn(t, who)) return { ...t, eyes: "you" };
  const live = t.hangs && t.left !== 0;
  return first(
    {
      ...person(t, who, { at: "falls" }),
      eyes: "you",
      house: null,
      falls: t.falls + 1,
      lost: t.lost + Number(who === "kevin" && !honest(t)),
      caption: hasAccount(who)
        ? `${names[who]} is out. To come back it takes ${live ? "a ladder, and yours still hangs" : "a new ladder"}.`
        : `${names[who]} is out, and that guest token is dead. ${
            live && t.rules.audience === "anyone"
              ? "But your ladder still hangs, and a guest can try again under any name."
              : "A guest can only come back with a new ladder."
          }`,
    },
    { type: "land", who, ms: 1000 },
  );
}

function tellJoke(t: Tree): Tree {
  const joke = (t.joke + 1) % jokes.length;
  const told = {
    ...write(t, "you", jokes[joke]!.text),
    joke,
    laughs: t.laughs + 1,
    merry: true,
  };
  if (awkward(t)) {
    if (t.people.kevin.role === "readonly")
      return {
        ...told,
        caption:
          "Kevin would like to explain it, but he has a toffee. Best toffee ever spent.",
      };
    return {
      ...write(told, "kevin", jokes[joke]!.explained, { re: "you" }),
      laughs: t.laughs,
      merry: false,
      caption: "Kevin explained the joke. Nobody laughed.",
    };
  }
  const all = inside(t);
  const stuck = all.filter((who) => t.people[who].role === "readonly");
  return {
    ...told,
    caption:
      all.length === 0
        ? "You told it to nobody. It was still good."
        : stuck.length > 0
          ? `${stuck.map((who) => names[who]).join(" and ")} would laugh, but with a toffee you can only read.`
          : `${all.length === 1 ? `${names[all[0]!]} laughs` : `${all.length === 2 ? "Both" : `All ${all.length}`} laugh`}. On the ground nobody knows why.`,
  };
}

function hide(t: Tree): Tree {
  const spot = (t.spot + 1) % spots.length;
  const said = write(t, "you", `Biscuits are now ${spots[spot]}.`, {
    secret: true,
  });
  return tempt({
    ...said,
    spot,
    biscuits: true,
    crumbs: false,
    caption: awkward(t)
      ? "You told everybody in the chat. Kevin is in the chat."
      : "Everybody who is in can read that. Who comes later depends on the ladder.",
  });
}

function sleep(t: Tree): Tree {
  const live = t.hangs && t.left !== 0;
  const daysLeft = live ? t.daysLeft - 1 : t.daysLeft;
  const morning = { ...t, day: t.day + 1, daysLeft };
  if (!live)
    return {
      ...morning,
      caption: "A quiet night. No ladder, no visitors.",
    };
  if (daysLeft <= 0)
    return {
      ...rollUp(morning, "expired"),
      caption: "Morning. The last leaf is off, so the ladder rolled itself up.",
    };
  const caption = `Morning. The ladder is good for ${days(daysLeft)} more.`;
  if (t.kept || t.people.kevin.at !== "ground") return { ...morning, caption };
  return {
    ...approach({ ...morning, lurked: true }, "kevin", true),
    caption: `${caption} But it hung there all night.`,
  };
}

function act(t: Tree, deed: Deed): Tree {
  t = { ...t, merry: false };
  switch (deed.type) {
    case "turn":
      return turn(t, deed.field);
    case "ladder": {
      if (t.hangs && t.left !== 0)
        return {
          ...rollUp(t, "revoked"),
          caption:
            "Revoked. It stops working right away. Whoever is in stays in.",
        };
      const fresh: Tree = {
        ...t,
        hangs: true,
        left: t.rules.maxUses,
        daysLeft: t.rules.ttlDays,
        over: null,
        owl: null,
        lurked: false,
      };
      return { ...fresh, caption: dropped(fresh) };
    }
    case "send":
      return send(t, deed.who);
    case "nod":
      return nod(t, deed.yes);
    case "face": {
      const { who } = deed;
      if (who === "you")
        return {
          ...t,
          eyes: "you",
          caption:
            t.eyes === "you"
              ? "That’s you, the owner. The owner can’t leave, only close the whole thing."
              : "Your own eyes again. The owner sees everything that is still there.",
        };
      if (!isIn(t, who)) return t;
      const seen = t.log.filter((n) => canRead(t, who, n)).length;
      return {
        ...t,
        eyes: who,
        caption: `The chat as ${names[who]} sees it: ${seen} of ${t.log.length} notes.`,
      };
    }
    case "out":
      return out(t, deed.who);
    case "joke":
      return tellJoke(t);
    case "hide":
      return hide(t);
    case "day":
      return sleep(t);
    case "owl":
      return {
        ...t,
        owl: owlSays[t.owlAsked % owlSays.length]!,
        owlAsked: t.owlAsked + 1,
        caption:
          "The owl is Linkwell. It knows if a ladder is good. It can’t know who is holding it.",
      };
    case "carving":
      return {
        // Caught in the house: he introduces himself again.
        ...(awkward(t)
          ? first(t, { type: "hello", who: "kevin", ms: 900 })
          : t),
        carving: true,
        caption: t.kept
          ? "KEVIN, AGE 10. He found it too, and pretended to have something in his eye."
          : "Somebody carved this a long time ago: KEVIN, AGE 10. Down on the ground, a man takes off a moustache.",
      };
  }
}

export function play(t: Tree, action: Action): Tree {
  if (action.type === "step") return step(t);
  if (action.type === "again")
    return {
      ...start,
      caption: "Everybody down again, except Mo. Mo lives here.",
    };
  const { now, after, ...deed } = action;
  // Whatever is under way keeps its time, however fast you press.
  const [next, ...rest] = t.todo;
  let ready: Tree = {
    ...t,
    touched: true,
    todo: next ? [{ ...next, ms: Math.max(0, next.ms - after) }, ...rest] : [],
  };
  if (now) ready = finish(ready);
  const done = act(ready, deed as Deed);
  return now ? finish(done) : done;
}

function finish(t: Tree): Tree {
  for (let i = 0; i < 60 && t.todo.length > 0; i++) t = step(t);
  return t;
}
