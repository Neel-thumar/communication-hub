import { useRef, type CSSProperties, type PointerEvent } from "react";
import {
  dusk,
  FoxHen,
  FoxSide,
  Front,
  Side,
  stroke,
  type Eyes,
} from "./coop-cast";
import { clock, names } from "./coop-lines";
import { move, u, useLetter, useSun, useWalk } from "./coop-motion";
import {
  door,
  foxPerch,
  onArc,
  onCoop,
  outside,
  perch,
  spot,
  sunAt,
  type Plan,
  type Point,
} from "./coop-plan";
import {
  Bucket,
  CoopBack,
  CoopFront,
  coopView,
  DoorPanel,
  Ground,
  Hills,
  House,
  Hub,
  Pi,
} from "./coop-scene";
import {
  asleep,
  goodNight,
  hens,
  isIn,
  online,
  tonight,
  type Coop,
  type HenId,
  type Light,
} from "./coop-state";

/** A 240 square around somebody's feet, with room for tails and helmets. */
const feetView = "-120 -190 240 240";
const feet = (plan: Plan, size = 1): CSSProperties => ({
  left: u(-120 * plan.scale * size),
  top: u(-190 * plan.scale * size),
  width: u(240 * plan.scale * size),
  height: u(240 * plan.scale * size),
});
const PERCHED = 0.92;

/** Brenda is early on the last evening, and takes the best place. */
function placeOf(c: Coop, who: HenId): Point {
  if (tonight(c).who !== "margaret") return perch[who];
  if (who === "brenda") return perch.margaret;
  return who === "margaret" ? perch.brenda : perch[who];
}

function eyesOf(c: Coop, who: HenId): Eyes {
  const { at, walks } = c.hens[who];
  if (asleep(c, who)) return c.poked === who ? "one" : "shut";
  if (at === "door" && !walks && c.door === "blocked") return "up";
  if (isIn(c, who) && c.fox === "in") return who === "brenda" ? "half" : "wide";
  if (isIn(c, who) && c.light >= 3) return "half";
  return who === "brenda" || (at === "door" && !walks) ? "half" : "open";
}

function Walker({
  c,
  who,
  plan,
  still,
}: {
  c: Coop;
  who: HenId;
  plan: Plan;
  still: boolean;
}) {
  const hen = c.hens[who];
  const [body, facing] = useWalk(who, hen, plan, still);
  const here = spot(plan, who, hen.at);
  const sits =
    !hen.walks && (hen.at === "door" || hen.at === "roof" || hen.at === "pi");
  const eyes = eyesOf(c, who);
  // At rest they look at each other, and at the door.
  const left = who === "margaret" || who === "dot" || who === "brenda";
  return (
    <div
      ref={body}
      className="gh-hen"
      data-out={outside(hen) || undefined}
      data-walks={hen.walks || undefined}
      style={{
        translate: move(here),
        zIndex: sits ? 900 : Math.round(here.y),
      }}
    >
      {!sits && (
        <i
          className="gh-shadow"
          style={{ width: u((who === "dot" ? 46 : 74) * plan.scale) }}
        />
      )}
      <svg
        ref={facing}
        viewBox={feetView}
        style={{
          ...feet(plan),
          scale: !sits && left && hen.at === "yard" ? "-1 1" : "1 1",
        }}
      >
        <g key={c.pokes[who]} className={c.pokes[who] ? "gh-hop" : undefined}>
          {sits ? (
            <g
              className={
                hen.at === "door" && c.lamp ? "gh-lit gh-sits" : "gh-sits"
              }
              data-squashed={
                (hen.at === "door" && c.door === "blocked") || undefined
              }
            >
              <g key={c.throws} className={c.throws ? "gh-neck" : undefined}>
                <Front who={who} eyes={eyes} helmet={c.bonks > 2} />
              </g>
            </g>
          ) : (
            <g className={`gh-idle gh-idle-${who}`}>
              <Side who={who} eyes={eyes} />
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}

function Sun({
  c,
  plan,
  still,
  onLight,
}: {
  c: Coop;
  plan: Plan;
  still: boolean;
  onLight: (to: Light) => void;
}) {
  const { sun, grab, hold, letGo } = useSun(c.light, plan, still);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const start = move(sunAt(plan, 0));

  function drag(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const yard = box.current!.getBoundingClientRect();
    const size = yard.width / plan.w;
    const t = onArc(plan, {
      x: (event.clientX - yard.left) / size,
      y: (event.clientY - yard.top) / size,
    });
    hold(t);
    onLight(Math.round(t * 4) as Light);
  }

  return (
    <div ref={box} className="gh-sky-box">
      <div
        ref={sun}
        className="gh-sun"
        style={{ translate: start }}
        aria-hidden="true"
      >
        <svg viewBox="-500 -500 1000 1000">
          <circle r="470" className="gh-ring-3" />
          <circle r="300" className="gh-ring-2" />
          <circle r="160" className="gh-ring-1" />
          <circle r={plan.sunSize / 2} className="gh-disc" />
        </svg>
      </div>
      <div className="gh-ticks" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => {
          const p = sunAt(plan, i / 4);
          return i === c.light ? null : (
            <i key={i} style={{ translate: move(p) }} />
          );
        })}
      </div>
      <div
        className="gh-hills"
        style={{
          left: u(plan.w / 2 - 1200 * plan.scale),
          top: u(plan.horizon - 160 * plan.scale),
          width: u(2400 * plan.scale),
          height: u(162 * plan.scale),
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 -160 2400 162">
          <Hills />
        </svg>
      </div>
      <div
        ref={grab}
        className="gh-grab"
        style={{ translate: start }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          e.preventDefault();
          input.current?.focus({ preventScroll: true });
        }}
        onPointerMove={drag}
        onLostPointerCapture={letGo}
      >
        <input
          ref={input}
          type="range"
          min={0}
          max={4}
          step={1}
          value={c.light}
          onChange={(e) => onLight(Number(e.target.value) as Light)}
          aria-label="The sun: time of day"
          aria-valuetext={clock[c.light]}
        />
        <span className="gh-grab-ring" />
        {!c.touched && <span className="gh-hint">Pull me down</span>}
      </div>
    </div>
  );
}

const stars = [
  [545, 150],
  [610, 210],
  [700, 90],
  [560, 330],
  [800, 250],
  [905, 130],
  [1010, 260],
  [1330, 210],
  [1390, 380],
  [880, 370],
  [1080, 60],
  [40, 330],
  [250, 400],
  [330, 60],
] as const;

export function Yard({
  c,
  plan,
  still,
  onLight,
  onCorn,
  onWifi,
  onHen,
  onFox,
}: {
  c: Coop;
  plan: Plan;
  still: boolean;
  onLight: (to: Light) => void;
  onCorn: () => void;
  onWifi: () => void;
  onHen: (who: HenId) => void;
  onFox: () => void;
}) {
  const letter = useLetter(c, plan, still);
  const s = plan.scale;
  const at = (p: Point) => ({ left: u(p.x), top: u(p.y) });
  const inCoop: CSSProperties = {
    ...at(onCoop(plan, { x: -120, y: -480 })),
    width: u(660 * s),
    height: u(520 * s),
  };
  const sill = onCoop(plan, door);
  const moon = sunAt(plan, 0);
  const waits = c.notes.some((n) => n.from === "you" && n.state === "hub");
  const lit = c.lamp ? "gh-lit" : undefined;
  const night = c.light >= 3 && goodNight(c) && !c.lamp;
  const foxAt = c.fox === "near" ? plan.fox.near : plan.fox.from;

  /** Where a finger finds her. */
  const touch = (who: HenId): Point => {
    const hen = c.hens[who];
    const low = who === "dot" ? 26 : 44;
    const p = isIn(c, who)
      ? onCoop(plan, placeOf(c, who))
      : spot(plan, who, hen.at);
    return { x: p.x, y: p.y - low * s };
  };

  return (
    <div className="gh-yard" style={{ width: u(plan.w), height: u(plan.h) }}>
      <div className="gh-stars" aria-hidden="true">
        {stars.map(([x, y]) => (
          <i
            key={x}
            style={{
              left: u((x / 1440) * plan.w),
              top: u(y * (s === 1 ? 1 : 0.5)),
            }}
          />
        ))}
      </div>
      <Sun c={c} plan={plan} still={still} onLight={onLight} />

      <div aria-hidden="true">
        <svg
          className="gh-thing"
          style={{
            left: u(plan.house.x - 50 * s),
            top: u(plan.house.y - 80 * s),
            width: u(100 * s),
            height: u(82 * s),
          }}
          viewBox="-50 -80 100 82"
        >
          <House lit={c.light >= 2 && !night} />
        </svg>
        <svg
          className="gh-thing"
          style={{
            ...at({ x: plan.coop.x - 838 * s, y: plan.horizon }),
            width: u(1440 * s),
            height: u(210 * s),
          }}
          viewBox="0 0 1440 210"
        >
          <Ground />
        </svg>
        <i
          className="gh-coop-shadow"
          style={{
            ...at({ x: plan.coop.x + 440 * s, y: plan.coop.y - 30 * s }),
            width: u(150 * s),
            height: u(34 * s),
          }}
        />
        <svg
          className={`gh-thing ${lit ?? ""}`}
          style={inCoop}
          viewBox={coopView}
        >
          <CoopBack lamp={c.lamp} />
        </svg>
        {hens
          .filter((who) => isIn(c, who))
          .map((who) => (
            <div
              key={who}
              className={`gh-perched ${lit ?? ""}`}
              style={at(onCoop(plan, placeOf(c, who)))}
            >
              <svg viewBox={feetView} style={feet(plan, PERCHED)}>
                <g
                  key={`${c.pokes[who]} ${who === "dot" ? c.discos : 0}`}
                  className={
                    c.pokes[who] || (who === "dot" && c.discos)
                      ? "gh-hop"
                      : undefined
                  }
                >
                  <g className="gh-breathes">
                    <Front
                      who={who}
                      eyes={eyesOf(c, who)}
                      look={c.fox === "in" ? [2.4, 1] : [0, 0]}
                    />
                  </g>
                </g>
              </svg>
            </div>
          ))}
        {c.fox === "in" && (
          <div
            className={`gh-perched ${lit ?? ""}`}
            style={at(onCoop(plan, foxPerch))}
          >
            <svg viewBox={feetView} style={feet(plan, PERCHED)}>
              <FoxHen />
            </svg>
          </div>
        )}
        <svg className="gh-thing" style={inCoop} viewBox={coopView}>
          {c.lamp && (
            <path
              className="gh-pool"
              d="M26-54H142L70 60H-150Z"
              fill="#eec274"
            />
          )}
          <CoopFront />
        </svg>
        <div
          className="gh-door"
          data-door={c.door}
          style={
            {
              ...at(sill),
              "--up": u(-138 * s),
              "--on": u(-122 * s),
            } as CSSProperties
          }
        >
          <svg
            viewBox="-66 -142 132 144"
            style={{
              left: u(-66 * s),
              top: u(-142 * s),
              width: u(132 * s),
              height: u(144 * s),
            }}
          >
            <DoorPanel />
          </svg>
        </div>
        {c.corn && (
          <svg
            className="gh-thing gh-crumbs"
            style={{
              ...at({ x: sill.x - 40 * s, y: sill.y - 14 * s }),
              width: u(80 * s),
              height: u(16 * s),
            }}
            viewBox="0 0 80 16"
          >
            <path
              d="M8 12h2M20 9h2M31 13h2M45 10h2M58 13h2M70 9h2"
              style={stroke("#f1cf62")}
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
        )}
        <svg
          className="gh-thing"
          style={{
            ...at({ x: plan.hub.x - 60 * s, y: plan.hub.y - 140 * s }),
            width: u(120 * s),
            height: u(142 * s),
          }}
          viewBox="-60 -140 120 142"
        >
          <Hub full={waits} />
        </svg>
        <svg
          className="gh-thing"
          style={{
            ...at({ x: plan.pi.x - 100 * s, y: plan.pi.y - 220 * s }),
            width: u(160 * s),
            height: u(222 * s),
            zIndex: 850,
          }}
          viewBox="-100 -220 160 222"
        >
          <Pi on={online(c)} />
        </svg>

        {hens.map((who) => (
          <Walker key={who} c={c} who={who} plan={plan} still={still} />
        ))}
        <div
          className="gh-fox"
          data-near={c.fox === "near" || undefined}
          style={{ translate: move(foxAt), zIndex: Math.round(foxAt.y) }}
        >
          <svg viewBox={feetView} style={feet(plan)}>
            <FoxSide sits={c.fox === "near" && c.door === "closed"} />
          </svg>
        </div>
        {c.throws > 0 && (
          <svg
            key={c.throws}
            className="gh-thing gh-corn"
            style={
              {
                ...at({ x: plan.bucket.x - 20 * s, y: plan.bucket.y - 60 * s }),
                width: u(40 * s),
                height: u(30 * s),
                "--dx": u(sill.x - plan.bucket.x),
                "--dy": u(sill.y - plan.bucket.y + 30 * s),
              } as CSSProperties
            }
            viewBox="0 0 40 30"
          >
            <path
              d="M6 12l3 2M16 5l3 1M27 11l3-2M13 20l3 1M25 22l3-1"
              style={{ stroke: dusk("#f1cf62") }}
              strokeWidth="6"
              strokeLinecap="round"
            />
          </svg>
        )}
        <svg
          ref={letter}
          className="gh-letter"
          style={{
            left: u(-18 * (s === 1 ? 1 : 0.8)),
            top: u(-13 * (s === 1 ? 1 : 0.8)),
            width: u(36 * (s === 1 ? 1 : 0.8)),
            height: u(26 * (s === 1 ? 1 : 0.8)),
          }}
          viewBox="0 0 36 26"
        >
          <path d="M0 0H36V26H0Z" fill="#f8eedb" />
          <path
            d="M1 1L18 15 35 1"
            fill="none"
            stroke="#a4483a"
            strokeWidth="3"
          />
        </svg>
      </div>

      <p className="gh-plate" style={at({ x: plan.hub.x, y: plan.hub.y })}>
        The hub
      </p>
      <ul className="gh-names" aria-hidden="true">
        {hens.map((who) => (
          <li
            key={who}
            data-in={isIn(c, who) || undefined}
            style={at(onCoop(plan, { x: perch[who].x, y: perch[who].y + 11 }))}
          >
            {names[who]}
          </li>
        ))}
      </ul>

      {hens.map((who) => (
        <button
          key={who}
          type="button"
          className="gh-touch"
          aria-label={names[who]}
          style={at(touch(who))}
          onClick={() => onHen(who)}
        />
      ))}
      {c.fox !== "away" && (
        <button
          type="button"
          className="gh-touch"
          aria-label={c.fox === "in" ? "The seventh hen" : "The fox"}
          style={at(
            c.fox === "in"
              ? onCoop(plan, { x: foxPerch.x, y: foxPerch.y - 50 })
              : { x: foxAt.x, y: foxAt.y - 40 * s },
          )}
          onClick={onFox}
        />
      )}
      <button
        type="button"
        className="gh-do gh-do-corn"
        style={at(plan.bucket)}
        onClick={onCorn}
      >
        <svg
          viewBox="-32 -62 64 64"
          style={{ width: u(64 * s * 1.1), height: u(64 * s * 1.1) }}
          aria-hidden="true"
        >
          <Bucket />
        </svg>
        <span>Throw corn</span>
      </button>
      <button
        type="button"
        className="gh-do gh-do-pi"
        style={at(plan.pi)}
        onClick={onWifi}
      >
        <span>{c.wifi ? "Pull the Wi-Fi" : "Wi-Fi back on"}</span>
      </button>
      {c.light === 4 && (
        <button
          type="button"
          className="gh-moon"
          style={at(moon)}
          onClick={() => onLight(0)}
        >
          <svg viewBox="-50 -50 100 100" aria-hidden="true">
            <circle r="44" fill="#efe4cc" />
            <path
              d="M-20-14a9 9 0 1 0 .1 0M14 8a13 13 0 1 0 .1 0M10-26a6 6 0 1 0 .1 0"
              fill="#d9c9ac"
            />
          </svg>
          <span>Next day</span>
        </button>
      )}
    </div>
  );
}
