import type { ReactNode } from "react";

const night = "#26323f";
const lit = "#f2b35e";
const skin = "#c98f68";
const ink = "#17110e";
/** Units walked in one minute. */
const STEP = 60;

const houses = [
  { x: -1240, w: 420, h: 380, c: "#4b4a5c" },
  { x: -820, w: 360, h: 300, c: "#5a4a46" },
  { x: -460, w: 460, h: 420, c: "#3f5560" },
  { x: 0, w: 420, h: 350, c: "#6a4a3c" },
  { x: 420, w: 500, h: 430, c: "#46566b" },
  { x: 920, w: 440, h: 330, c: "#5d5148" },
  { x: 1360, w: 520, h: 400, c: "#4b4a5c" },
  { x: 1880, w: 480, h: 350, c: "#51625a" },
  { x: 2360, w: 540, h: 440, c: "#5a4a46" },
  { x: 2900, w: 420, h: 330, c: "#3f5560" },
  { x: 3320, w: 480, h: 400, c: "#46566b" },
  { x: 3800, w: 460, h: 350, c: "#5d5148" },
];
const ground = 560;

function Houses() {
  return houses.map(({ x, w, h, c }, i) => (
    <g key={x} transform={`translate(${x} ${ground - h})`}>
      <path
        d={
          i % 2
            ? `M0 ${h}V40L${w / 2}-50 ${w} 40V${h}z`
            : `M0 ${h}V0h${w}v${h}z`
        }
        fill={c}
      />
      {i % 2 === 0 && (
        <path d={`M-8-14h${w + 16}v22H-8z`} fill={ink} opacity="0.4" />
      )}
      {[0, 1, 2].map((n) => (
        <rect
          key={n}
          x={40 + (n * (w - 80 - 54)) / 2}
          y="62"
          width="54"
          height="66"
          fill={(n * 5 + i * 3) % 4 === 0 && x !== 0 ? "#d8a85a" : night}
        />
      ))}
    </g>
  ));
}

/** A watcher from behind a lit window, 240x190, with something to look at. */
function Pane({ x, children }: { x: number; children: ReactNode }) {
  return (
    <g transform={`translate(${x} 330)`}>
      <path d="M-12-12h264v214H-12z" fill={ink} opacity="0.55" />
      <path d="M0 0h240v190H0z" fill={lit} />
      {children}
      <path d="M-18 190h276v14H-18z" fill="#d8c3a0" />
    </g>
  );
}

function Watchers() {
  return (
    <>
      {/* A pot. It doesn't boil. */}
      <Pane x={470}>
        <path d="M22 190v-62q0-34 36-34t36 34v62z" fill="#7a5470" />
        <circle cx="62" cy="68" r="30" fill="#e3b48e" />
        <path
          d="M30 66q0-40 36-40 20 0 26 16-34 0-34 34 0 26-14 22-14-6-14-32z"
          fill="#b5553f"
        />
        <circle cx="80" cy="66" r="4" fill={ink} />
        <path
          d="M88 120l34 16"
          stroke="#7a5470"
          strokeWidth="18"
          strokeLinecap="round"
        />
        <path d="M140 118h72v52q0 12-12 12h-48q-12 0-12-12z" fill={deepBlue} />
        <path
          d="M130 124h92M160 108h32"
          stroke="#8fa3ad"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path d="M120 184h112v6H120z" fill={ink} />
      </Pane>
      {/* Paint. It's still wet. */}
      <g transform={`translate(1000 ${ground - 200})`}>
        <path d="M140 0h230v200H140z" fill="#8fae9c" />
        <path
          d="M140 0h230v18q-20 34-34 0t-40 0-44 0-50 0-32 0-30-4z"
          fill="#a9c7b4"
        />
        <path d="M206 74h108v50H206z" fill="#fbf1de" />
        <text x="260" y="95" textAnchor="middle" className="jn-note">
          wet
        </text>
        <text x="260" y="115" textAnchor="middle" className="jn-note">
          paint
        </text>
        <path
          d="M22 124h66M30 124l-14 76M80 124l14 76M26 124L16 56"
          stroke="#b5553f"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path d="M32 120V74q0-20 24-20t24 20v46z" fill="#d8a85a" />
        <path
          d="M64 114h48l6 78"
          stroke="#3a4a63"
          strokeWidth="20"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="M110 196h32"
          stroke={ink}
          strokeWidth="13"
          strokeLinecap="round"
        />
        <circle cx="60" cy="28" r="25" fill="#a26c48" />
        <path d="M35 24q2-26 27-26 22 0 24 18l-40 4z" fill={ink} />
        <circle cx="74" cy="26" r="4" fill={ink} />
      </g>
      {/* A progress bar, at 99 since Tuesday. */}
      <Pane x={1500}>
        <path d="M22 190v-54q0-34 36-34t36 34v54z" fill="#51705c" />
        <circle cx="60" cy="74" r="30" fill="#8f5f3f" />
        <path
          d="M28 70q0-34 34-34 24 0 28 22-30-4-34 12-2 20-14 20-14-2-14-20z"
          fill="#e8dccb"
        />
        <circle cx="78" cy="72" r="4" fill={ink} />
        <path d="M116 88h108v76H116z" fill={ink} />
        <path d="M108 168h124v10H108z" fill="#8fa3ad" />
        <path d="M130 134h80" stroke="#46566b" strokeWidth="12" />
        <path d="M130 134h76" stroke={lit} strokeWidth="12" />
        <text x="170" y="118" textAnchor="middle" className="jn-note jn-light">
          99%
        </text>
      </Pane>
      {/* The only one here who is any good at it. */}
      <g transform={`translate(2350 ${ground})`}>
        <path d="M150 0v-52q0-30 34-30t34 30V0z" fill={ink} />
        <circle cx="178" cy="-26" r="4" fill="#fff" />
        <circle cx="194" cy="-26" r="4" fill="#fff" />
        <path
          d="M18-6q-54 6-46-36"
          stroke={ink}
          strokeWidth="12"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M6 0q-8-72 40-90l28-2q18 40 8 92z" fill={ink} />
        <path
          d="M36-88l-4-40 20 14h22l18-14-2 40q-6 22-28 22t-26-22z"
          fill={ink}
        />
        <circle cx="54" cy="-96" r="6.5" fill={lit} />
        <circle cx="78" cy="-96" r="6.5" fill={lit} />
        <circle cx="57" cy="-96" r="2.6" fill={ink} />
        <circle cx="81" cy="-96" r="2.6" fill={ink} />
      </g>
    </>
  );
}
const deepBlue = "#33404f";

/** You, 0 is the ground. */
function Walker({ news, walking }: { news: boolean; walking: boolean }) {
  return (
    <g className="jn-walker" data-walking={walking || undefined}>
      <g className="jn-leg">
        <path
          d="M-4-104L-22-10"
          stroke="#3a3a4c"
          strokeWidth="22"
          strokeLinecap="round"
        />
        <path
          d="M-24-6h24"
          stroke={ink}
          strokeWidth="14"
          strokeLinecap="round"
        />
      </g>
      <g className="jn-leg jn-other">
        <path
          d="M4-104L20-10"
          stroke="#4b4a5c"
          strokeWidth="22"
          strokeLinecap="round"
        />
        <path
          d="M18-6h24"
          stroke={ink}
          strokeWidth="14"
          strokeLinecap="round"
        />
      </g>
      <g className="jn-torso">
        <path d="M-40-84q-8-112 32-124h20q34 10 34 124z" fill="#5f7d68" />
        <path
          d="M-32-196q-52 10-66 48l22-4 6 18q14-28 44-44z"
          fill="#c25b4a"
          className="jn-scarf"
        />
        <path d="M-32-214h62v20h-62z" fill="#c25b4a" />
        <path d="M-32-250q0-34 34-34t34 34q0 40-34 40t-34-40z" fill={skin} />
        <path
          d="M-32-250q6 22 22 20 18-4 46 4-8 28-36 28-32-6-32-52z"
          fill="#3b2417"
        />
        <path d="M-36-254q-2-46 40-46 38 0 34 42z" fill="#d0a050" />
        <path d="M-38-262h78v18h-78z" fill="#b9873a" />
        <circle cx="0" cy="-306" r="13" fill={"#f0dcc0"} />
        <circle cx="18" cy="-240" r="4.5" fill={ink} />
        <path
          d={news ? "M12-216q10 8 18-2" : "M14-214q8 5 14-1"}
          stroke="#e8c3a0"
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />
        {news ? (
          <>
            <path
              d="M0-184l14 52 40-32"
              stroke="#4d6856"
              strokeWidth="21"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M50-214h32v54H50z"
              fill={ink}
              transform="rotate(12 66 -187)"
            />
            <path
              d="M55-208h22v42H55z"
              fill="#fff0bd"
              transform="rotate(12 66 -187)"
            />
            <circle cx="60" cy="-166" r="10" fill={skin} />
            <path
              className="jn-ring"
              d="M96-222q14 8 14 24M106-240q24 14 24 42"
              stroke="#fff0bd"
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
          </>
        ) : (
          <path
            d="M0-184l-8 56 22 32"
            stroke="#4d6856"
            strokeWidth="21"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        )}
      </g>
    </g>
  );
}

/** 1800x700. You stay in the middle, the street moves. */
export function Street({
  walked,
  walking,
  news,
  power,
}: {
  walked: number;
  walking: boolean;
  news: boolean;
  power: boolean;
}) {
  return (
    <>
      <svg viewBox="0 0 1800 700" className="jn-art" aria-hidden="true">
        <g fill="#f0dcc0">
          <path
            d="M-300 90h.1M-90 60h.1M120 130h.1M330 50h.1M520 110h.1M700 40h.1M1130 60h.1M1290 130h.1M1530 50h.1M1710 110h.1M1900 60h.1M2100 100h.1"
            stroke="#f0dcc0"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <circle cx="1010" cy="80" r="36" />
        </g>
      </svg>
      {/* Its own layer, so that walking moves it without drawing it again. */}
      <svg
        viewBox="-1300 0 5600 700"
        className="jn-strip"
        aria-hidden="true"
        style={{
          transform: `translateX(calc(var(--u) * ${-1300 - walked * STEP}))`,
        }}
      >
        <Houses />
        {/* Home. */}
        <path
          d={`M-70 ${ground}V${ground - 130}h76v130z`}
          transform="translate(100 0)"
          fill="#33404f"
        />
        <circle cx="94" cy={ground - 62} r="5" fill="#d0a050" />
        <g transform="translate(180 400)">
          <path d="M-12-12h204v124H-12z" fill={ink} opacity="0.5" />
          <path d="M0 0h180v100H0z" fill={power ? lit : night} />
          <path d="M40 100V20h100v80z" fill="#46566b" />
          <path d="M52 92V44h76v48z" fill={power ? "#d98a3d" : ink} />
          <path
            d="M66 86V68q0-14 24-14t24 14v18z"
            fill={power ? "#7a3b1c" : "#2a1d15"}
          />
        </g>
        <Watchers />
        {[-300, 840, 1870, 2680, 3240].map((x) => (
          <g key={x} transform={`translate(${x} ${ground})`}>
            <path
              d="M0 40v-300q0-24 24-24h22"
              stroke={ink}
              strokeWidth="11"
              fill="none"
            />
            <path d="M34-290h40l12 22H22z" fill={ink} />
            <path d="M30-266h48l54 306H-24z" fill="#fff0bd" opacity="0.09" />
          </g>
        ))}
      </svg>
      <svg viewBox="0 0 1800 700" className="jn-art" aria-hidden="true">
        <path d={`M-900 ${ground}H2700v4000H-900z`} fill="#1d242c" />
        <path d={`M-900 ${ground}H2700v52H-900z`} fill="#4a4f57" />
      </svg>
      {/* Small, because everything in it moves all the time. */}
      <svg viewBox="-110 -330 270 340" className="jn-you" aria-hidden="true">
        <Walker walking={walking} news={news} />
      </svg>
    </>
  );
}
