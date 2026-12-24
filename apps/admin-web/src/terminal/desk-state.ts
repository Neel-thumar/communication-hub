/** The rules of the demo on `/terminal`: a pretend computer, a mug and a cat. */
export interface Desk {
  lines: readonly string[];
  /** Ticks the build has run, or null. */
  build: number | null;
  /** How warm the laptop is; the cat notices. */
  heat: number;
  cat: "sill" | "laptop" | "bowl";
  tray: boolean;
  mug: boolean;
  /** What the laptop says out loud. */
  saying: string | null;
  /** The phone is in a pocket. The shell does not care. */
  away: boolean;
  history: readonly string[];
}

export type Act =
  | { type: "run"; text: string }
  | { type: "stop" }
  | { type: "tick" }
  | { type: "away" }
  | { type: "back" };

export const buildTicks = 20;
const keep = 60;
const prompt = "home:~$ ";

export const desk: Desk = {
  lines: [prompt],
  build: null,
  heat: 0,
  cat: "sill",
  tray: false,
  mug: true,
  saying: null,
  away: false,
  history: [],
};

/** Adds output after the open prompt, then a new prompt unless a job runs. */
const print = (s: Desk, typed: string, out: string[], busy = false): Desk => ({
  ...s,
  lines: [
    ...s.lines.slice(0, -1),
    prompt + typed,
    ...out,
    ...(busy ? [] : [prompt]),
  ].slice(-keep),
});

function run(s: Desk, raw: string): Desk {
  const text = raw.trim();
  // The pretend build reads no input.
  if (s.build !== null) return s;
  if (!text) return print(s, "", []);
  const [word = "", ...rest] = text.split(/\s+/);
  const arg = rest.join(" ").replace(/^["']|["']$/g, "");
  const next = { ...s, saying: null, history: [...s.history, text].slice(-20) };
  switch (word) {
    case "ls":
      return print(next, text, ["build.sh   photos/   todo.txt"]);
    case "clear":
      return { ...next, lines: [prompt] };
    case "help":
      return print(next, text, [
        "ls, cat todo.txt, ./build.sh, eject, spd-say <words>, clear",
      ]);
    case "cat":
      if (arg === "todo.txt") {
        return print(
          next,
          text,
          s.mug
            ? ["1. run the build", "2. move the mug away from the laptop"]
            : ["1. run the build", "2. buy a mug"],
        );
      }
      return print(next, text, [
        arg ? `cat: ${arg}: No such file or directory` : "The other one.",
      ]);
    case "./build.sh":
      return {
        ...print(next, text, ["Building. This takes a while."], true),
        build: 0,
      };
    case "eject":
      if (s.tray) {
        return { ...print(next, text, ["Tray closed."]), tray: false };
      }
      return {
        ...print(next, text, [
          s.mug ? "Tray open. Something fell." : "Tray open.",
        ]),
        tray: true,
        mug: false,
      };
    case "spd-say":
      if (!arg) return print(next, text, ["Say what?"]);
      return {
        ...print(next, text, []),
        saying: arg.slice(0, 14),
        cat: /dinner/i.test(arg) ? "bowl" : s.cat,
      };
    case "sudo":
      return print(next, text, [
        "This demo has no password to ask for. The real sudo asks, as usual.",
      ]);
    default:
      return print(next, text, [`${word.slice(0, 40)}: command not found`]);
  }
}

export function live(s: Desk, act: Act): Desk {
  switch (act.type) {
    case "run":
      return run(s, act.text);
    case "stop":
      return {
        ...s,
        build: null,
        lines: [
          ...(s.build === null
            ? [...s.lines.slice(0, -1), prompt + "^C"]
            : [...s.lines, "^C"]),
          prompt,
        ].slice(-keep),
      };
    case "tick": {
      if (s.build === null) {
        const heat = Math.max(0, s.heat - 1);
        // A cold laptop is just furniture.
        const cat = heat === 0 && s.cat === "laptop" ? "sill" : s.cat;
        return heat === s.heat && cat === s.cat ? s : { ...s, heat, cat };
      }
      const build = s.build + 1;
      const heat = Math.min(8, s.heat + 1);
      const done = build >= buildTicks;
      return {
        ...s,
        build: done ? null : build,
        heat,
        cat: heat >= 5 ? "laptop" : s.cat,
        lines: [
          ...s.lines,
          `[${String(Math.round((build / buildTicks) * 100)).padStart(3)}%] part ${build} of ${buildTicks}`,
          ...(done ? ["Build finished.", prompt] : []),
        ].slice(-keep),
      };
    }
    case "away":
      return { ...s, away: true };
    case "back":
      return { ...s, away: false };
  }
}
