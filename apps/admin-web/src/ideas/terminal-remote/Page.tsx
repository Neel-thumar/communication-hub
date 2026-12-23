import {
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Prompt, useStill } from "../kit";
import {
  Barrel,
  Exit,
  Gate,
  Hedgehog,
  Jury,
  Kennel,
  Stranger,
  WoodStand,
} from "./cast";
import { Dog, Log } from "./Dog";
import idea from "./idea";
import { depth, tall, wide, type Plan, type Spot } from "./plan";
import {
  ids,
  KEEPS,
  names,
  pace,
  play,
  queuePace,
  start,
  tricks,
  type Show,
  type Trick,
} from "./show-state";
import { playSound, wakeSound } from "./sound";
import { Standard } from "./Standard";
import "./good-computer.css";

/** In em, so large text also gets the tall ring, where words have room. */
const roomy = "(min-width: 72em) and (orientation: landscape)";
function usePlan(): Plan {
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

const u = (n: number) => `calc(var(--u) * ${n})`;

/** A drawing that stands with its feet on a spot in the ring. */
function Prop({
  plan,
  at,
  children,
  className = "",
  size = depth(plan, at.y),
  z = at.y,
}: {
  plan: Plan;
  at: Spot;
  children: ReactNode;
  className?: string;
  size?: number;
  z?: number;
}) {
  return (
    <svg
      className={`gc-prop ${className}`}
      viewBox="-100 -180 200 200"
      style={{
        left: u(at.x - 100 * size),
        top: u(at.y - 180 * size),
        width: u(200 * size),
        height: u(200 * size),
        zIndex: Math.round(z),
      }}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const point = ({ x, y, rx, ry }: Plan["ring"], degrees: number) => {
  const a = (degrees * Math.PI) / 180;
  return [
    Math.round(x + Math.cos(a) * rx),
    Math.round(y + Math.sin(a) * ry),
  ] as const;
};

/** Sand and the white rail around it; the front half stands before the dog. */
function Ring({ plan, front }: { plan: Plan; front?: boolean }) {
  const { ring, gate, w, h } = plan;
  const s = plan.scale;
  const tallPost = 32 * s;
  const half = (gate.gap / 2 + 6) * depth(plan, gate.y);
  const steps = front ? [6, 174] : [186, 354];
  const spots: (readonly [number, number])[] = [];
  for (let a = steps[0]!; a <= steps[1]!; a += 7) spots.push(point(ring, a));
  const rows = front
    ? [
        [
          ...spots.filter(([x]) => x > gate.x + half + 8),
          [Math.round(gate.x + half), gate.y] as const,
        ],
        [
          [Math.round(gate.x - half), gate.y] as const,
          ...spots.filter(([x]) => x < gate.x - half - 8),
        ],
      ]
    : [spots];
  return (
    <svg
      className="gc-prop"
      viewBox={`0 0 ${w} ${h}`}
      style={{
        left: 0,
        top: 0,
        width: u(w),
        height: u(h),
        zIndex: front ? gate.y - 1 : 0,
      }}
      aria-hidden="true"
    >
      {!front && (
        <>
          <ellipse
            cx={ring.x}
            cy={ring.y + 5 * s}
            rx={ring.rx + 9 * s}
            ry={ring.ry + 9 * s}
            fill="#24435c"
          />
          <ellipse
            cx={ring.x}
            cy={ring.y}
            rx={ring.rx}
            ry={ring.ry}
            fill="#d9b27c"
          />
          <ellipse
            cx={plan.dog.mat.x}
            cy={plan.dog.mat.y - 2}
            rx={104 * s}
            ry={25 * s}
            fill="#b5493b"
          />
          <ellipse
            cx={plan.dog.mat.x}
            cy={plan.dog.mat.y - 2}
            rx={92 * s}
            ry={20 * s}
            fill="none"
            stroke="#e3b04b"
            strokeWidth={3 * s}
          />
        </>
      )}
      <g stroke="#f7f0e0" fill="none" strokeWidth={6 * s}>
        {rows.map((row, i) => (
          <g key={i}>
            <path
              d={row.map(([x, y]) => `M${x} ${y}V${y - tallPost}`).join("")}
            />
            <path
              strokeLinejoin="round"
              d={`M${row.map(([x, y]) => `${x} ${Math.round(y - tallPost * 0.86)}`).join("L")}`}
            />
          </g>
        ))}
      </g>
    </svg>
  );
}

const stack = [
  [-38, 0],
  [38, 0],
  [0, -18],
  [-38, -36],
  [38, -36],
  [0, -54],
  [-38, -72],
  [38, -72],
] as const;

function Queue({ plan, show }: { plan: Plan; show: Show }) {
  const { queue } = plan;
  const size = depth(plan, queue.y) * 1.25;
  const first = show.jobs[0] ?? 1;
  // The one that has just finished is still on its way through the door.
  return [first - 1, ...show.jobs].map((id, i) => {
    const gone = i === 0;
    // Whoever he sits on has to be seen.
    const sat = i === 1 && show.paused;
    const at = gone
      ? plan.exit
      : { x: queue.x + (i - 1) * queue.dx, y: queue.y + (i - 1) * queue.dy };
    return id < 1 ? null : (
      <div
        key={id}
        className="gc-job"
        data-gone={gone || undefined}
        style={{
          translate: `${u(at.x)} ${u(at.y)}`,
          zIndex: sat ? plan.dog.queue.y + 2 : queue.y - 2,
        }}
      >
        <svg
          key={show.paused ? "waits" : i}
          viewBox="-30 -40 60 42"
          style={{
            left: u(-30 * size),
            top: u(-40 * size),
            width: u(60 * size),
            height: u(42 * size),
          }}
          aria-hidden="true"
        >
          <Hedgehog curled={!show.lights} />
        </svg>
      </div>
    );
  });
}

/** Where the dog looks while you are still thinking about a trick. */
const promise = (plan: Plan): Record<Trick, Spot> => ({
  speak: { x: plan.dog.mat.x + 40, y: plan.h + 80 },
  fetch: plan.wood,
  sit: plan.queue,
  back: plan.barrel,
  roll: plan.kennel,
});

function Phone({ show }: { show: Show }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [show.newest]);
  return (
    <section className="gc-phone" aria-label="Your phone">
      <header>
        <h2>The dog</h2>
        <p>
          You are device <b>{ids.you}</b>. The chat keeps the newest {KEEPS}{" "}
          messages. A real one keeps 30, or as many as you say.
        </p>
      </header>
      <ol ref={list} tabIndex={0} aria-label="The chat, oldest first">
        {show.messages.map((m) => (
          <li key={m.id} data-from={m.from}>
            <p className="gc-from">
              <b>{m.name}</b> {ids[m.from]}
              {m.id > show.read && m.from !== "dog" && <i>waiting</i>}
            </p>
            {m.note && <p className="gc-note">{m.note}</p>}
            <p>{m.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function Page() {
  const plan = usePlan();
  const stage = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLElement>(null);
  const watch = useRef<Spot | null>(null);
  const still = useStill(top);
  const [show, dispatch] = useReducer(play, start);
  const [text, setText] = useState("");
  const [loud, setLoud] = useState(false);

  // One timer for the dog, one for the queue. The dog's follows his beats and
  // not every change of state, or a passing hedgehog would hold him up.
  const { act, n } = show.dog;
  const wait = pace(show);
  useEffect(() => {
    if (still || wait === null) return;
    const id = setTimeout(() => dispatch({ type: "step" }), wait);
    return () => clearTimeout(id);
  }, [n, wait, still]);
  const next = queuePace(show);
  useEffect(() => {
    if (still || next === null) return;
    const id = setTimeout(() => dispatch({ type: "tick" }), next);
    return () => clearTimeout(id);
  }, [next, show.jobs, still]);

  useEffect(() => {
    if (loud && n) playSound(act);
  }, [act, n, loud]);

  const say = (line: string) =>
    dispatch({ type: "say", text: line, now: still });
  function send(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    say(text);
    setText("");
  }
  function follow(event: PointerEvent) {
    const box = stage.current?.getBoundingClientRect();
    if (!box || event.pointerType === "touch") return;
    const unit = box.width / plan.w;
    watch.current = {
      x: (event.clientX - box.left) / unit,
      y: (event.clientY - box.top) / unit,
    };
  }

  const at = plan.dog[show.dog.at];
  const size = depth(plan, at.y);
  const near = (spot: Spot, dx: number, dy: number) => ({
    x: spot.x + dx * plan.scale,
    y: spot.y + dy * plan.scale,
  });
  const promises = promise(plan);

  return (
    <div className="gc" data-plan={plan === wide ? "wide" : "tall"}>
      <section
        ref={top}
        className="gc-top"
        aria-labelledby="gc-title"
        onPointerMove={follow}
        onPointerLeave={() => (watch.current = null)}
      >
        <div className="gc-head">
          <h1 id="gc-title">Good computer</h1>
          <p>
            The dog is your computer. He stayed at home, you are in the park.
            Send him a trick.
          </p>
        </div>

        <div
          ref={stage}
          className="gc-stage"
          data-dark={!show.lights || undefined}
          style={{ width: u(plan.w), height: u(plan.h) }}
        >
          <Ring plan={plan} />
          <Prop
            plan={plan}
            at={plan.jury}
            size={plan === wide ? 1 : 0.5}
            z={1}
            className="gc-jury"
          >
            <Jury
              jury={show.jury}
              unmasked={show.unmasked}
              best={show.best}
              ribbons={show.ribbons}
            />
          </Prop>
          <Prop plan={plan} at={plan.kennel}>
            <Kennel on={show.lights} />
          </Prop>
          <Prop plan={plan} at={plan.wood}>
            <WoodStand full={show.logAtHome} />
          </Prop>
          <Queue plan={plan} show={show} />
          <Prop plan={plan} at={plan.exit} z={plan.exit.y + 5}>
            <Exit />
          </Prop>
          {plan.copies.slice(0, show.copies).map((spot, i) => (
            <Prop
              key={i}
              plan={plan}
              at={spot}
              size={depth(plan, spot.y) * 0.62}
            >
              <g className="gc-pop">
                <Barrel copy />
              </g>
            </Prop>
          ))}
          <Prop plan={plan} at={plan.barrel}>
            <g
              key={show.copies}
              className={show.copies ? "gc-knock" : undefined}
            >
              <Barrel />
            </g>
          </Prop>
          <Prop plan={plan} at={near(plan.dog.gate, 96, 22)}>
            {[0, 1, 2, 3].slice(0, show.pieces).map((i) => (
              <g key={i} transform={`translate(${(i % 2) * 34} ${i * -9 - 8})`}>
                <Log />
              </g>
            ))}
          </Prop>
          <Ring plan={plan} front />
          <Prop plan={plan} at={plan.gate}>
            <g
              key={show.dog.n}
              className={
                act === "bonk" && show.dog.at === "gate"
                  ? "gc-knock"
                  : undefined
              }
            >
              <Gate gap={plan.gate.gap} />
            </g>
          </Prop>
          <Prop plan={plan} at={plan.pile} z={plan.dog.out.y + 2}>
            {stack.slice(0, show.pile).map(([x, y]) => (
              <g key={`${x} ${y}`} transform={`translate(${x} ${y - 10})`}>
                <g className="gc-pop">
                  <Log />
                </g>
              </g>
            ))}
          </Prop>
          <Prop plan={plan} at={plan.stranger} className="gc-stranger">
            <g key={show.outfit} className={show.outfit ? "gc-pop" : undefined}>
              <Stranger
                outfit={show.outfit}
                hope={show.inChat && show.strangerSays !== ""}
              />
            </g>
          </Prop>
          <Dog dog={show.dog} plan={plan} still={still} watch={watch} />
          <button
            type="button"
            className="gc-pat"
            aria-label="Pat the dog"
            style={{
              left: u(at.x - 75 * size),
              top: u(at.y - 160 * size),
              width: u(150 * size),
              height: u(165 * size),
            }}
            onClick={() => dispatch({ type: "pat", now: still })}
          />
          <div
            className="gc-night"
            data-dark={!show.lights || undefined}
            aria-hidden="true"
          />
          {!show.lights && (
            <Prop
              plan={plan}
              at={plan.jury}
              size={plan === wide ? 1 : 0.5}
              z={710}
            >
              {/* Curious. Only one judge has eyes that do this. */}
              <g fill="#f2c45f" transform="translate(124 -112)">
                <ellipse cx="-12" rx="8" ry="9.5" />
                <ellipse cx="12" rx="8" ry="9.5" />
                <path
                  fill="#2d2618"
                  d="M-12-9l3 9-3 9-3-9zM12-9l3 9-3 9-3-9z"
                />
              </g>
            </Prop>
          )}
          {show.strangerSays && (
            <p
              key={show.strangerSays}
              className="gc-bubble"
              style={{
                left: u(plan.stranger.x + 40 * plan.scale),
                top: u(plan.stranger.y - 158 * plan.scale),
              }}
            >
              {show.strangerSays}
            </p>
          )}
        </div>

        <div className="gc-play">
          <p className="gc-caption" role="status">
            {show.caption}
          </p>
          <div className="gc-board">
            <ul className="gc-tricks" aria-label="The five tricks he knows">
              {tricks.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => say(t.name)}
                    onPointerMove={(event) => {
                      if (event.pointerType === "touch") return;
                      event.stopPropagation();
                      watch.current = promises[t.id];
                    }}
                    onFocus={() => (watch.current = promises[t.id])}
                    onBlur={() => (watch.current = null)}
                  >
                    <b>{t.name}</b> <span>{t.job}</span>
                  </button>
                </li>
              ))}
            </ul>
            <form onSubmit={send}>
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={200}
                placeholder="Or type anything you like"
                aria-label="Your own message to the dog"
                enterKeyHint="send"
                autoComplete="off"
              />
              <button type="submit">Send</button>
            </form>
            <p className="gc-tempt">
              {["Delete everything", "sit; rm -rf /", "Who’s a good boy?"].map(
                (line) => (
                  <button key={line} type="button" onClick={() => say(line)}>
                    {line}
                  </button>
                ),
              )}
            </p>
          </div>

          <p className="gc-small">
            <span>It’s a toy. Nothing is really sent.</span>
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
            <button type="button" onClick={() => dispatch({ type: "reset" })}>
              Start over
            </button>
          </p>
          <div className="gc-panel" role="group" aria-label="The stranger">
            <button
              type="button"
              className="gc-try"
              onClick={() => dispatch({ type: "stranger", now: still })}
            >
              <span className="sr-only">
                The stranger, device {ids.stranger}, named {names[show.outfit]}
                :{" "}
              </span>
              Let him repeat it
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={show.inChat}
              onClick={() => dispatch({ type: "chat" })}
            >
              <i aria-hidden="true" />
              In the chat
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={show.listed}
              onClick={() => dispatch({ type: "list" })}
            >
              <i aria-hidden="true" />
              On the dog’s list
            </button>
          </div>
        </div>

        <Phone show={show} />
      </section>
      <Standard />
      <Prompt idea={idea} title="Now train your own" />
    </div>
  );
}
