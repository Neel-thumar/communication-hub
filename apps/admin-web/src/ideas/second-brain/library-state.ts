import {
  fileName,
  nameOf,
  reason,
  sort,
  tags,
  titleOf,
  type DrawerId,
} from "./filing";

/** The inbox channel keeps this many messages, like any channel keeps some. */
export const KEEPS = 10;
/** So many files, and he starts sitting on his bookmark. */
export const FULL = 90;

export interface Thought {
  readonly cursor: number;
  readonly text: string;
  /** ISO time. */
  readonly at: string;
  /** The idea page it comes from, if it is one of ours. */
  readonly idea?: string | undefined;
}
export interface File extends Thought {
  readonly name: string;
  readonly drawer: DrawerId;
  readonly why: string;
  readonly double: boolean;
}
export interface Job {
  readonly thought: Thought;
  readonly drawer: DrawerId;
  /** The file is written when "files" begins, the bookmark when it ends. */
  readonly phase: "reads" | "goes" | "files";
}
export interface Library {
  readonly inbox: readonly Thought[];
  readonly next: number;
  /** The last cursor he has dealt with, or null when somebody took it. */
  readonly bookmark: number | null;
  /** How many of them are in your pocket. */
  readonly pocket: number;
  readonly files: readonly File[];
  readonly lunch: boolean;
  readonly job: Job | null;
  /** Doubles in a row; he gets faster. */
  readonly streak: number;
  /** Counts the big moments, to start the shower of cards. */
  readonly triumphs: number;
  readonly proud: boolean;
  readonly caption: string;
}
export type Action =
  | { type: "think"; text: string; at: string; idea?: string }
  | { type: "step" }
  | { type: "settle" }
  | { type: "lunch" }
  | { type: "boo" }
  | { type: "steal" }
  | { type: "tidy" }
  | { type: "lamp"; off: boolean }
  | { type: "look"; drawer: DrawerId };

const again = [
  "Again! Great minds.",
  "What a coincidence.",
  "This one feels familiar. Like quality.",
  "In my handwriting, too!",
  "So many thoughts today!",
];

/** What he hasn't seen yet, as far as he can tell. */
export const unread = ({ inbox, bookmark }: Library) =>
  inbox.filter((t) => t.cursor > (bookmark ?? 0));
export const busy = (lib: Library) =>
  !lib.lunch && (lib.job !== null || unread(lib).length > 0);
export const doubles = (lib: Library) =>
  lib.files.filter((f) => f.double).length;

/** How long this moment lasts. */
export function pace({ job, streak, bookmark, files }: Library): number {
  const base = !job ? 350 : { reads: 1300, goes: 850, files: 1500 }[job.phase];
  // Without his bookmark he starts all over, and he's keen.
  const keen = bookmark === null && files.length > 0 ? 0.6 : 1;
  return Math.max(70, Math.round(base * keen * 0.45 ** streak));
}

function file(lib: Library, thought: Thought): File {
  const { drawer, word } = sort(thought.text);
  const old = lib.files.filter((f) => f.cursor === thought.cursor);
  return {
    ...thought,
    drawer,
    name: fileName(thought.text, new Set(lib.files.map((f) => f.name))),
    why: reason(
      drawer,
      word,
      lib.files.filter((f) => f.drawer === drawer && !f.double).length,
    ),
    double: old.length > 0,
  };
}

function step(lib: Library): Library {
  if (!busy(lib)) return lib;
  const { job } = lib;
  if (!job) {
    const thought = unread(lib)[0]!;
    return {
      ...lib,
      proud: false,
      job: { thought, drawer: sort(thought.text).drawer, phase: "reads" },
    };
  }
  if (job.phase === "reads") return { ...lib, job: { ...job, phase: "goes" } };
  if (job.phase === "goes") {
    const done = file(lib, job.thought);
    return {
      ...lib,
      job: { ...job, phase: "files" },
      files: [...lib.files, done],
      streak: done.double ? lib.streak + 1 : 0,
      caption: done.double
        ? `${done.name}. ${again[lib.streak % again.length]!}`
        : `${done.name}. ${done.why}`,
    };
  }
  const next: Library = { ...lib, job: null, bookmark: job.thought.cursor };
  if (unread(next).length > 0) return next;
  if (lib.streak < 3) return { ...next, streak: 0 };
  return {
    ...next,
    streak: 0,
    proud: true,
    triumphs: lib.triumphs + 1,
    caption: `${lib.streak} new files in one go! My best day so far. I’ve made a new bookmark, too.`,
  };
}

export function run(lib: Library, action: Action): Library {
  switch (action.type) {
    case "think": {
      const text = action.text.trim();
      if (!text)
        return { ...lib, caption: "An empty card. Deep. But I can’t file it." };
      const thought: Thought = {
        cursor: lib.next,
        text,
        at: action.at,
        idea: action.idea,
      };
      const inbox = [...lib.inbox, thought];
      const lost = inbox
        .slice(0, -KEEPS)
        .some((t) => !lib.files.some((f) => f.cursor === t.cursor));
      const waiting = unread({ ...lib, inbox }).length;
      return {
        ...lib,
        inbox: inbox.slice(-KEEPS),
        next: lib.next + 1,
        proud: false,
        caption: lost
          ? `Too full. The inbox keeps ${KEEPS}, and the oldest one fell out before anybody read it.`
          : lib.lunch
            ? `It waits in the inbox. ${waiting === 1 ? "One is" : `${waiting} are`} waiting now.`
            : lib.job
              ? "One moment. I only have two hands. They’re big, but still."
              : "Ah. Let me see.",
      };
    }
    case "step":
      return step(lib);
    case "settle": {
      let now = lib;
      while (busy(now)) now = step(now);
      return now;
    }
    case "lunch":
      return lib.lunch
        ? {
            ...lib,
            lunch: false,
            caption:
              unread(lib).length > 0
                ? lib.bookmark === null
                  ? "Back. Now, where was I? No bookmark. From the beginning, then!"
                  : "Back. Here’s my bookmark, so I go on right here."
                : "Back. Nobody had a thought? Not one?",
          }
        : {
            ...lib,
            lunch: true,
            job: null,
            streak: 0,
            proud: false,
            caption: "Lunch. Keep thinking, the inbox is open.",
          };
    case "boo":
      if (lib.lunch)
        return {
          ...lib,
          caption: "Nobody there. You’ve frightened a sandwich.",
        };
      if (!lib.job)
        return {
          ...lib,
          proud: false,
          caption: "I’m a mole. I heard you coming on Tuesday.",
        };
      return {
        ...lib,
        job: null,
        streak: 0,
        caption:
          lib.job.phase === "files"
            ? "Aah! It was in the drawer, but not in my bookmark yet. So: once more. Better twice than never."
            : "Aah! I dropped it. No harm done: the bookmark is still in front of it.",
      };
    case "steal": {
      if (lib.bookmark === null)
        return {
          ...lib,
          caption: lib.lunch
            ? "You already have it. He doesn’t know yet."
            : "He hasn’t made a new one yet.",
        };
      if (lib.files.length >= FULL)
        return {
          ...lib,
          caption:
            "He’s sitting on it now. The library is full. Of the same thoughts.",
        };
      return {
        ...lib,
        bookmark: null,
        pocket: lib.pocket + 1,
        job: null,
        streak: 0,
        proud: false,
        caption: lib.lunch
          ? "It’s in your pocket. He’s eating. He has no idea."
          : "Where was I? Where WAS I? Well. From the beginning, then!",
      };
    }
    case "lamp":
      return {
        ...lib,
        caption: lib.lunch
          ? "Nobody minds. Nobody’s here."
          : action.off
            ? "I’m a mole. I hadn’t noticed it was on."
            : "Is it on now? I’ll take your word for it.",
      };
    case "tidy":
      if (doubles(lib) === 0)
        return { ...lib, caption: "No doubles. I never file anything twice." };
      return {
        ...lib,
        files: lib.files.filter((f) => !f.double),
        proud: false,
        streak: 0,
        // Not in the middle of filing something that is gone now.
        job: null,
        caption: "All doubles gone. That was my best work.",
      };
    case "look": {
      const n = lib.files.filter((f) => f.drawer === action.drawer).length;
      return {
        ...lib,
        caption: `${nameOf(action.drawer)}: ${n === 0 ? "empty. Think of something." : n === 1 ? "one file." : `${n} files.`}`,
      };
    }
  }
}

/** The file itself: front matter any notes program reads, then your words. */
export const markdown = (f: File) => `---
title: ${JSON.stringify(titleOf(f.text))}
drawer: ${JSON.stringify(nameOf(f.drawer))}
tags: [${tags(f.text, f.drawer).join(", ")}]
received: ${f.at}
cursor: ${f.cursor}
---

${f.text}

<!-- ${f.why.replace(/--+/g, "-")} -->
`;

export const iso = (time: number) =>
  new Date(time).toISOString().replace(/\.\d+Z$/, "Z");
const early = [
  "Boat?",
  "call mum",
  "WHO HAS MY PEN",
  "7 spoons, 4 drawers",
  "invoice the pigeon",
  "why are there no blue foods",
  "snow is just shy rain",
];
/** Five are filed already, he has just picked up the sixth, one waits. */
export const begin = (now: number): Library => {
  const inbox = early.map((text, i) => ({
    cursor: 1041 + i,
    text,
    at: iso(now - (early.length - i) * 97_000),
  }));
  const filed = run(
    {
      inbox: inbox.slice(0, 5),
      next: 1048,
      bookmark: 1040,
      pocket: 0,
      files: [],
      lunch: false,
      job: null,
      streak: 0,
      triumphs: 0,
      proud: false,
      caption: "",
    },
    { type: "settle" },
  );
  return { ...filed, inbox, caption: "Ah. Let me see." };
};

/** The pile: what the other pages on this shelf were thinking. */
export const pile: readonly { text: string; idea: string }[] = [
  { text: "never tell Kevin", idea: "private-messenger" },
  { text: "who counts the hens when I’m away", idea: "home-control" },
  { text: "wifi: tuesday-again-4711", idea: "handoff" },
  { text: "SO CLOSE!!", idea: "game-lobby" },
  { text: "the bread doesn’t need me", idea: "job-notifier" },
  { text: "can I stamp that?", idea: "approval-inbox" },
  { text: "a submarine, but shy", idea: "fleet-telemetry" },
  { text: "standing ovation", idea: "chatops" },
  { text: "how many left socks does a man need", idea: "support-widget" },
  { text: "send Grandma the goose", idea: "photo-frame" },
  { text: "a warm server is not a sleepy server", idea: "server-pager" },
  { text: "bath now, answer later", idea: "dinner-bell" },
  { text: "three robots, one solo", idea: "agent-war-room" },
  { text: "a moth in a hat wouldn’t lie", idea: "audit-notary" },
  { text: "fetch the logs, good computer", idea: "terminal-remote" },
];
