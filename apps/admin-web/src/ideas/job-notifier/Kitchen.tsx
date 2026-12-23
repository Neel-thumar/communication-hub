import { memo } from "react";
import { Loaf } from "./Loaf";
import { output, type Oven } from "./oven-state";

const flour = "#f0dcc0";
const brass = "#d0a050";
const enamel = "#46566b";
const deep = "#33404f";

const short = (text: string) =>
  text.length > 25 ? `${text.slice(0, 24)}…` : text;

/** What stands left and right; drawn far out for very wide screens. */
function Counter() {
  return (
    <g className="jn-counter">
      <path d="M-900 560H2700v40H-900z" fill="#8a5a36" />
      <path d="M-900 600H2700v4000H-900z" fill="#2a1d15" />
      <path
        d="M-880 624h230v180h-230zM-620 624h230v180h-230zM-360 624h230v180h-230zM-100 624h230v180h-230zM1190 624h230v180h-230zM1450 624h230v180h-230zM1710 624h230v180h-230zM1970 624h230v180h-230zM2230 624h230v180h-230z"
        fill="#38271c"
      />
      <path
        d="M-790 654h50M-530 654h50M-270 654h50M-10 654h50M1280 654h50M1540 654h50M1800 654h50"
        stroke={brass}
        strokeWidth="8"
        strokeLinecap="round"
      />
      {/* Flour, butter, a wooden spoon in a jar. */}
      <path
        d="M66 560q-12-70 8-118l-10-24h100l-10 24q20 48 8 118z"
        fill={flour}
      />
      <path d="M82 480h64v40H82z" fill="#b5553f" />
      <path d="M95 508q19-28 38 0" stroke={flour} strokeWidth="7" fill="none" />
      <path d="M-70 552h112v10H-70z" fill={enamel} />
      <path d="M-54 520h80v32h-80z" fill="#ecc968" />
      <path d="M2 520h24v32H2z" fill="#dcb24c" />
      <path d="M1214 486h72v74h-72z" fill="#6f8f8a" />
      <path
        d="M1236 486l-20-90M1258 486l16-104"
        stroke="#b98a58"
        strokeWidth="9"
      />
      <ellipse
        cx="1212"
        cy="382"
        rx="15"
        ry="24"
        fill="#b98a58"
        transform="rotate(-12 1212 382)"
      />
      <path d="M1260 338h34v46q-17 12-34 0z" fill="#8f979c" />
    </g>
  );
}

function Knob({ x, turn }: { x: number; turn: number }) {
  return (
    <g transform={`translate(${x} 100)`}>
      <circle r="31" fill={deep} />
      <circle r="24" fill={flour} />
      <path
        className="jn-knob"
        d="M0-19V2"
        stroke="#3a2a20"
        strokeWidth="7"
        strokeLinecap="round"
        style={{ transform: `rotate(${turn}deg)` }}
      />
    </g>
  );
}

/** 1800x700 around x=600; the oven is 640 wide. One loaf, one big window. */
function Drawing({ oven }: { oven: Oven }) {
  const { minute, end, power, open, nerves, curtain } = oven;
  const lines = output(minute, end).slice(-2);
  const dark = !power;
  return (
    <svg viewBox="-300 0 1800 700" className="jn-art" aria-hidden="true">
      <Counter />
      <path d="M296 690h56v22h-56zM848 690h56v22h-56z" fill="#1d130d" />
      <rect x="280" y="24" width="640" height="672" rx="28" fill={enamel} />
      <path d="M280 172h640v10H280z" fill={deep} />
      <Knob x={336} turn={dark ? 0 : 130} />
      <Knob x={864} turn={Math.round((minute / 42) * 270) - 135} />
      {/* The display: the command's own output. */}
      <rect x="392" y="52" width="416" height="98" rx="10" fill="#1d130d" />
      {!dark && (
        <g className="jn-display" fill="#f2b35e">
          <text x="410" y="80" className="jn-job">
            {short(oven.job.trim() || "bake loaf")}
          </text>
          <text x="790" y="80" textAnchor="end">
            {minute} min
          </text>
          {lines.map((l, i) => (
            <text
              key={`${l.minute}${l.text}`}
              x="410"
              y={110 + i * 26}
              opacity={i === lines.length - 1 ? 1 : 0.65}
            >
              {l.text}
            </text>
          ))}
        </g>
      )}

      {/* Inside. */}
      <rect
        x="328"
        y="238"
        width="544"
        height="400"
        rx="20"
        fill={dark ? "#1d130d" : "#8f4a20"}
      />
      {!dark && (
        <>
          <path
            className="jn-glow"
            d="M328 638V420q120-150 272-150t272 150v218z"
            fill="#d98a3d"
          />
          <path d="M392 638q20-190 208-190t208 190z" fill="#eda94f" />
        </>
      )}
      <path
        d="M328 330h544M328 590h544"
        stroke={dark ? "#2f2119" : "#5e3018"}
        strokeWidth="8"
      />
      <path d="M390 576h420l-14 22H404z" fill={dark ? "#2f2119" : "#4a2a1c"} />
      {dark ? (
        <g transform="translate(600 460) scale(1.3)">
          <circle cx="-44" r="21" fill="#fff" />
          <circle cx="44" r="21" fill="#fff" />
          <g className="jn-pupil" fill="#1d130d">
            <circle cx="-44" r="9" />
            <circle cx="44" r="9" />
          </g>
        </g>
      ) : (
        <g transform="translate(600 574) scale(1.3)">
          <Loaf minute={minute} nerves={nerves} end={end} />
        </g>
      )}
      {end === "done" && power && (
        <path
          className="jn-steam"
          d="M510 350q-18-24 0-46t0-46M600 340q-18-24 0-46t0-46M690 350q-18-24 0-46t0-46"
          stroke={flour}
          strokeWidth="9"
          strokeLinecap="round"
          fill="none"
          opacity="0.7"
        />
      )}
      {curtain && !end && (
        <g className="jn-curtain">
          <path d="M328 262h544" stroke={brass} strokeWidth="10" />
          <path
            d="M334 262h268v340q-22 16-45 0t-45 0-45 0-45 0-44 0-44 0z"
            fill="#a5463c"
          />
          <path
            d="M598 262h268v340q-22 16-45 0t-45 0-45 0-45 0-44 0-44 0z"
            fill="#b5553f"
          />
          <path
            d="M380 270v336M470 270v336M560 270v336M640 270v336M730 270v336M820 270v336"
            stroke="#8a3830"
            strokeWidth="8"
          />
        </g>
      )}

      {/* The door: a frame, two lines of light on the glass, a bar. */}
      <g className="jn-door" data-open={open || undefined}>
        <path
          d="M300 196h600q8 0 8 8v462q0 8-8 8H300q-8 0-8-8V204q0-8 8-8zM348 258q-12 0-12 12v348q0 12 12 12h504q12 0 12-12V270q0-12-12-12z"
          fill="#566980"
          fillRule="evenodd"
        />
        <path
          d="M372 520L560 270M384 580l60-80"
          stroke="#fff"
          strokeWidth="14"
          strokeLinecap="round"
          opacity={dark ? 0.06 : 0.16}
        />
        <path d="M356 214v20M844 214v20" stroke="#1d130d" strokeWidth="12" />
        <path
          d="M336 232h528"
          stroke={flour}
          strokeWidth="18"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

/** Isn't drawn again while nobody is in it. */
export const Kitchen = memo(
  Drawing,
  (old, now) => old.oven.place === "street" && now.oven.place === "street",
);
