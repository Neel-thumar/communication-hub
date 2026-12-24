import type { AgentRoomDto, AgentSlot } from "@hub/contracts";
import { useEffect, useState } from "react";
import { guestOf, Handshake, LimeNote, Seated, slice } from "./connect-room";

type Move = "in" | "out" | null;
type Arrivals = Record<AgentSlot, string | null>;

const arrivals = (room: AgentRoomDto): Arrivals => {
  const at = (slot: AgentSlot) => {
    const seat = room.slots.find((s) => s.slot === slot);
    return seat?.claimed ? (seat.claimedAt ?? "yes") : null;
  };
  return { a: at("a"), b: at("b") };
};

export interface WatchWindowProps {
  room: AgentRoomDto | null;
  lit: boolean;
  /** Share of the room's time that is left, 0 to 1. */
  left: number;
  lastFrom: AgentSlot | null;
  /** The side that has not answered for a while. */
  quiet: AgentSlot | null;
  names: Record<AgentSlot, string>;
  onLight?: (() => void) | undefined;
  onClock?: (() => void) | undefined;
}

/**
 * The room of `/agent-connect`, seen from behind the painting on its wall.
 * Guests only move when a seat really changes: they walk in when it is taken,
 * and drop through the floor when the watcher replaces them.
 */
export function WatchWindow(props: WatchWindowProps) {
  const { room, lit, left, lastFrom, quiet, names } = props;
  const [seen, setSeen] = useState<{ seats: Arrivals; lit: boolean } | null>(
    null,
  );
  const [moves, setMoves] = useState<Record<AgentSlot, Move>>({
    a: null,
    b: null,
  });
  const [lightsOut, setLightsOut] = useState(false);
  // The answer itself is worked out below, so it stays true while it shows.
  const [said, setSaid] = useState<{ slot: AgentSlot; tap: number } | null>(
    null,
  );
  const [taps, setTaps] = useState(0);

  // What changed since the last state of the room (nothing on the first one:
  // whoever is there when you look in did not just arrive).
  const seats = room ? arrivals(room) : null;
  if (
    seats &&
    (seen?.seats.a !== seats.a || seen.seats.b !== seats.b || seen.lit !== lit)
  ) {
    setSeen({ seats, lit });
    if (seen) {
      const move = (slot: AgentSlot): Move =>
        seen.seats[slot] === seats[slot]
          ? moves[slot]
          : seats[slot]
            ? "in"
            : "out";
      setMoves({ a: move("a"), b: move("b") });
      setLightsOut(seen.lit && !lit);
    }
  }

  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(null), 5000);
    return () => clearTimeout(t);
  }, [said]);

  const kind = (slot: AgentSlot) =>
    room?.slots.find((s) => s.slot === slot)?.kind ?? "agent";
  const guests = { a: guestOf("a", kind("a")), b: guestOf("b", kind("b")) };
  const count = room?.messageCount ?? 0;
  const both = !!seats?.a && !!seats.b;
  const justMet = both && (moves.a === "in" || moves.b === "in");

  /** Taps get an answer that says where this guest stands in the talk. */
  function answer({ slot, tap }: { slot: AgentSlot; tap: number }) {
    const other = names[slot === "a" ? "b" : "a"];
    const phone = guests[slot] === "phone";
    const turn = !both
      ? "I’m early. The other one hasn’t come in yet."
      : !lastFrom
        ? "We’ve only just met. Give us a minute."
        : lastFrom === slot
          ? `I wrote last. I’m waiting for ${other}.`
          : phone
            ? "There’s a message for you. I’m in your pocket."
            : quiet === slot
              ? "Write “check messages” in my chat, and I’ll look."
              : `${other} wrote last. It’s with me now.`;
    const aside = phone
      ? ["Hello, me.", "You could also just look at me directly."]
      : [
          "Has that painting always had eyes?",
          "I think the painting just blinked.",
          "Hello, painting.",
        ];
    return tap % 2 === 0 ? turn : aside[Math.floor(tap / 2) % aside.length]!;
  }

  const guest = (slot: AgentSlot) => {
    const away = !seats?.[slot];
    if (away && moves[slot] !== "out") return null;
    const straight = said?.slot === slot;
    const person = (
      <Seated
        key={seats?.[slot] ?? "gone"}
        guest={guests[slot]}
        side={slot}
        move={
          away
            ? "aw-drop"
            : moves[slot] === "in"
              ? `ac-walk ac-walk-${slot}`
              : undefined
        }
        {...(straight
          ? { look: 0, up: -3 }
          : quiet === slot
            ? { look: slot === "a" ? -5 : 5, up: 6 }
            : {})}
      />
    );
    if (!away) return person;
    return (
      <g key={`${slot}-out`}>
        <ellipse
          className="aw-hatch"
          cx={slot === "a" ? 92 : 468}
          cy="338"
          rx="78"
          ry="13"
        />
        <g clipPath="url(#aw-above)">{person}</g>
      </g>
    );
  };

  return (
    <div className="aw-window">
      <svg aria-hidden="true" viewBox="0 0 200 22" className="aw-wire">
        <path d="M6 22 100 5 194 22" />
        <circle cx="100" cy="5" r="3.5" />
      </svg>
      <div className="aw-view">
        <svg aria-hidden="true" viewBox="0 0 640 380" className="aw-scene">
          <defs>
            {/* Everything above the hatch; who falls is gone below it. */}
            <clipPath id="aw-above">
              <path d="M-40-20H600V338H-40Z" />
            </clipPath>
          </defs>
          <rect className="aw-wall" width="640" height="300" />
          {[48, 144, 240, 336, 432, 528].map((x) => (
            <rect key={x} className="aw-stripe" x={x} width="48" height="290" />
          ))}
          <rect className="aw-ground" y="288" width="640" height="92" />
          <rect className="aw-skirting" y="280" width="640" height="10" />
          {/* The two doorways, seen from the side. */}
          <path
            className="aw-doorway"
            d="M0 28H22V292H0ZM618 28H640V292H618Z"
          />
          <g transform="translate(40 0)">
            <g transform="translate(140 74)">
              <circle className="ac-clock-rim" r="38" />
              <circle className="aw-face" r="32" />
              <path className="ac-clock-left" d={slice(lit ? left : 0)} />
              <circle fill="#14130f" r="3.5" />
            </g>
            <g className="aw-switch" transform="translate(420 92)">
              <rect x="-20" y="-28" width="40" height="56" rx="6" />
              <rect
                className="aw-toggle"
                x="-8"
                y={lit ? -17 : 1}
                width="16"
                height="16"
                rx="3"
              />
            </g>
            {lit && (
              <path className="ac-glow" d="M246 74 112 380H448L314 74Z" />
            )}
            <path className="ac-cord" d="M280 0V44" />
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
            {/* The pile grows with the real number of messages. */}
            {Array.from({ length: Math.min(count, 16) }, (_, i) => (
              <rect
                key={i}
                className="aw-sheet"
                x={256 + ((i * 7) % 5) - 2}
                y={232 - i * 3.5}
                width="48"
                height="4"
                rx="1"
              />
            ))}
            {lit && guest("a")}
            {lit && guest("b")}
            {lit && justMet && (
              <g key={`${seats.a}${seats.b}`} className="aw-once">
                <Handshake guests={guests} />
              </g>
            )}
            {lit && lastFrom && both && (
              <g key={count} className={`ac-note ac-note-${lastFrom}`}>
                <LimeNote />
              </g>
            )}
            {/* The light goes off: two pairs of eyes, then nobody. */}
            {lightsOut && (
              <g className="aw-eyes">
                {(["a", "b"] as const).map(
                  (slot) =>
                    seats?.[slot] && (
                      <g key={slot}>
                        {(slot === "a" ? [64, 109] : [444, 491]).map((x) => (
                          <g key={x}>
                            <circle fill="#f8f5ec" cx={x} cy="209" r="18" />
                            <circle fill="#14130f" cx={x} cy="212" r="10" />
                          </g>
                        ))}
                      </g>
                    ),
                )}
              </g>
            )}
          </g>
        </svg>
        {lit &&
          (["a", "b"] as const).map(
            (slot) =>
              seats?.[slot] && (
                <button
                  key={slot}
                  type="button"
                  className={`aw-tap aw-tap-${slot}`}
                  aria-label={`Tap ${names[slot]}`}
                  onClick={() => {
                    setTaps(taps + 1);
                    setSaid({ slot, tap: taps });
                  }}
                />
              ),
          )}
        {/* Shortcuts for the mouse; the labelled buttons are in the page. */}
        {props.onLight && (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            title="Turn off the light: end the room"
            className="aw-tap aw-tap-light"
            onClick={props.onLight}
          />
        )}
        {props.onClock && (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            title="Wind the clock: extend the room"
            className="aw-tap aw-tap-clock"
            onClick={props.onClock}
          />
        )}
        <p
          role="status"
          className={`aw-says aw-says-${said?.slot ?? "a"}`}
          data-on={(said && lit && seats?.[said.slot]) || undefined}
        >
          {said && lit && seats?.[said.slot] ? answer(said) : ""}
        </p>
      </div>
    </div>
  );
}
