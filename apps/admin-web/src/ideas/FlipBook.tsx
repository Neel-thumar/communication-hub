import { Link } from "react-router";
import { CoverArt } from "./gallery-cover";
import { halves } from "./gallery-plan";
import type { Idea } from "./types";

export interface Pair {
  readonly left: Idea;
  readonly right: Idea;
}

/** One half of the book: the page that lies there, and the one turned onto it. */
function Half({
  side,
  idea,
  was,
  onTurn,
}: {
  side: "left" | "right";
  idea: Idea;
  was: Idea;
  onTurn: () => void;
}) {
  return (
    <button
      type="button"
      className={`gy-half gy-${side}`}
      aria-label={`Turn the ${side} page`}
      onClick={onTurn}
    >
      {was.id !== idea.id && (
        <span className="gy-page">
          <CoverArt idea={was} />
        </span>
      )}
      <span key={idea.id} className="gy-page gy-turned">
        <CoverArt idea={idea} />
      </span>
    </button>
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
  onTurn,
  onShuffle,
}: {
  pair: Pair;
  before: Pair;
  onTurn: (side: keyof Pair) => void;
  onShuffle: () => void;
}) {
  const { left, right } = pair;
  const same = left.id === right.id;
  return (
    <div className="gy-mix">
      <div className="gy-book">
        <Half
          side="left"
          idea={left}
          was={before.left}
          onTurn={() => onTurn("left")}
        />
        <Half
          side="right"
          idea={right}
          was={before.right}
          onTurn={() => onTurn("right")}
        />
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
