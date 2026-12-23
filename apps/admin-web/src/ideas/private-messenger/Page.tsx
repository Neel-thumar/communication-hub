import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Prompt, useStill } from "../kit";
import { After } from "./After";
import idea from "./idea";
import { Bust, Hands, Head, Owl, Person, viewOf, type Mood } from "./tree-cast";
import { badLink, fields, names } from "./tree-lines";
import { useTravel } from "./tree-motion";
import {
  Branches,
  Canopy,
  Grass,
  Hatch,
  HouseBack,
  HouseFront,
  houseView,
  LeafPile,
  Rung,
  seats,
  Sky,
  Tin,
  Trunk,
} from "./tree-scene";
import {
  alias,
  awkward,
  canRead,
  inside,
  isIn,
  outfit,
  pace,
  play,
  start,
  visitors,
  waiting,
  type Deed,
  type Rules,
  type Tree,
  type Visitor,
  type Who,
} from "./tree-state";
import "./tree.css";

/** From the hatch down to the grass. Also the order of the tags. */
const rungs = [
  "requireApproval",
  "history",
  "role",
  "audience",
  "maxUses",
  "ttlDays",
] as const satisfies readonly (keyof Rules)[];
// Where people look. Constants, so that unchanged drawings are not drawn again.
const ahead = [0, 2] as const;
const aside = [3, 0] as const;
const innocent = [-3, 0] as const;
const upwards = [0, -3] as const;
const upLeft = [-2, -3] as const;
const upRight = [2, -3] as const;
const vars = (v: Record<string, string | number>) => v as CSSProperties;

/** One timer: every change plans the next thing that happens by itself. */
function useTree(still: boolean): [Tree, (deed: Deed) => void, () => void] {
  const [t, dispatch] = useReducer(play, start);
  const since = useRef(0);
  useLayoutEffect(() => {
    since.current = performance.now();
  }, [t]);
  useEffect(() => {
    const ms = pace(t);
    if (still || ms === null) return;
    const id = setTimeout(() => dispatch({ type: "step" }), ms);
    return () => clearTimeout(id);
  }, [t, still]);
  return [
    t,
    (deed) =>
      dispatch({
        ...deed,
        now: still,
        after: still ? 0 : performance.now() - since.current,
      }),
    () => dispatch({ type: "again" }),
  ];
}

function moodOf(t: Tree, who: Who): Mood {
  if (who === "kevin") return "fine";
  if (awkward(t)) return "flat";
  if (!t.merry) return "fine";
  // Who came too late doesn't get it.
  const lately = t.house?.who === who && who !== "you" && !t.kept;
  return lately ? "wide" : "laugh";
}

function House({ t, act }: { t: Tree; act: (deed: Deed) => void }) {
  const { house } = t;
  const speaker = seats.findIndex(([who]) => who === house?.who);
  return (
    <div className="th-house">
      <svg viewBox={houseView} aria-hidden="true">
        <HouseBack lights={t.kept} />
        <g transform="translate(600 216)">
          <Tin full={t.biscuits} />
        </g>
      </svg>
      {seats.map(([who, x]) => {
        if (who !== "you" && !isIn(t, who)) return null;
        const toffee = who !== "you" && t.people[who].role === "readonly";
        const chosen = t.eyes === who && who !== "you";
        return (
          <button
            key={who}
            type="button"
            className="th-face"
            style={{ left: `${x}%` }}
            aria-pressed={who === "you" ? undefined : chosen}
            onClick={() => act({ type: "face", who: chosen ? "you" : who })}
          >
            <span className="th-hidden">
              {who === "you"
                ? "You, the owner"
                : `${alias(t, who)}, in the house${toffee ? ", read-only" : ""}. See the chat through these eyes`}
            </span>
            <svg viewBox="-55 -62 110 130" aria-hidden="true">
              <g className="th-pops">
                <g
                  key={`${t.laughs} ${who === "you" ? t.nod.n : ""}`}
                  className={
                    who === "you" && t.nod.n > 0 && !t.merry
                      ? t.nod.yes
                        ? "th-nods"
                        : "th-shakes"
                      : t.merry
                        ? "th-laughs"
                        : undefined
                  }
                >
                  <Bust who={who}>
                    <g transform={who === "kevin" ? "rotate(-9)" : undefined}>
                      <Head
                        who={who}
                        mood={moodOf(t, who)}
                        look={awkward(t) && who !== "kevin" ? aside : ahead}
                        toffee={toffee}
                        outfit={outfit(t)}
                      />
                    </g>
                  </Bust>
                </g>
                <Hands who={who} />
              </g>
            </svg>
          </button>
        );
      })}
      <svg viewBox={houseView} aria-hidden="true">
        <HouseFront lights={t.kept} />
      </svg>
      <svg viewBox="0 0 120 60" className="th-hatch" aria-hidden="true">
        <Hatch rolled={!t.hangs} />
      </svg>
      {house && speaker >= 0 && (
        <p
          key={`${house.who} ${house.text}`}
          className="th-bubble th-bubble-house"
          data-side={speaker > 2 ? "right" : "left"}
          style={vars({ "--x": `${seats[speaker]![1]}%` })}
        >
          <span className="th-hidden">{names[house.who]}: </span>
          {house.text}
        </p>
      )}
    </div>
  );
}

/** What the owner can do about the person who waits, or the one you chose. */
function Sill({ t, act }: { t: Tree; act: (deed: Deed) => void }) {
  const asks = waiting(t)[0];
  const chosen = t.eyes === "you" ? null : (t.eyes as Visitor);
  if (asks)
    return (
      <div className="th-sill" data-on>
        <p>
          <b>{alias(t, asks)}</b> wants to join
        </p>
        <button type="button" onClick={() => act({ type: "nod", yes: true })}>
          Nod
        </button>
        <button type="button" onClick={() => act({ type: "nod", yes: false })}>
          Shake your head
        </button>
      </div>
    );
  if (chosen)
    return (
      <div className="th-sill" data-on>
        <p>
          <b>{alias(t, chosen)}</b>{" "}
          {t.people[chosen].role === "readonly" ? "read-only" : "member"}
        </p>
        <button type="button" onClick={() => act({ type: "out", who: chosen })}>
          Open the hatch
        </button>
      </div>
    );
  return (
    <div className="th-sill">
      <p>Press a face to see the chat through those eyes.</p>
    </div>
  );
}

function Ladder({ t, act }: { t: Tree; act: (deed: Deed) => void }) {
  const waits = waiting(t);
  return (
    <div className="th-climb">
      <svg className="th-branches" viewBox={houseView} aria-hidden="true">
        <Branches />
      </svg>
      <svg
        className="th-trunk"
        viewBox="0 0 400 600"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <Trunk />
      </svg>
      <button
        type="button"
        className="th-carving"
        onClick={() => act({ type: "carving" })}
      >
        <span className="th-hidden">Something is carved in the bark: </span>
        Kevin
        <br />
        age 10
      </button>
      <i className="th-beam" />
      <div className="th-ladder" data-hangs={t.hangs || undefined}>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M27 0H30L7 100H1ZM73 0H70L93 100H99Z" fill="#c9a878" />
        </svg>
        {rungs.map((field, i) => (
          <svg
            key={field}
            viewBox="0 0 200 60"
            className="th-rung"
            aria-hidden="true"
            style={vars({ "--i": i })}
          >
            <Rung
              field={field}
              rules={t.rules}
              left={t.left}
              daysLeft={t.daysLeft}
            />
          </svg>
        ))}
      </div>
      {waits.map((who, i) => (
        <div
          key={who}
          className="th-hang"
          aria-hidden="true"
          style={vars({ "--n": (Math.floor(i / 2) + 1) * (i % 2 ? 1 : -1) })}
        >
          <svg viewBox={viewOf(who)} data-who={who}>
            <g className="th-dangles">
              <Person who={who} pose="fall" outfit={outfit(t)} look={upwards} />
            </g>
          </svg>
        </div>
      ))}
      {t.lost > 0 && (
        <svg
          key={t.lost}
          className="th-moustache"
          viewBox="-22 0 44 24"
          aria-hidden="true"
        >
          <path
            d="M0 8C-5 3-15 4-19 9c-3 4-8 4-11 1 1 9 12 13 20 10 5-2 8-5 10-8 2 3 5 6 10 8 8 3 19-1 20-10-3 3-8 3-11-1C15 4 5 3 0 8Z"
            fill="#2a1d20"
          />
        </svg>
      )}
    </div>
  );
}

function Tags({ t, act }: { t: Tree; act: (deed: Deed) => void }) {
  const live = t.hangs && t.left !== 0;
  return (
    <>
      <ul className="th-tags" aria-label="The ladder’s rules">
        {rungs.map((field) => {
          const { label } = fields[field];
          const value = (fields[field].value as (v: unknown) => string)(
            t.rules[field],
          );
          const now =
            live && field === "ttlDays" && t.daysLeft !== t.rules.ttlDays
              ? `, ${t.daysLeft} left`
              : live && field === "maxUses" && t.left !== t.rules.maxUses
                ? `, ${t.left} left`
                : "";
          return (
            <li key={field}>
              <button
                type="button"
                onClick={() => act({ type: "turn", field })}
              >
                <svg viewBox="0 0 200 60" aria-hidden="true">
                  <Rung field={field} rules={t.rules} />
                </svg>
                <span>
                  {label} <b>{value + now}</b>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="th-owl">
        <button type="button" onClick={() => act({ type: "owl" })}>
          <span className="th-hidden">Ask the owl</span>
          <svg viewBox="-48 -92 96 98" aria-hidden="true">
            <Owl busy={t.owl !== null} />
          </svg>
        </button>
        <p data-says={t.owl !== null || undefined}>
          {t.owl ?? "The owl checks every ladder."}
          {t.owl === badLink && <span className="th-hidden"> (400)</span>}
        </p>
      </div>
      <div className="th-deeds">
        <button
          type="button"
          className="th-drop"
          data-loose={(!live && t.todo.length === 0) || undefined}
          onClick={() => act({ type: "ladder" })}
        >
          {live ? "Pull it up" : "Drop the ladder"}
        </button>
        <button type="button" onClick={() => act({ type: "day" })}>
          Sleep a night
        </button>
      </div>
    </>
  );
}

const poses = {
  ground: "stand",
  foot: "stand",
  up: "climb",
  waits: "stand",
  in: "stand",
  falls: "fall",
} as const;

function Visitor({
  t,
  who,
  still,
  act,
}: {
  t: Tree;
  who: Visitor;
  still: boolean;
  act: (deed: Deed) => void;
}) {
  const { at, tries } = t.people[who];
  const figure = useTravel(at, still);
  const gone = at === "in" || at === "waits";
  const account = who === "mo" || who === "bea";
  const right = who === "pim" || who === "kevin";
  return (
    <li className="th-visitor" data-who={who} data-at={at}>
      <button
        type="button"
        aria-label={`${alias(t, who)}, ${account ? "has an account" : "no account"}. ${
          at === "in" ? "Is in" : at === "waits" ? "Is waiting" : "Send up"
        }`}
        onClick={() => act({ type: "send", who })}
      >
        <span className="th-place" aria-hidden="true">
          {who === "kevin" && (
            <svg viewBox="-90 -44 180 60" className="th-pile">
              <LeafPile />
            </svg>
          )}
          {!gone && (
            <div ref={figure} className="th-figure">
              <svg viewBox={viewOf(who)} key={who === "kevin" ? outfit(t) : 0}>
                <g
                  className={
                    at === "up"
                      ? "th-climbs"
                      : at === "foot"
                        ? "th-walks"
                        : "th-lands"
                  }
                >
                  <Person
                    who={who}
                    pose={poses[at]}
                    outfit={outfit(t)}
                    mood={
                      at === "falls"
                        ? "wide"
                        : who !== "kevin" && t.ground?.who === who
                          ? "cross"
                          : "fine"
                    }
                    look={
                      who === "kevin" && tries === 0
                        ? innocent
                        : right
                          ? upLeft
                          : upRight
                    }
                  />
                </g>
              </svg>
            </div>
          )}
        </span>
        <span className="th-name" aria-hidden="true">
          <b>{alias(t, who)}</b>
          <small>
            {at === "in"
              ? "is up there"
              : at === "waits"
                ? "is waiting"
                : account
                  ? "has an account"
                  : "no account"}
          </small>
        </span>
      </button>
      {t.ground?.who === who && at === "ground" && (
        <p key={t.ground.text} className="th-bubble">
          {t.ground.text}
        </p>
      )}
    </li>
  );
}

/** The chat, threaded on the string of a tin-can telephone. */
function Talk({ t, act }: { t: Tree; act: (deed: Deed) => void }) {
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [t.log, t.eyes]);
  const { eyes } = t;
  return (
    <section className="th-talk" aria-label="The chat">
      <h2>
        {eyes === "you"
          ? "What is said up there"
          : `What ${names[eyes]} can see`}
      </h2>
      <ol ref={list} tabIndex={0} aria-label="Notes, oldest first">
        {t.log.map((note) => {
          const seen = canRead(t, eyes, note);
          return (
            <li key={note.id} data-hidden={!seen || undefined}>
              {seen ? (
                <>
                  <b>{names[note.from]}</b>
                  {note.re && <small> to {names[note.re]}</small>}
                  <span>{note.text}</span>
                </>
              ) : (
                <span>Sent before {names[eyes]} joined</span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="th-can">
        <svg viewBox="0 0 90 96" aria-hidden="true">
          <path d="M8 14H82V84C82 98 8 98 8 84Z" fill="#8c9dab" />
          <ellipse cx="45" cy="14" rx="37" ry="11" fill="#c8d2d8" />
          <path
            d="M8 34C20 42 70 42 82 34V70C70 80 20 80 8 70Z"
            fill="#c4523f"
          />
          <path
            d="M26 58q19 8 38 0"
            fill="none"
            stroke="#f4ead2"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path d="M45 0V14" stroke="#f4ead2" strokeWidth="3" />
        </svg>
        <button type="button" onClick={() => act({ type: "joke" })}>
          Tell a joke
        </button>
        <button type="button" onClick={() => act({ type: "hide" })}>
          {t.biscuits ? "Move the biscuits" : "Hide new biscuits"}
        </button>
      </div>
    </section>
  );
}

export default function Page() {
  const stage = useRef<HTMLElement>(null);
  const [paused, setPaused] = useState(false);
  const calm = useStill(stage);
  const still = calm || paused;
  const [t, act, again] = useTree(still);
  return (
    <div className="th" data-still={still || undefined}>
      <section ref={stage} className="th-stage" aria-labelledby="th-title">
        <svg
          className="th-sky"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
        >
          <Sky />
        </svg>
        <i key={t.day} className="th-moon" data-new={t.day > 1 || undefined} />
        <svg className="th-canopy" viewBox="0 0 1440 700" aria-hidden="true">
          <Canopy />
        </svg>
        <div className="th-head">
          <div className="th-sign">
            <h1 id="th-title">
              <span>No</span> <span>grown-ups</span>
            </h1>
            {t.kept && <p className="th-except">except Kevin</p>}
          </div>
          <p className="th-intro">
            The rope ladder is an invitation link. You make its rules. The one
            with the crown is you.
          </p>
        </div>
        <svg
          className="th-grass"
          viewBox="0 0 1440 300"
          preserveAspectRatio="xMidYMin slice"
          aria-hidden="true"
        >
          <Grass />
        </svg>
        <House t={t} act={act} />
        <Sill t={t} act={act} />
        <Ladder t={t} act={act} />
        <Tags t={t} act={act} />
        <ul className="th-ground" aria-label="Down on the grass">
          {visitors.map((who) => (
            <Visitor key={who} t={t} who={who} still={still} act={act} />
          ))}
        </ul>
        <div className="th-bar">
          <p role="status">{t.caption}</p>
        </div>
        <Talk t={t} act={act} />
        <p className="th-small">
          <button type="button" onClick={() => setPaused(!paused)}>
            {paused ? "Carry on" : "Hold still"}
          </button>
          <button type="button" onClick={again}>
            Start over
          </button>
          <span>It’s a toy. Nobody is really invited.</span>
        </p>
      </section>
      <After rules={t.rules} up={inside(t).length} />
      <Prompt idea={idea} title="Now build your own tree house" />
    </div>
  );
}
