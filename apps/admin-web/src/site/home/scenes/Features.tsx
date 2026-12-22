import {
  useEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { prefersReducedMotion, Scene } from "../Scene";
import { Bell, Cat, PhoneFace, Plant, Toaster } from "./features-cast";
import {
  canSend,
  names,
  pace,
  play,
  start,
  type Deed,
  type Thing,
  type Toy,
} from "./features-state";
import "./Features.css";

/** True while the toy is on screen, not covered, and in a visible tab. */
function useOnScreen() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    let near = false;
    let covered = false;
    const update = () =>
      setSeen(near && !covered && document.visibilityState === "visible");
    const io = new IntersectionObserver(
      (entries) => {
        near = entries.at(-1)?.isIntersecting ?? false;
        update();
      },
      { rootMargin: "-15% 0px" },
    );
    io.observe(el);
    // The next scene slides over this one, which observers don't notice.
    const next = el.closest(".slot")?.nextElementSibling;
    const cover = new IntersectionObserver(
      (entries) => {
        covered = entries.at(-1)?.isIntersecting ?? false;
        update();
      },
      { rootMargin: "0px 0px -65% 0px" },
    );
    if (next) cover.observe(next);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      cover.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return [ref, seen] as const;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query?.matches ?? false);
    query?.addEventListener?.("change", update);
    return () => query?.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

const at = (i: number) => ({ "--i": i }) as CSSProperties;

/** The channel: a shelf with room for five, and the cat that keeps it so. */
function Shelf({ toy }: { toy: Toy }) {
  const read = toy.shelf.filter((m) => m.id <= toy.cursor).length;
  return (
    <div className="features-shelf" data-rush={toy.rings > 0 || undefined}>
      <Cat n={toy.fallen.at(-1)?.id ?? 0} />
      <ol
        className="features-cards"
        aria-label="Messages still in the channel, oldest first"
      >
        {toy.fallen.map((m) => (
          <li
            key={m.id}
            aria-hidden="true"
            data-from={m.from}
            className="features-card features-card-fallen"
            style={at(0)}
          >
            <div>
              <small>{names[m.from]}</small> {m.text}
            </div>
          </li>
        ))}
        {toy.shelf.map((m, i) => (
          <li
            key={m.id}
            data-from={m.from}
            className="features-card"
            style={at(i)}
          >
            <div>
              <small>{names[m.from]}</small> {m.text}
            </div>
          </li>
        ))}
      </ol>
      <div className="features-plank">
        <p>
          One channel. <span>Keeps the newest five.</span>
        </p>
        <div className="features-marks" aria-hidden="true">
          <span className="features-mark" style={at(read)}>
            <span>
              <i>phone</i>read to here
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

/** One thing on the floor, its cord, and what you can do to it. */
function Resident({
  who,
  toy,
  pulse,
  verb,
  onPlug,
  onVerb,
  children,
}: {
  who: Thing;
  toy: Toy;
  /** Changes with every message that goes through the cord. */
  pulse: number;
  verb: string;
  onPlug: () => void;
  onVerb: () => void;
  children: ReactNode;
}) {
  const plugged = toy.plugged[who];
  const through = who === "phone" ? plugged : canSend(toy, who);
  const says =
    toy.says[who] ??
    (who === "phone" && toy.away ? "It’s dark in here." : undefined);
  return (
    <li className="features-thing" data-who={who}>
      <h3 className="sr-only">{names[who]}</h3>
      <button
        type="button"
        className="features-plug"
        data-out={!plugged || undefined}
        data-loose={(who === "plant" && !toy.touched) || undefined}
        onClick={onPlug}
      >
        <span className="features-turn" aria-hidden="true">
          <span className="features-socket" />
          <svg
            viewBox="0 0 48 320"
            preserveAspectRatio="xMidYMin slice"
            className="features-cord"
          >
            <path d="M24 50V320" stroke="#2a1318" strokeWidth="6" />
            <path
              d="M16 4V24M32 4V24"
              stroke="#8d6f5f"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              fill="#2a1318"
              d="M6 18H42V34A16 16 0 0 1 30 49V60H18V49A16 16 0 0 1 6 34Z"
            />
          </svg>
          <span
            key={pulse}
            className={`features-pulse features-pulse-${who === "phone" ? "down" : through ? "up" : "stop"}`}
          />
        </span>
        <span className="features-pill">
          {plugged ? "Unplug" : "Plug in"}
          <span className="sr-only"> {names[who]}</span>
        </span>
      </button>
      <div className="features-figure" aria-hidden="true">
        {children}
      </div>
      <p className="features-says">
        {says ? (
          <span key={says} className="features-bubble">
            {says}
          </span>
        ) : (
          <span className="features-name" aria-hidden="true">
            {names[who]}
          </span>
        )}
      </p>
      <button
        type="button"
        className="features-pill features-verb"
        onClick={onVerb}
      >
        {verb}
      </button>
    </li>
  );
}

function PhoneBody({ toy }: { toy: Toy }) {
  return (
    <div className="features-dresser">
      <div className="features-phone" data-away={toy.away || undefined}>
        <PhoneFace
          face={toy.away ? "asleep" : toy.plugged.phone ? "fine" : "miffed"}
        />
        {toy.history.slice(-2).map((m) => (
          <span key={m.id} data-from={m.from}>
            {m.text}
          </span>
        ))}
      </div>
      <div className="features-drawer" />
    </div>
  );
}

function Playground() {
  const [toy, dispatch] = useReducer(play, start);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  const [ref, seen] = useOnScreen();
  const still = paused || reduced;
  const running = seen && !still;

  // One timer. Every change of state, by you or by itself, sets it again.
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => dispatch({ type: "step" }), pace(toy));
    return () => clearTimeout(timer);
  }, [running, toy]);

  const act = (type: Deed) => () => dispatch({ type, now: still });
  const face = (who: "bell" | "plant" | "toast") =>
    canSend(toy, who) ? "fine" : "miffed";

  return (
    <div ref={ref} className="features-toy" data-still={still || undefined}>
      <div className="features-top">
        <h2 id="features-title" className="title">
          Go on, pull the plug
        </h2>
        <div className="features-side">
          <p className="features-caption" role="status">
            {toy.caption}
          </p>
          <div className="features-tools">
            <button
              type="button"
              className="features-tool"
              onClick={() => dispatch({ type: "reset" })}
            >
              Put it all back
            </button>
            {!reduced && (
              <button
                type="button"
                className="features-tool"
                onClick={() => setPaused(!paused)}
              >
                {paused ? "Carry on" : "Pause"}
              </button>
            )}
            <span>It’s a toy. Nothing here is really sent.</span>
          </div>
        </div>
      </div>
      <div className="features-room">
        <Shelf toy={toy} />
        <ul className="features-things">
          <Resident
            who="bell"
            toy={toy}
            pulse={toy.tries.bell}
            verb="Ring it 9 times"
            onPlug={act("plug-bell")}
            onVerb={act("ring")}
          >
            <Bell face={face("bell")} n={toy.tries.bell} />
          </Resident>
          <Resident
            who="plant"
            toy={toy}
            pulse={toy.tries.plant}
            verb="Water it"
            onPlug={act("plug-plant")}
            onVerb={act("water")}
          >
            <Plant face={face("plant")} n={toy.tries.plant} />
          </Resident>
          <Resident
            who="toast"
            toy={toy}
            pulse={toy.tries.toast}
            verb={toy.fired ? "Hire it back" : "Fire it"}
            onPlug={act("plug-toast")}
            onVerb={act("fire")}
          >
            <Toaster
              face={toy.fired ? "asleep" : face("toast")}
              n={toy.tries.toast}
            />
          </Resident>
          <Resident
            who="phone"
            toy={toy}
            pulse={toy.cursor}
            verb={toy.away ? "Take it out" : "Put it in the drawer"}
            onPlug={act("plug-phone")}
            onVerb={act("drawer")}
          >
            <PhoneBody toy={toy} />
          </Resident>
        </ul>
      </div>
    </div>
  );
}

/**
 * A toy with the hub's real manners: a shelf is the channel, a plug is access
 * to it, and a cat does the retention.
 */
export function FeaturesScene() {
  return (
    <Scene
      id="features"
      theme="mist"
      labelledBy="features-title"
      className="features-scene"
    >
      <Playground />
      <div className="features-after">
        <h3 className="title">The real one has no cat</h3>
        <div>
          <p className="lead">
            Everything else is how Linkwell behaves. A channel keeps its newest
            30 messages, or up to 1,000 if you say so, and deletes the oldest by
            itself. Want to keep something for good? Save it on your side.
          </p>
          <a className="btn" href="/docs/guide">
            Plug in something real
          </a>
        </div>
      </div>
    </Scene>
  );
}
