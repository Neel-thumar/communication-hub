import {
  memo,
  useEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { Prompt, useAwake, useReducedMotion } from "../kit";
import { Disc, Rejected } from "./Disc";
import { COLS, ROWS, type Side, type Verdict } from "./game";
import {
  Arm,
  Board,
  Cake,
  Hand,
  Underside,
  Vera,
  type Face,
} from "./game-lobby-cast";
import {
  isOver,
  keeps,
  pace,
  play,
  script,
  start,
  turn,
  type Action,
  type Move,
  type Toy,
} from "./game-lobby-state";
import { Leaflet, Nobody, Roll, Server, Stacks } from "./game-lobby-parts";
import idea from "./idea";
import { clack, crash, wakeSound } from "./sound";
import "./game-lobby.css";

const names: Record<Side, string> = { you: "You", vera: "Vera" };
const at = (col: number, row = 0) =>
  ({ "--col": col, "--row": row }) as CSSProperties;

/* ---- Vera ---- */

function faceOf(toy: Toy): Face {
  const won = toy.position.line
    ? toy.position.cols[toy.position.line[0]!.col]![toy.position.line[0]!.row]
    : null;
  if (toy.phase === "flipped")
    return toy.flippedBy === "vera" ? "innocent" : "struck";
  if (toy.phase === "reading") return "reading";
  if (won) return won === "vera" ? "smug" : "sour";
  if (toy.rejected) return toy.rejected.by === "vera" ? "innocent" : "stern";
  if (toy.bites > 0) return "fed";
  return toy.plan === null ? "amused" : "thinking";
}

/** Her eyes give her away: she looks at the column she is about to use. */
function lookOf(toy: Toy, aim: number | null): [number, number] {
  if (toy.phase === "flipped")
    return toy.flippedBy === "vera" ? [11, -11] : [0, 5];
  if (toy.phase === "reading") return [13, -4];
  if (toy.bites > 0) return [-11, 11];
  const col = toy.plan ?? aim;
  if (col === null) return [2, 4];
  return [Math.max(-13, Math.min(13, (col - 2) * 4.5)), 8];
}

/* ---- The channel, as a till receipt ---- */

const why: Record<Exclude<Verdict, "ok">, string> = {
  turn: "not their turn, ignored",
  full: "column full, ignored",
  over: "game over, ignored",
};

const Line = memo(function Line({
  move,
  old,
  now,
}: {
  move: Move;
  old: boolean;
  now: boolean;
}) {
  const bad = !old && move.verdict !== "ok";
  return (
    <li
      className="gl-line"
      data-by={move.by}
      data-old={old || undefined}
      data-bad={bad || undefined}
      data-now={now || undefined}
    >
      <small>{move.id}</small>
      <i aria-hidden="true" />
      <span className="gl-move">
        {names[move.by]}
        <span className="sr-only">, column</span> <b>{move.col + 1}</b>
      </span>
      {!old && move.verdict !== "ok" && (
        <span className="sr-only">, {why[move.verdict]}</span>
      )}
      {old && <span className="sr-only">, game {move.game}</span>}
    </li>
  );
});

function Receipt({
  toy,
  onKeep,
}: {
  toy: Toy;
  onKeep: (keep: Toy["keep"]) => void;
}) {
  const paper = useRef<HTMLOListElement>(null);
  const lines = script(toy);
  const reading =
    toy.phase === "reading" ? lines[Math.max(0, toy.read - 1)] : null;
  const last = toy.channel.at(-1);
  const gone = toy.lastId - toy.channel.length;

  // Keep the line that matters in sight, without moving the page.
  useEffect(() => {
    const el = paper.current;
    if (!el) return;
    const line = el.querySelector<HTMLElement>("[data-now]");
    if (line) {
      el.scrollTop = line.offsetTop - el.clientHeight / 2;
      el.scrollLeft = line.offsetLeft - el.clientWidth / 2;
    } else {
      el.scrollTop = el.scrollHeight;
      el.scrollLeft = el.scrollWidth;
    }
  }, [toy.lastId, toy.read, toy.phase]);

  return (
    <section className="gl-channel" aria-labelledby="gl-channel-title">
      <h2 id="gl-channel-title" className="sr-only">
        The channel: every move is a message
      </h2>
      <div className="gl-paper" data-torn={gone > 0 || undefined}>
        {gone > 0 && (
          <span key={gone} className="gl-scrap" aria-hidden="true" />
        )}
        <ol
          ref={paper}
          className="gl-lines"
          tabIndex={0}
          aria-label="Messages in the channel, oldest first"
        >
          {toy.channel.map((m) => (
            <Line
              key={m.id}
              move={m}
              old={m.game !== toy.game}
              now={m === reading}
            />
          ))}
        </ol>
      </div>
      <div className="gl-printer">
        <p className="gl-display">
          <span>
            {toy.channel.length} kept
            {gone > 0 && `, ${gone} torn off`}
          </span>
          {last && <code>{`{"game":${last.game},"col":${last.col + 1}}`}</code>}
        </p>
        <fieldset className="gl-keeps">
          <legend>The channel keeps</legend>
          {keeps.map((n) => (
            <label key={n}>
              <input
                type="radio"
                name="gl-keep"
                checked={toy.keep === n}
                onChange={() => onKeep(n)}
              />
              <span>{n}</span>
            </label>
          ))}
        </fieldset>
      </div>
    </section>
  );
}

/* ---- The table ---- */

const describe = (toy: Toy, col: number) => {
  const stack = toy.position.cols[col]!;
  if (toy.phase !== "play") return `Column ${col + 1}`;
  if (!stack.length) return `Column ${col + 1}, empty`;
  const list = stack.map((s) => names[s]).join(", ");
  return `Column ${col + 1}${stack.length === ROWS ? ", full" : ""}, from the bottom: ${list}`;
};

/**
 * Seven real buttons. A finger or mouse may also slide over them first: the
 * disc follows and drops where you let go.
 */
function Columns({
  toy,
  onAim,
  onDrop,
}: {
  toy: Toy;
  onAim: (col: number | null) => void;
  onDrop: (col: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const dropped = useRef(-1000);
  const under = (e: PointerEvent) => {
    const { left, width } = box.current!.getBoundingClientRect();
    const col = Math.floor(((e.clientX - left) / width) * COLS);
    return col >= 0 && col < COLS ? col : null;
  };
  return (
    <div
      ref={box}
      className="gl-columns"
      onPointerDown={(e) => {
        if (e.button) return;
        held.current = true;
        onAim(under(e));
      }}
      onPointerMove={(e) => {
        if (held.current || e.pointerType === "mouse") onAim(under(e));
      }}
      onPointerUp={(e) => {
        const col = under(e);
        if (held.current && col !== null) {
          dropped.current = e.timeStamp;
          onDrop(col);
        }
        held.current = false;
        if (e.pointerType !== "mouse") onAim(null);
      }}
      onPointerCancel={() => {
        held.current = false;
        onAim(null);
      }}
      onPointerLeave={() => {
        held.current = false;
        onAim(null);
      }}
    >
      {toy.position.cols.map((_, col) => (
        <button
          key={col}
          type="button"
          aria-label={describe(toy, col)}
          onFocus={(e) => e.target.matches(":focus-visible") && onAim(col)}
          onBlur={() => onAim(null)}
          // Pointers are handled above; this is for keys and screen readers.
          onClick={(e) => {
            if (e.timeStamp - dropped.current > 400) onDrop(col);
          }}
        />
      ))}
    </div>
  );
}

function Table({
  toy,
  still,
  send,
}: {
  toy: Toy;
  still: boolean;
  send: (action: Action) => void;
}) {
  const [aim, setAim] = useState<number | null>(null);
  const yours =
    toy.phase === "play" && turn(toy) === "you" && !toy.auto && !isOver(toy);
  const oldest = Math.min(...toy.discs.map((d) => d.id));
  const spot = aim ?? 6;
  const [lookX, lookY] = lookOf(toy, yours ? aim : null);
  const stack = toy.position.cols[spot]!.length;
  const reaching = toy.plan !== null && !(toy.auto && turn(toy) === "you");
  const up = toy.phase !== "flipped";
  return (
    <div className="gl-scene">
      <div className="gl-floor" aria-hidden="true" />
      <div className="gl-origin">
        <Vera
          face={faceOf(toy)}
          lookX={lookX}
          lookY={lookY}
          cup={up && toy.grudge !== "yes" ? "down" : "up"}
        />
        <div
          className="gl-arm"
          data-up={reaching || undefined}
          style={at(toy.plan ?? 4)}
          aria-hidden="true"
        >
          <Arm />
        </div>
      </div>
      <div className="gl-table" aria-hidden="true">
        <div className="gl-top" />
        <div className="gl-lip" />
      </div>
      <div className="gl-origin">
        <Underside flips={toy.flips} />
        <div className="gl-discs" aria-hidden="true">
          {toy.discs.map((d) => (
            <Disc
              key={`${toy.game}-${d.id}`}
              id={d.id}
              by={d.by}
              at={d.at}
              oldest={d.id === oldest}
              still={still}
            />
          ))}
          {toy.rejected && !still && (
            <Rejected
              key={toy.rejected.id}
              by={toy.rejected.by}
              col={toy.rejected.col}
            />
          )}
        </div>
        <div
          className="gl-held"
          data-shown={yours || undefined}
          data-hint={
            (aim === null && toy.lastId === 10 && !toy.flips) || undefined
          }
          style={at(spot)}
          aria-hidden="true"
        >
          <span className="gl-disc" data-by="you" />
        </div>
        <div className="gl-board">
          <Board />
          {yours && aim !== null && stack < ROWS && (
            <span className="gl-ghost" style={at(spot, ROWS - 1 - stack)} />
          )}
          {toy.position.line?.map((s) => (
            <span
              key={`${s.col} ${s.row}`}
              className="gl-ring"
              style={at(s.col, ROWS - 1 - s.row)}
            />
          ))}
        </div>
        <Columns
          toy={toy}
          onAim={setAim}
          onDrop={(col) => send({ type: "drop", col })}
        />
        <div className="gl-cake" aria-hidden="true">
          <Cake bites={toy.bites} />
        </div>
        <p className="gl-says">
          {toy.says && <span key={toy.says}>{toy.says}</span>}
        </p>
      </div>
      <div className="gl-edge">
        <Hand />
        <button
          type="button"
          className="gl-flip"
          onClick={() => send({ type: "table" })}
        >
          {up ? "Flip the table" : "Read the receipt"}
        </button>
        <Hand />
      </div>
    </div>
  );
}

function Game() {
  const [toy, dispatch] = useReducer(play, start);
  const [sound, setSound] = useState(false);
  const room = useRef<HTMLDivElement>(null);
  const awake = useAwake(room);
  const reduced = useReducedMotion();
  const wait = pace(toy);

  // One timer. Clicks out of turn don't touch `beat`, so they can't stall her.
  useEffect(() => {
    if (!awake || reduced || wait === null) return;
    const timer = setTimeout(() => dispatch({ type: "step" }), wait);
    return () => clearTimeout(timer);
  }, [awake, reduced, wait, toy.beat]);

  const heard = useRef(toy);
  useEffect(() => {
    const before = heard.current;
    heard.current = toy;
    if (!sound || before === toy) return;
    if (toy.phase === "flipped" && before.phase !== "flipped") crash();
    else if (toy.position !== before.position && toy.phase !== "flipped") {
      const last = toy.position.cols.findIndex(
        (c, i) => c.length > before.position.cols[i]!.length,
      );
      if (last >= 0) clack(toy.position.cols[last]!.length);
    } else if (toy.rejected && toy.rejected !== before.rejected) clack(9, 0.05);
  }, [toy, sound]);

  const send = (action: Action) =>
    dispatch(
      action.type === "drop" ||
        action.type === "table" ||
        action.type === "auto"
        ? { ...action, now: reduced }
        : action,
    );

  return (
    <div ref={room} className="gl-room" data-phase={toy.phase}>
      <div className="gl-words">
        <h1>Flip the table</h1>
        <p className="gl-intro">
          <span>A board game for two, wherever you both are. </span>
          Every move is a message.
        </p>
      </div>
      <p className="gl-caption" role="status">
        {toy.caption}
      </p>
      <Table toy={toy} still={reduced} send={send} />
      <Receipt toy={toy} onKeep={(keep) => send({ type: "keep", keep })} />
      <div className="gl-tools">
        <button type="button" onClick={() => send({ type: "cake" })}>
          Cut Vera some cake
        </button>
        <button type="button" onClick={() => send({ type: "auto" })}>
          {toy.auto ? "I’ll play myself" : "Let Vera play for you"}
        </button>
        <button type="button" onClick={() => send({ type: "again" })}>
          New game
        </button>
        <button
          type="button"
          aria-pressed={sound}
          onClick={() => {
            if (!sound) wakeSound();
            setSound(!sound);
          }}
        >
          {sound ? "Sound is on" : "Sound is off"}
        </button>
        <p>It’s a toy. Nothing is really sent.</p>
      </div>
    </div>
  );
}

/* ---- After the game ---- */

const parts = [
  [
    "One json channel",
    "Both players are in it. Let it keep 50: the longest game has 42 moves, and a new channel keeps only 30.",
    Roll,
  ],
  [
    "Two devices",
    "One per player, each with its own token. The hub writes the sender on every move, so nobody can move for you.",
    Stacks,
  ],
  [
    "A small server",
    "It holds the token and shows the page. A web page can’t talk to the hub by itself.",
    Server,
  ],
  [
    "Your rules",
    "The hub delivers any move, even a silly one. Each side checks it and skips the bad ones.",
    Leaflet,
  ],
  ["No Vera", "This place is empty. Bring your own opponent.", Nobody],
] as const;

/** The parts, in the tray of a game box. One place stays empty. */
function Box() {
  return (
    <section className="gl-box" aria-labelledby="gl-box-title">
      <h2 id="gl-box-title">In the real box</h2>
      <ul>
        {parts.map(([name, text, Drawing]) => (
          <li key={name}>
            <svg viewBox="0 0 220 200" aria-hidden="true">
              <Drawing />
            </svg>
            <div>
              <h3>{name}</h3>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Page() {
  return (
    <>
      <Game />
      <Box />
      <Prompt idea={idea} title="Rules for your agent" />
      <p className="gl-invite">
        Linkwell accounts are by invitation. One is enough for a game: you can
        make a device for each player.
      </p>
    </>
  );
}
