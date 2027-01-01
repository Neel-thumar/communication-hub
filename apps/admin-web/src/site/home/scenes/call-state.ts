/* The call in the Call scene: pure rules, no timers and no clock of its own. */

/** What helpers can be sent to do. */
export const jobs = ["test", "file", "disk"] as const;
export type Job = (typeof jobs)[number];

interface Lines {
  /** What you say. */
  ask: string;
  /** The answer at once, while a helper runs off. */
  sent: string;
  /** The answer when the helper is done. */
  done: string;
}
export const script: Record<Job, Lines> = {
  test: {
    ask: "Fix the failing test.",
    sent: "On it. I’ve sent the one with the spanner.",
    done: "The test passes. It was a comma.",
  },
  file: {
    ask: "Find my tax file.",
    sent: "Somebody’s looking. What else?",
    done: "We found four. All of them are called final.",
  },
  disk: {
    ask: "Why is the disk full?",
    sent: "Good question. We’re opening the cupboard now.",
    done: "It’s screen recordings. Mostly of you looking for a file.",
  },
};
export const risky = {
  ask: "Delete the old project.",
  answer: "Not on a spoken word. I’ve put a button in our chat.",
};

/** How long one spoken word takes, in ms. Call.css shows words at this pace. */
export const WORD_MS = 190;

export interface Line {
  id: number;
  who: "you" | "it";
  text: string;
  /** When it was said, to know how far it got. */
  at: number;
}
export interface Call {
  phase: "idle" | "ringing" | "talking" | "over";
  jobs: Record<Job, "ready" | "out" | "done">;
  /** The button in the chat for what can't be undone. */
  card: "none" | "shown" | "locked";
  lines: Line[];
}
export type Action = { now: number } & (
  | { type: "call" | "pickup" | "risky" | "card" | "hangup" }
  | { type: "ask" | "done"; job: Job }
);

export const start: Call = {
  phase: "idle",
  jobs: { test: "ready", file: "ready", disk: "ready" },
  card: "none",
  lines: [],
};

export const helpersOut = (call: Call) =>
  jobs.filter((job) => call.jobs[job] === "out").length;

/** It stops in the middle of its sentence when you start to speak. */
function hush(line: Line, now: number): Line {
  const words = line.text.split(" ");
  const heard = Math.max(1, Math.floor((now - line.at) / WORD_MS));
  if (line.who === "you" || heard >= words.length) return line;
  const said = words
    .slice(0, heard)
    .join(" ")
    .replace(/[.,?]$/, "");
  return { ...line, text: `${said}—` };
}

function speak(call: Call, now: number, you: string | null, it: string): Call {
  const last = call.lines.at(-1);
  const before =
    you && last ? [...call.lines.slice(0, -1), hush(last, now)] : call.lines;
  const id = (last?.id ?? 0) + 1;
  const lines: Line[] = you
    ? [
        ...before,
        { id, who: "you", text: you, at: now },
        { id: id + 1, who: "it", text: it, at: now },
      ]
    : [...before, { id, who: "it", text: it, at: now }];
  return { ...call, lines: lines.slice(-6) };
}

export function step(call: Call, action: Action): Call {
  const { now } = action;
  const talking = call.phase === "talking";
  switch (action.type) {
    case "call":
      return call.phase === "idle" || call.phase === "over"
        ? { ...start, phase: "ringing" }
        : call;
    case "pickup":
      return call.phase === "ringing"
        ? speak(
            { ...call, phase: "talking" },
            now,
            null,
            "Hello, your computer speaking. What do you need?",
          )
        : call;
    case "ask": {
      const { job } = action;
      if (!talking || call.jobs[job] !== "ready") return call;
      const { ask, sent } = script[job];
      return speak(
        { ...call, jobs: { ...call.jobs, [job]: "out" } },
        now,
        ask,
        sent,
      );
    }
    // Also after hanging up: then it is a message in the chat.
    case "done": {
      const { job } = action;
      if (call.jobs[job] !== "out") return call;
      return speak(
        { ...call, jobs: { ...call.jobs, [job]: "done" } },
        now,
        null,
        script[job].done,
      );
    }
    case "risky":
      return talking && call.card === "none"
        ? speak({ ...call, card: "shown" }, now, risky.ask, risky.answer)
        : call;
    case "card":
      return call.card === "shown" ? { ...call, card: "locked" } : call;
    case "hangup":
      if (call.phase === "ringing") return start;
      return talking
        ? speak(
            { ...call, phase: "over" },
            now,
            "Bye!",
            helpersOut(call) ? "Bye. I’ll write you the rest." : "Bye.",
          )
        : call;
  }
}
