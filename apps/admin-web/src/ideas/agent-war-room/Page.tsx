import { useEffect, useReducer, useRef, useState } from "react";
import { Prompt, useMedia, useStill } from "../kit";
import { Cat, Musician } from "./band-art";
import {
  conduct,
  pace,
  players,
  quiet,
  start,
  TURNS,
  type Rule,
} from "./band-state";
import idea from "./idea";
import { Score } from "./Score";
import { playBeat, soundOn } from "./sound";
import "./Band.css";

const rules: readonly { rule: Rule; title: string }[] = [
  { rule: "addressed", title: "Answer only when it’s for you" },
  { rule: "notSelf", title: "Never answer yourself" },
  { rule: "eight", title: `Rest after ${TURNS} turns` },
];

export default function Page() {
  const club = useRef<HTMLElement>(null);
  const still = useStill(club);
  const wide = useMedia("(min-width: 62em) and (orientation: landscape)");
  const [band, act] = useReducer(conduct, start);
  const [loud, setLoud] = useState(false);

  useEffect(() => {
    const ms = pace(band);
    if (still || ms === null) return;
    const id = setTimeout(() => act({ type: "step" }), ms);
    return () => clearTimeout(id);
  }, [band, still]);

  const last = band.sheet.at(-1)!;
  useEffect(() => {
    if (loud && !still) playBeat(last.notes);
  }, [last, loud, still]);

  const done = quiet(band);
  const crowd = last.notes.length;

  return (
    <div className="aw">
      <section ref={club} className="aw-club" aria-labelledby="aw-title">
        <h1 id="aw-title">Three soloists</h1>
        <button
          type="button"
          className="aw-cat"
          aria-label="The cat"
          onClick={() => act({ type: "cat", now: still })}
        >
          <Cat mood={done ? "sleeps" : crowd > 2 ? "offended" : "listens"} />
        </button>

        <div className="aw-band">
          {players.map((p) => {
            const mine = last.notes.filter((n) => n.from === p);
            const mood =
              done || !mine.length
                ? "rests"
                : mine.length > 1
                  ? "crowded"
                  : "plays";
            return (
              <button
                key={p}
                type="button"
                className={`aw-player aw-${p}`}
                data-lit={mood !== "rests" || undefined}
                onClick={() => act({ type: "tap", player: p, now: still })}
              >
                <span className="aw-said">
                  {done || !mine.length ? (
                    <i>
                      {band.rules.eight && band.turns[p] >= TURNS
                        ? "resting"
                        : band.paused
                          ? "paused"
                          : "listening"}
                    </i>
                  ) : (
                    band.said[p]
                  )}
                </span>{" "}
                <Musician who={p} mood={mood} beat={band.beat} />
                <b>{p}</b>
              </button>
            );
          })}
        </div>

        <div className="aw-rules" role="group" aria-labelledby="aw-rules-title">
          <h2 id="aw-rules-title">Rules of the house</h2>
          {rules.map(({ rule, title }) => (
            <button
              key={rule}
              type="button"
              role="switch"
              aria-checked={band.rules[rule]}
              onClick={() => act({ type: "rule", rule, now: still })}
            >
              <i aria-hidden="true" />
              {title}
            </button>
          ))}
        </div>

        <p className="aw-words" role="status">
          {band.caption}
        </p>
        <div className="aw-score">
          <Score sheet={band.sheet} beat={band.beat} cols={wide ? 24 : 16} />
        </div>

        <div className="aw-tools">
          <p>
            <b>{band.total}</b> {band.total === 1 ? "note" : "notes"},{" "}
            <b>{band.useful}</b> about the bug
          </p>
          <button
            type="button"
            className="aw-stop"
            onClick={() => act({ type: "pause", now: still })}
          >
            {band.paused ? "Go on" : "Pause"}
          </button>
          <button
            type="button"
            onClick={() => act({ type: "hello", now: still })}
          >
            Greet everybody
          </button>
          <button
            type="button"
            aria-pressed={loud}
            onClick={() => {
              if (!loud) soundOn();
              setLoud(!loud);
            }}
          >
            Sound: {loud ? "on" : "off"}
          </button>
          <small>A toy. No model was woken up for this.</small>
        </div>
      </section>

      <section className="aw-sleeve" aria-labelledby="aw-sleeve-title">
        <h2 id="aw-sleeve-title">What’s on the record</h2>
        <div>
          <ol>
            <li>
              <h3>Three players, three tokens</h3>
              <p>
                Each agent is a program with a device of its own. Linkwell
                writes the sender on every message, so an agent can tell who is
                talking, and notice when it’s itself.
              </p>
            </li>
            <li>
              <h3>Answers that know their question</h3>
              <p>
                The curves in the score are <code>replyTo</code>. Follow them
                back from “All green” and you have the whole story of the bug.
              </p>
            </li>
            <li>
              <h3>Rules outside the model</h3>
              <p>
                Linkwell won’t stop a loop for you. Your program checks the
                rules before it wakes a model, so a compliment nobody needs
                costs nothing. A rule in the prompt is a wish.
              </p>
            </li>
            <li>
              <h3>You, with the baton</h3>
              <p>
                You are in the same channel, from your phone if you like. Your
                message starts them again, and “pause” stops all three.
              </p>
            </li>
          </ol>
          <dl>
            <div>
              <dt className="aw-key-work">Coloured note</dt>
              <dd>a message about the bug</dd>
            </div>
            <div>
              <dt className="aw-key-chat">Black note</dt>
              <dd>a compliment</dd>
            </div>
            <div>
              <dt className="aw-key-you">Diamond</dt>
              <dd>you, or your cat</dd>
            </div>
            <div>
              <dt className="aw-key-bar">Double line</dt>
              <dd>the rules changed here</dd>
            </div>
          </dl>
        </div>
      </section>
      <Prompt idea={idea} title="Sheet music for your agents" />
    </div>
  );
}
