import { moans, scenes, temptation } from "./ward-lines";

/**
 * The rules of the ward, no React. Montague is a server; the bird is the
 * script that runs on him. Every minute she writes one snapshot (json channel
 * "vitals"). A value over the mark makes one message (chat channel "ward"),
 * and that value may not call again until it is GAP below the mark. She
 * answers exactly one word. Nothing here talks to the API.
 */
export const KEEPS = 30; // snapshots, the hub's own default
export const CHAT = 6; // the toy's chat; a real channel keeps 30
export const GAP = 5;
const FULL = 14; // his own nightly scribbles, then cron rotates them
const JUNK = [0, 9, 20]; // what is still under the pillow
const BASE = 40;

export type Act =
  | "eat"
  | "full"
  | "run"
  | "tell"
  | "forgot"
  | "turn"
  | "tempted"
  | "away"
  | "back"
  | "read"
  | "found"
  | "dropped"
  | "woken";
export type Level = "proud" | "hint" | "dying" | "will" | "nothing" | "brave";
export type Gauge = "disk" | "mem" | "load";
export const gauges: readonly Gauge[] = ["disk", "mem", "load"];

export interface Snapshot {
  readonly minute: number;
  /** null: he was off, so nobody wrote anything. */
  readonly values: Readonly<Record<Gauge, number>> | null;
  readonly failed: boolean;
}
export interface Note {
  readonly id: number;
  readonly minute: number;
  readonly from: "you" | "montague";
  readonly text: string;
  readonly alarm?: boolean;
  /** The question it answers. */
  readonly to?: string;
}

export interface Ward {
  readonly minute: number;
  readonly own: number;
  readonly fed: number;
  readonly junk: number;
  readonly mem: number;
  readonly load: number;
  readonly laps: number;
  readonly telling: boolean;
  readonly cron: boolean;
  /** Minutes until he is up again. */
  readonly off: number;
  /** Minutes since the last restart; null is "since 2009". */
  readonly up: number | null;
  readonly mark: number;
  /** The other, worse script: calls every minute. */
  readonly nag: boolean;
  /** Who has already called, and has to recover first. */
  readonly called: Readonly<Record<Gauge | "cron", boolean>>;
  readonly question: Note | null;
  readonly chat: readonly Note[];
  readonly chart: readonly Snapshot[];
  readonly ids: number;
  readonly act: { readonly name: Act; readonly left: number } | null;
  readonly line: string;
  /** How often each scene was played. */
  readonly played: Readonly<Partial<Record<Act, number>>>;
  readonly ignored: number;
  readonly stomps: number;
  readonly caption: string;
}

export type Action =
  | { type: "step" }
  | { type: "reset" }
  | { type: "mark"; mark: number; now: boolean }
  | { type: "ask"; text: string; now: boolean }
  | { type: Deed; now: boolean };
export type Deed =
  | "feed"
  | "run"
  | "tell"
  | "clock"
  | "rotate"
  | "nose"
  | "pillow"
  | "nag"
  | "minute";

export const disk = (w: Ward) =>
  Math.min(100, BASE + JUNK[w.junk]! + w.own + w.fed);
export const values = (w: Ward) => ({
  disk: disk(w),
  mem: w.mem,
  load: w.load,
});
export const peak = (w: Ward) => Math.max(disk(w), w.mem, w.load);
export function level(w: Ward): Level {
  const p = peak(w);
  if (p >= 98) return "brave";
  if (p >= 90) return "nothing";
  if (p >= 80) return "will";
  if (p >= 70) return "dying";
  return p >= 60 ? "hint" : "proud";
}
/** The night starts at 03:00; earlier minutes are negative. */
export function time(minute: number) {
  const m = (minute + 3 * 60 + 24 * 60) % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
export const cores = (load: number) => (load / 25).toFixed(1);
const uptime = (w: Ward) =>
  w.up === null ? "5,934 days" : `${w.up} ${w.up === 1 ? "minute" : "minutes"}`;

/** An earlier half hour, so the chart has something to say at once. */
const before = Array.from({ length: KEEPS }, (_, i): Snapshot => ({
  minute: i,
  values: {
    disk: 60 + (i < 16 ? Math.floor(i / 2) + 6 : Math.floor((i - 16) / 2) + 3),
    mem: 42 + ((i * 5) % 4),
    load: 8 + ((i * 7) % 5) + (i > 6 && i < 11 ? 24 - Math.abs(i - 8) * 6 : 0),
  },
  failed: false,
}));

export const start: Ward = {
  minute: KEEPS - 1,
  own: 9,
  fed: 0,
  junk: 2,
  mem: 44,
  load: 9,
  laps: 0,
  telling: false,
  cron: true,
  off: 0,
  up: null,
  mark: 90,
  nag: false,
  called: { disk: false, mem: false, load: false, cron: false },
  question: null,
  chat: [
    {
      id: 1,
      minute: -108,
      from: "montague",
      alarm: true,
      text: "disk 90%. The mark is 90%.",
    },
    { id: 2, minute: -107, from: "you", text: "are you ok?" },
    { id: 3, minute: 2, from: "you", text: "status" },
    {
      id: 4,
      minute: 2,
      from: "montague",
      to: "status",
      text: "disk 67%, memory 44%, load 0.4 of 4. Nothing failed. Up 5,934 days.",
    },
  ],
  chart: before,
  ids: 4,
  act: null,
  line: moans.hint[0]!,
  played: {},
  ignored: 0,
  stomps: 0,
  caption:
    "Montague is an old server. The bird is a small script: every minute she writes his numbers on the chart.",
};

function post(w: Ward, note: Omit<Note, "id" | "minute">): Ward {
  const id = w.ids + 1;
  return {
    ...w,
    ids: id,
    chat: [...w.chat, { ...note, id, minute: w.minute }].slice(-CHAT),
  };
}

function scene(w: Ward, name: Exclude<Act, "tempted">, left = 2): Ward {
  const n = w.played[name] ?? 0;
  const lines = scenes[name];
  return {
    ...w,
    act: { name, left },
    line: lines[n % lines.length]!,
    played: { ...w.played, [name]: n + 1 },
  };
}

/** She looks him over, writes it down, and calls if she has to. */
function round(w: Ward): Ward {
  const now = values(w);
  let next: Ward = {
    ...w,
    chart: [
      ...w.chart,
      { minute: w.minute, values: now, failed: !w.cron },
    ].slice(-KEEPS),
  };
  const called = { ...w.called };
  const news: string[] = [];
  for (const g of gauges) {
    const v = now[g];
    if (v >= w.mark) {
      if (!called[g] || w.nag)
        news.push(
          g === "load"
            ? `load ${cores(v)} of 4`
            : `${g === "mem" ? "memory" : g} ${v}%`,
        );
      called[g] = true;
    } else if (v <= w.mark - GAP) called[g] = false;
  }
  const over = news.length > 0;
  if (!w.cron) {
    if (!called.cron || w.nag) news.push("cron has failed");
    called.cron = true;
  } else called.cron = false;
  next = { ...next, called };
  if (!news.length) return next;
  next = post(next, {
    from: "montague",
    alarm: true,
    text: `${news.join(", ")}.${over ? ` The mark is ${w.mark}%.` : ""}`,
  });
  return {
    ...next,
    stomps: w.stomps + 1,
    caption: w.nag
      ? "And again. This bird calls every minute he is ill. How long until you mute her?"
      : over
        ? `One stomp, one message. She won’t call about it again until it is down to ${w.mark - GAP}%.`
        : "One stomp, one message. She won’t call about cron again until it has worked.",
  };
}

function answer(w: Ward): Ward {
  if (!w.question) return w;
  const late = w.minute - w.question.minute > 1;
  const v = values(w);
  const told = post(w, {
    from: "montague",
    to: w.question.text,
    text: `disk ${v.disk}%, memory ${v.mem}%, load ${cores(v.load)} of 4. ${w.cron ? "Nothing failed" : "cron failed"}. Up ${uptime(w)}.`,
  });
  return {
    ...(w.act ? told : scene(told, "read", 3)),
    question: null,
    caption: late
      ? "Your question waited in the channel while he was off. Now somebody is there to read it."
      : level(w) === "brave" || level(w) === "nothing"
        ? "He says he’s fine. She says the number."
        : "The one word she knows. She answers with numbers and leaves out the sighing.",
  };
}

function minute(w: Ward): Ward {
  let n: Ward = { ...w, minute: w.minute + 1 };
  if (n.off > 0) {
    n = {
      ...n,
      off: n.off - 1,
      chart: [
        ...n.chart,
        { minute: n.minute, values: null, failed: false },
      ].slice(-KEEPS),
    };
    return n.off > 0 ? n : scene({ ...n, up: 0 }, "woken", 4);
  }
  if (n.up !== null) n = { ...n, up: n.up + 1 };

  const act =
    n.act && n.act.left > 1 ? { ...n.act, left: n.act.left - 1 } : null;
  const was = n.act?.name;
  n = { ...n, act };
  if (!act && was === "tempted")
    n = scene(n, n.ignored % 4 === 0 ? "back" : "away", 3);

  // Logs grow by themselves. cron tidies them up, if there is a cron.
  if (disk(n) < 100 && (!n.cron || n.minute % 2 === 0))
    n = { ...n, own: n.own + 1 };
  if (n.cron && n.own >= FULL) {
    n = { ...n, own: 0 };
    if (!n.act && !n.telling && !n.laps) n = scene(n, "turn", 2);
  }

  if (n.laps > 0) {
    n = { ...n, laps: n.laps - 1, load: Math.min(98, n.load + 26) };
  } else
    n = {
      ...n,
      load: n.load > 20 ? n.load - 9 : 8 + ((n.minute * 7) % 5),
    };

  if (n.telling) {
    n = { ...n, mem: Math.min(100, n.mem + 7) };
    if (n.mem >= 100) {
      // Out of memory: the kernel ends something, and it never asks which.
      const had = n.cron;
      n = scene(
        { ...round(n), telling: false, mem: 38, cron: false },
        "forgot",
        3,
      );
      return {
        ...n,
        caption: had
          ? "Memory full. The system threw something out to make room, and it was cron. Now nobody tidies his logs."
          : "Memory full. The system wanted to throw something out, but cron was already on the floor.",
      };
    }
  }

  // A line stays for a few minutes.
  if (!n.act) {
    if (n.laps > 0)
      n = { ...n, line: scenes.run[n.minute % scenes.run.length]! };
    else if (n.telling && n.minute % 3 === 0)
      n = {
        ...n,
        line: scenes.tell[Math.floor(n.minute / 3) % scenes.tell.length]!,
      };
    else if (
      !n.telling &&
      (was !== undefined || level(n) !== level(w) || n.minute % 4 === 0)
    ) {
      const lines = moans[level(n)];
      n = { ...n, line: lines[Math.floor(n.minute / 4) % lines.length]! };
    }
  }
  return round(n);
}

const step = (w: Ward) => (w.question && !w.off ? answer(w) : minute(w));

/** Milliseconds until the next step. */
export const pace = (w: Ward) => (w.question && !w.off ? 700 : 1400);

function ask(w: Ward, raw: string): Ward {
  const text = raw.trim().slice(0, 80);
  if (!text)
    return { ...w, caption: "Nothing to send. Try the word “status”." };
  const sent = post(w, { from: "you", text });
  if (text.toLowerCase() === "status")
    return {
      ...sent,
      question: sent.chat.at(-1)!,
      caption: w.off
        ? "Sent. It waits in the channel: he’s off, and the bird with him."
        : "Sent. She heard her word.",
    };
  if (w.off)
    return { ...sent, caption: "Sent. When he’s back, she’ll ignore it." };
  const ignored = w.ignored + 1;
  return {
    ...sent,
    ignored,
    act: { name: "tempted", left: 2 },
    line: temptation(text.toLowerCase()),
    caption:
      ignored % 4 === 0
        ? "Four things she doesn’t know. He has turned his back on both of you."
        : /[;&|`$]|sudo|rm /.test(text)
          ? `“${text}” is just text to her. It’s never run as a command. No answer.`
          : `He’d love to. But her list has one word, and it isn’t “${text}”. No answer.`,
  };
}

function act(w: Ward, deed: Deed): Ward {
  const had = disk(w);
  switch (deed) {
    case "minute":
      return w;
    case "nag":
      return {
        ...w,
        nag: !w.nag,
        caption: w.nag
          ? "Back to one stomp per illness. You may answer the phone again."
          : "Now she calls every minute, as long as something is over the mark. Make him ill and see.",
      };
    case "feed":
      if (w.off)
        return {
          ...w,
          caption: "He’s off. Nobody writes logs while he’s off.",
        };
      if (had >= 100)
        return {
          ...scene(w, "full"),
          caption: "The disk is full. The logs bounce off, and he smiles.",
        };
      return {
        ...scene({ ...w, fed: w.fed + Math.min(8, 100 - had) }, "eat"),
        caption:
          had + 8 >= 98
            ? "Full to the brim. Notice how brave he is all of a sudden."
            : had + 8 >= w.mark
              ? "He ate it. That puts his disk over the mark."
              : "He ate it. Logs go to the disk, and the disk is his belly.",
      };
    case "run":
      if (w.off)
        return { ...w, caption: "He’s off. Load zero, the healthy way." };
      return {
        ...w,
        act: null,
        laps: 6, // set, not added
        line: scenes.run[w.minute % scenes.run.length]!,
        caption: w.telling
          ? "Laps, and he won’t stop talking. Load and memory go up together."
          : "Round the bed he goes. Load climbs now, and comes down by itself later.",
      };
    case "tell":
      if (w.off) return { ...w, caption: "He’s off. For once, no stories." };
      if (w.telling)
        return {
          ...w,
          telling: false,
          line: "I hadn’t finished.",
          act: { name: "away", left: 2 },
          caption:
            "The story stops, but he keeps all of it in memory. Only a restart gets it out.",
        };
      return {
        ...scene(w, "tell"),
        telling: true,
        caption:
          "He remembers. Everything. Watch his nightcap: that’s his memory.",
      };
    case "clock": {
      if (w.cron)
        return {
          ...scene({ ...w, cron: false }, "dropped"),
          ...(w.off ? { act: w.act, line: w.line } : {}),
          caption:
            "The clock is cron: it tidies his logs every night. Now it’s on the floor, and the logs only grow.",
        };
      return {
        ...w,
        cron: true,
        caption: "The clock runs again. He’ll tidy his own logs from now on.",
      };
    }
    case "rotate":
      if (w.off)
        return {
          ...w,
          caption: "He’s off. You can’t turn him over, he’s heavy.",
        };
      return {
        ...scene({ ...w, own: 0, fed: Math.max(0, w.fed - 24) }, "turn"),
        caption:
          w.own + w.fed < 5
            ? "Nothing left to rotate. He turns over anyway, for the attention."
            : "Logs rotated: the old ones are packed small or thrown out. He can breathe.",
      };
    case "nose":
      if (w.off)
        return { ...w, caption: "He’s already starting. Give him a moment." };
      return {
        ...w,
        off: 3,
        act: null,
        laps: 0,
        telling: false,
        load: 30,
        mem: 30,
        cron: true,
        caption: `Restarting. The bird runs on him, so she’s off too. No numbers, no calls.${
          w.up === null ? " And 5,934 days of uptime, gone." : ""
        }`,
      };
    case "pillow":
      if (w.off || w.junk === 0)
        return {
          ...w,
          caption: w.junk
            ? "You reach under the pillow. Better wait until he can be embarrassed."
            : "Only feathers now. Somebody has learned something.",
        };
      return {
        ...scene({ ...w, junk: w.junk - 1 }, "found", 3),
        caption:
          w.junk === 2
            ? "Under the pillow: backup_final.tar, from 2011. 11% of his disk. Is that a second one?"
            : "backup_final_REALLY_final.tar. Another 9%. Every server has a pillow.",
      };
  }
}

export function play(w: Ward, action: Action): Ward {
  if (action.type === "step") return step(w);
  if (action.type === "reset")
    return {
      ...start,
      caption: "A fresh night. He remembers nothing, and is offended anyway.",
    };
  let next: Ward;
  if (action.type === "mark") {
    const mark = Math.max(50, Math.min(100, Math.round(action.mark)));
    if (mark === w.mark) return w;
    next = {
      ...w,
      mark,
      caption:
        mark >= 98
          ? `Call at ${mark}%. By then there’s nothing left to save.`
          : mark <= 60
            ? `Call at ${mark}%. She’ll ring you about his breakfast.`
            : `She calls when something reaches ${mark}%, and again only after it was down to ${mark - GAP}%.`,
    };
  } else
    next = action.type === "ask" ? ask(w, action.text) : act(w, action.type);
  // Nothing moves by itself: one minute goes by with each press.
  if (action.now) {
    if (next.off) while (next.off) next = minute(next);
    if (next.question) next = answer(next);
    else next = minute(next);
    if (action.type === "run") for (let i = 0; i < 3; i++) next = minute(next);
  }
  return next;
}
