import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import { Prompt, useMedia, useReducedMotion, useStill } from "../kit";
import idea from "./idea";
import { Bath, Gull, Person, type Bather } from "./kiosk-cast";
import { nameOf, scripts, type Mood } from "./kiosk-lines";
import { tall, wide, type Plan } from "./kiosk-plan";
import {
  lineNos,
  pace,
  play,
  replies,
  sideOf,
  start,
  waiting,
  type Action,
  type Kiosk,
} from "./kiosk-state";
import { useTurn } from "./kiosk-turn";
import { u, Walls } from "./kiosk-walls";
import "./Kiosk.css";
import { Behind } from "./Behind";
import { click, ding, thump, wakeSound } from "./sound";

/** Without `now`; the page adds it. */
type Press = Action extends infer A
  ? A extends { now: boolean }
    ? Omit<A, "now">
    : never
  : never;

/** A drawing on the turntable. `spot`: see `place` in kiosk-plan.ts. */
function Spot({
  plan,
  spot,
  size,
  name,
  view,
  children,
}: {
  plan: Plan;
  spot: readonly [x: number, z: number, y?: number, fling?: number];
  size: number;
  name: string;
  view: readonly [number, number, number, number];
  children: React.ReactNode;
}) {
  const [x, z, y = plan.floor, fling = 0] = spot;
  const [vx, vy, vw, vh] = view;
  return (
    <div
      className={`bk-spot ${name}`}
      data-spot={`${x} ${z} ${y} ${fling}`}
      style={{ left: u(plan.cx), top: u(y) }}
    >
      <svg
        viewBox={view.join(" ")}
        style={{
          left: u(vx * size),
          top: u(vy * size),
          width: u(vw * size),
          height: u(vh * size),
        }}
      >
        {children}
      </svg>
    </div>
  );
}
const figure = [-105, -262, 210, 274] as const;

function People({ plan, k, peeks }: { plan: Plan; k: Kiosk; peeks: boolean }) {
  const typist = lineNos.find((i) => k.lines[i].slow);
  const mood: Bather = k.lines.some(
    (l) => l.phase === "leaving" && l.mood === "happy",
  )
    ? "pleased"
    : waiting(k)
      ? "reading"
      : "resting";
  return (
    <div className="bk-people" aria-hidden="true">
      {lineNos.map((i) => {
        const { who, mood: feels, phase, slow } = k.lines[i];
        if (!who) return null;
        const chosen = k.sel === i;
        const face: Mood = slow ? "doubt" : feels;
        return (
          <Spot
            key={`${i}${who}`}
            plan={plan}
            spot={[plan.bays[i], plan.out, plan.floor, plan.fling[i]]}
            size={plan.person}
            name="bk-customer"
            view={figure}
          >
            <g
              className="bk-walk"
              data-phase={phase}
              style={
                {
                  "--from": `${(plan.queue[0].x - plan.bays[i]) / plan.person}px`,
                } as CSSProperties
              }
            >
              <ellipse className="bk-shadow" cy="2" rx="56" ry="8" />
              <Person
                who={who}
                mood={face}
                look={chosen ? [0, -3.2] : [0, -2]}
              />
            </g>
          </Spot>
        );
      })}
      {k.queue.slice(0, 2).map((who, i) => (
        <Spot
          key={who}
          plan={plan}
          spot={[
            plan.queue[i]!.x,
            plan.queue[i]!.z,
            plan.floor,
            plan.queue[i]!.fling,
          ]}
          size={plan.person}
          name="bk-customer"
          view={figure}
        >
          <ellipse className="bk-shadow" cy="2" rx="56" ry="8" />
          {/* They can see the tub from there, and are too polite to look. */}
          <Person who={who} mood={peeks ? "happy" : "calm"} look={[-3, 0]} />
        </Spot>
      ))}
      <Spot
        plan={plan}
        spot={[0, plan.back]}
        size={plan.bath}
        name="bk-bather"
        view={[-235, -245, 500, 260]}
      >
        <ellipse className="bk-shadow" cy="2" rx="215" ry="12" />
        <Bath mood={mood} />
      </Spot>
      <Spot
        key={typist === undefined ? "roof" : `typing${k.pecks}`}
        plan={plan}
        spot={
          typist === undefined
            ? plan === wide
              ? [528, 0, plan.top + 110]
              : [141, 0, plan.top + plan.awning.y + 2]
            : [plan.bays[typist] + plan.bay * 0.37, plan.out + 20, plan.floor]
        }
        size={plan === wide ? 0.95 : 0.55}
        name="bk-gull"
        view={[-60, -70, 115, 76]}
      >
        <Gull typing={typist !== undefined} />
      </Spot>
    </div>
  );
}

function Scenery({ diving }: { diving: boolean }) {
  return (
    <div className="bk-scene" aria-hidden="true">
      <svg
        className="bk-sky"
        viewBox="0 0 1440 480"
        preserveAspectRatio="xMidYMax slice"
      >
        <circle cx="190" cy="250" r="74" fill="#fbf5e6" />
        <path
          d="M1190 330q6-34 40-28 14-30 48-16 40-8 44 28 26 2 26 16zM-20 372q4-24 30-22 12-24 40-12 32-4 34 22 20 2 20 12z"
          fill="#fbe7dc"
        />
      </svg>
      <div className="bk-sea">
        <svg viewBox="0 0 1440 170" preserveAspectRatio="xMidYMin slice">
          <path
            d="M60 30h70M250 62h110M20 96h90M1180 26h90M1290 70h120M1120 104h60M480 40h90M860 84h120"
            stroke="#8dbcc3"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path d="M92 22l16-52 14 40z" fill="#fbf5e6" />
          <path d="M78 22h58q-6 14-18 14H92q-10 0-14-14z" fill="#8a2a47" />
        </svg>
        {diving && (
          // Only the end of his snorkel, and very happy.
          <svg className="bk-snorkel" viewBox="0 0 60 50">
            <path
              d="M24 44V20q0-12 14-12"
              fill="none"
              stroke="#e2844a"
              strokeWidth="9"
              strokeLinecap="round"
            />
            <path
              d="M4 46h52"
              stroke="#a9d0d0"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>
      <div className="bk-pier" />
    </div>
  );
}

/** Table edge of the turntable, and what rises from behind the roof. */
function Deck({ plan }: { plan: Plan }) {
  const { w, h, cx, floor } = plan;
  const rx = plan === wide ? 706 : 196;
  const ry = plan === wide ? 70 : 34;
  const y = floor + ry * 0.2;
  return (
    <svg className="bk-deck" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path
        d={`M${cx - rx} ${y}v${ry * 0.34}a${rx} ${ry} 0 0 0 ${2 * rx} 0v${-ry * 0.34}z`}
        fill="#8a5a38"
      />
      <ellipse cx={cx} cy={y} rx={rx} ry={ry} fill="#d6a56c" />
      <ellipse
        cx={cx}
        cy={y}
        rx={rx * 0.93}
        ry={ry * 0.86}
        fill="none"
        stroke="#c08c55"
        strokeWidth={plan === wide ? 5 : 2.5}
      />
    </svg>
  );
}

const Arrow = ({ back = false }: { back?: boolean }) => (
  <svg viewBox="0 0 32 24" aria-hidden="true">
    <path
      d="M4 8c4 10 20 10 25-1M29 7l-1 9M29 7l-9 3"
      transform={back ? "translate(32) scale(-1 1)" : undefined}
      fill="none"
      stroke="currentColor"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export default function Page() {
  // In em, so large text also gets the kiosk with one big screen.
  const roomy = useMedia("(min-width: 62em)");
  const plan = roomy ? wide : tall;
  const reduced = useReducedMotion();
  const stage = useRef<HTMLElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const still = useStill(stage);
  const [k, dispatch] = useReducer(play, start);
  const [touched, setTouched] = useState(false);
  const [loud, setLoud] = useState(true);
  const [text, setText] = useState("");
  const side = sideOf(k.turned);

  const press = (action: Press) => {
    if (loud) wakeSound();
    setTouched(true);
    dispatch({ ...action, now: still } as Action);
  };

  const wait = pace(k);
  useEffect(() => {
    if (still || wait === null) return;
    const id = setTimeout(() => dispatch({ type: "step" }), wait);
    return () => clearTimeout(id);
  }, [k, wait, still]);

  const newest = useRef(k.cursor);
  useEffect(() => {
    if (loud && k.cursor > newest.current) ding();
    newest.current = k.cursor;
  }, [k.cursor, loud]);

  const hand = useTurn({
    world,
    plan,
    turned: k.turned,
    reduced,
    onTurn: (by) => press({ type: "turn", by }),
    onTooth: () => loud && click(),
    onStop: () => loud && thump(),
  });

  // An offered answer can vanish under the focus, when somebody leaves.
  const row = useRef<HTMLDivElement>(null);
  const inRow = useRef(false);
  const settle = useCallback(() => {
    if (inRow.current && document.activeElement === document.body)
      row.current
        ?.querySelector<HTMLElement>("button:last-of-type")
        ?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(settle);

  const line = k.lines[k.sel];
  const name = line.who ? nameOf(line.who) : `line ${k.sel + 1}`;
  function send(event: FormEvent) {
    event.preventDefault();
    const own = text.trim();
    if (!own) return;
    press({ type: side === "back" ? "write" : "ask", text: own });
    setText("");
  }
  const people = side === "front" || side === "back";
  const mainBy = people ? 2 : 1;

  return (
    <div className="bk" data-side={side} data-plan={roomy ? "wide" : "tall"}>
      <section ref={stage} className="bk-top" aria-labelledby="bk-title">
        <h1 id="bk-title" className="bk-hidden">
          Back in five minutes
        </h1>
        <Scenery diving={k.diving} />
        <div
          ref={world}
          className="bk-world"
          style={{ width: u(plan.w), height: u(plan.h) }}
          {...hand}
        >
          <Deck plan={plan} />
          <svg
            className="bk-bubbles"
            style={{ left: u(plan.cx) }}
            viewBox="0 0 120 120"
            aria-hidden="true"
          >
            <circle cx="20" cy="96" r="11" />
            <circle cx="62" cy="76" r="7" />
            <circle cx="92" cy="104" r="15" />
          </svg>
          <People plan={plan} k={k} peeks={side === "back"} />
          <Walls
            plan={plan}
            narrow={!roomy}
            k={k}
            side={side}
            act={{
              pick: (i) => press({ type: "pick", line: i }),
              key: () => press({ type: "key" }),
              cupboard: () => press({ type: "cupboard" }),
              snail: () => press({ type: "snail" }),
            }}
          />
          {!people && (
            // Standing sideways, the toy is its own explanation.
            <p className="bk-roles" data-flip={side === "right" || undefined}>
              <span>You</span>
              <span>Your visitors</span>
            </p>
          )}
          <div className="bk-turn" data-fresh={!touched || undefined}>
            <button
              type="button"
              aria-label="A quarter turn to the left"
              onClick={() => press({ type: "turn", by: -1 })}
            >
              <Arrow back />
            </button>
            <button
              type="button"
              onClick={() => press({ type: "turn", by: mainBy })}
            >
              {side === "front"
                ? "Turn the kiosk round"
                : side === "back"
                  ? "Turn it back"
                  : "Turn it on"}
            </button>
            <button
              type="button"
              aria-label="A quarter turn to the right"
              onClick={() => press({ type: "turn", by: 1 })}
            >
              <Arrow />
            </button>
          </div>
        </div>

        <div className="bk-panel">
          <p className="bk-caption" role="status">
            {k.caption}
          </p>
          <div className="bk-talk">
            <h2>
              {side === "front"
                ? line.who
                  ? `You are ${name}`
                  : `Nobody is on ${name}`
                : side === "back"
                  ? line.who
                    ? `You answer ${name}`
                    : `Nobody is on ${name}`
                  : "Halfway round"}
            </h2>
            <div
              ref={row}
              className="bk-row"
              onFocus={() => (inRow.current = true)}
              onBlur={(e) => {
                if (e.relatedTarget) inRow.current = false;
              }}
            >
              {side === "back" &&
                replies(k).map((reply, i) => (
                  <button
                    key={i}
                    type="button"
                    className="bk-say"
                    data-key={reply.key}
                    onClick={() => press({ type: "reply", reply })}
                  >
                    {reply.text}
                  </button>
                ))}
              {side === "back" && (
                <button type="button" onClick={() => press({ type: "bye" })}>
                  Say goodbye
                </button>
              )}
              {side === "front" && (
                <>
                  {line.who &&
                    scripts[line.who].asks.map((ask, i) => (
                      <button
                        key={i}
                        type="button"
                        className="bk-say"
                        onClick={() => press({ type: "ask", text: ask })}
                      >
                        {ask}
                      </button>
                    ))}
                  <button
                    type="button"
                    aria-pressed={k.searching}
                    onClick={() => press({ type: "search" })}
                  >
                    Look for the key
                  </button>
                  <button type="button" onClick={() => press({ type: "gull" })}>
                    Let the gull type
                  </button>
                </>
              )}
              {!people && (
                <p>
                  Visitors only know the front. The kiosk is the small server in
                  the middle: it holds the key and does the talking.
                </p>
              )}
            </div>
            {people && (
              <form onSubmit={send}>
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={90}
                  placeholder={
                    side === "back"
                      ? "Or answer in your own words"
                      : "Or write your own question"
                  }
                  aria-label={
                    side === "back"
                      ? `Your answer to ${name}`
                      : `Your question as ${name}`
                  }
                  enterKeyHint="send"
                />
                <button type="submit">Send</button>
              </form>
            )}
          </div>
          <p className="bk-small">
            <span>
              Sold today: {k.sold} sock{k.sold === 1 ? "" : "s"}, all left.
            </span>{" "}
            <span>It’s a toy. Nothing is sent.</span>
            <button
              type="button"
              aria-pressed={loud}
              onClick={() => setLoud(!loud)}
            >
              Sound: {loud ? "on" : "off"}
            </button>
            <button type="button" onClick={() => dispatch({ type: "again" })}>
              Start over
            </button>
          </p>
        </div>
      </section>

      <Behind k={k} />
      <div className="bk-prompt">
        <Prompt idea={idea} title="Open a kiosk of your own" />
      </div>
    </div>
  );
}
