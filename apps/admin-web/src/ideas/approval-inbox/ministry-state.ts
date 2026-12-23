/**
 * The desk's rules, as plain state. They are the rules of the library you
 * would build: an answer counts only if it carries the number of a form that is
 * still waiting and comes from a stamp on the list; the first one wins; silence
 * is a no. Linkwell only carries the messages. Nothing here calls the API.
 */
import {
  asks,
  baseAsks,
  names,
  office,
  opening,
  say,
  selfAsks,
  silence,
  type Agent,
  type Office,
} from "./ministry-asks";

export const TICK = 500; // milliseconds
/** How many ticks each phase lasts. Waiting depends on the form. */
const STAMPED = 3;
const MOVE = 1;
const GONE = 1;
const REPORT = 22;
const SELF = 4;
const LOG = 6;
const LATE = 3;
const SPOTS = 8;

export type Tool = "yes" | "no" | "potato";
export interface Mark {
  readonly key: number;
  readonly tool: Tool;
  /** In percent of the paper or the desk. */
  readonly x: number;
  readonly y: number;
}
/** Who decided: a stamp on the list, or the clock. */
export interface Decision {
  readonly choice: "yes" | "no";
  readonly by: "you" | "potato" | "clock";
}
export interface Sheet {
  readonly n: number;
  readonly ask: string;
  readonly from: Agent;
  readonly text: string;
  readonly worn: number;
  readonly marks: readonly Mark[];
  /** On a form: once it is answered. On a report: what it reports on. */
  readonly decision: Decision | null;
  readonly report: boolean;
}
export type Phase = "waiting" | "stamped" | "leaving" | "gone" | "report";
export interface Slot {
  readonly sheet: Sheet;
  readonly phase: Phase;
  /** Ticks left in this phase, and how many it had. */
  readonly left: number;
  readonly of: number;
}
export interface Message {
  readonly key: number;
  readonly device: string;
  readonly payload: Readonly<Record<string, string | number>>;
  readonly note?: string | undefined;
}
export interface Desk {
  readonly office: Office;
  readonly slots: readonly Slot[];
  readonly pile: readonly string[];
  readonly tool: Tool;
  /** Expired forms, oldest first. */
  readonly late: readonly Sheet[];
  readonly shredded: number;
  readonly lastShredded: Mark | null;
  readonly spots: readonly Mark[];
  readonly sign: string;
  readonly log: readonly Message[];
  readonly caption: string;
  readonly touched: boolean;
  /** The number of the next form, and the next key for anything drawn. */
  readonly next: number;
  readonly key: number;
  readonly seed: number;
  readonly counts: Readonly<Record<string, number>>;
}

export type Action =
  | { type: "tick" }
  /** Finish everything that is on its way: pause, reduced motion. */
  | { type: "settle" }
  | { type: "reset" }
  | { type: "pick"; tool: Tool }
  | { type: "stamp"; slot: number; x: number; y: number; now: boolean }
  | { type: "spot"; x: number; y: number }
  | { type: "late" }
  | { type: "lunch"; now: boolean }
  | { type: "list"; now: boolean }
  | { type: "sign" };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const nth = (n: number) =>
  ["first", "second", "third", "fourth", "fifth", "sixth"][n - 1] ?? `${n}th`;

/** Counts how often something happened, to pick the next line of a list. */
function count(d: Desk, what: string): [number, Desk] {
  const n = d.counts[what] ?? 0;
  return [n, { ...d, counts: { ...d.counts, [what]: n + 1 } }];
}
function post(
  d: Desk,
  device: string,
  payload: Message["payload"],
  note?: string,
): Desk {
  const message = { key: d.key, device, payload, note };
  return { ...d, key: d.key + 1, log: [...d.log, message].slice(-LOG) };
}
const put = (d: Desk, i: number, slot: Slot): Desk => ({
  ...d,
  slots: d.slots.map((s, k) => (k === i ? slot : s)),
});
const phase = (sheet: Sheet, name: Phase, ticks: number): Slot => ({
  sheet,
  phase: name,
  left: ticks,
  of: ticks,
});
/** Comes up soon, but not straight away. */
const soon = (pile: readonly string[], id: string | undefined, at: number) =>
  !id || pile.includes(id) ? pile : pile.toSpliced(at, 0, id);

function shuffle(ids: readonly string[], seed: number): [string[], number] {
  const list = [...ids];
  let s = seed;
  for (let i = list.length - 1; i > 0; i--) {
    s = (s * 48271) % 2147483647;
    const k = s % (i + 1);
    [list[i], list[k]] = [list[k]!, list[i]!];
  }
  return [list, s];
}

/** The next form that makes sense now, from somebody who isn't here already. */
function draw(d: Desk, i: number): [string, Desk] {
  const here = d.slots.filter((_, k) => k !== i).map((s) => s.sheet.from);
  const fits = (id: string) => {
    const ask = asks[id]!;
    return !here.includes(ask.from) && (ask.when?.(d.office) ?? true);
  };
  // Once his potato counts, every second form is Junior's own business.
  if (d.office.potato && !here.includes("junior")) {
    const [n, after] = count(d, "self");
    return [selfAsks[n % selfAsks.length]!, after];
  }
  let pile = d.pile;
  let seed = d.seed;
  let id = pile.find(fits);
  if (!id) {
    // Everything has been asked. Start again, but not with who was just here.
    const now = d.slots.map((slot) => slot.sheet.ask);
    const [fresh, s] = shuffle(
      baseAsks.filter((a) => !pile.includes(a) && !now.includes(a)),
      seed,
    );
    pile = [...pile, ...fresh];
    seed = s;
    id = pile.find(fits) ?? "tidy.reboot";
  }
  return [id, { ...d, seed, pile: pile.filter((p) => p !== id) }];
}

/** Somebody pushes a new form onto the desk. */
function ask(d: Desk, i: number, ticks?: number): Desk {
  const [id, drawn] = draw(d, i);
  const form = asks[id]!;
  const n = drawn.next;
  const text = say(form.text, drawn.office);
  const time = ticks ?? 74 + (n % 3) * 8;
  const sheet: Sheet = {
    n,
    ask: id,
    from: form.from,
    text,
    worn: form.worn ?? 0,
    marks: [],
    decision: null,
    report: false,
  };
  return post(
    put({ ...drawn, next: n + 1 }, i, phase(sheet, "waiting", time)),
    form.from,
    { kind: "ask", id: `form-${n}`, question: text },
  );
}

function decide(d: Desk, i: number, decision: Decision): Desk {
  const { sheet } = d.slots[i]!;
  const done = { ...sheet, decision };
  const slot = phase(done, "stamped", STAMPED);
  if (decision.by !== "clock") return put(d, i, slot);
  return { ...put(d, i, slot), late: [...d.late, done].slice(-LATE) };
}

/** The agent has its answer, does it or doesn't, and comes back with a report. */
function report(d: Desk, i: number): Desk {
  const { sheet } = d.slots[i]!;
  const form = asks[sheet.ask]!;
  const decision = sheet.decision!;
  const yes = decision.choice === "yes";
  let after: Desk;
  let text: string;
  if (decision.by === "clock") {
    const [n, counted] = count(d, `silence-${sheet.from}`);
    after = counted;
    const lines = silence[sheet.from];
    text = lines[n % lines.length]!;
  } else {
    text = say(yes ? form.yes : form.no, d.office);
    after = {
      ...d,
      office: { ...d.office, ...(yes && form.does) },
      pile: soon(d.pile, yes ? form.afterYes : form.afterNo, 1),
    };
    if (yes && sheet.ask === "tidy.desk")
      after = {
        ...after,
        spots: [],
        office: { ...after.office, spots: 0 },
      };
  }
  const paper: Sheet = {
    ...sheet,
    text,
    marks: [],
    report: true,
  };
  return post(
    put(after, i, phase(paper, "report", REPORT)),
    sheet.from,
    {
      kind: "result",
      id: `form-${sheet.n}`,
      status: yes ? "done" : "not done",
      text,
    },
    decision.by === "clock" ? "Nobody answered, so it took a no." : undefined,
  );
}

/** What happens to a slot when its phase is over. */
function advance(d: Desk, i: number): Desk {
  const { sheet, phase: now } = d.slots[i]!;
  switch (now) {
    case "waiting":
      if (counts(d, sheet))
        return decide(
          answer(mark(d, i, "potato", 62, 74), sheet, "potato", "yes"),
          i,
          { choice: "yes", by: "potato" },
        );
      return decide(d, i, { choice: "no", by: "clock" });
    case "stamped":
    case "report":
      return put(d, i, phase(sheet, "leaving", MOVE));
    case "leaving":
      return put(d, i, phase(sheet, "gone", GONE));
    case "gone":
      return sheet.report ? ask(d, i) : report(d, i);
  }
}
/** Junior stamps his own forms as soon as his potato is on the list. */
const counts = (d: Desk, sheet: Sheet) =>
  sheet.from === "junior" && d.office.potato;

function tick(d: Desk): Desk {
  let after = d;
  d.slots.forEach((slot, i) => {
    // His own form doesn't have to wait for the sand.
    const own =
      slot.phase === "waiting" &&
      counts(d, slot.sheet) &&
      slot.of - slot.left >= SELF;
    after =
      slot.left > 1 && !own
        ? put(after, i, { ...slot, left: slot.left - 1 })
        : advance(after, i);
  });
  return after;
}

const rests = (d: Desk, slot: Slot) =>
  slot.phase === "report" ||
  (slot.phase === "waiting" && !counts(d, slot.sheet));
function settle(d: Desk): Desk {
  let after = d;
  for (let i = 0; i < after.slots.length; i++)
    for (let k = 0; k < 8 && !rests(after, after.slots[i]!); k++)
      after = advance(after, i);
  return after;
}

const inside = (n: number, edge: number) =>
  Math.round(Math.min(100 - edge, Math.max(edge, n)));
function mark(d: Desk, i: number, tool: Tool, x: number, y: number): Desk {
  const slot = d.slots[i]!;
  const made = { key: d.key, tool, x: inside(x, 24), y: inside(y, 13) };
  const marks = [...slot.sheet.marks, made].slice(-4);
  return {
    ...put(d, i, { ...slot, sheet: { ...slot.sheet, marks } }),
    key: d.key + 1,
  };
}
const devices: Record<Tool, string> = {
  yes: "your-desk",
  no: "your-desk",
  potato: "potato",
};
const answer = (
  d: Desk,
  sheet: Sheet,
  tool: Tool,
  choice: string,
  note?: string,
) =>
  post(
    d,
    devices[tool],
    { kind: "answer", id: `form-${sheet.n}`, choice },
    note,
  );

function stamp(d: Desk, i: number, x: number, y: number): Desk {
  const slot = d.slots[i]!;
  const { sheet } = slot;
  const { tool } = d;
  const who = names[sheet.from];
  if (slot.phase === "leaving" || slot.phase === "gone")
    return {
      ...d,
      caption: sheet.report
        ? "You stamped the empty desk. The next form is on its way."
        : `You stamped the empty desk. ${who} is busy with form ${sheet.n}.`,
    };
  const marked = mark(d, i, tool, x, y);
  if (sheet.report) {
    const [n, after] = count(marked, "filed");
    const lines = [
      `Report ${sheet.n} is read and filed. A report wants no answer, only witnesses.`,
      "Filed under “things that happened”.",
      `Filed. ${who} is free to have another idea.`,
      "Filed. There is no form for undoing it.",
    ];
    return {
      ...put(after, i, phase(after.slots[i]!.sheet, "stamped", 1)),
      caption: lines[n % lines.length]!,
    };
  }
  if (sheet.decision)
    return {
      ...answer(marked, sheet, tool, tool === "no" ? "no" : "yes", "Too late."),
      caption: `Form ${sheet.n} has its answer already. The first one counts, the rest is decoration.`,
    };
  if (tool === "potato") {
    if (d.office.potato)
      return {
        ...decide(answer(marked, sheet, tool, "yes"), i, {
          choice: "yes",
          by: "potato",
        }),
        caption: `The potato is on the list, so its yes counts. ${who} is off with form ${sheet.n}. This is how ministries fall.`,
      };
    const [n, after] = count(marked, "potato");
    const lines = [
      `A yes on form ${sheet.n}, from a potato. Right number, wrong sender: it isn’t on the list. ${who} keeps waiting.`,
      `The potato says yes again. ${who} looks at who sent it, not at how nicely it’s cut.`,
      "Third potato. It’s getting soft, and the sand keeps running.",
      `Potato ${n + 1}. Form ${sheet.n} is now mostly starch, and still waiting.`,
    ];
    return {
      ...answer(after, sheet, tool, "yes", "Ignored: not on the list."),
      caption: lines[Math.min(n, 3)]!,
    };
  }
  const [n, after] = count(marked, tool);
  const yes = [
    `Yes to form ${sheet.n}. Your answer carries its number, so only ${who} moves.`,
    `Form ${sheet.n} is approved. ${who} was waiting for exactly this, and runs.`,
    `Yes to ${who}. What happens now is on paper, and on you.`,
    `Form ${sheet.n}: yes. The other forms haven’t noticed. Their numbers are different.`,
    `Approved. A stamp has no undo, but it does have consequences.`,
  ];
  const no = [
    `No to form ${sheet.n}. ${who} does nothing, which is what you asked for.`,
    `Form ${sheet.n} is refused. ${who} may ask again, with a new number.`,
    `No. Nothing was deleted, bought or painted.`,
    `No to ${who}. It may be a good idea one day. Not this one.`,
    `Form ${sheet.n}: no. ${who} is taking it well. Look at the hand.`,
  ];
  const lines = tool === "yes" ? yes : no;
  const again = sheet.worn + 1;
  const grammar =
    tool === "no" && sheet.ask.startsWith("junior.password")
      ? `No to Junior, for the ${nth(again)} time. ${
          again === 1
            ? "He’ll be back, with better grammar."
            : again < 6
              ? "Each no improves his writing."
              : "You have made a poet."
        }`
      : null;
  return {
    ...decide(answer(after, sheet, tool, tool), i, {
      choice: tool,
      by: "you",
    }),
    caption: grammar ?? lines[n % lines.length]!,
  };
}

function shred(d: Desk): Desk {
  const sheet = d.late.at(-1);
  if (!sheet)
    return {
      ...d,
      caption:
        "Nothing is too late yet. Leave a form until its sand runs out, and it ends up here.",
    };
  const [n, after] = count(d, "late");
  const word = d.tool === "no" ? "no" : "yes";
  const who = names[sheet.from];
  const lines = [
    `Your ${word} to form ${sheet.n} is too late. That number isn’t waiting any more, so it goes into the shredder.`,
    `Form ${sheet.n} is closed. ${who} took the silence as a no and went on with life. Shredded.`,
    d.tool === "potato"
      ? "Too late, and a potato. The shredder takes both."
      : "Too late again. The shredder is the only one who still reads these.",
  ];
  const made = answer(
    after,
    sheet,
    d.tool,
    word,
    "Ignored: form isn’t waiting.",
  );
  return {
    ...made,
    late: d.late.slice(0, -1),
    shredded: d.shredded + 1,
    lastShredded: { key: d.key, tool: d.tool, x: 50, y: 50 },
    caption: lines[Math.min(n, 2)]!,
  };
}

function lunch(d: Desk): Desk {
  const open = d.slots.filter((s) => s.phase === "waiting").length;
  let after = d;
  d.slots.forEach((s, i) => {
    if (s.phase === "waiting")
      after = decide(after, i, { choice: "no", by: "clock" });
  });
  const lunches = d.office.lunches + 1;
  const forms = plural(open, "form");
  return {
    ...after,
    office: { ...after.office, lunches },
    pile: lunches === 2 ? soon(after.pile, "monday.lunch", 0) : after.pile,
    caption:
      open === 0
        ? "You had lunch. Nothing was waiting, so nothing was refused."
        : lunches === 1
          ? `You went to lunch. ${forms} got no answer, and no answer is a no. Nothing burned down.`
          : lunches === 2
            ? `A second lunch. ${forms} refused, and you never touched a stamp.`
            : `Lunch number ${lunches}. ${forms} refused, with crumbs.`,
  };
}

function sign(d: Desk): Desk {
  const words: Record<Tool, string> = { yes: "Yes", no: "No", potato: "Yez" };
  const word = d.sign === words[d.tool] ? "Maybe" : words[d.tool];
  const captions: Record<string, string> = {
    Yes: "The Ministry of Yes. It’s on every form now. But silence is still a no: that’s in the code, not on the sign.",
    No: "The Ministry of No. A shorter sign, the same work.",
    Yez: "The Ministry of Yez. The potato has never been so proud. It still doesn’t count.",
    Maybe: "Maybe again. Everybody is relieved, more or less.",
  };
  return {
    ...d,
    sign: word,
    caption:
      word === "Yez" && d.office.potato
        ? "The Ministry of Yez. You put the potato on the list. This was the next step."
        : captions[word]!,
  };
}

function act(d: Desk, action: Action): Desk {
  switch (action.type) {
    case "tick":
      return tick(d);
    case "settle":
      return settle(d);
    case "pick":
      return {
        ...d,
        tool: action.tool,
        caption: {
          yes: "YES is in your hand. Now press a form. Or the desk. Nobody is stopping you.",
          no: "NO is in your hand. It’s a little heavier than the other one.",
          potato: d.office.potato
            ? "Junior’s potato. It says YEZ, and it’s on the list."
            : "Junior carved this. It says YEZ. It isn’t on the list, but go on.",
        }[action.tool],
      };
    case "stamp":
      return stamp(d, action.slot, action.x, action.y);
    case "spot": {
      const made = {
        key: d.key,
        tool: d.tool,
        x: Math.round(action.x * 10) / 10,
        y: Math.round(action.y * 10) / 10,
      };
      const spots = [...d.spots, made].slice(-SPOTS);
      const n = spots.length;
      return {
        ...d,
        key: d.key + 1,
        spots,
        office: { ...d.office, spots: n },
        pile: n === 2 ? soon(d.pile, "tidy.desk", 0) : d.pile,
        caption:
          n === 1
            ? "You stamped the desk. A desk has no number, so nobody was waiting for that."
            : `${n} stamps on the desk. ${n < 4 ? "Tidy has seen it." : "Tidy is breathing into a bag."}`,
      };
    }
    case "late":
      return shred(d);
    case "lunch":
      return lunch(d);
    case "list": {
      const potato = !d.office.potato;
      return {
        ...d,
        office: { ...d.office, potato },
        caption: potato
          ? "The potato is on the list. From now on its yes is as good as yours, and Junior has stopped asking."
          : "The potato is off the list. What it approved stays approved. New forms need you again.",
      };
    }
    case "sign":
      return sign(d);
    case "reset":
      return {
        ...begin(d.seed),
        caption:
          "A clean desk, new sand, the old bird. As if nobody had asked.",
        key: d.key + 100,
      };
  }
}

export function play(d: Desk, action: Action): Desk {
  const after = act(d, action);
  if (action.type === "tick" || action.type === "settle") return after;
  const touched = { ...after, touched: action.type !== "reset" };
  return "now" in action && action.now ? settle(touched) : touched;
}

/** Three forms wait. The right one is nearly out of sand. */
export function begin(seed: number): Desk {
  const [rest, next] = shuffle(
    baseAsks.filter((id) => !opening.includes(id)),
    Math.max(1, seed % 2147483647),
  );
  // Nobody is here yet: these only hold the places.
  const empty = phase(
    {
      n: 0,
      ask: "tidy.folder",
      from: "tidy",
      text: "",
      worn: 0,
      marks: [],
      decision: null,
      report: true,
    },
    "gone",
    1,
  );
  let d: Desk = {
    office,
    slots: [empty, empty, empty],
    pile: [...opening, ...rest],
    tool: "yes",
    late: [],
    shredded: 0,
    lastShredded: null,
    spots: [],
    sign: "Maybe",
    log: [],
    caption:
      "You are the minister. Everybody wants something. YES is in your hand: press a form.",
    touched: false,
    next: 12,
    key: 1,
    seed: next,
    counts: {},
  };
  [64, 80, 12].forEach((ticks, i) => (d = ask(d, i, ticks)));
  return d;
}

export const waiting = (d: Desk) =>
  d.slots.filter((s) => s.phase === "waiting").length;
