import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Prompt, useStill } from "../kit";
import { After } from "./After";
import { age, clock } from "./coop-lines";
import { tall, wide } from "./coop-plan";
import { Toes } from "./coop-scene";
import {
  pace,
  play,
  start,
  type Action,
  type Command,
  type Coop,
  type Note,
} from "./coop-state";
import idea from "./idea";
import "./home-control.css";
import { Yard } from "./Yard";

/** In em, so large text also gets the phone below the yard. */
const roomy = "(min-width: 62em) and (min-height: 34em)";
function usePlan() {
  const isWide = useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia?.(roomy);
      media?.addEventListener("change", changed);
      return () => media?.removeEventListener("change", changed);
    },
    () => window.matchMedia?.(roomy).matches ?? true,
  );
  return isWide ? wide : tall;
}

type Press = Action extends infer A
  ? A extends { now: boolean }
    ? Omit<A, "now" | "after">
    : A
  : never;

/** One timer: every change plans the next thing that happens by itself. */
function useCoop(still: boolean): [Coop, (press: Press) => void] {
  const [c, dispatch] = useReducer(play, start);
  const since = useRef(0);
  useLayoutEffect(() => {
    since.current = performance.now();
  }, [c]);
  useEffect(() => {
    const ms = pace(c);
    if (still || ms === null) return;
    const id = setTimeout(() => dispatch({ type: "step" }), ms);
    return () => clearTimeout(id);
  }, [c, still]);
  return [
    c,
    (press) =>
      dispatch({
        ...press,
        now: still,
        after: still ? 0 : performance.now() - since.current,
      } as Action),
  ];
}

const buttons: readonly (readonly [Command, string])[] = [
  ["close", "Close"],
  ["open", "Open"],
  ["who", "Who is in?"],
  ["light_on", "Light on"],
  ["light_off", "Light off"],
  ["disco", "Disco"],
];

function status(c: Coop, note: Note) {
  if (note.state === "flying") return "sending";
  if (note.state === "answered") return "201, answered";
  const minutes = c.minutes - note.sent;
  return minutes > 0
    ? `201, but no answer for ${age(minutes)}`
    : "201: the hub has it";
}

/** As in the real chat: the reply keeps the id when the message is gone. */
function quote(c: Coop, id: number) {
  const asked = c.notes.find((n) => n.id === id);
  return asked ? `“${asked.text}”` : "an older message";
}

function Phone({ c, onSend }: { c: Coop; onSend: (command: Command) => void }) {
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [c.notes]);
  return (
    <section className="gh-phone" aria-label="Your phone">
      <header>
        <h2>coop</h2>
        <time>{clock[c.light]}</time>
      </header>
      <ol ref={list} tabIndex={0} aria-label="The chat with the Pi">
        {c.notes.map((note) => (
          <li key={note.id} data-from={note.from} data-state={note.state}>
            <span className="gh-hidden">
              {note.from === "you" ? "You: " : "The Pi: "}
            </span>
            {note.command === undefined && note.re !== undefined && (
              <small>to {quote(c, note.re)} </small>
            )}
            <b>{note.text}</b>
            {note.from === "you" && <small>{status(c, note)}</small>}
          </li>
        ))}
      </ol>
      <div className="gh-keys">
        {buttons.map(([command, label]) => (
          <button key={command} type="button" onClick={() => onSend(command)}>
            {label}
            {command === "close" && (
              <span className="gh-hidden"> the door</span>
            )}
            {command === "open" && <span className="gh-hidden"> the door</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

export default function Page() {
  const stage = useRef<HTMLElement>(null);
  const plan = usePlan();
  const [paused, setPaused] = useState(false);
  const calm = useStill(stage);
  const still = calm || paused;
  const [c, press] = useCoop(still);

  return (
    <div className="gh" data-light={c.light} data-still={still || undefined}>
      <section
        ref={stage}
        className="gh-stage"
        data-plan={plan === wide ? "wide" : "tall"}
        aria-labelledby="gh-title"
      >
        <h1 id="gh-title">Good night, hens</h1>
        <Yard
          c={c}
          plan={plan}
          still={still}
          onLight={(to) => press({ type: "sun", to })}
          onCorn={() => press({ type: "corn" })}
          onWifi={() => press({ type: "wifi" })}
          onHen={(who) => press({ type: "hen", who })}
          onFox={() => press({ type: "fox" })}
        />
        <Phone c={c} onSend={(command) => press({ type: "send", command })} />
        <div className="gh-bed">
          <svg className="gh-toes" viewBox="-4 -10 140 70" aria-hidden="true">
            <g key={c.bonks} className={c.bonks ? "gh-wiggle" : undefined}>
              <Toes />
            </g>
          </svg>
          <i className="gh-quilt" />
          <p className="gh-caption" role="status">
            {c.caption}
          </p>
        </div>
        <p className="gh-small">
          <button type="button" onClick={() => setPaused(!paused)}>
            {paused ? "Carry on" : "Hold still"}
          </button>
          <button type="button" onClick={() => press({ type: "again" })}>
            Start over
          </button>
          <span>It’s a toy. No real door moves.</span>
        </p>
      </section>
      <After c={c} />
      <Prompt idea={idea} title="Now build it for your own Brenda" />
    </div>
  );
}
