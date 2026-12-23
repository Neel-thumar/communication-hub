import {
  nameOf,
  nearly,
  scripts,
  type Beat,
  type Mood,
  type Reply,
  type Who,
} from "./kiosk-lines";

/**
 * An afternoon at the kiosk, as plain facts. It copies how a real one works:
 * - a line is a chat channel; the owner made three, a token can't make more;
 * - a line is lent to one customer at a time, who gets only messages newer
 *   than the cursor (`since`) at which they arrived;
 * - the key is the device token: it opens all three lines, so it stays with
 *   the kiosk and never reaches the customer's side;
 * - the kiosk itself limits how fast each customer may write.
 */
export interface Note {
  readonly cursor: number;
  readonly from: Who | "you";
  readonly text: string;
}
export interface Line {
  readonly who: Who | null;
  readonly since: number;
  readonly log: readonly Note[];
  /** Where this customer is in their script. */
  readonly beat: string;
  readonly mood: Mood;
  /** "here" is waiting for you, "leaving" is on the way out. */
  readonly phase: "walking" | "here" | "thinking" | "leaving";
  /** Too many messages: the kiosk takes no more from this customer for now. */
  readonly slow: boolean;
}
export type LineNo = 0 | 1 | 2;
export const lineNos: readonly LineNo[] = [0, 1, 2];

interface Event {
  readonly at: number;
  readonly do: "say" | "leave" | "back" | "cool";
  readonly line?: LineNo;
  readonly who?: Who;
  readonly beat?: string | undefined;
  readonly text?: string | undefined;
  /** The key stayed where it is: that caption matters more than theirs. */
  readonly quiet?: true;
  /** Life going on, not the answer to a press. */
  readonly life?: true;
}

export interface Kiosk {
  readonly now: number;
  /** Quarter turns since the start. Even: a front, odd: a narrow side. */
  readonly turned: number;
  readonly lines: readonly [Line, Line, Line];
  readonly sel: LineNo;
  readonly queue: readonly Who[];
  /** Bought or thrown out; they all come back. */
  readonly away: readonly Who[];
  readonly visits: Readonly<Record<Who, number>>;
  /** The hub counts messages over all channels. */
  readonly cursor: number;
  /** The newest message when you last left each side: what's newer pops in. */
  readonly seen: { readonly front: number; readonly back: number };
  readonly searching: boolean;
  readonly cupboard: "shut" | "open";
  readonly rightSock: boolean;
  readonly sold: number;
  /** These count up, to replay a movement or to pick the next line. */
  readonly keyTries: number;
  readonly keyTakes: number;
  readonly pecks: number;
  readonly words: number;
  readonly snail: number;
  /** Benno is testing his sock. */
  readonly diving: boolean;
  readonly events: readonly Event[];
  readonly caption: string;
}

export type Side = "front" | "back" | "left" | "right";
export type Action =
  | { type: "step" }
  | { type: "again" }
  | {
      type: "turn";
      by: number;
      now: boolean;
    }
  | { type: "pick"; line: LineNo; now: boolean }
  /** From the bath: one of the offered answers, or words of your own. */
  | { type: "reply"; reply: Reply; now: boolean }
  | { type: "write"; text: string; now: boolean }
  | { type: "bye"; now: boolean }
  | { type: "key"; now: boolean }
  /** From the front, in the customer's name. */
  | { type: "ask"; text: string; now: boolean }
  | { type: "search"; now: boolean }
  | { type: "gull"; now: boolean }
  /** On the narrow sides. */
  | { type: "cupboard"; now: boolean }
  | { type: "snail"; now: boolean };

/** What the hub keeps per channel unless you change it. */
export const KEEP = 30;
const THINKS = 1700;
const LEAVES = 2600;
const WALKS = 1500;
const STAYS_AWAY = 11000;
const COOLS = 9000;
const PECKED = 14;
export const PASSED = 3;

export const sideOf = (turned: number): Side =>
  (["front", "left", "back", "right"] as const)[((turned % 4) + 4) % 4]!;

const at = (who: Who, name: string): Beat => scripts[who].beats[name]!;
/** What this customer's own page shows. */
export const visible = (line: Line) =>
  line.log.filter((n) => n.cursor > line.since);
/** Lines whose newest message is a customer's. */
export const waiting = (k: Kiosk) =>
  k.lines.filter(
    (l) => l.who && l.phase === "here" && l.log.at(-1)?.from !== "you",
  ).length;

export function replies(k: Kiosk): readonly Reply[] {
  const line = k.lines[k.sel];
  if (!line.who || line.phase === "leaving" || line.phase === "walking")
    return [];
  const offered = at(line.who, line.beat).replies;
  return line.who === "plum" && k.rightSock && line.beat !== "wrong"
    ? [{ text: "Here. A right sock.", to: "wrong" }, ...offered.slice(-1)]
    : offered;
}

/** On the page when it opens. `older` was said on this line before. */
function first(who: Who, cursor: number, older: readonly Note[] = []): Line {
  const { says, mood } = at(who, "start");
  return {
    who,
    since: cursor - 1,
    log: [...older, { cursor, from: who, text: says }],
    beat: "start",
    mood,
    phase: "here",
    slow: false,
  };
}

export const start: Kiosk = {
  now: 0,
  turned: 0,
  lines: [
    first("plum", 41, [
      { cursor: 37, from: "tilo", text: "Do you sell pairs?" },
      { cursor: 38, from: "you", text: "Come back tomorrow." },
    ]),
    first("klink", 42),
    first("benno", 43),
  ],
  sel: 0,
  queue: ["greta", "tilo"],
  away: [],
  visits: { plum: 1, klink: 1, benno: 1, greta: 0, tilo: 0 },
  cursor: 43,
  seen: { front: 43, back: 43 },
  searching: false,
  cupboard: "shut",
  rightSock: false,
  sold: 0,
  keyTries: 0,
  keyTakes: 0,
  pecks: 0,
  words: 0,
  snail: 0,
  diving: false,
  events: [],
  caption:
    "The kiosk is the chat bubble on your website. In front are your visitors. You are round the back.",
};

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const set = (k: Kiosk, i: LineNo, change: Partial<Line>): Kiosk => ({
  ...k,
  lines: k.lines.map((l, n) => (n === i ? { ...l, ...change } : l)) as [
    Line,
    Line,
    Line,
  ],
});
const later = (k: Kiosk, wait: number, event: Omit<Event, "at">): Kiosk => ({
  ...k,
  events: [...k.events, { ...event, at: k.now + wait }],
});
const without = (k: Kiosk, i: LineNo, what: Event["do"]): Kiosk => ({
  ...k,
  events: k.events.filter((e) => e.line !== i || e.do !== what),
});

function post(k: Kiosk, i: LineNo, from: Note["from"], text: string): Kiosk {
  const cursor = k.cursor + 1;
  const log = [...k.lines[i].log, { cursor, from, text }].slice(-KEEP);
  return { ...set(k, i, { log }), cursor };
}

/** Lends every free line to whoever has waited longest. */
function seat(k: Kiosk): Kiosk {
  let s = k;
  for (const i of lineNos) {
    const [who, ...queue] = s.queue;
    if (s.lines[i].who || !who) continue;
    const beat = s.visits[who] ? "again" : "start";
    s = set(s, i, {
      who,
      since: s.cursor,
      beat,
      mood: "calm",
      phase: "walking",
      slow: false,
    });
    s = { ...s, queue, visits: { ...s.visits, [who]: s.visits[who] + 1 } };
    s = later(s, WALKS, { do: "say", line: i, beat });
  }
  return s;
}

/** The next thing that happens by itself. */
function step(k: Kiosk): Kiosk {
  const next = k.events.reduce<Event | null>(
    (a, b) => (!a || b.at < a.at ? b : a),
    null,
  );
  if (!next) return k;
  let s: Kiosk = {
    ...k,
    now: Math.max(k.now, next.at),
    events: k.events.filter((e) => e !== next),
  };
  if (next.do === "back") {
    const who = next.who!;
    s = {
      ...s,
      away: s.away.filter((w) => w !== who),
      queue: [...s.queue, who],
      diving: s.diving && who !== "benno",
    };
    return seat(s);
  }
  const i = next.line!;
  const line = s.lines[i];
  if (next.do === "cool") return set(s, i, { slow: false });
  if (!line.who) return s;
  const { who } = line;
  if (next.do === "leave") {
    s = set(s, i, { who: null, phase: "here", slow: false });
    s = without(s, i, "cool");
    s = {
      ...s,
      away: [...s.away, who],
      diving: s.diving || (who === "benno" && line.beat === "sold"),
      searching: s.searching && s.sel !== i,
    };
    s = later(s, STAYS_AWAY, { do: "back", who, life: true });
    s = seat(s);
    const now = s.lines[i].who;
    return now
      ? {
          ...s,
          caption: `${nameOf(now)} gets line ${i + 1} now. ${scripts[now].they === "he" ? "His" : "Her"} screen starts empty. Yours still shows what ${nameOf(who)} wrote.`,
        }
      : { ...s, caption: `Line ${i + 1} is free. The next visitor gets it.` };
  }
  // Somebody says something.
  const beat = next.beat ? at(who, next.beat) : undefined;
  s = post(s, i, who, next.text ?? beat!.says);
  s = set(s, i, {
    phase: "here",
    ...(next.beat && { beat: next.beat }),
    ...(beat && { mood: beat.mood }),
  });
  if (line.phase === "thinking" && !next.quiet) {
    const words = s.lines[i].log.at(-1)!.text;
    const got = beat?.buys ? ` ${count(beat.buys, "left sock")} sold.` : "";
    s = { ...s, caption: `${nameOf(who)} answers: “${words}”${got}` };
  }
  if (beat?.buys === undefined) return s;
  s = { ...s, sold: s.sold + beat.buys };
  return later(set(s, i, { phase: "leaving" }), LEAVES, {
    do: "leave",
    line: i,
  });
}

/** You wrote something on the chosen line; they think, then answer. */
function answer(k: Kiosk, text: string, event: Partial<Event>): Kiosk {
  const s = without(post(k, k.sel, "you", text), k.sel, "say");
  return later(set(s, k.sel, { phase: "thinking" }), THINKS, {
    do: "say",
    line: k.sel,
    ...event,
  });
}

/** Why nobody can be written to on this line now, or null. */
function nobody(k: Kiosk): string | null {
  const { who, phase } = k.lines[k.sel];
  if (!who)
    return `Nobody is on line ${k.sel + 1}. You’d be writing to a wall.`;
  if (phase === "leaving") return `Too late. ${nameOf(who)} is already going.`;
  if (phase === "walking")
    return `${nameOf(who)} is still walking up. Let ${scripts[who].they === "he" ? "him" : "her"} say something first.`;
  return null;
}

function turn(k: Kiosk, by: number): Kiosk {
  const from = sideOf(k.turned);
  const turned = k.turned + by;
  const to = sideOf(turned);
  const seen =
    from === "front" || from === "back"
      ? { ...k.seen, [from]: k.cursor }
      : k.seen;
  const landed = k.lines
    .flatMap((l) => (l.who ? visible(l) : []))
    .filter((n) => n.from === "you" && n.cursor > seen.front).length;
  const open = waiting(k);
  const caption = {
    front: landed
      ? `${count(landed, "answer")} landed out here. Each customer sees only their own chat.`
      : "The customers’ side. Pick one and write in their name, then go and answer yourself.",
    back: open
      ? `Your side. The same three chats, read from the bath. ${open === 1 ? "One is" : `${open} are`} waiting for an answer.`
      : "Your side. Everybody has an answer. The water is still warm.",
    left: "From here you see both: customers on one side, you on the other, and between you a wall with a wire.",
    right:
      "The other narrow side. Customers, wall, bath. And a cupboard nobody was meant to see.",
  }[to];
  return { ...k, turned, seen, searching: false, caption };
}

const pecks = ["kk", "kkkkj", "k?"];

function act(k: Kiosk, action: Action): Kiosk {
  const line = k.lines[k.sel];
  const who = line.who;
  const name = who ? nameOf(who) : "";
  switch (action.type) {
    case "step":
    case "again":
      return k;
    case "turn":
      return turn(k, action.by);
    case "pick": {
      const there = k.lines[action.line].who;
      const front = sideOf(k.turned) === "front";
      return {
        ...k,
        sel: action.line,
        searching: false,
        caption: !there
          ? `Line ${action.line + 1} is free. The next visitor gets it.`
          : front
            ? `You are ${nameOf(there)} now. Whatever you write goes through the kiosk to line ${action.line + 1}.`
            : `Line ${action.line + 1}: ${nameOf(there)}. Only this line sees your answer.`,
      };
    }
    case "reply": {
      const no = nobody(k);
      if (no) return { ...k, caption: no };
      if (line.phase === "thinking")
        return { ...k, caption: `${name} is still thinking about that.` };
      if (action.reply.key) {
        const keyTries = k.keyTries + 1;
        // The attempt itself never reaches the channel.
        return {
          ...later(set(k, k.sel, { phase: "thinking" }), THINKS, {
            do: "say",
            line: k.sel,
            text: nearly[Math.min(keyTries, nearly.length) - 1],
            quiet: true,
          }),
          keyTries,
          caption:
            keyTries < 3
              ? "Your kiosk stopped that. It checks every answer for the key, because that key opens all three lines."
              : "Stopped again. You built a kiosk that is wiser than you in the bath.",
        };
      }
      return {
        ...answer(k, action.reply.text, { beat: action.reply.to }),
        rightSock: k.rightSock && action.reply.to !== "wrong",
        caption: `Sent on line ${k.sel + 1}. Walk round if you want to see it land.`,
      };
    }
    case "write": {
      const no = nobody(k);
      if (no) return { ...k, caption: no };
      const { chatter } = scripts[who!];
      return {
        ...answer(k, action.text, { text: chatter[k.words % chatter.length] }),
        words: k.words + 1,
        caption: `Your own words, on line ${k.sel + 1} only. The other two don’t know.`,
      };
    }
    case "bye": {
      if (!who || line.phase === "leaving")
        return { ...k, caption: nobody(k)! };
      let after = without(post(k, k.sel, "you", "Goodbye."), k.sel, "say");
      after = post(after, k.sel, who, scripts[who].parting);
      after = set(after, k.sel, { phase: "leaving", mood: "doubt" });
      return {
        ...later(after, LEAVES, { do: "leave", line: k.sel }),
        caption: `You ended the chat with ${name}. That frees line ${k.sel + 1}. A key can’t make a fourth one.`,
      };
    }
    case "key": {
      const lines = [
        "One key for all three lines. That’s why it hangs back here, over the bath.",
        "On the customers’ side there isn’t even a hook.",
        "If you ever lose it, revoke it in the console and hang up a new one. The old one opens nothing then.",
      ];
      return {
        ...k,
        keyTakes: k.keyTakes + 1,
        caption: lines[k.keyTakes % lines.length]!,
      };
    }
    case "ask": {
      const no = nobody(k);
      if (no) return { ...k, caption: no };
      if (line.slow)
        return {
          ...k,
          caption: `Not sent. The kiosk still wants ${name} to slow down. The other two notice nothing.`,
        };
      const after = post(k, k.sel, who!, action.text);
      const log = after.lines[k.sel].log;
      const unanswered =
        log.length - 1 - log.findLastIndex((n) => n.from === "you");
      return {
        ...after,
        caption:
          unanswered > 3
            ? "Nobody answers. You are the one who should, and you’re in the bath. Turn the kiosk round."
            : `Sent as ${name}. It’s on line ${k.sel + 1} and on no other screen out here. Now go round and answer.`,
      };
    }
    case "search": {
      const searching = !k.searching;
      return {
        ...k,
        searching,
        caption: !searching
          ? "Everything is back in its pocket."
          : `This is all that ${who ? `${name}’s` : "a visitor’s"} browser holds. No key. It can’t leak what it never got.`,
      };
    }
    case "gull": {
      const no = nobody(k);
      if (no) return { ...k, caption: no };
      if (line.slow)
        return {
          ...k,
          pecks: k.pecks + 1,
          caption:
            "More pecking, and nothing gets through. The gull blames the keyboard.",
        };
      let after: Kiosk = { ...k, pecks: k.pecks + 1, searching: false };
      for (const text of pecks) after = post(after, k.sel, who!, text);
      after = set(after, k.sel, { slow: true, mood: "doubt" });
      return {
        ...later(after, COOLS, { do: "cool", line: k.sel, life: true }),
        caption: `The gull typed ${PECKED} messages for ${name}. Your kiosk let ${PASSED} through and stopped the rest. Only on this line.`,
      };
    }
    case "cupboard":
      return k.cupboard === "shut"
        ? {
            ...k,
            cupboard: "open",
            caption:
              "So that’s where all the right ones went. Mr Plum must never know.",
          }
        : k.rightSock
          ? {
              ...k,
              caption: "You already have one in your hand. It’s dripping.",
            }
          : {
              ...k,
              rightSock: true,
              caption:
                "You took a right sock. Mr Plum will be delighted. Go and offer it to him.",
            };
    case "snail": {
      const lines = [
        "The snail is on its way to you with a message. It isn’t using the wire.",
        "The wire goes to Linkwell. Only the kiosk calls there, never a customer’s browser.",
        `It has moved while you were turning. ${count(Math.abs(k.turned), "quarter turn")} so far.`,
      ];
      return {
        ...k,
        snail: k.snail + 1,
        caption: lines[k.snail % lines.length]!,
      };
    }
  }
}

const nextOf = (k: Kiosk, life: boolean) =>
  k.events.filter((e) => life || !e.life);

/** Milliseconds until something happens by itself, or null. */
export const pace = (k: Kiosk): number | null =>
  k.events.length
    ? Math.max(0, Math.min(...k.events.map((e) => e.at)) - k.now)
    : null;

function finish(k: Kiosk, life: boolean): Kiosk {
  let after = k;
  for (let i = 0; i < 40 && nextOf(after, life).length; i++)
    after = step(after);
  return after;
}

export function play(k: Kiosk, action: Action): Kiosk {
  if (action.type === "step") return step(k);
  if (action.type === "again")
    return {
      ...start,
      // A multiple of four, so the kiosk doesn't unwind every turn it made.
      turned: Math.round(k.turned / 4) * 4,
      caption: "Everybody is back in line, and the water is hot again.",
    };
  if (!action.now) return act(k, action);
  // Nothing moves by itself then: first what was still open, then this press
  // with everything that follows from it.
  return finish(act(finish(k, true), action), false);
}
