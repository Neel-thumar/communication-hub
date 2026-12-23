/**
 * Three agents in one channel, simulated one beat at a time. Everybody hears
 * everything, also themselves; only the rules decide who answers. Nothing here
 * is scripted per rule: the noise and the tune both come out of `step`.
 */
export type Player = "coder" | "reviewer" | "tester";
export const players: readonly Player[] = ["coder", "reviewer", "tester"];
export type Rule = "addressed" | "notSelf" | "eight";
export type Rules = Readonly<Record<Rule, boolean>>;

/** Answers one player can squeeze into a beat. */
export const CROWD = 4;
export const TURNS = 8;
/** Beats kept on the page. */
export const KEEP = 22;

export interface Note {
  readonly id: number;
  readonly beat: number;
  readonly from: Player | "you";
  readonly to: Player | "all" | "you" | "nobody";
  readonly text: string;
  /** How far the bug is, 0 to 8. Null: only being polite. */
  readonly stage: number | null;
  /** 0 to 8 on the player's own staff; in a crowd it leaves the lines. */
  readonly pitch: number;
  /** Place among this player's notes in the beat. */
  readonly slot: number;
  /** The note it answers: `replyTo`. */
  readonly reply: {
    readonly beat: number;
    readonly from: Player | "you";
    readonly pitch: number;
    readonly slot: number;
  } | null;
  readonly paws?: boolean;
}
export interface Beat {
  readonly no: number;
  readonly notes: readonly Note[];
  /** The rules changed here: a double bar line. */
  readonly bar: boolean;
}
export interface Band {
  readonly rules: Rules;
  readonly paused: boolean;
  readonly beat: number;
  readonly sheet: readonly Beat[];
  readonly inbox: Readonly<Record<Player, readonly Note[]>>;
  readonly turns: Readonly<Record<Player, number>>;
  readonly said: Readonly<Record<Player, string>>;
  readonly ids: number;
  /** Since the last time they started: all notes, and those about the bug. */
  readonly total: number;
  readonly useful: number;
  readonly since: number;
  readonly fixed: boolean;
  /** What you last asked for: a bug, or something else. */
  readonly bug: boolean;
  readonly caption: string;
}

/** The work, as a chain of answers. Entry n is answered by entry n + 1. */
const work: readonly {
  from: Player | "you";
  to: Player | "all";
  text: string;
  pitch: number;
}[] = [
  { from: "you", to: "coder", text: "Please fix the login.", pitch: 4 },
  { from: "coder", to: "reviewer", text: "Here’s a fix.", pitch: 1 },
  { from: "reviewer", to: "coder", text: "Line 12. Why?", pitch: 3 },
  { from: "coder", to: "reviewer", text: "Fair. Changed.", pitch: 4 },
  { from: "reviewer", to: "tester", text: "Good. Test it.", pitch: 5 },
  { from: "tester", to: "coder", text: "Fails on Fridays.", pitch: 2 },
  { from: "coder", to: "reviewer", text: "Fixed Fridays.", pitch: 6 },
  { from: "reviewer", to: "tester", text: "Good again.", pitch: 7 },
  { from: "tester", to: "all", text: "All green!", pitch: 6 },
];
const LAST = work.length - 1;

const polite = [
  "Great point!",
  "No, great point!",
  "So true!",
  "I agree!",
  "Well said!",
  "Thank you!",
  "No, thank you!",
];
const vain = ["Great point, me!", "I agree with me!", "Thanks, me!"];

/** Always the same answer for the same note, so tests and pictures repeat. */
const scramble = (n: number) => (((n * 7919 + 13) % 101) % 15) - 3;

const nobody = { coder: [], reviewer: [], tester: [] };
const zero = { coder: 0, reviewer: 0, tester: 0 };

function hear(band: Band, notes: readonly Note[], bar = false): Band {
  const beat = band.beat + 1;
  return {
    ...band,
    beat,
    sheet: [...band.sheet, { no: beat, notes, bar }].slice(-KEEP),
    inbox: {
      coder: [...band.inbox.coder, ...notes],
      reviewer: [...band.inbox.reviewer, ...notes],
      tester: [...band.inbox.tester, ...notes],
    },
  };
}

/** Your own note. It is the only thing that sets the turns back to zero. */
function speak(
  band: Band,
  note: Pick<Note, "to" | "text" | "stage"> & { paws?: boolean },
  caption: string,
  bar = false,
): Band {
  const mine: Note = {
    ...note,
    id: band.ids,
    beat: band.beat + 1,
    from: "you",
    pitch: 4,
    slot: 0,
    reply: null,
  };
  return hear(
    {
      ...band,
      // What they were too tired to answer is read and gone, not saved up.
      inbox: !band.paused && quiet(band) ? nobody : band.inbox,
      ids: band.ids + 1,
      turns: zero,
      paused: false,
      total: 0,
      useful: 0,
      since: 0,
      fixed: false,
      bug: note.stage !== null,
      caption,
    },
    [mine],
    bar,
  );
}

/** What a player would answer now: the rules, in the order you'd code them. */
function agenda(band: Band, player: Player): readonly Note[] {
  const { rules } = band;
  if (rules.eight && band.turns[player] >= TURNS) return [];
  const mine = band.inbox[player].filter(
    (n) =>
      !(rules.notSelf && n.from === player) &&
      !(rules.addressed && n.to !== player && n.to !== "all"),
  );
  // More than a beat can hold: the newest win, the rest is never answered.
  const room = rules.eight ? TURNS - band.turns[player] : CROWD;
  return mine.slice(-Math.min(CROWD, room));
}

export const quiet = (band: Band) =>
  band.paused || players.every((p) => agenda(band, p).length === 0);

function step(band: Band): Band {
  if (quiet(band)) return band;
  const jobs = players.map((p) => [p, agenda(band, p)] as const);
  const crowd = jobs.reduce((n, [, list]) => n + list.length, 0);
  const turns = { ...band.turns };
  const said = { ...band.said };
  const notes: Note[] = [];
  let id = band.ids;
  let useful = 0;
  let fixed = band.fixed;
  for (const [player, list] of jobs) {
    said[player] = "";
    list.forEach((heard, slot) => {
      const next =
        heard.stage !== null && heard.stage < LAST && heard.to === player
          ? heard.stage + 1
          : null;
      const line = next === null ? undefined : work[next];
      const self = heard.from === player;
      const text =
        line?.text ??
        (self ? vain[id % vain.length] : polite[id % polite.length])!;
      if (line) useful++;
      if (next === LAST) fixed = true;
      notes.push({
        id,
        beat: band.beat + 1,
        from: player,
        to: line?.to ?? heard.from,
        text,
        stage: next,
        // Two at a time still make a harmony. More than that, and they clash.
        pitch:
          line?.pitch ??
          (crowd < 3 ? Math.max(0, 7 - turns[player]) : scramble(id)),
        slot,
        reply: {
          beat: heard.beat,
          from: heard.from,
          pitch: heard.pitch,
          slot: heard.slot,
        },
      });
      turns[player]++;
      // The work is what you'd rather hear, if there is any.
      if (line || !said[player] || slot === list.length - 1)
        said[player] = line ? text : said[player] || text;
      id++;
    });
  }
  const after = hear(
    {
      ...band,
      ids: id,
      turns,
      said,
      inbox: nobody,
      total: band.total + notes.length,
      useful: band.useful + useful,
      since: band.since + 1,
      fixed,
    },
    notes,
  );
  return { ...after, caption: comment(band, after) };
}

function comment(before: Band, now: Band): string {
  const { addressed, notSelf, eight } = now.rules;
  if (quiet(now)) {
    if (!now.bug) return "And then it’s quiet. They wait for you.";
    if (!now.fixed)
      return `${TURNS} turns each, all used up on compliments. Silence, and the bug is still there.`;
    return notSelf
      ? "The login works, a few thank-yous, and then silence. That’s music."
      : "Fixed, and quiet in the end. But the tester did spend some turns on itself.";
  }
  if (now.fixed && !before.fixed)
    return `All green! The bug is fixed${now.useful === 8 ? ", in eight clean notes" : ""}. And now they stop, don’t they?`;
  if (!now.bug || !addressed) {
    if (now.since !== 4) return before.caption;
    return notSelf
      ? "Nobody talks to themselves any more. They answer everybody else instead, for ever."
      : "Everybody answers everything, even themselves. The bug is in there somewhere.";
  }
  if (now.since === 12 && !eight)
    return notSelf
      ? "The bug is long fixed. But nobody wants to be the last one to say thanks."
      : "The bug is fixed. Now the tester is complimenting the tester.";
  return before.caption;
}

export type Action =
  | { type: "step" }
  | { type: "rule"; rule: Rule; now: boolean }
  | { type: "tap"; player: Player; now: boolean }
  | { type: "hello"; now: boolean }
  | { type: "pause"; now: boolean }
  | { type: "cat"; now: boolean };

/** When nothing may move: a good stretch at once, or until they are done. */
function ahead(band: Band, now: boolean): Band {
  if (!now) return band;
  for (let i = 0; i < KEEP - 3 && !quiet(band); i++) band = step(band);
  return band;
}

const clear = (band: Band): Band => ({ ...band, inbox: nobody });
const ruled: Record<Rule, readonly [on: string, off: string]> = {
  addressed: [
    "New rule: answer only when it’s for you. From the top!",
    "Everybody may answer everything again. From the top!",
  ],
  notSelf: [
    "New rule: don’t answer yourself. From the top!",
    "They may talk to themselves again. From the top!",
  ],
  eight: [
    "New rule: eight turns, then rest. From the top!",
    "No more limit. From the top, and maybe for ever!",
  ],
};
const wishes = {
  coder: { stage: 0, text: work[0]!.text },
  reviewer: { stage: 3, text: "Look at it again, please." },
  tester: { stage: 4, text: "Test it once more, please." },
} as const;

export function conduct(band: Band, action: Action): Band {
  switch (action.type) {
    case "step":
      return step(band);
    case "rule": {
      const on = !band.rules[action.rule];
      const rules = { ...band.rules, [action.rule]: on };
      return ahead(
        speak(
          clear({ ...band, rules }),
          { to: "coder", ...wishes.coder },
          ruled[action.rule][on ? 0 : 1],
          true,
        ),
        action.now,
      );
    }
    case "tap": {
      const wish = wishes[action.player];
      return ahead(
        speak(
          band,
          { to: action.player, ...wish },
          `You, to the ${action.player}: “${wish.text}”`,
        ),
        action.now,
      );
    }
    case "hello":
      return ahead(
        speak(
          band,
          { to: "all", text: "Good evening, everybody!", stage: null },
          "You, to everybody: “Good evening!” You’ll regret that.",
        ),
        action.now,
      );
    case "cat":
      return ahead(
        speak(
          band,
          { to: "nobody", text: "qqqqwsss", stage: null, paws: true },
          band.rules.addressed
            ? "The cat walks over your keyboard: “qqqqwsss”. It’s for nobody, so nobody answers. The rule works on cats."
            : "The cat walks over your keyboard: “qqqqwsss”. Everybody thinks it’s a great point.",
        ),
        action.now,
      );
    case "pause":
      if (band.paused)
        return ahead(
          {
            ...band,
            paused: false,
            caption: quiet({ ...band, paused: false })
              ? "“Go on.” With what? Nobody has anything left to say."
              : "“Go on.” And they do.",
          },
          action.now,
        );
      return {
        ...band,
        paused: true,
        caption: quiet(band)
          ? "“Pause.” They were already quiet, but it’s nice to be asked."
          : "“Pause.” One word from you, and all three stop. Build this one first.",
      };
  }
}

/** Milliseconds to the next beat, or null when nobody has anything to say. */
export const pace = (band: Band): number | null => (quiet(band) ? null : 720);

const empty: Band = {
  rules: { addressed: false, notSelf: false, eight: false },
  paused: false,
  beat: -1,
  sheet: [],
  inbox: nobody,
  turns: zero,
  said: { coder: "", reviewer: "", tester: "" },
  ids: 0,
  total: 0,
  useful: 0,
  since: 0,
  fixed: false,
  bug: true,
  caption: "",
};
/** You come in when it has been going on for a while. */
export const start: Band = Array.from({ length: 6 }).reduce<Band>(
  step,
  speak(
    empty,
    { to: "coder", ...wishes.coder },
    "You asked one of them to fix one bug.",
  ),
);
