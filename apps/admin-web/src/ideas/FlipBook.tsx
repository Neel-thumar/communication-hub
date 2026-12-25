import { useState } from "react";
import { Link } from "react-router";
import { CoverArt } from "./gallery-cover";
import { halves } from "./gallery-plan";
import { useReducedMotion } from "./kit";
import type { Idea } from "./types";

export interface Pair {
  readonly left: Idea;
  readonly right: Idea;
}

export type Side = keyof Pair;

/** One half of the book, lying flat. `over` still covers it during a turn. */
function Half({
  side,
  idea,
  over,
  onTurn,
}: {
  side: Side;
  idea: Idea;
  over: Idea | null;
  onTurn: () => void;
}) {
  return (
    <button
      type="button"
      className={`gy-half gy-${side}`}
      aria-label={`Turn the ${side} page`}
      onClick={onTurn}
    >
      <span key={idea.id} className="gy-page">
        <CoverArt idea={idea} />
      </span>
      {over && over.id !== idea.id && (
        <span key={`over-${over.id}`} className="gy-page">
          <CoverArt idea={over} />
        </span>
      )}
    </button>
  );
}

/**
 * The sheet in the air. It lifts off one side with the old picture on it, goes
 * over the rings, and lands on the other side with its back up.
 */
function Leaf({
  from,
  front,
  back,
  onLanded,
}: {
  from: Side;
  front: Idea;
  back: Idea;
  onLanded: () => void;
}) {
  const to = from === "left" ? "right" : "left";
  return (
    <span
      className={`gy-leaf gy-from-${from}`}
      aria-hidden="true"
      // The covers have animations of their own, and those bubble.
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) onLanded();
      }}
    >
      <span className={`gy-face gy-${from}`}>
        <span className="gy-page">
          <CoverArt idea={front} />
        </span>
      </span>
      <span className={`gy-face gy-back gy-${to}`}>
        <span className="gy-page">
          <CoverArt idea={back} />
        </span>
      </span>
    </span>
  );
}

/**
 * A book cut down the middle, like the ones where you put a duck's head on a
 * policeman. Left is when something happens, right is what happens then: every
 * Linkwell project is made of these two halves.
 */
export function FlipBook({
  pair,
  before,
  from,
  turn,
  onTurn,
  onShuffle,
}: {
  pair: Pair;
  before: Pair;
  /** The side the last sheet was lifted from. */
  from: Side;
  /** Counts the turns, so that each one gets a sheet of its own. */
  turn: number;
  onTurn: (side: Side) => void;
  onShuffle: () => void;
}) {
  const { left, right } = pair;
  const [landed, setLanded] = useState(turn);
  const turning = !useReducedMotion() && turn !== landed;
  const to = from === "left" ? "right" : "left";
  const over = (side: Side) => (turning && side === to ? before[side] : null);
  const same = left.id === right.id;
  return (
    <div className="gy-mix">
      <div className="gy-book">
        <Half
          side="left"
          idea={left}
          over={over("left")}
          onTurn={() => onTurn("left")}
        />
        <Half
          side="right"
          idea={right}
          over={over("right")}
          onTurn={() => onTurn("right")}
        />
        {turning && (
          <Leaf
            key={turn}
            from={from}
            front={before[from]}
            back={pair[to]}
            onLanded={() => setLanded(turn)}
          />
        )}
        <span className="gy-rings" aria-hidden="true" />
      </div>
      <p className="gy-sentence" role="status">
        <span>When {halves[left.id]!.when},</span>{" "}
        <span>{halves[right.id]!.then}.</span>
      </p>
      <div className="gy-turn">
        <button type="button" onClick={onShuffle}>
          Turn both
        </button>
        <a href="#yours">Build this one</a>
        <p>
          {same ? (
            <>
              This one is real:{" "}
              <Link to={`/ideas/${left.id}`}>{left.title}</Link>
            </>
          ) : (
            <>
              Half <Link to={`/ideas/${left.id}`}>{left.title}</Link>, half{" "}
              <Link to={`/ideas/${right.id}`}>{right.title}</Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
