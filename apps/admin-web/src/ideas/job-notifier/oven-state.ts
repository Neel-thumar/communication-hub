/**
 * One loaf, 42 minutes. It bakes at its own speed; what changes is only how
 * long that feels. In front of the oven a minute takes a second. As soon as
 * nobody looks (outside, in another tab, further down the page) time flies.
 */
export const BAKE = 42;
/** Milliseconds for one minute of baking. */
export const pace = { watched: 1000, away: 200 } as const;

export type End = "done" | "fuse" | "door";
export interface Message {
  readonly id: number;
  readonly end: End;
  readonly minute: number;
  readonly job: string;
  /** Where you were when it came. */
  readonly you: "watching" | "away";
}
export interface Oven {
  readonly job: string;
  readonly minute: number;
  readonly end: End | null;
  /** The power. A tripped fuse ends the job, the wrapper still reports. */
  readonly power: boolean;
  readonly open: boolean;
  readonly place: "kitchen" | "street";
  /** Minutes on foot since the front door. */
  readonly walked: number;
  /** Minutes of being stared at, for this loaf. */
  readonly stared: number;
  /** How far the loaf's patience has gone, 0 to 5. */
  readonly nerves: number;
  /** Its last resort. */
  readonly curtain: boolean;
  readonly messages: readonly Message[];
  readonly caption: string;
}
export type Action =
  | { type: "tick"; looking: boolean }
  | { type: "stare" }
  | { type: "knock" }
  | { type: "leave" }
  | { type: "home" }
  | { type: "door" }
  | { type: "fuse" }
  | { type: "again" }
  | { type: "job"; job: string }
  /** Bakes the rest at once, for reduced motion and hidden tabs. */
  | { type: "finish" };

/** What the loaf says, by nerves. */
export const says = [
  "Hm, hm, hm.",
  "Oh. You’re still here.",
  "Could you not.",
  "I can’t rise with somebody looking.",
  "Do you do this to progress bars too?",
  "Right. I’m turning round.",
] as const;
/** Minutes of staring after which it says the next one. */
const patience = [4, 9, 15, 20, 25];

const log = [
  [0, "kneaded. No comment."],
  [4, "warm in here"],
  [9, "rising"],
  [14, "rising. Emotionally too."],
  [19, "crust: forming opinions"],
  [25, "smell: 3 rooms reached"],
  [31, "golden"],
  [36, "golden. Not brown. Golden."],
  [BAKE, "done. Look at me now."],
] as const;
const last = {
  done: null,
  fuse: "who turned off the",
  door: "a draught. A DRAUGHT.",
} as const;

export interface Line {
  readonly minute: number;
  readonly text: string;
}
/** The command's own output up to now. */
export function output(minute: number, end: End | null): Line[] {
  const lines: Line[] = log
    .filter(([m]) => m <= minute && (m < BAKE || end === "done"))
    .map(([m, text]) => ({ minute: m, text }));
  const final = end && last[end];
  return final ? [...lines, { minute, text: final }] : lines;
}

export const code = { done: 0, fuse: 137, door: 1 } as const;

export const start: Oven = {
  job: "npm run build",
  minute: 6,
  end: null,
  power: true,
  open: false,
  place: "kitchen",
  walked: 0,
  stared: 0,
  nerves: 0,
  curtain: false,
  messages: [],
  caption: "It takes 42 minutes. It takes exactly as long if you look.",
};

function finish(oven: Oven, end: End, looking: boolean): Oven {
  const minute = end === "done" ? BAKE : oven.minute;
  const message: Message = {
    id: (oven.messages[0]?.id ?? 0) + 1,
    end,
    minute,
    job: oven.job.trim() || "bake loaf",
    you: looking ? "watching" : "away",
  };
  return {
    ...oven,
    minute,
    end,
    messages: [message, ...oven.messages].slice(0, 5),
    caption: {
      done: looking
        ? oven.stared > 20
          ? "Done. You watched nearly all of it, and it didn’t get any better."
          : "Done, and your phone says the same. You could have been anywhere."
        : "Done. Nobody watched, and it’s a perfectly good loaf.",
      fuse: "Dark. The job is dead, and your phone still knows: failed, 137, and its last words.",
      door: "You looked too closely, and it sank. Failed with code 1. That’s on the phone too.",
    }[end],
  };
}

export function bake(oven: Oven, action: Action): Oven {
  const baking = oven.end === null;
  switch (action.type) {
    case "tick": {
      if (!baking) return oven;
      const minute = oven.minute + 1;
      const out = oven.place === "street";
      const stared = oven.stared + (action.looking ? 1 : 0);
      const nerves = action.looking
        ? Math.max(oven.nerves, patience.filter((p) => stared >= p).length)
        : oven.nerves;
      const next: Oven = {
        ...oven,
        minute,
        stared,
        nerves,
        walked: oven.walked + (out ? 1 : 0),
        caption:
          nerves > oven.nerves ? `The loaf: “${says[nerves]}”` : oven.caption,
      };
      return minute >= BAKE ? finish(next, "done", action.looking) : next;
    }
    case "finish":
      if (!baking) return oven;
      return finish(
        {
          ...oven,
          walked:
            oven.place === "street"
              ? oven.walked + BAKE - oven.minute
              : oven.walked,
        },
        "done",
        false,
      );
    case "stare": {
      if (!baking)
        return {
          ...oven,
          caption:
            oven.end === "done"
              ? "It likes being looked at now. Go on."
              : "It has nothing to say to you.",
        };
      if (oven.curtain)
        return { ...oven, caption: "You’re staring at a curtain now." };
      const nerves = oven.nerves + 1;
      const line = says[nerves];
      return line
        ? { ...oven, nerves, caption: `The loaf: “${line}”` }
        : {
            ...oven,
            curtain: true,
            caption: "It has hung up a curtain. In an oven. Because of you.",
          };
    }
    case "knock":
      return {
        ...oven,
        caption: baking
          ? "Tock, tock. It heard you the first time."
          : oven.end === "done"
            ? "Tock, tock. It sounds hollow. That’s good, in bread."
            : "Tock, tock. Nothing.",
      };
    case "leave":
      return {
        ...oven,
        place: "street",
        walked: 0,
        caption: baking
          ? "Out. The oven doesn’t mind."
          : "Out for a walk. The bread can look after itself.",
      };
    case "home":
      return {
        ...oven,
        place: "kitchen",
        caption: baking
          ? "Back already? The bread had just relaxed."
          : oven.end === "done"
            ? "It’s still warm. And very pleased with itself."
            : "Oh dear. At least you knew.",
      };
    case "door":
      if (oven.open) return { ...oven, open: false, caption: "Shut." };
      // Until the crust holds, a draught is the end of it.
      if (baking) return { ...finish(oven, "door", true), open: true };
      return {
        ...oven,
        open: true,
        caption:
          oven.end === "done"
            ? "The whole street is jealous. So is the butter."
            : "Yes, it’s as bad as it looked.",
      };
    case "fuse":
      if (!oven.power)
        return {
          ...oven,
          power: true,
          caption: "Light. The job doesn’t come back by itself, though.",
        };
      return baking
        ? { ...finish(oven, "fuse", oven.place === "kitchen"), power: false }
        : {
            ...oven,
            power: false,
            caption: "Dark. The message is already sent, so who cares.",
          };
    case "again":
      return {
        ...start,
        job: oven.job,
        minute: 0,
        place: oven.place,
        messages: oven.messages,
        caption: "New dough, same 42 minutes. Try not looking.",
      };
    case "job":
      return { ...oven, job: action.job };
  }
}
