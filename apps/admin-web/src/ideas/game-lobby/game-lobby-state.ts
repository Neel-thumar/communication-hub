/**
 * The whole evening as plain state. The table (`position`, `discs`) can be
 * flipped; the channel can't, because it isn't on the table. Reading it again
 * is the only way back, so whatever the channel has thrown away stays lost.
 *
 * Like the hub: anybody in the channel can post any move, the players' own
 * rules ignore the bad ones; the newest N messages are kept, and old ones go
 * when a new one arrives, not when the setting changes.
 */
import {
  choose,
  count,
  empty,
  isFull,
  judge,
  place,
  roll,
  same,
  weigh,
  winner,
  type Position,
  type Side,
  type Spot,
  type Verdict,
} from "./game";

export type Keep = 10 | 30 | 50;
export const keeps: readonly Keep[] = [10, 30, 50];

/** One message in the channel. */
export interface Move {
  readonly id: number;
  readonly game: number;
  readonly by: Side;
  readonly col: number;
  /** What the rules said the last time somebody read it. */
  readonly verdict: Verdict;
}
/** One piece of plastic. It shares its id with the move that brought it. */
export interface Disc {
  readonly id: number;
  readonly by: Side;
  /** On the floor after a flip; on the table if nobody called it back. */
  readonly at: Spot | "floor" | "table";
}

export interface Toy {
  readonly phase: "play" | "flipped" | "reading";
  readonly game: number;
  readonly keep: Keep;
  /** Oldest first. */
  readonly channel: readonly Move[];
  /** Messages of this game that the channel has thrown away. */
  readonly torn: number;
  readonly lastId: number;
  readonly position: Position;
  readonly discs: readonly Disc[];
  /** The board as it was before the flip. */
  readonly seen: Position;
  /** Lines read so far while reading. */
  readonly read: number;
  /** The column Vera has her hand over. */
  readonly plan: number | null;
  /** Once in a while she tries to move twice. */
  readonly trick: "later" | "ready" | "done";
  /** Her moves in this game that you were there for. */
  readonly hers: number;
  readonly bites: number;
  readonly cakeLost: boolean;
  /** Vera plays your side too. */
  readonly auto: boolean;
  readonly flips: number;
  readonly flippedBy: Side;
  /** She is about to flip it herself. */
  readonly grudge: "no" | "yes" | "spent";
  /** The last move the rules threw out, so it can bounce off the board. */
  readonly rejected: Move | null;
  readonly says: string | null;
  readonly caption: string;
  readonly talk: number;
  readonly idle: number;
  readonly seed: number;
  /** Changes when the next step has to be timed again. */
  readonly beat: number;
}

const talk = [
  "My neighbour’s cat is called Democracy.",
  "Is that where you’re putting it?",
  "I used to play this with a judge.",
  "Did you lock your front door?",
  "Interesting. Not good. Interesting.",
  "Don’t mind me. I’m only breathing.",
  "I’ve never lost on a Wednesday.",
  "You blink a lot when you’re worried.",
  "That column has memories for me.",
  "I can hear your plan from here.",
] as const;
const waiting = [
  "Take your time. I brought soup.",
  "The soup is finished.",
  "I’ve started on the neighbour’s soup.",
] as const;
const alone = [
  "Good move, me.",
  "Thank you, me.",
  "I didn’t see that coming.",
  "She’s good. We’re good.",
] as const;
const flipped = [
  "That was my good table.",
  "Again? I’d just found my glasses.",
  "Third time. I’m keeping count, you know.",
  "My cup is fine. Thank you for asking.",
] as const;
const early = [
  "Eager. It’s my turn.",
  "Still my turn.",
  "I’m old, not absent.",
] as const;
const caught = [
  "Worth a try.",
  "My hand slipped. Twice.",
  "That was the wind.",
] as const;
const pick = <T>(list: readonly T[], n: number) => list[n % list.length]!;

/** You sit down in the middle of a game, so there is something to flip. */
const opening = [3, 3, 2, 4, 3, 1, 4, 2, 2, 5] as const;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function begin(): Toy {
  let position = empty;
  const channel: Move[] = [];
  const discs: Disc[] = [];
  opening.forEach((col, i) => {
    const by = i % 2 ? "vera" : "you";
    discs.push({
      id: i + 1,
      by,
      at: { col, row: position.cols[col]!.length },
    });
    position = place(position, by, col);
    channel.push({ id: i + 1, game: 1, by, col, verdict: "ok" });
  });
  return {
    phase: "play",
    game: 1,
    keep: 30,
    channel,
    torn: 0,
    lastId: channel.length,
    position,
    discs,
    seen: position,
    read: 0,
    plan: null,
    trick: "later",
    hers: 0,
    bites: 0,
    cakeLost: false,
    auto: false,
    flips: 0,
    flippedBy: "you",
    grudge: "no",
    rejected: null,
    says: "Your move, dear.",
    caption:
      "You are red. Get four in a row, or lose your temper and flip the table.",
    talk: 0,
    idle: 0,
    seed: 1961,
    beat: 0,
  };
}
export const start: Toy = begin();

/** The lines a replay reads: this game's, from the oldest that is left. */
export const script = (toy: Toy) =>
  toy.channel.filter((m) => m.game === toy.game);
export const isOver = (toy: Toy) =>
  toy.position.line !== null || isFull(toy.position);
/** Whose move it is. On an empty board, guests go first. */
export const turn = (toy: Toy): Side => toy.position.turn ?? "you";

/* ---- A move is a message ---- */

/** Stores the message, as the hub would: it doesn't know the rules. */
function publish(toy: Toy, by: Side, col: number): Toy {
  const verdict = judge(toy.position, by, col);
  const move: Move = {
    id: toy.lastId + 1,
    game: toy.game,
    by,
    col,
    verdict,
  };
  const all = [...toy.channel, move];
  const gone = all.slice(0, -toy.keep).filter((m) => m.game === toy.game);
  const next: Toy = {
    ...toy,
    lastId: move.id,
    channel: all.slice(-toy.keep),
    torn: toy.torn + gone.length,
    idle: 0,
  };
  if (verdict !== "ok") return { ...next, rejected: move };
  return {
    ...next,
    position: place(toy.position, by, col),
    discs: [
      ...toy.discs,
      {
        id: move.id,
        by,
        at: { col, row: toy.position.cols[col]!.length },
      },
    ],
    plan: null,
    rejected: null,
    beat: toy.beat + 1,
  };
}

const firstTorn =
  "The channel is full, so the oldest move was just torn off the receipt. The board looks fine. For now.";

/** What a finished game changes, or a receipt that has just lost its start. */
function settle(toy: Toy, before: Toy): Toy {
  const won = winner(toy.position);
  if (won === "vera")
    return {
      ...toy,
      auto: false,
      trick: "done",
      says: toy.auto
        ? "I beat myself. Fair and square."
        : "Four. Oh, look at that.",
      caption:
        "Vera has four in a row. You could flip the table. It won’t help, but you could.",
    };
  if (won === "you")
    return {
      ...toy,
      auto: false,
      trick: "done",
      grudge: "yes",
      says: "Four. I see. How nice for you.",
      caption: toy.auto
        ? "Vera, playing for you, has beaten Vera. She isn’t taking it well."
        : "You have four in a row. Vera is putting her cup somewhere safe.",
    };
  if (isFull(toy.position))
    return {
      ...toy,
      auto: false,
      trick: "done",
      says: "A draw. We’re both to blame.",
      caption: `The board is full: 42 discs, and the receipt still has ${plural(script(toy).length, "line")}.`,
    };
  if (toy.torn > 0 && before.torn === 0) return { ...toy, caption: firstTorn };
  return toy;
}

function veraMoves(toy: Toy, col: number): Toy {
  const moved = publish(toy, "vera", col);
  const hers = toy.hers + 1;
  const bites = Math.max(0, toy.bites - 1);
  const chat = hers % (toy.auto ? 6 : 2) === 0;
  return settle(
    {
      ...moved,
      hers,
      bites,
      talk: toy.talk + (chat ? 1 : 0),
      trick: toy.trick === "later" && hers >= 3 ? "ready" : toy.trick,
      says:
        toy.bites === 1
          ? "All gone. Now, where were you losing?"
          : toy.bites > 1
            ? "Mm. Is that nutmeg?"
            : chat
              ? pick(toy.auto ? alone : talk, toy.talk)
              : toy.auto
                ? toy.says
                : null,
      caption: toy.auto
        ? toy.caption
        : `Vera answers in column ${col + 1}. Your turn.`,
    },
    toy,
  );
}

function veraCheats(toy: Toy, col: number): Toy {
  return {
    ...publish(toy, "vera", col),
    plan: null,
    trick: "done",
    beat: toy.beat + 1,
    says: pick(caught, toy.game - 1),
    caption:
      "Vera moved twice. The hub stored it, because it can’t play. Both boards can, so both ignore it. Still your turn.",
  };
}

function youMove(toy: Toy, col: number): Toy {
  if (toy.phase === "flipped")
    return {
      ...toy,
      caption: `Column ${col + 1} is on the floor, with the rest of it. Read the receipt first.`,
    };
  if (toy.phase === "reading")
    return { ...toy, caption: "One moment. The old moves go first." };
  const after = publish(toy, "you", col);
  const verdict = after.rejected ? after.rejected.verdict : "ok";
  if (verdict === "ok")
    return settle(
      {
        ...after,
        says: null,
        caption: `You: column ${col + 1}. That was one message, and Vera has it too.`,
      },
      toy,
    );
  const n = after.lastId;
  return {
    ...after,
    says:
      verdict === "over"
        ? "It’s finished, dear."
        : verdict === "full"
          ? "It’s full. Even I can see that."
          : pick(early, n),
    caption:
      verdict === "over"
        ? "The game is over, so the move is ignored. It still takes a line on the receipt."
        : verdict === "full"
          ? `Column ${col + 1} is full. The move is on the receipt, and both boards ignore it.`
          : "Not your turn. The hub stored your move anyway; both boards ignore it.",
  };
}

/* ---- Flip it, read it ---- */

function flip(toy: Toy, by: Side): Toy {
  const flips = toy.flips + 1;
  const n = toy.discs.length;
  // Flipping halfway through a replay doesn't change what you remember.
  const seen = toy.phase === "play" ? toy.position : toy.seen;
  return {
    ...toy,
    phase: "flipped",
    seen,
    position: empty,
    discs: toy.discs.map((d) => ({ ...d, at: "floor" })),
    read: 0,
    plan: null,
    rejected: null,
    cakeLost: toy.cakeLost || toy.bites > 0,
    bites: 0,
    flips,
    flippedBy: by,
    grudge: by === "vera" ? "spent" : toy.grudge === "yes" ? "no" : toy.grudge,
    idle: 0,
    beat: toy.beat + 1,
    says:
      by === "vera"
        ? winner(seen) === "you"
          ? "Oops. What a shame. We’ll never know."
          : "My turn."
        : winner(seen) === "vera"
          ? "I still won. It’s on the paper."
          : pick(flipped, flips - 1),
    caption:
      by === "vera"
        ? "Vera flipped the table herself. But she can’t flip the receipt."
        : n === 0
          ? "You flipped an empty board. Nothing was lost, except some dignity."
          : `${plural(n, "disc")} on the floor. But the receipt was never on the table. Read it from the top and see what comes back.`,
  };
}

const beginReading = (toy: Toy): Toy => ({
  ...toy,
  phase: "reading",
  position: empty,
  read: 0,
  says: null,
  beat: toy.beat + 1,
  caption: `Reading ${plural(script(toy).length, "line")} from the top. Every move, played again in order.`,
});

/** One line of the receipt: the same rules as when it was new. */
function readLine(toy: Toy): Toy {
  const move = script(toy)[toy.read];
  if (!move) return finishReading(toy);
  const verdict = judge(toy.position, move.by, move.col);
  const next: Toy = {
    ...toy,
    read: toy.read + 1,
    beat: toy.beat + 1,
    channel: toy.channel.map((m) => (m.id === move.id ? { ...m, verdict } : m)),
  };
  if (verdict !== "ok") return next;
  const disc: Disc = {
    id: move.id,
    by: move.by,
    at: { col: move.col, row: toy.position.cols[move.col]!.length },
  };
  return {
    ...next,
    position: place(toy.position, move.by, move.col),
    // A move that was ignored before has no disc yet.
    discs: toy.discs.some((d) => d.id === move.id)
      ? toy.discs.map((d) => (d.id === move.id ? disc : d))
      : [...toy.discs, disc],
  };
}

/** How many places on the board differ from what everybody remembers. */
export function misplaced(a: Position, b: Position) {
  let wrong = 0;
  a.cols.forEach((col, c) => {
    const was = b.cols[c]!;
    for (let r = 0; r < Math.max(col.length, was.length); r++)
      if (col[r] !== was[r]) wrong++;
  });
  return wrong;
}

function finishReading(toy: Toy): Toy {
  const done: Toy = {
    ...toy,
    phase: "play",
    discs: toy.discs.map((d) => (d.at === "floor" ? { ...d, at: "table" } : d)),
    grudge:
      toy.grudge === "no" && toy.flips >= 3 && toy.flippedBy === "you"
        ? "yes"
        : toy.grudge,
    auto: toy.auto && !isOver(toy),
    beat: toy.beat + 1,
  };
  const won = winner(toy.position);
  if (same(toy.position, toy.seen)) {
    const discs = plural(count(toy.position), "disc");
    return {
      ...done,
      says:
        won === "vera"
          ? "And I win again. I could watch that all day."
          : won === "you"
            ? "Fine. You won. Twice, now."
            : done.grudge === "yes"
              ? "May I try that?"
              : toy.cakeLost
                ? "And my cake?"
                : "As if nothing happened. I saw it, though.",
      caption:
        toy.torn > 0
          ? "The same board as before the flip. It was already missing its beginning, and now it always will be."
          : toy.cakeLost
            ? `${discs} back where they were. Not the cake. Nobody sent the cake as a message.`
            : `${plural(toy.read, "line")} read, ${discs} back where they were. The board was only a replay.`,
    };
  }
  const wrong = misplaced(toy.position, toy.seen);
  const luck = weigh(toy.position, "vera") - weigh(toy.seen, "vera");
  return {
    ...done,
    says:
      won === "vera"
        ? "Oh. It seems I’ve won."
        : won === "you"
          ? "You won? When?"
          : luck > 0
            ? "Looks right to me."
            : "I remember it differently.",
    caption: `The first ${plural(toy.torn, "line")} had been torn off, so the replay began in the middle: ${plural(wrong, "place")} on the board ${wrong === 1 ? "is" : "are"} wrong. ${won ? "Somebody has even won." : "A whole game can be 42 moves."}`,
  };
}

/* ---- Time ---- */

const cheating = (toy: Toy) => toy.trick === "ready" && !toy.auto;

/** Milliseconds until the next step, or null when it's really your turn. */
export function pace(toy: Toy): number | null {
  if (toy.phase === "flipped") return null;
  if (toy.phase === "reading") {
    if (toy.read === 0) return 900;
    const lines = script(toy).length;
    // The last disc needs a moment to land before anybody comments.
    if (toy.read >= lines) return 700;
    return Math.round(Math.min(190, Math.max(75, 3400 / lines)));
  }
  if (toy.grudge === "yes") return 2600;
  if (isOver(toy)) return null;
  if (toy.auto) return toy.plan === null ? 60 : 240;
  if (turn(toy) === "vera") return toy.plan === null ? 420 : 950;
  if (cheating(toy)) return toy.plan === null ? 1500 : 1000;
  return toy.idle < waiting.length ? 14000 : null;
}
/** Things that must be finished at once when nothing may move by itself. */
const pending = (toy: Toy) =>
  pace(toy) !== null &&
  (toy.phase === "reading" ||
    toy.auto ||
    turn(toy) === "vera" ||
    cheating(toy));

function step(toy: Toy): Toy {
  if (pace(toy) === null) return toy;
  if (toy.phase === "reading") return readLine(toy);
  if (toy.grudge === "yes") return flip(toy, "vera");
  const side = turn(toy);
  const mine = side === "you" && !toy.auto;
  if (mine && !cheating(toy))
    return {
      ...toy,
      idle: toy.idle + 1,
      says: pick(waiting, toy.idle),
      beat: toy.beat + 1,
    };
  if (toy.plan === null) {
    const seed = roll(toy.seed + toy.lastId);
    return {
      ...toy,
      seed,
      beat: toy.beat + 1,
      plan: choose(toy.position, mine ? "vera" : side, seed, {
        cake: toy.bites > 0 && side === "vera",
        // Playing against herself she concentrates, so those games are long.
        ahead: toy.auto ? 3 : 2,
      }),
    };
  }
  if (mine) return veraCheats(toy, toy.plan);
  if (side === "vera") return veraMoves(toy, toy.plan);
  return settle(publish(toy, "you", toy.plan), toy);
}

/* ---- What you can do ---- */

export type Action =
  | { type: "step" }
  | { type: "drop"; col: number; now?: boolean }
  /** The big button: flips the table, or puts it back and reads. */
  | { type: "table"; now?: boolean }
  | { type: "keep"; keep: Keep }
  | { type: "cake" }
  | { type: "auto"; now?: boolean }
  | { type: "again" };

function setKeep(toy: Toy, keep: Keep): Toy {
  const extra = toy.channel.length - keep;
  return {
    ...toy,
    keep,
    caption:
      extra >= 0
        ? `Keeps the newest ${keep} now. But the hub only tidies up when a new message arrives, so make a move.`
        : toy.torn > 0
          ? `Keeps ${keep} from now on. What was torn off before stays gone.`
          : keep === 10
            ? "Keeps the newest 10 now. That is a very short memory for a board game."
            : keep === 30
              ? "30 is what a new channel keeps. A game can have 42 moves. You see the problem."
              : "Keeps 50. The longest possible game is 42 moves, so there is room for eight bad ideas.",
  };
}

function giveCake(toy: Toy): Toy {
  if (toy.phase !== "play")
    return { ...toy, caption: "Cake needs a table. Put that right first." };
  if (toy.bites > 0)
    return {
      ...toy,
      says: "I have some, dear.",
      caption: `Vera still has ${plural(toy.bites, "bite")} of cake. That’s ${plural(toy.bites, "move")} in which she won’t notice yours.`,
    };
  return {
    ...toy,
    bites: 3,
    cakeLost: false,
    idle: 0,
    // She thinks again, and now about cake.
    plan: null,
    beat: toy.beat + 1,
    says: isOver(toy) ? "Finally, a prize." : "Oh, you shouldn’t have.",
    caption: isOver(toy)
      ? "Cake after the game. It changes nothing, but it’s polite."
      : "For three moves Vera looks at the cake and not at your discs. This isn’t cheating. It’s hospitality.",
  };
}

const newGame = (toy: Toy): Toy => ({
  ...start,
  game: toy.game + 1,
  keep: toy.keep,
  channel: toy.channel,
  lastId: toy.lastId,
  position: empty,
  seen: empty,
  discs: [],
  trick: toy.game % 2 ? "done" : "later",
  flips: toy.flips,
  grudge: toy.grudge === "spent" ? "spent" : "no",
  talk: toy.talk,
  seed: toy.seed,
  beat: toy.beat + 1,
  says: "Guests first.",
  caption: `Game ${toy.game + 1}. Every move says which game it belongs to, so the old lines can stay on the receipt.`,
});

function toggleAuto(toy: Toy): Toy {
  if (toy.auto)
    return {
      ...toy,
      auto: false,
      plan: null,
      beat: toy.beat + 1,
      says: "I was just getting to know you.",
      caption: "You play for yourself again.",
    };
  const ready = isOver(toy) ? newGame(toy) : toy;
  return {
    ...ready,
    auto: true,
    plan: null,
    beat: toy.beat + 1,
    says: "Both sides? At last, a worthy opponent.",
    caption:
      toy.phase === "play"
        ? "Vera plays for both of you now. Watch the receipt get longer."
        : "Vera will play for both of you, as soon as the table is up.",
  };
}

function act(toy: Toy, action: Exclude<Action, { type: "step" }>): Toy {
  switch (action.type) {
    case "drop":
      return youMove(toy, action.col);
    case "table":
      return toy.phase === "flipped" ? beginReading(toy) : flip(toy, "you");
    case "keep":
      return setKeep(toy, action.keep);
    case "cake":
      return giveCake(toy);
    case "auto":
      return toggleAuto(toy);
    case "again":
      return newGame(toy);
  }
}

export function play(toy: Toy, action: Action): Toy {
  if (action.type === "step") return step(toy);
  let after = act(toy, action);
  // Without motion nothing happens by itself, so finish the job here.
  if ("now" in action && action.now) {
    // A table that turns over by itself is movement too, so she lets it go.
    const calm = (t: Toy): Toy =>
      t.grudge === "yes" ? { ...t, grudge: "no" } : t;
    after = calm(after);
    for (let i = 0; i < 400 && pending(after); i++) after = calm(step(after));
  }
  return after;
}
