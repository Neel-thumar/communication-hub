import { memo, type ReactNode } from "react";
import type { Agent, Office } from "./ministry-asks";
import type { Tool } from "./ministry-state";

/**
 * Everything on the desk, drawn from straight above. All of it works without
 * the page's css, because the gallery card uses the same drawings.
 */
export const inks: Record<Tool, string> = {
  yes: "#2f6547",
  no: "#a63a32",
  potato: "#6c3f63",
};
export const words: Record<Tool, string> = {
  yes: "YES",
  no: "NO",
  potato: "YEZ",
};
const line = {
  fill: "none",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/* ---- Hands. They wear gloves: it's an office. ---- */
export type Pose = "flat" | "crossed" | "spread" | "fist";
interface Look {
  glove: string;
  dark: string;
  sleeve: string;
  stripe: string;
  cuff: string;
}
const looks: Record<Agent, Look> = {
  junior: {
    glove: "#7f9f74",
    dark: "#56734c",
    sleeve: "#c98f3e",
    stripe: "#f3dfae",
    cuff: "#f3dfae",
  },
  tidy: {
    glove: "#d9805f",
    dark: "#a9543a",
    sleeve: "#eef0e6",
    stripe: "#c3cfc6",
    cuff: "#e59a7c",
  },
  shopper: {
    glove: "#75466a",
    dark: "#4d2a46",
    sleeve: "#3f6b6e",
    stripe: "#2e5356",
    cuff: "#dcb45c",
  },
  arty: {
    glove: "#f4ead6",
    dark: "#c0ab88",
    sleeve: "#2b2a2c",
    stripe: "#2b2a2c",
    cuff: "#454246",
  },
  monday: {
    glove: "#8fa3ad",
    dark: "#5f7480",
    sleeve: "#4a5063",
    stripe: "#646b80",
    cuff: "#f4f0e4",
  },
};

/** The bones of every pose: finger lines, then the thumb. */
const fingers: Record<Exclude<Pose, "fist">, readonly string[]> = {
  flat: [
    "M55 138L51 178",
    "M72 142L71 194",
    "M89 142L91 192",
    "M106 138L112 174",
  ],
  crossed: [
    "M106 138L108 158",
    "M91 142L93 160",
    "M56 138Q64 170 86 196",
    "M74 140Q76 170 58 194",
  ],
  spread: [
    "M54 136L28 174",
    "M71 142L62 198",
    "M89 142L103 196",
    "M106 136L134 168",
  ],
};
const thumbs: Record<Pose, string> = {
  flat: "M50 106Q30 122 32 150",
  crossed: "M50 106Q44 142 84 154",
  spread: "M50 104Q26 104 12 122",
  fist: "M48 110Q52 164 90 162",
};

function Extras({ who }: { who: Agent }) {
  if (who === "junior")
    // A knitted cuff, and a plaster from the potato.
    return (
      <>
        <path
          d="M42 72v22M54 72v22M66 72v22M78 72v22M90 72v22M102 72v22M114 72v22"
          stroke="#c98f3e"
          strokeWidth="3"
        />
        <g transform="rotate(-8 90 118)">
          <rect x="74" y="111" width="32" height="13" rx="6" fill="#f0cfa4" />
          <path
            d="M85 115v5M90 115v5M95 115v5"
            stroke="#b98a5c"
            strokeWidth="2"
          />
        </g>
      </>
    );
  if (who === "tidy")
    return (
      <path
        d="M36 78h88M36 88h88"
        stroke="#a9543a"
        strokeWidth="2.5"
        opacity=".5"
      />
    );
  if (who === "shopper")
    // Two bracelets and a price tag she forgot.
    return (
      <>
        <path d="M34 77h92M34 89h92" stroke="#a87f2c" strokeWidth="3" />
        <path
          d="M112 92q12 8 10 18"
          {...line}
          stroke="#f6f1e2"
          strokeWidth="2"
        />
        <g transform="rotate(16 124 120)">
          <path d="M112 112l12-7 12 7v24h-24z" fill="#f6f1e2" />
          <path
            d="M118 121h12M118 128h8"
            stroke="#a63a32"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      </>
    );
  if (who === "arty")
    return (
      <>
        <circle cx="66" cy="112" r="8" fill="#c9705f" />
        <circle cx="78" cy="120" r="3.5" fill="#c9705f" />
        <circle cx="100" cy="106" r="6" fill="#5d8f93" />
        <circle cx="96" cy="128" r="4" fill="#dcb45c" />
      </>
    );
  // Monday wears two watches, one for each opinion of the time.
  return (
    <>
      {[56, 80].map((y, i) => (
        <g key={y}>
          <rect x="34" y={y} width="92" height="12" fill="#2f3340" />
          <circle cx="80" cy={y + 6} r="13" fill="#dcb45c" />
          <circle cx="80" cy={y + 6} r="9.5" fill="#fbf8ee" />
          <path
            d={i ? `M80 ${y + 1}v5h4` : `M80 ${y + 6}l-5-3M80 ${y + 6}v6`}
            {...line}
            stroke="#23271c"
            strokeWidth="2"
          />
        </g>
      ))}
    </>
  );
}

/** An applicant's arm. It reaches in from above; the wrist is at y 90. */
export function Hand({ who, pose }: { who: Agent; pose: Pose }) {
  const { glove, dark, sleeve, stripe, cuff } = looks[who];
  const bones = pose === "fist" ? [] : fingers[pose];
  const thumb = (
    <g className="mm-thumb">
      <path d={thumbs[pose]} {...line} stroke={dark} strokeWidth="23" />
      <path d={thumbs[pose]} {...line} stroke={glove} strokeWidth="18" />
    </g>
  );
  const under = pose === "flat" || pose === "spread";
  return (
    <svg viewBox="0 0 160 212" className="mm-hand" overflow="visible">
      <path d="M36-900h88V78H36z" fill={sleeve} />
      <path
        d={
          who === "monday"
            ? "M52-900V78M66-900V78M80-900V78M94-900V78M108-900V78"
            : "M36 8h88M36-28h88M36-64h88M36-100h88M36-136h88M36-172h88M36-208h88"
        }
        stroke={stripe}
        strokeWidth={who === "monday" ? 2 : 13}
      />
      <path d="M112-900h12V78h-12z" fill="#23271c" opacity=".14" />
      {under && thumb}
      {/* The dark line around each finger keeps them apart. */}
      {bones.map((d, i) => (
        <g key={i} className="mm-finger">
          <path d={d} {...line} stroke={dark} strokeWidth="22" />
          <path d={d} {...line} stroke={glove} strokeWidth="17.5" />
        </g>
      ))}
      <path
        d="M44 88h72q7 26 1 50-3 14-17 14H60q-14 0-17-14-6-24 1-50z"
        fill={glove}
      />
      {pose === "fist" && (
        <g fill={glove} stroke={dark} strokeWidth="2.5">
          <rect x="42" y="136" width="20" height="32" rx="9" />
          <rect x="61" y="139" width="20" height="34" rx="9" />
          <rect x="80" y="139" width="20" height="33" rx="9" />
          <rect x="99" y="135" width="19" height="30" rx="9" />
        </g>
      )}
      <path
        d="M63 132v14M80 134v14M98 132v14"
        {...line}
        stroke={dark}
        strokeWidth="2.5"
        opacity={pose === "fist" ? 0 : 0.8}
      />
      {!under && thumb}
      <rect x="32" y="70" width="96" height="25" rx="5" fill={cuff} />
      <Extras who={who} />
    </svg>
  );
}

/* ---- Your side of the desk ---- */

/** A stamp from above, its middle at 0 0: the plate, and the knob you hold. */
export function Stamp({ tool }: { tool: Tool }) {
  if (tool === "potato")
    return (
      <g>
        <path
          d="M-57 5Q-61-28-26-34 6-42 36-31 62-20 58 8 54 37 20 41-18 46-41 35-55 26-57 5z"
          fill="#a9804c"
        />
        <path
          d="M-50 3Q-53-23-24-28 6-35 33-25 54-16 51 6 47 31 18 35-16 39-37 30-48 23-50 3z"
          fill="#efdcae"
        />
        <Yez color="#6c3f63" />
      </g>
    );
  return (
    <g>
      <rect x="-64" y="-46" width="128" height="86" rx="7" fill={inks[tool]} />
      <rect x="-64" y="-50" width="128" height="84" rx="7" fill="#8f6d43" />
      <rect x="-57" y="-43" width="114" height="33" rx="3" fill="#f6f1e2" />
      <text
        y="-17"
        textAnchor="middle"
        fontFamily="Bricolage, sans-serif"
        fontSize="29"
        fontWeight="800"
        fill={inks[tool]}
      >
        {words[tool]}
      </text>
      <circle cy="12" r="23" fill="#5e4527" />
      <circle cy="9" r="21" fill="#a9824f" />
      <circle cx="-5" cy="3" r="8" fill="#c7a26c" />
    </g>
  );
}
/** Cut with a small knife by somebody who was in a hurry. */
const Yez = ({ color }: { color: string }) => (
  <path
    d="M-38-14l10 14 9-15M-28 0l1 17M9-15L-11-13l2 29 20-2M-10 1l15-2M18-14l19-1L19 15l22-1"
    {...line}
    strokeLinecap="butt"
    strokeLinejoin="miter"
    stroke={color}
    strokeWidth="6.5"
  />
);

/** Your arm. It comes from below and holds whatever is at 0 0. */
export function Minister({ tool }: { tool: Tool }) {
  const gold = "#d3a548";
  return (
    <svg viewBox="-90 -70 180 260" className="mm-minister" overflow="visible">
      {/* Held further down, so that its word stays readable. */}
      <g transform={tool === "potato" ? "translate(0 -26)" : undefined}>
        <Stamp tool={tool} />
      </g>
      <path d="M-46 92h92v2000h-92z" fill="#3a4433" />
      <path d="M32 92h14v2000H32z" fill="#23271c" opacity=".3" />
      <path
        d="M-46 128h92M-46 143h92M-46 158h92M-46 173h92"
        stroke={gold}
        strokeWidth="7"
      />
      {/* The thumb goes round the near side of the knob. */}
      <path
        d="M-34 66Q-54 34-34 8"
        {...line}
        stroke="#a08e69"
        strokeWidth="25"
      />
      <path
        d="M-34 66Q-54 34-34 8"
        {...line}
        stroke="#f2e6c9"
        strokeWidth="20"
      />
      <path d="M-40 48h80q5 22 0 50h-80q-5-28 0-50z" fill="#f2e6c9" />
      {["M-20 56L-19 6", "M0 54V-2", "M19 56L19 4", "M35 60L35 18"].map((d) => (
        <g key={d}>
          <path d={d} {...line} stroke="#a08e69" strokeWidth="22" />
          <path d={d} {...line} stroke="#f2e6c9" strokeWidth="17.5" />
        </g>
      ))}
      <path d="M-38 58h80v24h-80z" fill="#f2e6c9" />
      <path
        d="M-10 62v14M10 62v14M28 64v12"
        {...line}
        stroke="#a08e69"
        strokeWidth="2.5"
      />
      <rect x="-51" y="92" width="102" height="25" rx="5" fill="#fbf8ee" />
      <circle cx="33" cy="104" r="5" fill={gold} />
    </svg>
  );
}

/** What a stamp leaves behind. Worn rubber: the page has the mask `mm-worn`. */
export function Imprint({
  tool,
  note,
  mask = "mm-worn",
}: {
  tool: Tool;
  note?: string | undefined;
  mask?: string;
}) {
  const color = inks[tool];
  return (
    <svg viewBox="-80 -52 160 104" className="mm-imprint" aria-hidden="true">
      <g mask={`url(#${mask})`}>
        {tool === "potato" ? (
          <g transform="rotate(7)">
            <path
              d="M-50 3Q-53-23-24-28 6-35 33-25 54-16 51 6 47 31 18 35-16 39-37 30-48 23-50 3z"
              fill={color}
            />
            <Yez color="#f3e7d6" />
          </g>
        ) : (
          <g transform="rotate(-9)">
            <rect
              x="-62"
              y="-34"
              width="124"
              height="68"
              rx="6"
              fill="none"
              stroke={color}
              strokeWidth="6"
            />
            <text
              y={note ? 11 : 18}
              textAnchor="middle"
              fontFamily="Bricolage, sans-serif"
              fontSize={note ? 42 : 52}
              fontWeight="800"
              fill={color}
            >
              {words[tool]}
            </text>
            {note && (
              <text
                y="27"
                textAnchor="middle"
                fontFamily="Bricolage, sans-serif"
                fontSize="13"
                fontWeight="700"
                fill={color}
              >
                {note}
              </text>
            )}
          </g>
        )}
      </g>
    </svg>
  );
}
/** Where the rubber doesn't touch the paper. Once per page. */
export function Worn({ id = "mm-worn" }: { id?: string }) {
  return (
    <mask
      id={id}
      maskUnits="userSpaceOnUse"
      x="-80"
      y="-52"
      width="160"
      height="104"
    >
      <path d="M-80-52H80V52H-80z" fill="#fff" />
      <path
        d="M-70 22l38-9M-22-32l22 5M30 30l26-10M48-30l12 8M-44-6l9 1M8 14l13-3"
        stroke="#000"
        strokeWidth="1.6"
      />
      <g fill="#000">
        <circle cx="-51" cy="-22" r="1.8" />
        <circle cx="-34" cy="24" r="1.4" />
        <circle cx="-12" cy="-8" r="1.7" />
        <circle cx="14" cy="-22" r="1.3" />
        <circle cx="26" cy="4" r="2" />
        <circle cx="40" cy="22" r="1.5" />
        <circle cx="57" cy="2" r="2.2" />
        <circle cx="-61" cy="8" r="1.9" />
        <circle cx="3" cy="30" r="1.6" />
      </g>
    </mask>
  );
}

/**
 * The sand glass lies down, like everything here, and runs all the same. The
 * sand is html on top of the drawing: scaling it inside the svg would repaint
 * the paper on every frame.
 */
export const Glass = memo(function Glass({
  part,
  runs,
}: {
  part: number;
  runs: boolean;
}) {
  const size = (n: number) => ({ scale: Math.sqrt(Math.max(0, n)).toFixed(3) });
  return (
    <span className="mm-glass" aria-hidden="true">
      <svg viewBox="0 0 132 48">
        <path
          d="M12 24a21 21 0 0 1 21-20c17 0 23 16 33 16S82 4 99 4a21 21 0 0 1 0 40c-17 0-23-16-33-16S50 44 33 44a21 21 0 0 1-21-20z"
          fill="#dfe5dc"
          stroke="#8b968a"
          strokeWidth="2"
        />
        {runs && (
          <path
            d="M46 24h42"
            stroke="#c98f3e"
            strokeWidth="2.5"
            strokeDasharray="5 3"
          />
        )}
        <rect x="2" y="1" width="11" height="46" rx="3" fill="#6d512e" />
        <rect x="119" y="1" width="11" height="46" rx="3" fill="#6d512e" />
      </svg>
      <i className="mm-sand" style={size(part)} />
      <i className="mm-sand" style={size(1 - part)} />
    </span>
  );
});

/* ---- The crest on every form ---- */
export function Crest({ kind }: { kind: Office["crest"] }) {
  const ink = "#23271c";
  const crown = <path d="M23 9l3 3 3-6 3 6 3-3-1 8H24z" fill="#a63a32" />;
  let animal: ReactNode;
  if (kind === "bird")
    // Nobody can say what kind of bird it is.
    animal = (
      <>
        <path
          d="M29 17q6 0 6 6l5-1-4 4q1 3 0 6 9-1 15-9 3 14-11 19l4 5h-7l-4 5-4-5h-7l4-5Q12 37 15 23q6 8 13 9-1-4-1-8 0-7 2-7z"
          fill={ink}
        />
        <circle cx="31" cy="22" r="1.4" fill="#f6f1e2" />
        {crown}
      </>
    );
  else if (kind === "horse")
    animal = (
      <>
        <path
          d="M42 14l3-4 2 6 6 7-3 4-6-3-2 9 1 5 2 12h-4l-3-12-14 1-4 11h-4l2-12-3-8q-5 2-4 12-5-14 5-16l20 0q4-8 6-12z"
          fill={ink}
        />
        <circle cx="46" cy="19" r="1.2" fill="#f6f1e2" />
        <g transform="translate(17 -4) rotate(8 29 12)">{crown}</g>
      </>
    );
  else
    animal = (
      <>
        <path
          d="M8 49h46M14 49q0-8-4-11M16 49q1-9 5-12M29 49q0-9-3-13M31 49q1-7 5-9M45 49q0-9-4-12M47 49q0-7 4-11"
          {...line}
          stroke={ink}
          strokeWidth="2.6"
        />
        <g transform="translate(16 32) rotate(14 29 12)">{crown}</g>
      </>
    );
  return (
    <svg viewBox="0 0 62 54" className="mm-crest" aria-hidden="true">
      {animal}
    </svg>
  );
}

/* ---- What approved forms leave on the desk ---- */
const Thing = ({
  name,
  box,
  children,
}: {
  name: string;
  box: string;
  children: ReactNode;
}) => (
  <svg viewBox={box} className="mm-thing" data-thing={name} aria-hidden="true">
    {children}
  </svg>
);

const Duck = ({ x, y, turn }: { x: number; y: number; turn: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`}>
    <path d="M0 24Q-17 20-16 2-14-13 0-13T16 2Q17 20 0 24z" fill="#e2b13c" />
    <path
      d="M-12-2q-3 12 5 17M12-2q3 12-5 17"
      {...line}
      stroke="#b8862a"
      strokeWidth="3"
    />
    <path d="M-5-26h10l-2-8h-6z" fill="#c9602f" />
    <circle cy="-17" r="11" fill="#ecc052" />
    <circle cx="-6" cy="-21" r="1.8" fill="#23271c" />
    <circle cx="6" cy="-21" r="1.8" fill="#23271c" />
  </g>
);
export function Ducks({ pond, swan }: { pond: boolean; swan: boolean }) {
  return (
    <Thing name="ducks" box="0 0 190 130">
      {pond && (
        <>
          <path
            d="M14 70Q8 22 62 16q44-14 82 6 46 10 38 54-6 44-62 44-26 8-56 0Q18 114 14 70z"
            fill="#6f979b"
          />
          <path
            d="M40 98q10-6 20 0M130 34q10-6 20 0M96 108q8-5 16 0"
            {...line}
            stroke="#a9c4c3"
            strokeWidth="3"
          />
        </>
      )}
      {swan ? (
        <>
          <g transform="translate(66 74) rotate(64)">
            <path
              d="M0 42Q-26 32-25 6-22-16 0-16T25 6Q26 32 0 42z"
              fill="#fbf8ee"
            />
            <path
              d="M-18 2q-4 20 8 28M18 2q4 20-8 28"
              {...line}
              stroke="#cfc8b2"
              strokeWidth="3.5"
            />
            <path
              d="M0-10Q-14-30 2-42"
              {...line}
              stroke="#fbf8ee"
              strokeWidth="11"
            />
            <path d="M2-52l7-13-1 12z" fill="#c9602f" />
            <circle cx="3" cy="-46" r="8.5" fill="#fbf8ee" />
            <circle cx="6" cy="-50" r="1.8" fill="#23271c" />
          </g>
          <g transform="translate(152 46) scale(.62)">
            <Duck x={0} y={0} turn={-72} />
            <Duck x={8} y={42} turn={-84} />
            <Duck x={-2} y={84} turn={-98} />
          </g>
        </>
      ) : (
        <>
          <Duck x={46} y={64} turn={-18} />
          <Duck x={98} y={48} turn={8} />
          <Duck x={142} y={78} turn={-46} />
        </>
      )}
    </Thing>
  );
}
export function Plant() {
  const leaves = [0, 47, 98, 144, 190, 236, 283, 325];
  return (
    <Thing name="plant" box="0 0 130 130">
      <circle cx="65" cy="62" r="30" fill="#a5573d" />
      <circle cx="65" cy="62" r="23" fill="#4a3825" />
      {leaves.map((turn, i) => (
        <g key={turn} transform={`translate(65 62) rotate(${turn})`}>
          <path
            d={
              i % 2
                ? "M0 0Q-15-24 0-46 15-24 0 0z"
                : "M0 0Q-18-30 0-58 18-30 0 0z"
            }
            fill={i % 2 ? "#6f9160" : "#4f7549"}
          />
          <path
            d={i % 2 ? "M0-6v-30" : "M0-6v-40"}
            stroke="#34522f"
            strokeWidth="2"
          />
        </g>
      ))}
      <rect x="23" y="96" width="84" height="26" rx="3" fill="#dcb45c" />
      <text
        x="65"
        y="114.5"
        textAnchor="middle"
        fontFamily="Bricolage, sans-serif"
        fontSize="16"
        fontWeight="700"
        fill="#23271c"
      >
        Deputy
      </text>
    </Thing>
  );
}
export function Mug({ decaf }: { decaf: boolean }) {
  return (
    <Thing name="mug" box="0 0 104 84">
      <path
        d="M66 32h22q10 0 10 10t-10 10H66"
        {...line}
        stroke="#d9d2bd"
        strokeWidth="9"
      />
      <circle cx="42" cy="42" r="38" fill="#f6f1e2" />
      <circle cx="42" cy="42" r="30" fill={decaf ? "#b08a63" : "#4b301d"} />
      <path
        d={decaf ? "M30 50q12 6 24 0M31 36h.1M53 36h.1" : "M26 34q8-10 20-8"}
        {...line}
        stroke={decaf ? "#4b301d" : "#7a543a"}
        strokeWidth="4.5"
      />
    </Thing>
  );
}
export const Book = () => (
  <Thing name="book" box="0 0 100 124">
    <path d="M10 8h84v112H10z" fill="#d9d0b8" />
    <path d="M6 4h82v112H6z" fill="#46577a" />
    <path d="M6 4h9v112H6z" fill="#33415e" />
    <text
      x="51"
      y="44"
      textAnchor="middle"
      fontFamily="Bricolage, sans-serif"
      fontSize="25"
      fontWeight="800"
      fill="#f6f1e2"
    >
      Six
      <tspan x="51" dy="25">
        Noes
      </tspan>
    </text>
    <path d="M38 90h27" stroke="#dcb45c" strokeWidth="4" />
  </Thing>
);
/** Each lunch takes a bite; after the last one somebody makes a new one. */
export function Sandwich({ bites }: { bites: number }) {
  return (
    <Thing name="sandwich" box="0 0 130 100">
      <path d="M8 18l54-10 60 12-6 66-52 8-54-12z" fill="#e8e4d2" />
      <path
        d="M8 18l28 20 86-18M10 82l26-44"
        {...line}
        stroke="#c9c4ae"
        strokeWidth="2.5"
      />
      {bites < 4 ? (
        <>
          <path d="M30 24h74v54H30z" fill="#7d9a58" />
          <path d="M33 21h70v54H33z" fill="#c8624a" />
          <path
            d="M34 20q34-6 68 0 5 26 0 52-34 5-68 0-5-26 0-52z"
            fill="#d9a866"
          />
          <path
            d="M39 25q29-4 58 0 4 21 0 42-29 4-58 0-4-21 0-42z"
            fill="#f0d9a8"
          />
          {[
            [104, 24],
            [100, 48],
            [98, 72],
            [74, 34],
            [70, 62],
          ]
            .slice(0, [0, 2, 3, 5][bites])
            .map(([x, y]) => (
              <circle key={`${x}${y}`} cx={x} cy={y} r="17" fill="#e8e4d2" />
            ))}
        </>
      ) : (
        <g fill="#d9a866">
          <circle cx="48" cy="40" r="4" />
          <circle cx="70" cy="58" r="5" />
          <circle cx="88" cy="36" r="3" />
        </g>
      )}
    </Thing>
  );
}

/** The old forms' last stop, seen from above: a slot, and what comes out. */
export function Shredder({ full }: { full: number }) {
  const strips = Array.from({ length: 9 }, (_, i) => i);
  return (
    <svg viewBox="0 0 150 110" className="mm-shredder" aria-hidden="true">
      <g
        key={full}
        className="mm-strips"
        {...line}
        strokeLinecap="butt"
        strokeWidth="6"
      >
        {full > 0 &&
          strips.map((i) => (
            <path
              key={i}
              d={`M${27 + i * 12} 44q${i % 2 ? 7 : -6} 16 0 30t${i % 3 ? 3 : -5} ${20 + ((i * 7) % 12)}`}
              stroke={i % 3 === 1 ? "#d9d0b4" : "#f6f1e2"}
            />
          ))}
      </g>
      <rect x="6" y="4" width="138" height="48" rx="8" fill="#4a5146" />
      <rect x="6" y="4" width="138" height="40" rx="8" fill="#646d5f" />
      <rect x="18" y="20" width="114" height="9" rx="4.5" fill="#23271c" />
      <circle cx="132" cy="12" r="3.5" fill="#a63a32" />
    </svg>
  );
}
