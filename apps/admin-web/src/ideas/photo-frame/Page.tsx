import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Prompt, useAwake, useReducedMotion } from "../kit";
import idea from "./idea";
import { AfterToy } from "./after";
import {
  centred,
  clampCrop,
  hit,
  inFocus,
  LENS,
  order,
  place,
  SCENE,
  type Crop,
  type Thing,
} from "./map";
import { topics } from "./replies";
import {
  Answer,
  Envelope,
  Grandma,
  Hoover,
  OnLens,
  Picture,
  Wallpaper,
} from "./room";
import { Campsite } from "./scene";
import {
  busy,
  LIMIT_DAYS,
  names,
  pace,
  people,
  play,
  settle,
  start,
  type Action,
  type Parcel,
  type Toy,
} from "./state";
import "./photo-frame.css";

type Send = (action: Action) => void;

const firstCrop: Crop = { x: 40, y: 292, w: 320 };

/** Flies `el` from the middle of one thing to the middle of another. */
function fly(el: HTMLElement | null, from: Element | null, to: Element | null) {
  if (!el?.animate || !from || !to) return;
  const home = el.offsetParent!.getBoundingClientRect();
  const at = (target: Element) => {
    const r = target.getBoundingClientRect();
    return [r.x + r.width / 2 - home.x - 32, r.y + r.height / 2 - home.y - 22];
  };
  const [ax, ay] = at(from) as [number, number];
  const [bx, by] = at(to) as [number, number];
  const via = Math.min(ay, by) - 50;
  el.animate(
    [
      { opacity: 1, transform: `translate(${ax}px, ${ay}px) scale(0.5)` },
      {
        opacity: 1,
        transform: `translate(${(ax + bx) / 2}px, ${(via + (ay + by) / 2) / 2}px) rotate(8deg)`,
        offset: 0.5,
      },
      { opacity: 1, transform: `translate(${bx}px, ${by}px) scale(0.7)` },
    ],
    { duration: 620, easing: "cubic-bezier(0.4, 0, 0.3, 1)" },
  );
}

/** The holiday: a live scene, and a camera you can point at it. */
function Camera({
  toy,
  send,
  still,
}: {
  toy: Toy;
  send: Send;
  still: boolean;
}) {
  const { look } = toy;
  const box = useRef<HTMLDivElement>(null);
  const finder = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLSpanElement>(null);
  // The crop lives in a ref: dragging moves one element and renders nothing.
  const crop = useRef(firstCrop);
  const [lens, setLens] = useState(firstCrop.w);
  const [focus, setFocus] = useState(() => inFocus(firstCrop, look));
  const [touched, setTouched] = useState(false);

  const aim = useCallback(
    (next: Crop) => {
      crop.current = clampCrop(next);
      const el = finder.current;
      if (box.current && el) {
        const scale = box.current.clientWidth / SCENE.w;
        const px = (n: number) => `${Math.round(n * scale)}px`;
        el.style.width = px(crop.current.w);
        el.style.height = px(crop.current.w * 0.75);
        el.style.transform = `translate(${px(crop.current.x)}, ${px(crop.current.y)})`;
      }
      setFocus(inFocus(crop.current, look));
    },
    [look],
  );
  useLayoutEffect(() => {
    aim(crop.current);
    if (!box.current || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => aim(crop.current));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [aim]);

  const drag = useRef<{
    x: number;
    y: number;
    from: Crop;
    moved: boolean;
  } | null>(null);
  const point = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const scale = r.width / SCENE.w;
    return { x: (e.clientX - r.x) / scale, y: (e.clientY - r.y) / scale };
  };

  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    drag.current = { ...point(e), from: crop.current, moved: false };
    // Only the viewfinder is dragged; a finger elsewhere may scroll the page.
    if (finder.current!.contains(e.target as Node) || e.pointerType === "mouse")
      box.current!.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    const at = point(e);
    const d = drag.current;
    if (!d) {
      if (e.pointerType === "mouse")
        box.current!.dataset.over = hit(at.x, at.y, look) ? "thing" : "";
      return;
    }
    const dx = at.x - d.x;
    const dy = at.y - d.y;
    const slack = e.pointerType === "mouse" ? 6 : 16;
    if (!d.moved && Math.hypot(dx, dy) < slack) return;
    const { from } = d;
    const inside =
      d.x > from.x &&
      d.x < from.x + from.w &&
      d.y > from.y &&
      d.y < from.y + from.w * 0.75;
    if (!inside && e.pointerType !== "mouse") return;
    if (!d.moved) {
      d.moved = true;
      setTouched(true);
      // Grabbed from outside: the viewfinder comes to the pointer first.
      if (!inside)
        d.from = { ...from, x: d.x - from.w / 2, y: d.y - from.w * 0.375 };
    }
    aim({ ...d.from, x: d.from.x + dx, y: d.from.y + dy });
  }
  function up(e: PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved || e.type === "pointercancel") return;
    const at = point(e);
    if (Math.hypot(at.x - d.x, at.y - d.y) > 16) return;
    const thing = hit(at.x, at.y, look);
    if (thing) poke(thing);
    else aim(centred([at.x, at.y, 0, 0], crop.current.w));
    setTouched(true);
  }
  function poke(thing: Thing) {
    const found = place(thing, look).box;
    if (found) {
      const { x, y, w } = crop.current;
      const [bx, by, bw, bh] = found;
      // Already nicely in the picture? Then don't move the camera.
      const framed =
        bx >= x && by >= y && bx + bw <= x + w && by + bh <= y + w * 0.75;
      if (!framed) aim(centred(found, w));
    }
    setTouched(true);
    send({ type: "poke", thing, now: still });
  }
  function keys(e: KeyboardEvent) {
    const by = e.shiftKey ? 60 : 20;
    const step = {
      ArrowLeft: [-by, 0],
      ArrowRight: [by, 0],
      ArrowUp: [0, -by],
      ArrowDown: [0, by],
    }[e.key];
    if (!step) return;
    e.preventDefault();
    const { x, y, w } = crop.current;
    aim({ w, x: x + step[0]!, y: y + step[1]! });
    setTouched(true);
  }
  function zoom(w: number) {
    const { x, y, w: before } = crop.current;
    // Around the middle of the picture.
    aim({ w, x: x + (before - w) / 2, y: y + ((before - w) * 0.75) / 2 });
    setLens(w);
  }
  function shoot() {
    setTouched(true);
    send({ type: "shoot", crop: crop.current, now: still });
    if (!still)
      flash.current?.animate?.([{ opacity: 0.85 }, { opacity: 0 }], 260);
  }

  return (
    <div className="pf-out">
      <div className="pf-view">
        <div
          ref={box}
          className="pf-box"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={keys}
        >
          <Campsite look={look} pokes={toy.pokes} />
          <div
            role="group"
            aria-label="The campsite. Press something to point the camera at it and poke it. Arrow keys move the camera."
          >
            {order.map((thing) => {
              const { box: b, name } = place(thing, look);
              return (
                b && (
                  <button
                    key={thing}
                    type="button"
                    className="pf-spot"
                    data-spot={thing}
                    style={{
                      left: `${b[0] / 11}%`,
                      top: `${b[1] / 10}%`,
                      width: `${b[2] / 11}%`,
                      height: `${b[3] / 10}%`,
                    }}
                    // Pointers are handled above, where the smallest thing wins.
                    onClick={(e) => e.detail === 0 && poke(thing)}
                  >
                    <span className="sr-only">{name}</span>
                  </button>
                )
              );
            })}
          </div>
          <div
            ref={finder}
            className="pf-finder"
            data-hint={!touched || undefined}
            data-send-from=""
          >
            <OnLens thumb={lens >= LENS.thumb} goose={look.goose === 3} />
            <span ref={flash} className="pf-flash" />
            {toy.pressed && <Answer key={toy.pressed.n} k={toy.pressed.key} />}
          </div>
        </div>
        <div className="pf-camera">
          <p className="pf-focus">
            <span>In the picture: </span>
            {focus}
          </p>
          <label className="pf-zoom">
            <span>Closer</span>
            <input
              type="range"
              aria-label="Lens, from close to wide"
              min={LENS.min}
              max={LENS.max}
              step={10}
              value={lens}
              onChange={(e) => zoom(Number(e.target.value))}
            />
            <span>Wider</span>
          </label>
          <button type="button" className="pf-shutter" onClick={shoot}>
            <i aria-hidden="true" />
            Send this
          </button>
        </div>
      </div>
    </div>
  );
}

/** One sealed file at the hub, and who still has to collect it. */
function Ticket({ parcel }: { parcel: Parcel }) {
  const { mb, waiting, days, stage } = parcel;
  return (
    <li className="pf-ticket" data-stage={stage}>
      <div className="pf-ticket-in">
        <div className="pf-ticket-paper">
          <p>
            <strong>{mb} MB</strong> <span>sealed</span>
          </p>
          <ul>
            {people.map((who) => {
              const has = !waiting.includes(who);
              return (
                <li key={who} data-has={has || undefined}>
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <rect x="1.5" y="1.5" width="13" height="13" rx="2" />
                    {has && <path d="M4 8l3 3l5 -6" />}
                  </svg>
                  <span>{names[who].replace("The frame", "Frame")}</span>
                  <span className="sr-only">
                    {has ? " has it" : " has not collected it"}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="pf-ticket-days">{LIMIT_DAYS - days} days left</p>
        </div>
      </div>
      <svg
        viewBox="0 0 160 34"
        preserveAspectRatio="none"
        className="pf-burn"
        aria-hidden="true"
      >
        <path
          fill="#b8452a"
          d="M0 34L6 14L18 24L30 4L44 22L58 8L72 24L86 2L100 22L114 10L128 24L142 6L152 22L160 12V34Z"
        />
        <path
          fill="#f0c26a"
          d="M0 34L10 24L24 30L34 16L48 30L62 20L74 30L88 14L102 30L116 20L130 30L144 18L160 28V34Z"
        />
      </svg>
    </li>
  );
}

function Hub({ toy, send, still }: { toy: Toy; send: Send; still: boolean }) {
  const parcels = toy.parcels.filter((p) => p.stage !== "flying");
  const { benOn } = toy.look;
  return (
    <div className="pf-hub">
      <h2>The hub</h2>
      <div className="pf-hooks">
        <span className="pf-pegs" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
        {parcels.length === 0 && (
          <p className="pf-empty">No files. That’s how it likes it.</p>
        )}
        <ol aria-label="Files waiting at the hub">
          {parcels.map((p) => (
            <Ticket key={p.photo.id} parcel={p} />
          ))}
        </ol>
      </div>
      <button
        type="button"
        className="pf-ben"
        onClick={() => send({ type: "ben", now: still })}
      >
        <svg
          viewBox="0 0 40 60"
          aria-hidden="true"
          data-on={benOn || undefined}
        >
          <rect x="4" y="2" width="32" height="56" rx="7" />
          <path
            d={
              benOn
                ? "M12 26v4M28 26v4M13 38q7 6 14 0"
                : "M10 29q3 3 6 0M24 29q3 3 6 0M16 40h8"
            }
          />
        </svg>
        <span>
          <i>{benOn ? "Switch off" : "Switch on"} </i>Ben’s phone
        </span>
      </button>
    </div>
  );
}

function Wall({ toy, send, still }: { toy: Toy; send: Send; still: boolean }) {
  const shown = toy.saved.find((p) => p.id === toy.showing);
  const { gone, frameOn, crooked, noticed } = toy;
  // The small copies may come a moment later than the picture in the frame.
  const saved = useDeferredValue(toy.saved);
  return (
    <div className="pf-wall">
      <p className="pf-caption" role="status">
        {toy.caption}
        {toy.spoke && !gone && (
          <span className="sr-only"> Grandma says: {toy.says}</span>
        )}
      </p>

      <button
        type="button"
        className="pf-frame"
        data-crooked={crooked || undefined}
        data-off={!frameOn || undefined}
        onClick={() => send({ type: "nudge", now: still })}
      >
        <span className="pf-wood">
          <span className="pf-glass">
            {frameOn && shown && (
              <span key={shown.id} className="pf-arrive">
                <Picture photo={shown} />
              </span>
            )}
          </span>
        </span>
        <span className="pf-dangle" aria-hidden="true" />
        <span className="sr-only">
          {crooked ? "Straighten the frame" : "Tip the frame"}
          {!frameOn && ". It is unplugged"}
        </span>
      </button>

      <div className="pf-chair">
        <Grandma
          mood={toy.mood}
          pressed={toy.pressed}
          weeks={(toy.day - 1) / 7}
          gone={gone}
          dark={!frameOn}
        />
      </div>
      <p className="pf-says" data-note={gone || undefined}>
        <span key={gone ? "note" : toy.says}>
          {gone ? "Gone to the lake. The frame is on, keep sending." : toy.says}
        </span>
      </p>

      <div className="pf-saved">
        <h2 id="pf-saved">Saved on the frame</h2>
        <ul aria-labelledby="pf-saved">
          {saved.map((photo) => (
            <li key={photo.id}>
              <button
                type="button"
                aria-current={photo.id === toy.showing || undefined}
                onClick={() => send({ type: "show", id: photo.id, now: still })}
              >
                <Picture photo={photo} />
                <span className="sr-only">
                  Show again: {inFocus(photo.crop, photo.look)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="pf-ask">
        <h2>{gone ? "Never mind" : "Ask them about"}</h2>
        <ul>
          {noticed.map((t) => (
            <li key={t}>{topics[t]}</li>
          ))}
          {noticed.length === 0 && <li>nothing yet</li>}
        </ul>
      </div>

      <div className="pf-things">
        <button
          type="button"
          className="pf-thing"
          onClick={() => send({ type: "week", now: still })}
        >
          <span className="pf-calendar">
            <span>Day</span>
            <b key={toy.day}>{toy.day}</b>
          </span>
          <span className="pf-pill">Tear off a week</span>
        </button>
        <button
          type="button"
          className="pf-thing"
          onClick={() => send({ type: "hoover", now: still })}
        >
          <Hoover on={!frameOn} />
          <span className="pf-pill">
            {frameOn ? "Plug in the hoover" : "Plug in the frame"}
          </span>
        </button>
      </div>
    </div>
  );
}

export default function Page() {
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const still = reduced || paused;
  const [toy, send] = useReducer(play, start, (first) =>
    reduced ? settle(first) : first,
  );
  const root = useRef<HTMLElement>(null);
  const awake = useAwake(root);
  const incoming = useRef<HTMLSpanElement>(null);
  const outgoing = useRef<HTMLSpanElement>(null);

  // One timer for the whole page; it sleeps when there is nothing to do.
  const running = awake && !still && busy(toy);
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => send({ type: "step" }), pace(toy));
    return () => clearTimeout(timer);
  }, [running, toy]);

  const flying = toy.parcels.find((p) => p.stage === "flying")?.photo.id;
  const moving = awake && !still;
  useEffect(() => {
    if (!flying || !moving) return;
    const at = (s: string) => root.current!.querySelector(s);
    fly(incoming.current, at(".pf-finder"), at(".pf-hooks"));
  }, [flying, moving]);
  const { n, to } = toy.delivery;
  const flown = useRef(0);
  useEffect(() => {
    // Pausing and carrying on must not send the last one again.
    if (n === flown.current) return;
    flown.current = n;
    if (n === 0 || still) return;
    const at = (s: string) => root.current!.querySelector(s);
    const door = {
      frame: ".pf-wood",
      jo: "[data-spot=tent]",
      ben: "[data-spot=ben]",
    };
    fly(outgoing.current, at(".pf-hooks"), at(door[to]));
  }, [n, to, still]);

  return (
    <div className="pf">
      <section
        ref={root}
        className="pf-toy"
        aria-labelledby="pf-title"
        data-still={still || !awake || undefined}
      >
        <Wallpaper />
        <h1 id="pf-title">Grandma’s wall</h1>
        <Camera toy={toy} send={send} still={still} />
        <Hub toy={toy} send={send} still={still} />
        <Wall toy={toy} send={send} still={still} />
        <div className="pf-tools">
          <button type="button" onClick={() => send({ type: "reset" })}>
            Start again
          </button>
          {!reduced && (
            <button type="button" onClick={() => setPaused(!paused)}>
              {paused ? "Carry on" : "Pause"}
            </button>
          )}
          <span>It’s a toy. Nothing is really sent.</span>
        </div>
        <span ref={incoming} className="pf-envelope">
          <Envelope />
        </span>
        <span ref={outgoing} className="pf-envelope">
          <Envelope />
        </span>
      </section>
      <AfterToy />
      <Prompt idea={idea} title="Hang one on a wall you know" />
    </div>
  );
}
