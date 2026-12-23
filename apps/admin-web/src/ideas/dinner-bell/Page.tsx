import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FormEvent,
} from "react";
import { Prompt, useAwake, useReducedMotion } from "../kit";
import { speaker } from "../speaker";
import "./Dinner.css";
import {
  Device,
  Dog,
  Food,
  Furniture,
  Night,
  Pan,
  Person,
  Router,
  Spoon,
  type Mood,
} from "./dinner-cast";
import { place, tall, walk, wide, type Plan, type Rect } from "./dinner-plan";
import {
  clock,
  deed,
  dish,
  family,
  hasRead,
  minute,
  names,
  pace,
  play,
  seated,
  start,
  type House,
  type Who,
} from "./dinner-state";
import idea from "./idea";

/** In em, so large text also gets the tall house, where the list has room. */
const roomy = "(min-width: 62em) and (orientation: landscape)";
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

/** A pan, made of four falling tones that don't belong together. */
function useClang() {
  const audio = useRef<AudioContext | null>(null);
  useEffect(() => () => void audio.current?.close(), []);
  return useCallback(() => {
    if (typeof AudioContext === "undefined") return;
    const at = (audio.current ??= new AudioContext());
    void at.resume();
    [523, 847, 1319, 2093].forEach((pitch, i) => {
      const tone = at.createOscillator();
      const gain = at.createGain();
      tone.type = i ? "sine" : "triangle";
      tone.frequency.value = pitch;
      gain.gain.setValueAtTime(0.09 / (i + 1), at.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        at.currentTime + 0.9 - i * 0.15,
      );
      tone.connect(gain).connect(speaker(at, 4));
      tone.start();
      tone.stop(at.currentTime + 1);
    });
  }, []);
}

const u = (n: number) => `calc(var(--u) * ${n})`;
const box = ({ x, y, w, h }: Rect): CSSProperties => ({
  left: u(x),
  top: u(y),
  width: u(w),
  height: u(h),
});
/** For drawings around their own feet (see dinner-cast): a 200 square. */
const feet = (plan: Plan, x = 0, y = 0): CSSProperties => ({
  left: u(x - 100 * plan.scale),
  top: u(y - 200 * plan.scale),
  width: u(200 * plan.scale),
  height: u(200 * plan.scale),
});
const feetView = "-100 -200 200 200";

function moodOf(h: House, who: Who): Mood {
  const { at, says } = h.people[who];
  if (who === "gran" && at === "room" && (!says || says === "Zzz"))
    return "asleep";
  if (says) return "talk";
  if (h.served && at === "seat")
    return h.promised && h.lied && dish(h.night) === "sprouts" && who !== "gran"
      ? "cross"
      : "happy";
  if (who === "leo" && at === "room" && h.peek) return "smug";
  return "calm";
}

/** A spiral staircase: treads turn around the pole, the near half is lighter. */
function Stairs({ plan }: { plan: Plan }) {
  const { w, h } = plan.shaft;
  const top = plan === wide ? 214 : 0;
  const gap = plan === wide ? 10 : 6;
  const reach = w * 0.43;
  const steps = Array.from({ length: Math.floor((h - top) / gap) }, (_, i) => ({
    y: top + (i + 0.5) * gap,
    x: w / 2 + Math.cos(i * 0.28) * reach,
    near: Math.sin(i * 0.28) > 0,
  }));
  const treads = (near: boolean) =>
    steps
      .filter((s) => s.near === near)
      .map((s) => `M${w / 2} ${s.y}H${s.x.toFixed(1)}`)
      .join("");
  const pole = (
    <path d={`M${w / 2} ${top}V${h}`} stroke="#7a3526" strokeWidth={w * 0.05} />
  );
  return (
    <svg className="db-stairs" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={treads(false)} stroke="#9d7c5d" strokeWidth={gap * 0.7} />
      {pole}
      <path d={treads(true)} stroke="#8a5a38" strokeWidth={gap * 0.7} />
    </svg>
  );
}

function Kitchen({ plan }: { plan: Plan }) {
  const { w, h } = plan.kitchen;
  const s = plan.scale;
  const lamp = plan.table.x - plan.kitchen.x + plan.table.w / 2;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path
        d={`M${lamp - 150 * s} ${h}L${lamp - 30 * s} ${40 * s}h${60 * s}L${lamp + 150 * s} ${h}z`}
        fill="#f6e6c8"
      />
      <path d={`M${lamp} 0v${24 * s}`} stroke="#2c1712" strokeWidth={4 * s} />
      <path
        d={`M${lamp - 14 * s} ${22 * s}h${28 * s}l${20 * s} ${22 * s}h${-68 * s}z`}
        fill="#a9543f"
      />
      <path d={`M0 ${h - 92 * s}H${w}`} stroke="#c9b79c" strokeWidth={5 * s} />
    </svg>
  );
}

function Table({ plan, h }: { plan: Plan; h: House }) {
  const { x, w, h: high } = plan.table;
  const top = high * 0.24;
  const what = dish(h.night);
  return (
    <svg
      className="db-table"
      style={box(plan.table)}
      viewBox={`0 0 ${w} ${high}`}
      aria-hidden="true"
    >
      <path
        d={`M${w * 0.08} ${top}V${high}M${w * 0.92} ${top}V${high}`}
        stroke="#5d261a"
        strokeWidth={high * 0.14}
      />
      <rect y={top} width={w} height={high * 0.16} rx="3" fill="#7a3526" />
      <path
        d={`M${w * 0.03} ${top}h${w * 0.94}v${high * 0.34}q${-w * 0.0588} ${high * 0.16} ${-w * 0.1175} 0t${-w * 0.1175} 0 ${-w * 0.1175} 0 ${-w * 0.1175} 0 ${-w * 0.1175} 0 ${-w * 0.1175} 0 ${-w * 0.1175} 0 ${-w * 0.1175} 0z`}
        fill="#d8573f"
      />
      {plan.seats.map((seat, i) => (
        <g
          key={i}
          transform={`translate(${seat.x - x} ${top}) scale(${plan.scale})`}
        >
          <path
            d="M-21-2h42"
            stroke="#fffaf0"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {h.served && i < seated(h).length && (
            <g className="db-food">
              <Food dish={what} />
            </g>
          )}
        </g>
      ))}
    </svg>
  );
}

function Figure({
  plan,
  h,
  who,
  still,
}: {
  plan: Plan;
  h: House;
  who: Who;
  /** Stand there at once: also without the delay between floor and stairs. */
  still: boolean;
}) {
  const { at, seat } = h.people[who];
  const leg = still ? 0 : h.people[who].leg;
  const to = place(plan, who, at, seat);
  const go = walk(plan, who, at, seat, leg);
  return (
    <div
      className="db-x"
      style={{
        translate: u(to.x),
        transitionDuration: `${go.x}ms`,
        transitionDelay: `${go.xWait}ms`,
      }}
    >
      <div
        className="db-y"
        style={{
          translate: `0 ${u(to.y)}`,
          transitionDuration: `${go.y}ms`,
          transitionDelay: `${go.yWait}ms`,
        }}
      >
        <svg
          key={at}
          className="db-person"
          data-walks={leg > 0 || undefined}
          style={
            {
              ...feet(plan),
              "--steps": Math.max(1, Math.round(leg / 380)),
            } as CSSProperties
          }
          viewBox={feetView}
        >
          <Person
            who={who}
            mood={moodOf(h, who)}
            holds={at === "room" && (who !== "dad" || h.dadHasPhone)}
            look={at === "seat" ? 2 : who === "leo" ? 1.5 : 0}
          />
        </svg>
      </div>
    </div>
  );
}

function Bubble({ plan, h, who }: { plan: Plan; h: House; who: Who }) {
  const { at, says, seat } = h.people[who];
  if (!says) return null;
  const spot = place(plan, who, at === "seat" ? "seat" : "room", seat);
  const half = plan === wide ? 115 : 72;
  const x = Math.min(plan.w - half, Math.max(half, spot.x));
  const head = (who === "mia" ? 132 : plan === wide ? 156 : 149) * plan.scale;
  return (
    <div
      key={says}
      className="db-bubble"
      style={{
        left: u(x - half),
        width: u(half * 2),
        bottom: u(plan.h - spot.y + head),
      }}
    >
      <p>{says}</p>
      <i style={{ left: u(spot.x - x + half) }} />
    </div>
  );
}

const toy = "It’s a toy: no real phone rings.";
const quick = ["It’s pizza", "Dinner, please", "Who fed the dog?"];

function List({ h }: { h: House }) {
  return (
    <section className="db-list" aria-label="The list by the stairs">
      <header>
        <h2>The list</h2>
        <time>{clock(minute(h))}</time>
      </header>
      <p className="db-list-text">“{h.text}”</p>
      <ul>
        {family.map((who) => (
          <li key={who} data-read={hasRead(h, who) || undefined}>
            <b>{who === "gran" ? "Gran’s lamp" : names[who]}</b>
            <span>
              {hasRead(h, who)
                ? `read ${clock(h.people[who].readAt)}`
                : "not read yet"}
            </span>
          </li>
        ))}
      </ul>
      <p className="db-list-note">“Read” doesn’t mean “coming”.</p>
    </section>
  );
}

/** What the hub really answers when the list asks, for tonight's house. */
function Answer({ h }: { h: House }) {
  const readers = family.filter((who) => h.people[who].read > 0);
  return (
    <pre tabIndex={0} aria-label="The answer from the hub, shortened">
      {`GET /channels/{house}/messages?limit=1&peek=true

{
  "messages": [
    { "payload": { "text": ${JSON.stringify(h.text)} },
      "cursor": "${h.newest}" }
  ],
  "readers": [
${readers
  .map(
    (who) =>
      `    { "deviceId": "${who === "gran" ? "grans-lamp" : who}", "lastReadCursor": "${h.people[who].read}" }`,
  )
  .join(",\n")}
  ]
}`}
    </pre>
  );
}

export default function Page() {
  const plan = usePlan();
  const reduced = useReducedMotion();
  const stage = useRef<HTMLElement>(null);
  const awake = useAwake(stage);
  const [h, dispatch] = useReducer(play, start);
  const [loud, setLoud] = useState(true);
  const [text, setText] = useState("");
  const clang = useClang();
  const now = reduced || !awake;

  useEffect(() => {
    if (now) return;
    const id = setTimeout(() => dispatch({ type: "step" }), pace(h));
    return () => clearTimeout(id);
  }, [h, now]);

  function send(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    dispatch({ type: "say", text: text.trim(), now });
    setText("");
  }

  const here = seated(h);
  const dogAt = plan.dog[h.dog.at];
  const basket = plan.dog.basket;
  const nap = h.dog.at === "basket" || h.dog.at === "table";

  return (
    <div className="db" data-plan={plan === wide ? "wide" : "tall"}>
      <section ref={stage} className="db-top" aria-labelledby="db-title">
        <div className="db-head">
          <h1 id="db-title">Dinner!</h1>
          <p>
            Bang the pan. The list shows who read it. Who comes is another
            story.{plan === wide && ` ${toy}`}
          </p>
        </div>

        <div
          className="db-house"
          style={{ width: u(plan.w), height: u(plan.h) }}
        >
          <div className="db-room db-shaft" style={box(plan.shaft)}>
            <Stairs plan={plan} />
          </div>
          <div className="db-room db-kitchen" style={box(plan.kitchen)}>
            <Kitchen plan={plan} />
          </div>
          {family.map((who) => {
            const room = plan.rooms[who];
            const home = plan.home[who];
            return (
              <div
                key={who}
                className={`db-room db-room-${who}`}
                style={box(room)}
              >
                <svg
                  style={feet(plan, home.x - room.x, home.y - room.y)}
                  viewBox={feetView}
                  aria-hidden="true"
                >
                  <Furniture who={who} />
                </svg>
              </div>
            );
          })}
          {plan.doors.map((door) => (
            <i
              key={`${door.x} ${door.y}`}
              className="db-door"
              style={box(door)}
            />
          ))}

          <svg
            className="db-basket"
            style={feet(plan, basket.x, basket.y)}
            viewBox={feetView}
            aria-hidden="true"
          >
            <ellipse cy="-7" rx="44" ry="9" fill="#7a3526" />
            {!h.dadHasPhone && !h.dogHasPhone && (
              <rect
                x="-42"
                y="-20"
                width="24"
                height="13"
                rx="3"
                fill="#2c1712"
              />
            )}
          </svg>

          <div className="db-people" aria-hidden="true">
            {family.map((who) => (
              <Figure
                key={`${h.night}${who}`}
                plan={plan}
                h={h}
                who={who}
                still={now}
              />
            ))}
          </div>

          {family.map((who) => {
            const room = plan.rooms[who];
            const home = plan.home[who];
            const p = h.people[who];
            const has = who !== "dad" || h.dadHasPhone;
            return (
              <div
                key={who}
                className="db-room db-front"
                data-off={!p.light || undefined}
                style={box(room)}
              >
                <svg
                  style={feet(plan, home.x - room.x, home.y - room.y)}
                  viewBox={feetView}
                  aria-hidden="true"
                >
                  <Furniture who={who} front />
                  {has && p.at === "room" && (
                    <g
                      key={h.wifi ? h.newest : "off"}
                      className="db-device"
                      data-lit={
                        (h.wifi && h.newest > 1 && p.knows === h.newest) ||
                        undefined
                      }
                    >
                      <Device who={who} />
                    </g>
                  )}
                </svg>
                {!p.light && (
                  <svg
                    className="db-night"
                    style={feet(plan, home.x - room.x, home.y - room.y)}
                    viewBox={feetView}
                    aria-hidden="true"
                  >
                    <Night who={who} />
                  </svg>
                )}
              </div>
            );
          })}

          <svg
            className="db-dog"
            style={
              {
                ...feet(plan),
                translate: `${u(dogAt.x - 100 * plan.scale)} ${u(dogAt.y - 200 * plan.scale)}`,
                transitionDuration: `${h.dog.leg}ms`,
              } as CSSProperties
            }
            viewBox={feetView}
            aria-hidden="true"
          >
            <g className={nap ? undefined : "db-trot"}>
              <Dog phone={h.dogHasPhone} eating={h.served && here.length < 5} />
            </g>
          </svg>
          <Table plan={plan} h={h} />

          {family.map((who) => {
            const room = plan.rooms[who];
            return (
              <button
                key={who}
                type="button"
                className="db-visit"
                style={box({ ...room, h: room.h + (plan === wide ? 26 : 24) })}
                onClick={() => dispatch({ type: "room", who, now })}
              >
                <span>{deed(h, who)}</span>
              </button>
            );
          })}
          <button
            type="button"
            className="db-router"
            style={box(plan.router)}
            onClick={() => dispatch({ type: "wifi", now })}
          >
            <svg viewBox="-60 -84 120 86" aria-hidden="true">
              <Router on={h.wifi} />
            </svg>
            <span>{h.wifi ? "Turn Wi-Fi off" : "Turn Wi-Fi on"}</span>
          </button>
          <button
            type="button"
            className="db-pat"
            aria-label="Ask the dog"
            style={{
              left: `calc(var(--u) * ${dogAt.x} - 1.375rem)`,
              top: `calc(var(--u) * ${dogAt.y} - 2.75rem)`,
            }}
            onClick={() => dispatch({ type: "dog", now })}
          />
          <button
            type="button"
            className="db-pan"
            style={box(plan.pan)}
            onClick={() => {
              if (loud) clang();
              dispatch({ type: "ring", now });
            }}
          >
            <svg viewBox="-70 -140 140 146" aria-hidden="true">
              <g key={h.rings} className={h.rings ? "db-swing" : undefined}>
                <Pan />
              </g>
              <g transform="translate(58 6) rotate(-28)">
                <g key={h.rings} className={h.rings ? "db-hit" : "db-ready"}>
                  <Spoon />
                </g>
              </g>
            </svg>
            <span>Bang the pan</span>
          </button>
          <p
            className="db-menu"
            style={{ left: u(plan.kitchen.x), top: u(plan.h - 24) }}
          >
            Tonight: {dish(h.night)}
          </p>

          <div className="db-says" aria-hidden="true">
            {family.map((who) => (
              <Bubble key={who} plan={plan} h={h} who={who} />
            ))}
          </div>
        </div>

        <div className="db-tools">
          <button
            type="button"
            className="db-eat"
            onClick={() =>
              dispatch(h.served ? { type: "next" } : { type: "eat", now })
            }
          >
            {h.served ? "Next evening" : `Eat now (${here.length} of 5 here)`}
          </button>
          {quick.map((line) => (
            <button
              key={line}
              type="button"
              className="db-line"
              onClick={() => dispatch({ type: "say", text: line, now })}
            >
              {line}
            </button>
          ))}
          <form onSubmit={send}>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={60}
              placeholder="Or write your own"
              aria-label="Your own message to the house"
              enterKeyHint="send"
            />
            <button type="submit">Send</button>
          </form>
        </div>
        <List h={h} />
        <p className="db-small">
          {plan === tall && <span>{toy}</span>}
          <button
            type="button"
            aria-pressed={loud}
            onClick={() => setLoud(!loud)}
          >
            Pan sound: {loud ? "on" : "off"}
          </button>
          <button type="button" onClick={() => dispatch({ type: "again" })}>
            Start over
          </button>
        </p>
        <p className="db-caption" role="status">
          {h.caption}
        </p>
      </section>

      <section className="db-cellar" aria-labelledby="db-cellar-title">
        <h2 id="db-cellar-title">Down in the cellar, it’s only three things</h2>
        <ol className="db-shelf">
          <li>
            <svg viewBox="0 0 120 100" aria-hidden="true">
              <rect x="34" y="8" width="52" height="92" rx="8" fill="#fbeeda" />
              <circle cx="60" cy="50" r="19" fill="#d8573f" />
              <path d="M52 90h16" stroke="#2c1712" strokeWidth="3" />
            </svg>
            <h3>The bell</h3>
            <p>
              A web page with one big button. It sends “Dinner!” to a chat
              channel called house. Once is enough for all phones.
            </p>
          </li>
          <li>
            <svg viewBox="0 0 120 100" aria-hidden="true">
              <rect
                x="18"
                y="52"
                width="84"
                height="48"
                rx="6"
                fill="#a9543f"
              />
              <circle cx="34" cy="76" r="5" fill="#a9d08a" />
              <path
                d="M50 68h40M50 76h40M50 84h40"
                stroke="#7a3526"
                strokeWidth="4"
              />
              <path
                d="M60 52V22q0-10-10-10H0"
                fill="none"
                stroke="#c98a2e"
                strokeWidth="5"
              />
            </svg>
            <h3>A small server</h3>
            <p>
              Any computer at home that is always on. It keeps the token and
              talks to Linkwell. Web pages can’t do that themselves.
            </p>
          </li>
          <li>
            <svg viewBox="0 0 120 100" aria-hidden="true">
              <rect
                x="10"
                y="26"
                width="100"
                height="74"
                rx="7"
                fill="#f0c26a"
              />
              <rect x="18" y="34" width="84" height="58" fill="#2c1712" />
              <path
                d="M28 46h34M28 57h26M28 68h38M28 79h22M84 46h8M84 57h8M84 79h8"
                stroke="#fbeeda"
                strokeWidth="4"
              />
            </svg>
            <h3>The list</h3>
            <p>
              An old tablet by the stairs. It looks with <code>peek=true</code>,
              Leo’s trick, so the tablet itself never counts as a reader.
            </p>
          </li>
        </ol>
        <div className="db-wire">
          <div>
            <h3>This is all the list gets</h3>
            <p>
              It is the answer for the house upstairs, right now. Go up, ring
              again, and it changes.
            </p>
            <p>
              Each device has one read position: the newest message it fetched.
              Whoever only peeked, isn’t moved. And “read” means a device
              fetched it. A lamp can do that too.
            </p>
          </div>
          <Answer h={h} />
        </div>
        <Prompt idea={idea} title="Now build it for your own stairs" />
      </section>
    </div>
  );
}
