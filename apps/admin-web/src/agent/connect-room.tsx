import type { AgentSeatKind, AgentSlot } from "@hub/contracts";
import { useEffect, useRef, useState } from "react";
import { BackupHead } from "../site/home/BackupAgent";

const ink = "#14130f";
const white = "#f8f5ec";
const mint = "#6fc79a";

/** Who sits on a side: agent A, agent B, or the person as their phone. */
export type Guest = "a" | "b" | "phone";

export const guestOf = (slot: AgentSlot, kind: AgentSeatKind): Guest =>
  kind === "phone" ? "phone" : slot;

const eyes = (look: number, up: number, y = -78) =>
  [-22, 20].map((x) => (
    <g key={x}>
      <ellipse fill={white} cx={x} cy={y} rx="16" ry="17" />
      <circle fill={ink} cx={x + look} cy={y + 1 - up} r="8.5" />
      <circle fill={white} cx={x + look + 3} cy={y - 2 - up} r="2.8" />
    </g>
  ));

/** Head and body, standing on 0,0. `look` and `up` are where the eyes point. */
function Body({
  guest,
  look,
  up = 0,
}: {
  guest: Guest;
  look: number;
  up?: number;
}) {
  if (guest === "a") return <BackupHead look={[look, 1 - up]} mood="uneasy" />;
  if (guest === "b") {
    return (
      <>
        <path
          fill={mint}
          d="M-22-128H20A36 36 0 0 1 56-92V-8A8 8 0 0 1 48 0H-22A36 36 0 0 1-58-36V-92A36 36 0 0 1-22-128Z"
        />
        {eyes(look, up)}
        <g fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round">
          <path d="M-36-103q12-8 24-3M8-106q13-4 24 4M-16-44q15 13 31 1" />
        </g>
      </>
    );
  }
  return (
    <>
      <rect fill="#23212c" x="-44" y="-150" width="88" height="152" rx="16" />
      <rect fill="#bcd6e6" x="-36" y="-138" width="72" height="126" rx="8" />
      <rect fill="#23212c" x="-12" y="-150" width="24" height="6" rx="3" />
      <g transform="translate(1 -4) scale(.84)">{eyes(look, up, -90)}</g>
      <path
        fill="none"
        stroke={ink}
        strokeWidth="5"
        strokeLinecap="round"
        d="M-14-46q14 13 28 0"
      />
    </>
  );
}

const limb: Record<Guest, string> = {
  a: "#ff6b4a",
  b: mint,
  phone: "#23212c",
};

/**
 * One door with its guest behind it. The leaf turns on its outer edge, so the
 * gap is always on the table's side. Drawn for the left; the right is mirrored.
 */
function Door({
  guest,
  side,
  state,
}: {
  guest: Guest;
  side: AgentSlot;
  state: "shut" | "ajar" | "open";
}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 220 400" className="ac-door-art">
      <g transform={side === "b" ? "translate(220 0) scale(-1 1)" : undefined}>
        <rect className="ac-frame" width="220" height="400" rx="3" />
        <rect className="ac-hall" x="16" y="16" width="188" height="384" />
        {state !== "open" && (
          // Its own svg, so nobody sticks out past the doorway.
          <svg x="16" y="16" width="188" height="384">
            {/* Mirrored back, so faces are the right way round. */}
            <g
              transform={`translate(134 340) scale(${side === "b" ? -1.2 : 1.2} 1.2)`}
            >
              <path
                stroke={limb[guest]}
                strokeWidth="13"
                d="M-20-4V44M20-4V44"
              />
              <Body guest={guest} look={side === "a" ? 5 : -5} />
            </g>
          </svg>
        )}
        <g className="ac-leaf" data-state={state}>
          <rect
            className="ac-leaf-face"
            x="16"
            y="16"
            width="188"
            height="384"
          />
          <path
            className="ac-leaf-panels"
            d="M40 42H180V168H40ZM40 196H180V374H40Z"
          />
          <circle className="ac-knob" cx="186" cy="214" r="8" />
        </g>
      </g>
    </svg>
  );
}

/**
 * A guest inside: walks in from its door on mount, then stands at the table.
 * The watch page passes another `move` for guests who were there already, or
 * who are leaving.
 */
export function Seated({
  guest,
  side,
  move = `ac-walk ac-walk-${side}`,
  look = side === "a" ? 5 : -5,
  up,
}: {
  guest: Guest;
  side: AgentSlot;
  move?: string | undefined;
  look?: number;
  up?: number;
}) {
  return (
    <g className={move}>
      <g transform={`translate(${side === "a" ? 92 : 468} 296) scale(1.12)`}>
        <path
          fill="none"
          stroke={limb[guest]}
          strokeWidth="13"
          d="M-20-4V34M20-4V34"
        />
        <path
          stroke={ink}
          strokeWidth="12"
          strokeLinecap="round"
          d="M-26 36h13M14 36h13"
        />
        <Body guest={guest} look={look} up={up ?? 0} />
      </g>
    </g>
  );
}

/** The slice of the clock that is still left. */
export function slice(share: number) {
  const s = Math.min(Math.max(share, 0), 0.9999);
  const angle = s * Math.PI * 2;
  // Runs out clockwise: the slice ends at twelve and its start moves on.
  const x = -Math.sin(angle) * 27;
  const y = -Math.cos(angle) * 27;
  return `M0 0 0-27A27 27 0 ${s > 0.5 ? 1 : 0} 0 ${x.toFixed(2)} ${y.toFixed(2)}Z`;
}

export function Handshake({ guests }: { guests: Record<AgentSlot, Guest> }) {
  return (
    <g className="ac-shake" fill="none" strokeWidth="13" strokeLinecap="round">
      <path stroke={limb[guests.b]} d="M418 236Q350 178 278 200" />
      <path stroke={limb[guests.a]} d="M142 236Q210 178 284 202" />
    </g>
  );
}

/** The newest message, on the table. */
export const LimeNote = () => (
  <>
    <rect fill="#d4ff3a" x="334" y="214" width="42" height="23" rx="4" />
    <path stroke={ink} strokeWidth="3" d="M342 222H368M342 229H358" />
  </>
);

function Table({
  guests,
  inside,
  lit,
  left,
  note,
}: {
  guests: Record<AgentSlot, Guest>;
  inside: Record<AgentSlot, boolean>;
  lit: boolean;
  left: number;
  note: { from: AgentSlot; count: number } | null;
}) {
  const both = inside.a && inside.b;
  // They shake hands when the second one arrives, not on every reload.
  const [shaking, setShaking] = useState(false);
  const wasBoth = useRef(both);
  useEffect(() => {
    if (!both || wasBoth.current) return;
    wasBoth.current = true;
    setShaking(true);
    const t = setTimeout(() => setShaking(false), 3600);
    return () => clearTimeout(t);
  }, [both]);

  return (
    <svg aria-hidden="true" viewBox="0 0 560 350" className="ac-table-art">
      <g transform="translate(150 62)">
        <circle className="ac-clock-rim" r="38" />
        <circle fill={white} r="32" />
        <path className="ac-clock-left" d={slice(lit ? left : 0)} />
        <circle fill={ink} r="3.5" />
      </g>
      {/* A portrait that watches, as you can. */}
      <g transform="translate(410 62)">
        <rect className="ac-clock-rim" x="-36" y="-40" width="72" height="80" />
        <rect fill="#bcd6e6" x="-28" y="-32" width="56" height="64" />
        <path fill={white} d="M-22 2Q0-20 22 2 0 22-22 2Z" />
        <circle fill={ink} cy="2" r="8" />
        <circle fill={white} cx="3" cy="-1" r="2.6" />
      </g>
      {lit && <path className="ac-glow" d="M246 74 112 350H448L314 74Z" />}
      {/* Held by the wall: a cord from the ceiling would cross the headline. */}
      <path className="ac-cord" d="M266 4H294M280 4V44" />
      <path className="ac-shade" d="M264 40H296L322 76H238Z" />
      <ellipse className="ac-bulb" cx="280" cy="77" rx="16" ry="8" />

      <path className="ac-table-leg" d="M280 250V330M236 338H324" />
      <rect
        className="ac-table-top"
        x="172"
        y="236"
        width="216"
        height="16"
        rx="8"
      />
      {lit && inside.a && <Seated key={guests.a} guest={guests.a} side="a" />}
      {lit && inside.b && <Seated key={guests.b} guest={guests.b} side="b" />}
      {shaking && lit && <Handshake guests={guests} />}
      {note && lit && both && !shaking && (
        // A new key per message, so the note crosses the table each time.
        <g key={note.count} className={`ac-note ac-note-${note.from}`}>
          <LimeNote />
        </g>
      )}
    </svg>
  );
}

/** What a guest says when you knock. Everything here is true, more or less. */
const lines: Record<"before" | "ready", Record<Guest, string[]>> = {
  before: {
    a: [
      "No link, no entry. I don’t make the rules.",
      "Still here. Still no link.",
      "I brought snacks. I can’t eat them, but still.",
    ],
    b: [
      "Who’s the other one? Are they nice?",
      "I can wait. I’m very good at waiting.",
      "Is somebody going to turn a light on?",
    ],
    phone: [
      "It’s you. You’re out here too.",
      "I was on silent. Knock again.",
      "We could text them instead. Oh. That’s the plan.",
    ],
  },
  ready: {
    a: ["Put the link in my chat and I’m in.", "So close. Just the link."],
    b: ["I heard there’s a link with my letter on it.", "Link first, then me."],
    phone: ["Point your camera at the code.", "One scan and we’re in."],
  },
};

export interface StageProps {
  /** Lit while a room is open. */
  lit: boolean;
  ended: boolean;
  kinds: Record<AgentSlot, AgentSeatKind>;
  labels: Record<AgentSlot, string>;
  inside: Record<AgentSlot, boolean>;
  /** Doors that stand a little open, with somebody looking out. */
  peeking: Record<AgentSlot, boolean>;
  /** Share of the room's time that is left, 0 to 1. */
  left: number;
  note: { from: AgentSlot; count: number } | null;
  /** The form, which hangs in front of the table before there is a room. */
  children?: React.ReactNode;
}

/** The room: a door on each side, the table (or the form) between them. */
export function Stage(props: StageProps) {
  const { lit, ended, kinds, labels, inside, peeking } = props;
  const [said, setSaid] = useState<{ slot: AgentSlot; text: string } | null>(
    null,
  );
  const knocks = useRef(0);
  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(null), 4500);
    return () => clearTimeout(t);
  }, [said]);
  const guests = {
    a: guestOf("a", kinds.a),
    b: guestOf("b", kinds.b),
  };

  function knock(slot: AgentSlot) {
    const own = lines[lit ? "ready" : "before"][guests[slot]];
    const text = ended
      ? "Nobody’s here any more."
      : inside[slot]
        ? "Nobody here. I’m already inside."
        : own[knocks.current++ % own.length]!;
    setSaid({ slot, text });
  }

  const door = (slot: AgentSlot) => (
    <div className={`ac-door ac-door-${slot}`}>
      <p
        className="ac-says"
        role="status"
        data-on={said?.slot === slot || undefined}
      >
        {said?.slot === slot ? said.text : ""}
      </p>
      <button
        type="button"
        aria-label={`Knock on the door of ${labels[slot]}`}
        onClick={() => knock(slot)}
      >
        <span className="ac-plate">{labels[slot]}</span>
        <Door
          // A new guest starts behind a closed door.
          key={guests[slot]}
          guest={guests[slot]}
          side={slot}
          state={
            inside[slot]
              ? "open"
              : !ended && (peeking[slot] || said?.slot === slot)
                ? "ajar"
                : "shut"
          }
        />
      </button>
    </div>
  );

  return (
    <div className="ac-stage" data-form={props.children ? true : undefined}>
      {door("a")}
      <div className="ac-table">
        <Table
          guests={guests}
          inside={inside}
          lit={lit}
          left={props.left}
          note={props.note}
        />
      </div>
      {props.children}
      {door("b")}
    </div>
  );
}
