/**
 * A biscuit register that is a hash chain. Every patch of the scarf is one
 * entry, and its 256 stitches are the 256 bits of its real SHA-256.
 *
 * Two kinds of thread can break, as in the real thing:
 * - `words`: the patch doesn't fit its own words (the hash is not theirs);
 * - `link`: the patch doesn't fit the one before (`prev` is not its hash).
 * Knitting a broken patch again mends it and breaks the next one. Whoever goes
 * on to the end has a perfect scarf, and only a copy of a hash kept somewhere
 * else (here: with a pigeon) can tell.
 */
import { sha256 } from "./sha256";

export interface Entry {
  readonly seq: number;
  readonly prev: string;
  readonly body: string;
  readonly hash: string;
}
export interface Row extends Entry {
  /** Stays when the patch is knitted again with another number. */
  readonly id: number;
  /** How often it was knitted, to replay the needles. */
  readonly knits: number;
  /** The words it was knitted from. The log itself doesn't keep these. */
  readonly was: string;
}
export interface Swatch {
  readonly seq: number;
  readonly hash: string;
}
export type Fault = "words" | "link";

/** The table holds this many. The hub: 30 unless you choose, 1,000 at most. */
export const ROOM = 8;
export const TIN = 24;
const start0 = "0".repeat(64);

export const hashOf = (seq: number, prev: string, body: string) =>
  sha256(`${seq}\n${prev}\n${JSON.stringify(body)}`);

export interface Scarf {
  readonly rows: readonly Row[];
  /** Patches that fell off the table into the box; null without a box. */
  readonly box: readonly Entry[] | null;
  /** How many fell in total, and the last one, to show it falling. */
  readonly fallen: number;
  readonly falls: Row | null;
  readonly nextId: number;
  readonly selected: number;
  /** Really left in the tin, whatever the scarf says. */
  readonly tin: number;
  readonly swatch: Swatch | null;
  /** Which patch the moth stands on. */
  readonly moth: number;
  readonly checking: boolean;
  readonly mood: "calm" | "stern" | "happy" | "guilty";
  readonly pokes: number;
  /** Patches knitted again in a row since the last change of words. */
  readonly again: number;
  readonly caption: string;
}

const first = [
  `New tin. ${TIN} biscuits.`,
  "Agnes took 2.",
  "You took 9. At night.",
  "Otto took 1. He asked first.",
  "The twins took 4.",
  "The vicar took 2.",
  "Otto took 1. He didn’t ask.",
];

function append(rows: readonly Row[], id: number, body: string): Row {
  const before = rows.at(-1);
  const seq = (before?.seq ?? 0) + 1;
  const prev = before?.hash ?? start0;
  return {
    id,
    seq,
    prev,
    body,
    hash: hashOf(seq, prev, body),
    knits: 0,
    was: body,
  };
}

const rows0 = first.reduce<Row[]>(
  (rows, body, i) => [...rows, append(rows, i, body)],
  [],
);

export const start: Scarf = {
  rows: rows0,
  box: null,
  fallen: 0,
  falls: null,
  nextId: rows0.length,
  selected: 2,
  tin: 5,
  swatch: null,
  moth: 0,
  checking: false,
  mood: "calm",
  pokes: 0,
  again: 0,
  caption:
    "You took 9 biscuits, and it’s in the scarf. Nobody is looking. Change it.",
};

/* ---- What fits and what doesn't ---- */

/** The entry before row i, if anybody still has it. */
function before(s: Scarf, i: number): Entry | null {
  if (i > 0) return s.rows[i - 1]!;
  return s.rows[0]?.seq === 1 ? null : (s.box?.at(-1) ?? null);
}

/** What row i would be if it were knitted now. */
export function proper(s: Scarf, i: number): Entry {
  const row = s.rows[i]!;
  const last = before(s, i);
  const seq = last ? last.seq + 1 : row.seq;
  const prev = last ? last.hash : row.prev;
  return { seq, prev, body: row.body, hash: hashOf(seq, prev, row.body) };
}

export function faultOf(s: Scarf, i: number): Fault | null {
  const row = s.rows[i]!;
  if (row.hash !== hashOf(row.seq, row.prev, row.body)) return "words";
  const last = before(s, i);
  return last && (last.hash !== row.prev || last.seq + 1 !== row.seq)
    ? "link"
    : null;
}
export const firstFault = (s: Scarf) =>
  s.rows.findIndex((_, i) => faultOf(s, i) !== null);

/** The 256 stitches of a hash: true is a dark one. */
export const stitches = (hash: string): boolean[] =>
  [...hash].flatMap((digit) =>
    [8, 4, 2, 1].map((bit) => (parseInt(digit, 16) & bit) !== 0),
  );
export function differing(a: string, b: string): number {
  const other = stitches(b);
  return stitches(a).filter((dark, i) => dark !== other[i]).length;
}

/** What should be in the tin, going by the words; null if the start is gone. */
export function claimed(s: Scarf): number | null {
  const all = [...(s.box ?? []), ...s.rows];
  let left: number | null = null;
  for (const { body } of all) {
    const fresh = /new tin\D*(\d+)/i.exec(body);
    if (fresh) left = Number(fresh[1]);
    else if (left !== null) {
      left -= Number(/took\D*(\d+)/i.exec(body)?.[1] ?? 0);
    }
  }
  return left;
}

/* ---- The moth's report ---- */

const biscuits = (n: number) => `${n} biscuit${n === 1 ? "" : "s"}`;

function report(s: Scarf): Scarf {
  const done = (mood: Scarf["mood"], caption: string): Scarf => ({
    ...s,
    checking: false,
    mood,
    caption,
  });
  const { swatch, rows } = s;
  const from = s.box?.[0]?.seq ?? rows[0]!.seq;
  const last = rows.at(-1)!;
  if (swatch) {
    const same = [...(s.box ?? []), ...rows].find((r) => r.seq === swatch.seq);
    if (!same && swatch.seq > last.seq)
      return done(
        "stern",
        `Every thread holds. But the pigeon has a swatch of no. ${swatch.seq}, and there is no no. ${swatch.seq}. Somebody cut the end off.`,
      );
    if (!same)
      return done(
        "calm",
        `Every thread holds. The pigeon’s swatch is of no. ${swatch.seq}, and that one fell off the table. Give it a newer one.`,
      );
    if (same.hash !== swatch.hash)
      return done(
        "stern",
        `Every thread holds. But the pigeon’s swatch of no. ${swatch.seq} looks different. This scarf was knitted again!`,
      );
    const open = last.seq - swatch.seq;
    return done(
      "happy",
      `Every thread holds, and the pigeon’s swatch fits. Nobody touched anything up to no. ${swatch.seq}.${open > 0 ? " For the rest I have only the scarf’s word." : ""}`,
    );
  }
  if (from > 1)
    return done(
      "calm",
      `It holds from no. ${from} on. What came before fell off the table, so I can’t swear to it.`,
    );
  const says = claimed(s);
  if (says !== null && says !== s.tin)
    return done(
      "happy",
      `Perfect. Every thread holds. The scarf says ${biscuits(says)} left, the tin says ${s.tin}. But I only do wool.`,
    );
  return done(
    "happy",
    "Every thread holds, from the first patch to the last. Lovely work.",
  );
}

function look(s: Scarf): Scarf {
  const fault = faultOf(s, s.moth);
  const no = s.rows[s.moth]!.seq;
  if (fault)
    return {
      ...s,
      checking: false,
      mood: "stern",
      selected: s.moth,
      caption:
        fault === "words"
          ? `Aha. No. ${no}: this wool was not knitted from these words.`
          : `Aha. No. ${no} was not knitted to the patch before it.`,
    };
  if (s.moth >= s.rows.length - 1) return report(s);
  return { ...s, moth: s.moth + 1 };
}

/* ---- Doing things ---- */

export type Action =
  | { type: "step" }
  | { type: "select"; index: number }
  | { type: "write"; text: string }
  | { type: "knit" }
  | { type: "cut" }
  | { type: "take" }
  | { type: "swatch" }
  | { type: "box" }
  | { type: "poke" }
  | { type: "check"; now: boolean }
  | { type: "reset" };

function write(s: Scarf, text: string): Scarf {
  const i = s.selected;
  const old = s.rows[i]!;
  const rows = s.rows.map((row, at) =>
    at === i ? { ...row, body: text } : row,
  );
  const next: Scarf = { ...s, rows, again: 0, mood: "calm" };
  const off = differing(old.hash, hashOf(old.seq, old.prev, text));
  return {
    ...next,
    caption: off
      ? `You changed the words, not the wool. ${off} of its 256 stitches are wrong now, and the thread snapped.`
      : `Letter for letter as it was. No. ${old.seq} fits its words again.`,
  };
}

function knit(s: Scarf): Scarf {
  const broken = firstFault(s);
  if (broken < 0)
    return {
      ...s,
      caption:
        "Nothing is broken. The same words always give the same wool, stitch for stitch.",
    };
  const old = s.rows[broken]!;
  const made = proper(s, broken);
  const rows = s.rows.map((row, i) =>
    i === broken
      ? { ...row, ...made, knits: row.knits + 1, was: row.body }
      : row,
  );
  const again = s.again + 1;
  const next: Scarf = { ...s, rows, again, selected: broken, mood: "calm" };
  const hole = firstFault(next);
  if (made.hash === old.hash || hole < 0)
    return {
      ...next,
      caption:
        hole < 0
          ? again > 1
            ? `Not one hole left. You only had to knit ${again} patches again. Now let the moth check.`
            : `No. ${made.seq} is whole again, and so is the scarf. Let the moth check.`
          : `No. ${made.seq} is whole again. No. ${rows[hole]!.seq} is not.`,
    };
  return {
    ...next,
    caption:
      again === 1
        ? `No. ${made.seq} fits its words now. But it’s a different patch, so no. ${rows[hole]!.seq} doesn’t fit it any more.`
        : again === 2
          ? `And now no. ${rows[hole]!.seq}. You don’t mend the hole. You move it.`
          : `The hole is at no. ${rows[hole]!.seq} now. Keep going, you’re nearly a criminal.`,
  };
}

function cut(s: Scarf): Scarf {
  if (s.rows.length < 2)
    return { ...s, caption: "One patch is hardly a scarf. Leave it." };
  const i = s.selected;
  const { seq } = s.rows[i]!;
  const rows = s.rows.filter((_, at) => at !== i);
  const wasLast = i === rows.length;
  const next: Scarf = {
    ...s,
    rows,
    again: 0,
    mood: "calm",
    selected: Math.min(i, rows.length - 1),
    moth: Math.min(s.moth, rows.length - 1),
  };
  return {
    ...next,
    caption: wasLast
      ? firstFault(next) < 0
        ? `No. ${seq} is gone, and the scarf looks perfect. It can’t know that it was longer.`
        : `No. ${seq} is gone from the end. Nobody will miss that one.`
      : i === 0 && !s.box?.length
        ? `No. ${seq} is gone. Now it starts at no. ${rows[0]!.seq}, as if the rest had fallen off the table.`
        : `No. ${seq} is gone. No. ${rows[i]!.seq} still holds a thread to it, and the thread hangs loose.`,
  };
}

function take(s: Scarf): Scarf {
  const broken = firstFault(s) >= 0;
  const empty = s.tin === 0;
  const row = append(
    s.rows,
    s.nextId,
    empty ? `New tin. ${TIN} biscuits.` : "You took 1.",
  );
  const all = [...s.rows, row];
  const falls = all.length > ROOM ? all[0]! : null;
  const rows = falls ? all.slice(1) : all;
  const caption = falls
    ? s.box
      ? `The table is full. No. ${falls.seq} went into the box.`
      : `The table is full. No. ${falls.seq} fell off, and nobody kept it.`
    : empty
      ? `A new tin. It’s in the scarf as no. ${row.seq}.`
      : broken
        ? `No. ${row.seq} is knitted on. The hole is still there.`
        : `Crunch. No. ${row.seq} is knitted on, straight from the patch before.`;
  return {
    ...s,
    rows,
    nextId: s.nextId + 1,
    tin: empty ? TIN : s.tin - 1,
    falls: falls ?? s.falls,
    fallen: s.fallen + (falls ? 1 : 0),
    box: falls && s.box ? [...s.box, falls] : s.box,
    selected: rows.length - 1,
    moth: falls ? Math.max(0, s.moth - 1) : s.moth,
    again: 0,
    mood: "calm",
    caption,
  };
}

function poke(s: Scarf): Scarf {
  if (s.pokes < 2)
    return {
      ...s,
      pokes: s.pokes + 1,
      caption: s.pokes
        ? "“I am a professional. I haven’t eaten wool in years.”"
        : "“Please don’t touch the inspector.”",
    };
  const row = s.rows[s.moth]!;
  const digit = parseInt(row.hash[31]!, 16) ^ 4;
  const hash = row.hash.slice(0, 31) + digit.toString(16) + row.hash.slice(32);
  return {
    ...s,
    rows: s.rows.map((r, i) => (i === s.moth ? { ...r, hash } : r)),
    pokes: 0,
    selected: s.moth,
    checking: false,
    again: 0,
    mood: "guilty",
    caption: `He ate one stitch of no. ${row.seq}. One of 256, and the thread snapped. “I can explain.”`,
  };
}

export function play(s: Scarf, action: Action): Scarf {
  switch (action.type) {
    case "step":
      return s.checking ? look(s) : s;
    case "select":
      return { ...s, selected: Math.min(action.index, s.rows.length - 1) };
    case "write":
      return write(s, action.text);
    case "knit":
      return knit(s);
    case "cut":
      return cut(s);
    case "take":
      return take(s);
    case "swatch": {
      const { seq, hash } = s.rows.at(-1)!;
      const same = s.swatch?.hash === hash;
      return {
        ...s,
        swatch: { seq, hash },
        caption: same
          ? "The pigeon has that one already. It looks at you."
          : `You cut a copy of no. ${seq} for the pigeon. It lives next door and can’t be bribed.`,
      };
    }
    case "box":
      return s.box
        ? {
            ...s,
            box: null,
            caption: s.box.length
              ? "You took the box away, with everything in it."
              : "No box. What falls off the table is gone.",
          }
        : {
            ...s,
            box: [],
            caption: `A box under the table. The table holds ${ROOM} patches; now the older ones are kept.`,
          };
    case "poke":
      return poke(s);
    case "check": {
      const next: Scarf = {
        ...s,
        moth: 0,
        checking: true,
        mood: "calm",
        caption: "The moth puts on his glasses and starts at the first patch.",
      };
      if (!action.now) return next;
      let done = next;
      while (done.checking) done = look(done);
      return done;
    }
    case "reset":
      return start;
  }
}
