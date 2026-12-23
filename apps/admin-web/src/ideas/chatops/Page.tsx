import { useEffect, useReducer, useRef, useState } from "react";
import { Prompt, useStill } from "../kit";
import {
  Audience,
  Booth,
  Critic,
  Footlight,
  Manager,
  Pip,
  Stage,
} from "./curtain-cast";
import {
  failed,
  pace,
  parts,
  PATIENCE,
  people,
  play,
  review,
  start,
  type Evening,
  type Part,
  type Person,
} from "./curtain-state";
import "./Curtain.css";
import idea from "./idea";
import { applause, chime, fanfare, honk, wakeSound } from "./sound";

const names: Record<Part, string> = {
  lights: "Lights",
  set: "Castle",
  horse: "Horse",
  music: "Music",
};
const broken: Record<Part, string> = {
  lights: "lights",
  set: "castle",
  horse: "horse",
  music: "music",
};

function mood(e: Evening) {
  if (e.phase === "cancelled") return "gone";
  if (e.phase === "over") {
    const bad = failed(e.tests).length;
    return bad === 0 || bad === 4 ? "wild" : "clap";
  }
  return e.request && e.request.left <= PATIENCE / 2 ? "cough" : "calm";
}

/** Both halves of the curtain carry the whole title; each shows its half. */
function Curtain({ side }: { side: "left" | "right" }) {
  return (
    <div className={`ct-curtain ct-curtain-${side}`} aria-hidden="true">
      <span>Curtain up</span>
    </div>
  );
}

export default function Page() {
  const house = useRef<HTMLElement>(null);
  const still = useStill(house);
  const [e, act] = useReducer(play, start);
  const [loud, setLoud] = useState(true);

  useEffect(() => {
    const ms = pace(e);
    if (still || ms === null) return;
    const id = setTimeout(() => act({ type: "step" }), ms);
    return () => clearTimeout(id);
  }, [e, still]);

  // Sound follows the show. It can only start after a click on "go".
  const { phase, beat } = e;
  const inTune = e.tests.music;
  const warm = mood(e) === "wild";
  useEffect(() => {
    if (!loud) return;
    if (phase === "show" && beat === 4) (inTune ? fanfare : honk)();
    if (phase === "over") applause(warm);
    // Only a new scene plays something, not the switch itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, beat]);

  const open = phase === "show" || phase === "over";
  const said = (who: Person) => open || (e.request?.go.includes(who) ?? false);
  const goes = open ? 2 : (e.request?.go.length ?? 0);
  const verdict = phase === "over" ? review(e.tests) : null;
  const minutes = e.request ? Math.ceil(e.request.left / 2) : 0;

  function booth(who: Person) {
    return (
      <button
        type="button"
        className={`ct-seat ct-${who}`}
        onClick={() => {
          if (loud) {
            wakeSound();
            if (e.request && !said(who)) chime();
          }
          act({ type: "go", who, now: still });
        }}
      >
        <Booth who={who} said={said(who)} />
        <b>{people[who]}: go</b>{" "}
        <span>{said(who) ? "said go" : e.request ? "asked" : "chatting"}</span>
      </button>
    );
  }

  return (
    <div className="ct">
      <section
        ref={house}
        className="ct-house"
        aria-labelledby="ct-title"
        data-open={open || undefined}
      >
        <h1 id="ct-title" className="sr-only">
          Curtain up
        </h1>
        <p className="ct-titles" role="status">
          {e.caption}
        </p>

        <div className="ct-critic">
          <Critic stars={verdict?.stars ?? null} />
          <b>The critic</b>
          {verdict ? (
            <span>
              <i role="img" aria-label={`${verdict.stars} of 5 stars`}>
                {"★".repeat(verdict.stars)}
                {"☆".repeat(5 - verdict.stars)}
              </i>{" "}
              “{verdict.text}”
            </span>
          ) : (
            <span>
              {phase === "cancelled" ? "went home early" : "hasn’t written yet"}
            </span>
          )}
        </div>
        <button
          type="button"
          className="ct-pip"
          onClick={() => act({ type: "intern" })}
        >
          <Pip shouts={e.intern} />
          <b>Pip: GO!!!</b> <span>may only watch</span>
        </button>
        {booth("ada")}

        <div className="ct-arch">
          {/* One lamp for each half minute that is left. */}
          <div className="ct-bulbs" aria-hidden="true">
            {Array.from({ length: PATIENCE }, (_, i) => (
              <i
                key={i}
                data-out={(e.request && i >= e.request.left) || undefined}
              />
            ))}
          </div>
          <div className="ct-stage">
            <Stage key={e.no} e={e} />
            <div
              key={`${e.no}-${e.peeks}`}
              className="ct-curtains"
              data-peek={e.peeks > 0 || undefined}
            >
              <Curtain side="left" />
              <Curtain side="right" />
            </div>
            <div className="ct-swags" aria-hidden="true" />
            {phase === "closed" && (
              <button
                type="button"
                className="ct-peek"
                onClick={() => act({ type: "peek" })}
              >
                <span>Peek</span>
              </button>
            )}
          </div>
          <div className="ct-lights" role="group" aria-label="The tests">
            {parts.map((part) => (
              <button
                key={part}
                type="button"
                data-failed={!e.tests[part] || undefined}
                onClick={() => act({ type: "test", part })}
              >
                <Footlight part={part} tests={e.tests} />
                <b>{names[part]}</b>{" "}
                <span>{e.tests[part] ? "passed" : "failed"}</span>
                <span className="sr-only">
                  . {e.tests[part] ? "Break" : "Fix"} the {broken[part]}
                </span>
              </button>
            ))}
          </div>
        </div>
        {booth("boris")}

        <div className="ct-pit">
          <Manager hat={e.friday} happy={phase === "over"} />
          <div>
            <p className="ct-count">
              <b>{goes} of 2 say go</b>
              <span>
                {e.request ? `${minutes} min left` : `version ${e.version}`}
              </span>
            </p>
            <button
              type="button"
              className="ct-ask"
              onClick={() =>
                act({
                  type:
                    phase === "over" || phase === "cancelled" ? "next" : "ask",
                })
              }
            >
              {phase === "over" || phase === "cancelled"
                ? "Next evening"
                : phase === "show"
                  ? "On stage now"
                  : e.request
                    ? "Asked, waiting"
                    : e.insist
                      ? "Ask anyway"
                      : "Ask to open"}
            </button>
            {e.request && (
              <button
                type="button"
                className="ct-plain"
                onClick={() => act({ type: "wait" })}
              >
                Let the time run out
              </button>
            )}
          </div>
          <div className="ct-switches">
            <button
              type="button"
              aria-pressed={e.friday}
              onClick={() => act({ type: "friday" })}
            >
              Tonight: {e.friday ? "Friday" : "Thursday"}
            </button>
            <button
              type="button"
              aria-pressed={loud}
              onClick={() => {
                if (!loud) wakeSound();
                setLoud(!loud);
              }}
            >
              Sound: {loud ? "on" : "off"}
            </button>
            <small>A toy. Nothing is deployed.</small>
          </div>
        </div>
        <Audience mood={mood(e)} />
      </section>

      <section className="ct-behind" aria-labelledby="ct-behind-title">
        <h2 id="ct-behind-title">Behind the scenes</h2>
        <div className="ct-book">
          <div>
            <h3>The manager is a script</h3>
            <p>
              Linkwell carries the messages. It doesn’t know what a go is. Your
              deploy script asks, listens and counts, and it decides who may
              answer. It looks at the sender of a message, never at a name
              written inside it.
            </p>
            <p>
              Somebody who should only watch, like Pip, joins as a read-only
              member. That part Linkwell does for you: his message is refused
              before it exists.
            </p>
          </div>
          <div>
            <h3>Tonight in the channel</h3>
            {e.log.length ? (
              <ol className="ct-log">
                {e.log.map((line) => (
                  <li key={line.id} data-kind={line.kind}>
                    <b>{line.who}</b>
                    <span>{line.text}</span>
                    <em>{line.note}</em>
                  </li>
                ))}
              </ol>
            ) : (
              <p>Nothing yet. Go up and press something.</p>
            )}
          </div>
        </div>
        <h3>The cast of your version</h3>
        <dl className="ct-credits">
          <div>
            <dt>The workshop</dt>
            <dd>your CI, which posts each test result</dd>
          </div>
          <div>
            <dt>The stage</dt>
            <dd>one json channel</dd>
          </div>
          <div>
            <dt>The manager</dt>
            <dd>a deploy script that waits up to ten minutes</dd>
          </div>
          <div>
            <dt>Ada and Boris</dt>
            <dd>two people, each with a device of their own</dd>
          </div>
        </dl>
      </section>
      <Prompt idea={idea} title="The script" />
    </div>
  );
}
