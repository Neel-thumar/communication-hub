import { useEffect, useReducer, useRef, useState } from "react";
import { Prompt, useStill } from "../kit";
import { Chart } from "./Chart";
import idea from "./idea";
import {
  Arms,
  Bed,
  Blanket,
  Clock,
  Legs,
  Montague,
  Pillow,
  Toes,
} from "./Montague";
import { Night } from "./Night";
import { poseOf, running } from "./poses";
import { playSound, wakeSound } from "./sound";
import { tools } from "./tools";
import {
  CHAT,
  disk,
  pace,
  play,
  start,
  time,
  type Deed,
  type Ward,
} from "./ward-state";
import "./ward.css";

const words = ["status", "sing", "are you ok?", "sudo"];

const names = (w: Ward): Record<string, string> => ({
  feed: "Feed him logs",
  run: "Make him run",
  tell: w.telling ? "Stop the story" : "Ask about 2009",
  clock: w.cron ? "Drop the clock" : "Pick up the clock",
  rotate: "Rotate the logs",
  nose: "Press his nose",
});

export default function Page() {
  const room = useRef<HTMLElement>(null);
  const [ward, act] = useReducer(play, start);
  const [paused, setPaused] = useState(false);
  const [loud, setLoud] = useState(false);
  const [text, setText] = useState("");
  const idle = useStill(room);
  const still = idle || paused;

  useEffect(() => {
    if (still) return;
    const id = setTimeout(() => act({ type: "step" }), pace(ward));
    return () => clearTimeout(id);
  }, [ward, still]);

  // Sounds follow what happened, not what was pressed.
  const heard = useRef({ stomps: 0, played: ward.played });
  useEffect(() => {
    const was = heard.current;
    heard.current = { stomps: ward.stomps, played: ward.played };
    if (!loud) return;
    if (ward.stomps > was.stomps) playSound("bell");
    for (const name of ["eat", "dropped"] as const)
      if ((ward.played[name] ?? 0) > (was.played[name] ?? 0)) playSound(name);
  }, [ward.stomps, ward.played, loud]);
  const singing = ward.act?.name === "tempted" && /^mi/i.test(ward.line);
  useEffect(() => {
    if (loud && singing) playSound("sing");
  }, [singing, loud]);

  const press = (type: Deed) => act({ type, now: still });
  const send = (say: string) => act({ type: "ask", text: say, now: still });
  const off = ward.off > 0;
  const laps = running(ward);
  const pose = poseOf(ward);
  const name = names(ward);

  return (
    <div className="sp">
      <section
        ref={room}
        className="sp-ward"
        data-still={still || undefined}
        aria-labelledby="sp-title"
      >
        <div className="sp-left">
          <h1 id="sp-title">How are we feeling today?</h1>

          <div className="sp-scene">
            <svg viewBox="0 0 900 460" aria-hidden="true">
              <path d="M-1200 356h4200v84h-4200z" fill="#bccfc4" />
              <path d="M-1200 356h4200v8h-4200z" fill="#a3bab0" />
              <path d="M-1200 440h4200v4000h-4200z" fill="#8faa9e" />
              {/* A window, because it is three in the morning. */}
              <path d="M716 24h148v166H716z" fill="#f4f7f2" />
              <path d="M728 36h124v142H728z" fill="#24413f" />
              <circle cx="820" cy="74" r="19" fill="#f3e6bd" />
              <circle cx="829" cy="68" r="16" fill="#24413f" />
              <path
                d="M752 66h5M770 104h5M806 122h5M746 138h5"
                stroke="#f3e6bd"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <path d="M786 36h8v142h-8zM704 190h172v11H704z" fill="#f4f7f2" />
              <path d="M590 166h112v11H590z" fill="#b08d4f" />

              <Pillow junk={ward.junk} />
              {!laps && <Toes />}
              <g className="sp-runner" data-on={laps || undefined}>
                {laps && <Legs />}
                <Montague pose={pose} mem={ward.mem} off={off} />
              </g>
              <Blanket disk={disk(ward)} flat={laps} />
              <g className="sp-runner" data-on={laps || undefined}>
                <Arms pose={pose} meal={ward.played.eat ?? 0} />
              </g>
              <Bed />
              <g className="sp-clock" data-down={!ward.cron || undefined}>
                <Clock broken={!ward.cron} />
              </g>
            </svg>
            <button
              type="button"
              className="sp-spot sp-spot-nose"
              aria-label="His nose. It’s the power button"
              onClick={() => press("nose")}
            />
            <button
              type="button"
              className="sp-spot sp-spot-pillow"
              aria-label="Look under the pillow"
              onClick={() => press("pillow")}
            />
            <p className="sp-says" data-off={off || undefined}>
              <span className="sr-only">Montague says: </span>
              {off ? "…" : ward.line}
            </p>
          </div>
        </div>

        <p className="sp-caption" role="status">
          {ward.caption}
        </p>
        <div className="sp-trolley">
          <div className="sp-tools">
            {tools.map(({ deed, art }) => (
              <button key={deed} type="button" onClick={() => press(deed)}>
                {art}
                <span>{name[deed]}</span>
              </button>
            ))}
          </div>
          <div className="sp-small">
            <button
              type="button"
              onClick={() => (idle ? press("minute") : setPaused(!paused))}
            >
              {idle ? "One minute later" : paused ? "Go on" : "Pause"}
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
            <button type="button" onClick={() => act({ type: "reset" })}>
              Start over
            </button>
            <small>A toy. No real server is ill.</small>
          </div>
        </div>

        <div className="sp-right">
          <Chart
            ward={ward}
            onMark={(mark) => act({ type: "mark", mark, now: false })}
          />
          <div className="sp-chat">
            <div className="sp-chat-head">
              <h2>
                ward <span>chat channel, keeps {CHAT} here</span>
              </h2>
              <button
                type="button"
                role="switch"
                aria-checked={!ward.nag}
                className="sp-once"
                onClick={() => press("nag")}
              >
                <i aria-hidden="true" />
                Call only once
              </button>
            </div>
            <ol aria-label="Messages in ward">
              {ward.chat.map((m) => (
                <li
                  key={m.id}
                  className={m.from === "you" ? "sp-you" : undefined}
                  data-alarm={m.alarm || undefined}
                  data-new={m.id > start.ids || undefined}
                >
                  <small>
                    {m.from} {time(m.minute)}
                    {m.to && `, to “${m.to}”`}
                  </small>
                  {m.text}
                </li>
              ))}
            </ol>
            <div className="sp-words" role="group" aria-label="Quick messages">
              {words.map((w) => (
                <button key={w} type="button" onClick={() => send(w)}>
                  {w}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(text);
                setText("");
              }}
            >
              <input
                aria-label="Your own words"
                placeholder="Or your own words"
                value={text}
                maxLength={80}
                autoComplete="off"
                onChange={(e) => setText(e.target.value)}
              />
              <button type="submit">Send</button>
            </form>
          </div>
        </div>
      </section>

      <Night />
      <Prompt idea={idea} title="Hire the bird" />
    </div>
  );
}
