import {
  memo,
  useEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Prompt, useMedia, useReducedMotion, useStill } from "../kit";
import { BOX, BoatArt, Wave } from "./boats-art";
import { lairs, tall, wide, type Plan, type Point } from "./chart";
import { Chart, Monster, sheets, Wind } from "./Chart";
import { boats, fleet, type BoatId } from "./fleet";
import idea from "./idea";
import { Legend } from "./Legend";
import {
  clock,
  cutOff,
  dives,
  dots,
  isLost,
  KEEPS,
  payload,
  play,
  quietFor,
  span,
  start,
  told,
  TURN,
  waiting,
  type Sea,
} from "./sea-state";
import { answer, foghorn, wakeSound } from "./sound";
import "./cover.css";
import "./fleet.css";

/** Chart units on the screen. */
const u = (n: number) => `calc(var(--u) * ${Math.round(n * 10) / 10})`;
const put = (p: Point) => ({ translate: `${u(p.x)} ${u(p.y)}` });
const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n));

/** Ship names are set in italics, in captions written as *Name*. */
function Words({ text }: { text: string }) {
  return text
    .split("*")
    .map((part, i) => (i % 2 ? <em key={i}>{part}</em> : part));
}

/** One path per boat: a dot is a line without length, with a round end. */
function Trails({
  sea,
  plan,
  still,
}: {
  sea: Sea;
  plan: Plan;
  still: boolean;
}) {
  const line = (points: readonly Point[]) =>
    points
      .map((m) => {
        const p = plan.spot(m);
        return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}h0`;
      })
      .join("");
  return (
    <svg
      className="ft-trails"
      viewBox={`0 0 ${plan.w} ${plan.h}`}
      aria-hidden="true"
    >
      {fleet.map(({ id, ink }) => {
        // The boat is still on its way to the newest dot.
        const all = dots(sea, id).filter((m) => still || m.at < sea.t);
        const late = line(all.filter((m) => m.late));
        const whole = line(all);
        return (
          <g key={id} data-picked={id === sea.picked || undefined}>
            <path className="ft-halo" d={whole} />
            <path stroke={ink} d={whole} />
            {late && (
              <>
                <path className="ft-ring" stroke={ink} d={late} />
                <path className="ft-hole" d={late} />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Kept apart, because it changes far less often than the clock. */
const Art = memo(function Art({
  id,
  n,
  under,
  left,
}: {
  id: BoatId;
  n: number;
  under: boolean;
  left: boolean;
}) {
  return (
    <svg viewBox={BOX}>
      <g transform={left ? "scale(-1 1)" : undefined}>
        <BoatArt id={id} n={n} under={under} />
      </g>
      <Wave />
    </svg>
  );
});

function BoatOnChart({
  sea,
  id,
  plan,
  onPick,
}: {
  sea: Sea;
  id: BoatId;
  plan: Plan;
  onPick: () => void;
}) {
  const ship = sea.ships[id];
  const lost = isLost(sea, id);
  const at = plan.spot(ship.at);
  const last = plan.spot(ship.last);
  const under = dives(sea, id);
  const left = plan.turn ? ship.south : ship.west;
  const quiet = quietFor(sea, id);
  const flag = waiting(sea, id) !== null;
  const art = <Art id={id} n={ship.fogs} under={under} left={left} />;
  return (
    // The fleet list has the same ten buttons, and they hold still. So the
    // keyboard stops there and not here.
    <button
      type="button"
      tabIndex={-1}
      className="ft-boat"
      aria-label={`${boats[id].name}, on the chart`}
      onClick={onPick}
    >
      <span
        className="ft-live"
        data-picked={(sea.picked === id && !lost) || undefined}
        data-gone={(lost && cutOff(sea, id)) || undefined}
        style={{ ...put(at), zIndex: 100 + Math.round(at.y) }}
      >
        <span>{art}</span>
      </span>
      {(quiet > 1 || flag) && (
        <span
          className="ft-last"
          data-lost={lost || undefined}
          style={{ left: u(last.x), top: u(last.y) }}
        >
          {lost && <span className="ft-hollow">{art}</span>}
          {flag && (
            <svg viewBox="0 0 26 40" className="ft-flag">
              <path d="M3 39V2" stroke="#243b53" strokeWidth="2.5" />
              <path d="M3 2H25L18 9L25 16H3Z" fill="#8a2656" />
            </svg>
          )}
          {quiet > 1 && <b>{span(quiet)}</b>}
        </span>
      )}
    </button>
  );
}

function status(sea: Sea, id: BoatId) {
  const ship = sea.ships[id];
  if (isLost(sea, id)) return `quiet ${span(quietFor(sea, id))}`;
  if (waiting(sea, id)) return "call waiting";
  if (ship.dawdles) return "one more song";
  if (ship.mode === "home")
    return ship.by === "admiral" ? "obeys the swan" : "coming home";
  if (ship.mode === "moored") return "at home";
  const quiet = quietFor(sea, id);
  return quiet ? `${quiet * 10} s ago` : "just now";
}

export default function Page() {
  // In em, so large text also gets the tall chart.
  const plan = useMedia("(min-width: 62em) and (orientation: landscape)")
    ? wide
    : tall;
  const top = useRef<HTMLElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const fog = useRef<HTMLDivElement>(null);
  const held = useRef<Point | null>(null);
  const grip = useRef<Point>({ x: 0, y: 0 });
  const reduced = useReducedMotion();
  const resting = useStill(top);
  const [paused, setPaused] = useState(false);
  const [touched, setTouched] = useState(false);
  const [loud, setLoud] = useState(false);
  const [sea, dispatch] = useReducer(play, start);
  const still = resting || paused;

  // One timer for the whole sea. It follows the clock, not every change, or
  // a busy visitor would hold up the boats.
  useEffect(() => {
    if (still) return;
    const id = setTimeout(
      () => dispatch({ type: "step", fog: held.current ?? undefined }),
      1000,
    );
    return () => clearTimeout(id);
  }, [sea.t, still]);

  const toWorld = (event: PointerEvent): Point => {
    const box = world.current!.getBoundingClientRect();
    const unit = box.width / plan.w;
    return {
      x: (event.clientX - box.left) / unit,
      y: (event.clientY - box.top) / unit,
    };
  };
  const inside = (p: Point): Point => ({
    x: clamp(p.x, 60, 1080),
    y: clamp(p.y, 30, 730),
  });
  const dropFog = (at: Point) => {
    setTouched(true);
    if (loud) foghorn();
    dispatch({ type: "fog", at: inside(at), now: still });
  };
  function grab(event: PointerEvent<HTMLButtonElement>) {
    if (event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = toWorld(event);
    const at = plan.spot(sea.fog);
    grip.current = { x: at.x - p.x, y: at.y - p.y };
    held.current = sea.fog;
  }
  function drag(event: PointerEvent) {
    if (!held.current) return;
    const p = toWorld(event);
    held.current = inside(
      plan.back({ x: p.x + grip.current.x, y: p.y + grip.current.y }),
    );
    // Straight to the elements: a drag must not wait for React.
    const { translate } = put(plan.spot(held.current));
    for (const sheet of fog.current!.children)
      (sheet as HTMLElement).style.translate = translate;
  }
  function letGo() {
    const at = held.current;
    if (!at) return;
    held.current = null;
    dropFog(at);
  }
  function nudge(event: KeyboardEvent) {
    const way = {
      ArrowLeft: [-40, 0],
      ArrowRight: [40, 0],
      ArrowUp: [0, -40],
      ArrowDown: [0, 40],
    }[event.key];
    if (!way) return;
    event.preventDefault();
    const at = plan.spot(sea.fog);
    dropFog(plan.back({ x: at.x + way[0]!, y: at.y + way[1]! }));
  }

  const { picked } = sea;
  const ship = sea.ships[picked];
  const order = told(sea, picked) === "home" ? "out" : "home";
  const homeward = fleet.filter(({ id }) => told(sea, id) === "home").length;
  const allOut = homeward > 5;
  const fogAt = plan.spot(sea.fog);
  const lair = plan.spot(lairs[sea.lair % lairs.length]!);

  return (
    <div className="ft" data-plan={plan === wide ? "wide" : "tall"}>
      <section ref={top} className="ft-top" aria-labelledby="ft-title">
        <header className="ft-title">
          <h1 id="ft-title">Ten boats and a fog bank</h1>
          <p>
            Every boat sends its position. No signal, no dot. Take the fog and
            put it on somebody.
          </p>
        </header>

        <div className="ft-view">
          <div className="ft-stage">
            <div
              ref={world}
              className="ft-world"
              data-still={still || undefined}
              style={
                {
                  "--w": plan.w,
                  "--h": plan.h,
                  "--size": plan.size,
                } as CSSProperties
              }
            >
              <Chart plan={plan} world={u} />
              <div
                className="ft-monster"
                style={{ left: u(lair.x), top: u(lair.y) }}
              >
                <Monster key={sea.lair} got={sea.lair} />
              </div>
              <Trails sea={sea} plan={plan} still={still} />
              {fleet.map(({ id }) => (
                <BoatOnChart
                  key={id}
                  id={id}
                  sea={sea}
                  plan={plan}
                  onPick={() => dispatch({ type: "pick", boat: id })}
                />
              ))}
              <div
                className="ft-wind"
                style={{ left: u(plan.wind.x), top: u(plan.wind.y) }}
              >
                <span
                  key={sea.blows}
                  data-blows={
                    sea.wind ? (sea.wind.dx > 0 ? "out" : "in") : undefined
                  }
                >
                  <Wind face={plan.wind.face} />
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTouched(true);
                    if (loud) foghorn();
                    dispatch({ type: "blow", now: still });
                  }}
                >
                  {(sea.wind ? sea.wind.dx > 0 : sea.fog.x < TURN)
                    ? "Blow"
                    : "Breathe in"}
                  <span className="sr-only">, wind</span>
                </button>
              </div>
              <div
                ref={fog}
                className="ft-fog"
                data-drifts={(sea.wind && !still) || undefined}
              >
                {sheets.slice(0, 3).map((sheet, i) => (
                  <div key={i} style={put(fogAt)} data-sheet={i}>
                    <svg viewBox="-190 -130 380 260" aria-hidden="true">
                      {sheet}
                    </svg>
                  </div>
                ))}
                <div style={put(fogAt)} data-sheet="3">
                  <svg viewBox="-190 -130 380 260" aria-hidden="true">
                    {sheets[3]}
                  </svg>
                  <button
                    type="button"
                    aria-label="The fog bank. Drag it, or move it with the arrow keys."
                    onPointerDown={grab}
                    onPointerMove={drag}
                    onPointerUp={letGo}
                    onPointerCancel={letGo}
                    onKeyDown={nudge}
                  >
                    {!touched && <span>Push me</span>}
                  </button>
                </div>
              </div>
              {sea.bubbles.map((b) => {
                const at = plan.spot(b.at);
                return (
                  <p
                    key={b.id}
                    className="ft-bubble"
                    data-side={
                      at.x > plan.w * (plan === wide ? 0.6 : 0.45)
                        ? "left"
                        : undefined
                    }
                    data-below={at.y < 110 * plan.size || undefined}
                    style={{ left: u(at.x), top: u(at.y) }}
                  >
                    <span>
                      <b>{boats[b.boat].name}</b>
                      {b.text}
                    </span>
                  </p>
                );
              })}
            </div>
            <div className="ft-frame" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </div>
          </div>

          <div className="ft-strip">
            <p className="ft-caption" role="status">
              <Words text={sea.caption} />
            </p>
            <div className="ft-tools">
              <button
                type="button"
                className="ft-press"
                onClick={() =>
                  dispatch({
                    type: "callAll",
                    order: allOut ? "out" : "home",
                    now: still,
                  })
                }
              >
                {allOut ? "Everybody out" : "Everybody home"}
              </button>
              {(paused || reduced) && (
                <button
                  type="button"
                  className="ft-press"
                  onClick={() => dispatch({ type: "minute" })}
                >
                  Let a minute pass
                </button>
              )}
              {!reduced && (
                <button type="button" onClick={() => setPaused(!paused)}>
                  {paused ? "Start the clock" : "Stop the clock"}
                </button>
              )}
              <button
                type="button"
                aria-pressed={loud}
                onClick={() => {
                  if (!loud) wakeSound();
                  setLoud(!loud);
                }}
              >
                Horns: {loud ? "on" : "off"}
              </button>
              <button type="button" onClick={() => dispatch({ type: "reset" })}>
                Start over
              </button>
            </div>
          </div>
        </div>
        <div className="ft-notes">
          <section className="ft-card" aria-labelledby="ft-picked">
            <svg viewBox={BOX} aria-hidden="true">
              <BoatArt id={picked} n={ship.fogs} />
              <Wave />
            </svg>
            <div>
              <h2 id="ft-picked">{boats[picked].name}</h2>
              <p>{boats[picked].kind}</p>
            </div>
            <div className="ft-orders">
              <button
                type="button"
                className="ft-press"
                onClick={() => {
                  if (loud && !cutOff(sea, picked))
                    answer(fleet.findIndex((b) => b.id === picked));
                  dispatch({ type: "call", order, now: still });
                }}
              >
                {order === "home" ? "Call it home" : "Send it out"}
              </button>
              <button
                type="button"
                className="ft-press"
                onClick={() => {
                  setTouched(true);
                  if (loud) foghorn();
                  dispatch({ type: "cover", now: still });
                }}
              >
                Fog on it
              </button>
            </div>
          </section>

          <section className="ft-list" aria-labelledby="ft-fleet">
            <h2 id="ft-fleet">
              Last dots <span>{clock(sea.t)}</span>
            </h2>
            <ul>
              {fleet.map(({ id, name, ink }) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={id === picked}
                    data-lost={isLost(sea, id) || undefined}
                    onClick={() => dispatch({ type: "pick", boat: id })}
                  >
                    <svg viewBox="0 0 12 12" aria-hidden="true">
                      <circle cx="6" cy="6" r="4" stroke={ink} fill={ink} />
                    </svg>
                    <em>{name}</em> <span>{status(sea, id)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="ft-rules" aria-labelledby="ft-rules">
            <h2 id="ft-rules">Your rules</h2>
            <div role="group" aria-label="Worry after">
              <span aria-hidden="true">Worry after</span>
              {[3, 6, 18].map((steps) => (
                <button
                  key={steps}
                  type="button"
                  aria-pressed={sea.worry === steps}
                  onClick={() => dispatch({ type: "worry", steps, now: still })}
                >
                  {span(steps)}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Channels">
              <span aria-hidden="true">Channels</span>
              {[false, true].map((shared) => (
                <button
                  key={String(shared)}
                  type="button"
                  aria-pressed={sea.oneForAll === shared}
                  onClick={() => {
                    if (sea.oneForAll !== shared)
                      dispatch({ type: "channels", now: still });
                  }}
                >
                  {shared ? "one for all" : "one each"}
                </button>
              ))}
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={sea.logBooks}
              className="ft-switch"
              onClick={() => dispatch({ type: "books", now: still })}
            >
              <span>Log books for the fog</span>
              <i aria-hidden="true" />
            </button>
          </section>
          <p className="ft-small">
            It’s a toy: nothing is sent, and a minute at sea takes six seconds.
            A channel keeps {KEEPS} messages, like a real one does by default.
          </p>
        </div>
      </section>
      <Legend payload={payload(sea, picked)} name={boats[picked].name} />
      <Prompt idea={idea} title="Draw your own chart" />
    </div>
  );
}
