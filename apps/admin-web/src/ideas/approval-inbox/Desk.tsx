import {
  memo,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type RefObject,
} from "react";
import { useAwake, useReducedMotion } from "../kit";
import {
  Book,
  Crest,
  Ducks,
  Glass,
  Hand,
  Imprint,
  Minister,
  Mug,
  Plant,
  Sandwich,
  Shredder,
  Stamp,
  words,
  Worn,
  type Pose,
} from "./ministry-art";
import { names, type Office } from "./ministry-asks";
import {
  begin,
  play,
  TICK,
  type Desk as DeskState,
  type Mark,
  type Sheet,
  type Slot,
  type Tool,
} from "./ministry-state";
import { rip, thump } from "./sound";

/** From the press until the rubber meets the paper. The css waits as long. */
const DROP = 0.17;
const tools: readonly { tool: Tool; name: string }[] = [
  { tool: "yes", name: "Yes" },
  { tool: "no", name: "No" },
  { tool: "potato", name: "Potato" },
];

/**
 * Your arm rests on the stamp you picked. A press sends it to that spot and
 * back; the desk feels it. Nothing here is state: a new press just starts over.
 */
function useArm(still: boolean) {
  const rest = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const hit = useCallback(
    (x: number, y: number) => {
      const from = rest.current;
      const arm = from?.firstElementChild;
      if (still || !from || !arm?.animate) return;
      const box = from.getBoundingClientRect();
      const [dx, dy] = [Math.round(x - box.left), Math.round(y - box.top)];
      // On phones the arm waits below the screen, so that it covers nothing.
      const hidden = getComputedStyle(arm).opacity === "0";
      const home = hidden
        ? `${dx}px ${Math.round(window.innerHeight - box.top + 120)}px`
        : "0px 0px";
      arm.getAnimations().forEach((a) => a.cancel());
      const seen = { opacity: 1 };
      arm.animate(
        [
          { ...seen, translate: home, scale: 1 },
          {
            ...seen,
            translate: `${dx}px ${dy - 18}px`,
            scale: 1.12,
            offset: 0.27,
            easing: "ease-in",
          },
          { ...seen, translate: `${dx}px ${dy}px`, scale: 1, offset: 0.36 },
          { ...seen, translate: `${dx}px ${dy}px`, scale: 1, offset: 0.55 },
          { ...seen, translate: home, scale: 1 },
        ],
        { duration: (DROP / 0.36) * 1000, easing: "cubic-bezier(.3,.7,.4,1)" },
      );
      // Whole pixels, two frames: a thump, not an earthquake.
      top.current?.animate(
        [
          { translate: "0 0" },
          { translate: "0 2px", offset: 0.01, easing: "steps(1)" },
          { translate: "0 -1px", offset: 0.5, easing: "steps(1)" },
          { translate: "0 0" },
        ],
        { duration: 100, delay: DROP * 1000 },
      );
    },
    [still],
  );
  return { rest, top, hit };
}

const spot = (m: Mark): CSSProperties => ({ left: `${m.x}%`, top: `${m.y}%` });

function poseOf({ phase, sheet, left, of }: Slot): Pose {
  if (phase === "waiting")
    return left / of < 0.35 && !["tidy", "monday"].includes(sheet.from)
      ? "crossed"
      : "flat";
  if (sheet.report || sheet.decision?.by === "clock") return "flat";
  return sheet.decision?.choice === "yes" ? "spread" : "fist";
}
const verdict = ({ decision }: Sheet) =>
  !decision
    ? ""
    : decision.by === "clock"
      ? "Nobody answered."
      : `${decision.by === "you" ? "You" : "The potato"} said ${decision.choice}.`;

// The desk renders twice a second for the sand. All the rest sits still.
const Arm = memo(Hand);
const Mine = memo(Minister);
const Rubber = memo(Stamp);
const Lunch = memo(Sandwich);
const Slit = memo(Shredder);

/** A form or a report, as the applicant wrote it. */
const Paper = memo(function Paper({
  sheet,
  sign,
  office,
}: {
  sheet: Sheet;
  sign: string;
  office: Office;
}) {
  const { from, report, worn, marks, decision } = sheet;
  return (
    <>
      <div className="mm-sheet" aria-hidden="true">
        {from === "arty" && (
          <svg viewBox="0 0 90 70" className="mm-blot">
            <path
              d="M10 44Q4 22 26 18 40 2 56 14 82 14 78 36 84 58 56 56 40 70 28 58 14 58 10 44z"
              fill="#c9705f"
            />
            <circle cx="84" cy="62" r="4" fill="#c9705f" />
          </svg>
        )}
        {worn > 0 && !report && (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <path
              d={
                "M0 38L42 33 100 45M42 33L36 0" +
                (worn > 1 ? "M0 71L55 66 100 78M55 66L42 33" : "") +
                (worn > 2 ? "M55 66L61 100M42 33L78 0" : "")
              }
              className="mm-crease"
            />
          </svg>
        )}
        {worn > 2 && !report && <i className="mm-ring" />}
      </div>
      <header>
        <Crest kind={office.crest} />
        <h2 data-party={office.party || undefined}>
          {report ? "Report on form" : "Form"} {sheet.n}
          <small>Ministry of {sign}</small>
        </h2>
      </header>
      <p className="mm-from">
        {report && `${verdict(sheet)} `}
        <b>{names[from]}</b> {report ? "writes:" : "asks:"}
      </p>
      <p className="mm-ink" data-pen={Math.min(worn, 4)}>
        {sheet.text}
      </p>
      {marks.map((m) => (
        <div key={m.key} className="mm-mark" style={spot(m)}>
          <Imprint tool={m.tool} />
        </div>
      ))}
      {!report && decision?.by === "clock" && (
        <div className="mm-mark mm-mark-clock">
          <Imprint tool="no" note="no answer" />
        </div>
      )}
    </>
  );
});

function Place({
  slot,
  i,
  tool,
  office,
  sign,
  onStamp,
}: {
  slot: Slot;
  i: number;
  tool: Tool;
  office: Office;
  sign: string;
  onStamp: (i: number, e: MouseEvent<HTMLButtonElement>) => void;
}) {
  const { sheet, phase, left, of } = slot;
  const { from, report, decision } = sheet;
  const gone = phase === "gone";
  const what = `${report ? "report" : "form"} ${sheet.n} from ${names[from]}`;
  const crumpled =
    !report && decision?.choice === "no" && decision.by === "you";
  return (
    <li
      className="mm-slot"
      data-i={i}
      data-from={from}
      data-phase={phase}
      data-report={report || undefined}
      data-exit={
        report || !decision
          ? undefined
          : decision.by === "clock"
            ? "late"
            : decision.choice
      }
      data-low={(phase === "waiting" && left / of < 0.35) || undefined}
    >
      {!gone && (
        <div key={`${sheet.n}${report}`} className="mm-holder">
          <article className="mm-paper">
            <Paper sheet={sheet} sign={sign} office={office} />
            {report ? (
              <p className="mm-foot mm-file">
                <span className="mm-box">Seen</span>
              </p>
            ) : (
              <>
                <p className="mm-rule">
                  No stamp before the sand is out means no.
                </p>
                <div className="mm-foot">
                  <Glass
                    part={phase === "waiting" ? (left - 1) / of : 0}
                    runs={phase === "waiting"}
                  />
                  <span className="mm-box" aria-hidden="true">
                    Your stamp
                  </span>
                </div>
              </>
            )}
          </article>
          {crumpled && (
            <svg viewBox="0 0 100 100" className="mm-ball" aria-hidden="true">
              <path
                d="M20 26L46 8l30 10 18 28-10 32-34 16-32-12L6 52z"
                fill="#efe8d3"
              />
              <path
                d="M20 26l28 12L46 8M48 38l28-20M48 38l-10 26L6 52M38 64l12 30M38 64l34-8 22-10M72 56l12 22"
                fill="none"
                stroke="#b7ad90"
                strokeWidth="3"
              />
            </svg>
          )}
          <div className="mm-arm" aria-hidden="true">
            <Arm who={from} pose={poseOf(slot)} />
          </div>
        </div>
      )}
      <button
        type="button"
        className="mm-press"
        onClick={(e) => onStamp(i, e)}
        aria-label={
          gone
            ? "Stamp the empty desk"
            : `Stamp ${words[tool]} on ${what}${decision && !report ? ", already answered" : ""}`
        }
      />
    </li>
  );
}

const Things = memo(function Things({ office }: { office: Office }) {
  return (
    <>
      <Mug decaf={office.decaf} />
      {office.ducks && <Ducks pond={office.pond} swan={office.swan} />}
      {office.plant && <Plant />}
      {office.book && <Book />}
    </>
  );
});

export function Desk({
  desk,
  dispatch,
}: {
  desk: DeskState;
  dispatch: (action: Parameters<typeof play>[1]) => void;
}) {
  const section = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const awake = useAwake(section);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState(true);
  const still = paused || reduced;
  const { rest, top, hit } = useArm(reduced);
  const { tool, office, late } = desk;

  // One clock for all the sand.
  const running = awake && !still;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => dispatch({ type: "tick" }), TICK);
    return () => clearInterval(timer);
  }, [running, dispatch]);
  // Nothing may hang in the air when the sand stops.
  useEffect(() => {
    if (still) dispatch({ type: "settle" });
  }, [still, dispatch]);

  /** Lands the stamp in the middle of what was pressed, or where exactly. */
  const land = useCallback(
    (e: MouseEvent<Element>, exact: boolean) => {
      const box = e.currentTarget.getBoundingClientRect();
      // Keyboards press without a place, so they get the box for the stamp.
      const byKey = e.detail === 0;
      const x =
        exact && !byKey
          ? (e.clientX - box.left) / box.width
          : exact
            ? 0.7
            : 0.5;
      const y =
        exact && !byKey
          ? (e.clientY - box.top) / box.height
          : exact
            ? 0.82
            : 0.5;
      hit(box.left + x * box.width, box.top + y * box.height);
      if (sound) thump(reduced ? 0 : DROP, tool === "potato");
      return { x: x * 100, y: y * 100 };
    },
    [hit, reduced, sound, tool],
  );
  const onStamp = useCallback(
    (slot: number, e: MouseEvent<HTMLButtonElement>) =>
      dispatch({ type: "stamp", slot, ...land(e, true), now: still }),
    [dispatch, land, still],
  );
  /** Only for the mouse and fingers: a stamp on the desk teaches nothing new. */
  function onDesk(e: MouseEvent<HTMLElement>) {
    const at = e.target as Element;
    if (at.closest("button, a, p, .mm-list") || e.detail === 0) return;
    dispatch({ type: "spot", ...land(e, true) });
  }

  return (
    <section
      ref={section}
      className="mm-desk"
      data-paint={office.paint}
      aria-label="Your desk"
      onClick={onDesk}
    >
      <svg width="0" height="0" className="mm-defs" aria-hidden="true">
        <Worn />
      </svg>
      <div key={office.paint} className="mm-paint" aria-hidden="true" />
      <div ref={top} className="mm-top">
        <div className="mm-spots" aria-hidden="true">
          {desk.spots.map((m) => (
            <div key={m.key} className="mm-mark" style={spot(m)}>
              <Imprint tool={m.tool} />
            </div>
          ))}
        </div>

        <div className="mm-title">
          <h1>
            The Ministry of <span>{desk.sign}</span>
          </h1>
          <button
            type="button"
            className="mm-sign"
            aria-label={`Stamp ${words[tool]} on the sign`}
            onClick={(e) => {
              land(e, false);
              dispatch({ type: "sign" });
            }}
          />
        </div>
        <p className="mm-caption" role="status">
          {desk.caption}
        </p>

        <ul className="mm-slots" aria-label="On your desk">
          {desk.slots.map((slot, i) => (
            <Place
              key={i}
              slot={slot}
              i={i}
              tool={tool}
              office={office}
              sign={desk.sign}
              onStamp={onStamp}
            />
          ))}
        </ul>

        <div className="mm-list">
          <h2>Stamps that count</h2>
          <p>
            <i data-on aria-hidden="true" />
            Your desk
          </p>
          <button
            type="button"
            role="switch"
            aria-checked={office.potato}
            onClick={() => dispatch({ type: "list", now: still })}
          >
            <i data-on={office.potato || undefined} aria-hidden="true" />
            Junior’s potato
          </button>
        </div>

        <div className="mm-things">
          <Things office={office} />
        </div>

        <button
          type="button"
          className="mm-lunch"
          onClick={() => dispatch({ type: "lunch", now: still })}
        >
          <Lunch bites={office.lunches % 5} />
          <span>Go to lunch</span>
        </button>

        <button
          type="button"
          className="mm-late"
          aria-label={
            late.length
              ? `Stamp ${words[tool]} on form ${late.at(-1)!.n}, which is too late`
              : "Too late: no forms"
          }
          onClick={(e) => {
            land(e, false);
            if (late.length && sound) rip(DROP + 0.3);
            dispatch({ type: "late" });
          }}
        >
          <span className="mm-tray">
            {late.map((s) => (
              <span key={s.n} className="mm-old">
                <b>Form {s.n}</b>
                no answer
              </span>
            ))}
            {desk.lastShredded && (
              <span key={desk.shredded} className="mm-old mm-going">
                <Imprint tool={desk.lastShredded.tool} />
              </span>
            )}
          </span>
          <Slit full={desk.shredded} />
          <span className="mm-label">
            Too late{late.length ? ` (${late.length})` : ""}
          </span>
        </button>

        <div className="mm-rack" role="group" aria-label="Pick a stamp">
          {tools.map(({ tool: t, name }) => (
            <button
              key={t}
              type="button"
              className="mm-tool"
              aria-pressed={tool === t}
              onClick={() => dispatch({ type: "pick", tool: t })}
            >
              <span>{name}</span>
              <svg viewBox="-80 -60 160 112" aria-hidden="true">
                <rect
                  x="-78"
                  y="-58"
                  width="156"
                  height="108"
                  rx="9"
                  fill="#23271c"
                  opacity=".16"
                />
                <Rubber tool={t} />
              </svg>
            </button>
          ))}
          <div
            ref={rest as RefObject<HTMLDivElement>}
            className="mm-rest"
            data-tool={tool}
            aria-hidden="true"
          >
            <div className="mm-reach">
              <Mine tool={tool} />
            </div>
          </div>
        </div>

        <div className="mm-tools">
          {!reduced && (
            <button type="button" onClick={() => setPaused(!paused)}>
              {paused ? "Let the sand run" : "Stop the sand"}
            </button>
          )}
          <button type="button" onClick={() => setSound(!sound)}>
            Sound: {sound ? "on" : "off"}
          </button>
          <button type="button" onClick={() => dispatch({ type: "reset" })}>
            Start over
          </button>
          <span>It’s a toy. Nothing is sent.</span>
        </div>
      </div>
    </section>
  );
}

export const useDesk = () =>
  useReducer(play, undefined, () => begin(Math.floor(Math.random() * 1e9) + 1));
