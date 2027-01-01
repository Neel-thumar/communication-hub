/* CallScene. Every class starts with .call- */
import { useEffect, useReducer, type CSSProperties } from "react";
import { Scene } from "../Scene";
import {
  helpersOut,
  jobs,
  risky,
  script,
  start,
  step,
  WORD_MS,
  type Call,
} from "./call-state";
import { Face, Inside } from "./call-world";
import "./Call.css";

const now = () => Date.now();

/** Runs `then` once, `ms` after `on` became true. */
function useAfter(on: boolean, ms: number, then: () => void) {
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(then, ms);
    return () => clearTimeout(timer);
    // `then` only dispatches, so a new copy of it changes nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, ms]);
}

const status: Record<Call["phase"], string> = {
  idle: "Your own computer",
  ringing: "Calling…",
  talking: "On the line",
  over: "Call ended",
};

/** What you see at home, in words. */
function news(call: Call): string {
  const out = helpersOut(call);
  if (call.phase === "idle") return "Inside your computer, right now.";
  if (call.phase === "ringing") return "It’s for you. Well, it’s from you.";
  if (call.phase === "over" && out) return "You hung up. They’re still at it.";
  if (out === 3) return "All three are out. It’s still listening.";
  if (out)
    return `${out === 1 ? "One is" : "Two are"} out. It’s still listening.`;
  if (jobs.every((job) => call.jobs[job] === "done"))
    return "All back. Nobody is going to tidy that up.";
  if (call.phase === "over") return "Quiet again. Until you call.";
  return "One talks. The others wait for work.";
}

function Phone({
  call,
  act,
}: {
  call: Call;
  act: (action: Parameters<typeof step>[1]) => void;
}) {
  const talking = call.phase === "talking";
  return (
    <div className="call-phone">
      <p className="call-bar">
        <b>Home computer</b> <span>{status[call.phase]}</span>
      </p>
      {call.lines.length === 0 && (
        <div
          className="call-face"
          data-ringing={call.phase === "ringing" || undefined}
        >
          <Face />
        </div>
      )}
      <ol
        className="call-lines"
        data-empty={call.lines.length === 0 || undefined}
        role="log"
        aria-label="The call"
      >
        {call.lines.map((line) => (
          <li key={line.id} data-who={line.who}>
            <span className="sr-only">
              {line.who === "you" ? "You: " : "Computer: "}
            </span>
            {line.who === "you"
              ? line.text
              : line.text.split(" ").map((word, i) => (
                  <span
                    key={i}
                    className="call-word"
                    style={{ "--after": `${i * WORD_MS}ms` } as CSSProperties}
                  >
                    {word}{" "}
                  </span>
                ))}
          </li>
        ))}
      </ol>
      {talking ? (
        <div className="call-say">
          <p>Say something. You can interrupt it.</p>
          {jobs.map((job) => (
            <button
              key={job}
              type="button"
              aria-disabled={call.jobs[job] !== "ready" || undefined}
              data-state={call.jobs[job]}
              onClick={() => act({ type: "ask", job, now: now() })}
            >
              {script[job].ask}
            </button>
          ))}
          {call.card === "none" ? (
            <button
              type="button"
              onClick={() => act({ type: "risky", now: now() })}
            >
              {risky.ask}
            </button>
          ) : (
            <button
              type="button"
              className="call-card"
              aria-disabled={call.card === "locked" || undefined}
              onClick={() => act({ type: "card", now: now() })}
            >
              {call.card === "shown" ? "Tap to delete" : "Unlock phone first"}
            </button>
          )}
        </div>
      ) : (
        <p className="call-hint">
          {call.phase === "over"
            ? "What it finds after the call lands in your chat."
            : "No typing. Just ask, like you’d ask a person."}
        </p>
      )}
      <button
        type="button"
        className="call-key"
        data-end={talking || call.phase === "ringing" || undefined}
        onClick={() =>
          act({
            type: talking || call.phase === "ringing" ? "hangup" : "call",
            now: now(),
          })
        }
      >
        {talking
          ? "Hang up"
          : call.phase === "ringing"
            ? "Cancel"
            : call.phase === "over"
              ? "Call again"
              : "Call it"}
      </button>
    </div>
  );
}

/** You ring your computer. One agent talks to you while its helpers work. */
export function CallScene() {
  const [call, act] = useReducer(step, start);
  const done = (job: (typeof jobs)[number]) => () =>
    act({ type: "done", job, now: now() });
  useAfter(call.phase === "ringing", 1500, () =>
    act({ type: "pickup", now: now() }),
  );
  useAfter(call.jobs.test === "out", 5200, done("test"));
  useAfter(call.jobs.file === "out", 6400, done("file"));
  useAfter(call.jobs.disk === "out", 4600, done("disk"));

  return (
    <Scene
      id="call"
      theme="ochre"
      labelledBy="call-title"
      className="call-scene"
    >
      <div className="call-in">
        <div className="call-words">
          <h2 id="call-title" className="title">
            Call your computer. Somebody picks up.
          </h2>
          <p className="lead">
            Your agent answers and stays on the line, while its helpers do the
            work. Ask for the next thing before the first one is done.
          </p>
        </div>
        <figure className="call-view">
          <Inside call={call} />
          <figcaption>{news(call)}</figcaption>
        </figure>
        <Phone call={call} act={act} />
        <div className="call-facts">
          <ul>
            <li>
              <b>Nobody in between.</b> Your voice goes straight to your
              computer, encrypted. The hub only helps the two find each other.
            </li>
            <li>
              <b>It can show you.</b> In a video call you see the computer’s
              screen. Your camera stays off.
            </li>
            <li>
              <b>Bring your own agent.</b> Linkwell carries the call. The voice,
              the brain and the helpers are your agent’s.
            </li>
          </ul>
          <p>
            <a href="/docs/api/calls" className="btn">
              Teach your agent to pick up
            </a>
          </p>
        </div>
      </div>
    </Scene>
  );
}
