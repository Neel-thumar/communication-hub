import "./cover.css";
import type { ReactNode } from "react";
import { bend, moods, type Mouth, type Pose } from "./poses";

/** What each number wears: disk is the blanket, memory the nightcap, load the socks. */
export const wears = { disk: "#2f78ad", mem: "#7a2f6f", load: "#b06c14" };
const ink = "#17332c";
const box = "#dccfad";
const boxDark = "#c4b48c";
const skin = "#ece2c6";
const linen = "#f4f7f2";
const shirt = "#d9e7ec";
const brass = "#b08d4f";
const red = "#c9564a";

const line = {
  fill: "none",
  stroke: ink,
  strokeWidth: 7,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const move = (x: number, y: number, turn = 0) =>
  `translate(${x}px, ${y}px) rotate(${turn}deg)`;

/** His mouth is the disc drive. Around (0,0). */
const mouths: Record<Mouth, ReactNode> = {
  smirk: <path d="M-26 6q26 8 46-8" {...line} />,
  cough: <ellipse cx="4" cy="4" rx="11" ry="9" fill={ink} />,
  wail: (
    <>
      <path d="M-42-6h84q-2 38-42 38T-42-6z" fill={ink} />
      <path d="M-24 22q24-18 48 0-10 10-24 10t-24-10z" fill={red} />
    </>
  ),
  talk: (
    <g className="sp-talk">
      <path d="M-30-4h60q-2 24-30 24T-30-4z" fill={ink} />
      <path d="M-14 15q14-10 28 0-6 5-14 5t-14-5z" fill={red} />
    </g>
  ),
  thin: <path d="M-22 6q6-7 12 0t12 0 12 0 8-3" {...line} />,
  grin: (
    <>
      <rect x="-48" y="-12" width="96" height="30" rx="11" fill={ink} />
      <path d="M-41-6h82v18h-82z" fill="#fff" />
      <path
        d="M-41 3h82M-21-6v18M0-6v18M21-6v18"
        stroke={ink}
        strokeWidth="3"
      />
    </>
  ),
  chew: (
    <>
      <path d="M-30 2q30 12 60 0" {...line} />
      <path d="M-14 6h28v14h-28z" fill={linen} />
    </>
  ),
  sing: (
    <>
      <ellipse cx="0" cy="8" rx="19" ry="22" fill={ink} />
      <path d="M-12 22q12-12 24 0-4 8-12 8t-12-8z" fill={red} />
    </>
  ),
  sulk: <path d="M-24 10q14-14 36-6" {...line} />,
  shut: <path d="M-18 4h36" {...line} />,
};

function Eye({ x, pose }: { x: number; pose: Pose }) {
  if (pose.lid === null)
    return (
      <path
        d={`M${x - 22} 178q22 17 44 0M${x - 20} 184l-7 8M${x + 20} 184l7 8`}
        {...line}
        strokeWidth={6}
      />
    );
  const [dx, dy] = pose.look;
  return (
    <g>
      <ellipse cx={x} cy="176" rx="25" ry="26" fill="#fff" />
      <g className="sp-look" style={{ transform: move(dx, dy) }}>
        <circle cx={x} cy="177" r="12" fill={ink} />
        <circle cx={x + 4} cy="172" r="4" fill="#fff" />
      </g>
      <g className="sp-look" style={{ transform: move(0, pose.lid) }}>
        <path d={`M${x - 28} 172a28 28 0 0 1 56 0z`} fill={boxDark} />
        <path
          d={`M${x - 28} 172h56`}
          stroke={ink}
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

function Arm({
  at,
  hand,
  side,
  children,
}: {
  at: readonly [number, number];
  hand: readonly [number, number];
  side: 1 | -1;
  children?: ReactNode;
}) {
  const [upper, fore] = bend(at, hand, side);
  return (
    <g transform={`translate(${at[0]} ${at[1]})`}>
      <g className="sp-bone" style={{ transform: `rotate(${upper}deg)` }}>
        <g transform="translate(0 66)">
          <g className="sp-bone" style={{ transform: `rotate(${fore}deg)` }}>
            <g transform="translate(0 78)">
              {children ?? (
                <>
                  <ellipse
                    cx={side * -15}
                    cy="-8"
                    rx="8"
                    ry="13"
                    fill={skin}
                    transform={`rotate(${side * 40} ${side * -15} -8)`}
                  />
                  <rect
                    x="-16"
                    y="-18"
                    width="32"
                    height="42"
                    rx="15"
                    fill={skin}
                  />
                  <path
                    d="M-5 10v11M6 10v11"
                    stroke={boxDark}
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </>
              )}
            </g>
            <path
              d="M0 0V52"
              stroke={shirt}
              strokeWidth="33"
              strokeLinecap="round"
            />
            <path
              d="M-17 58h34"
              stroke={wears.disk}
              strokeWidth="9"
              strokeLinecap="round"
            />
            <path d="M-16 14h32M-16 34h32" stroke="#9fbfcd" strokeWidth="4" />
          </g>
        </g>
        <path
          d="M0 0V66"
          stroke={shirt}
          strokeWidth="33"
          strokeLinecap="round"
        />
        <path d="M-16 22h32M-16 44h32" stroke="#9fbfcd" strokeWidth="4" />
      </g>
    </g>
  );
}

const hands = {
  thumb: (
    <>
      <rect x="-19" y="-16" width="38" height="36" rx="14" fill={skin} />
      {/* His forearm comes from below and turns, so this thumb is up on screen. */}
      <path d="M14 2h24" stroke={skin} strokeWidth="15" strokeLinecap="round" />
      <path
        d="M-8-6v18"
        stroke={boxDark}
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
  point: (
    <>
      <rect x="-17" y="-18" width="34" height="34" rx="14" fill={skin} />
      <path d="M-4 6v32" stroke={skin} strokeWidth="13" strokeLinecap="round" />
    </>
  ),
  paper: undefined,
};

const shoulders = { left: [120, 284], right: [290, 284] } as const;

/** A tower case in a nightshirt, seen from the front. Sits on (205, 330). */
export function Montague({
  pose = moods.proud,
  mem = 44,
  off = false,
}: {
  pose?: Pose;
  mem?: number;
  off?: boolean;
}) {
  return (
    <g className="sp-body" style={{ transform: `rotate(${pose.lean}deg)` }}>
      <g className="sp-breathe">
        {/* Nightshirt */}
        <path d="M98 356v-48q4-34 40-34h134q36 0 40 34v48z" fill={shirt} />
        <path
          d="M118 300v56M148 300v56M178 300v56M232 300v56M262 300v56M292 300v56"
          stroke="#9fbfcd"
          strokeWidth="4"
        />

        <g className="sp-side sp-rear" data-on={pose.back || undefined}>
          <rect
            x="108"
            y="100"
            width="194"
            height="190"
            rx="16"
            fill={boxDark}
          />
          <rect x="126" y="136" width="92" height="92" rx="8" fill={box} />
          <circle cx="172" cy="182" r="38" fill={ink} />
          <g className="sp-fan">
            <path
              d="M172 182q-8-20 4-34 12 14-4 34zM172 182q20-8 34 4-14 12-34-4zM172 182q8 20-4 34-12-14 4-34zM172 182q-20 8-34-4 14-12 34 4z"
              fill={boxDark}
            />
          </g>
          <circle cx="172" cy="182" r="7" fill={box} />
          <path
            d="M236 142h48v18h-48zM236 170h48v12h-48zM236 192h48v12h-48zM236 214h48v12h-48z"
            fill={ink}
          />
          <path
            d="M126 246h158M126 260h158"
            stroke={ink}
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>

        <g className="sp-side" data-on={!pose.back || undefined}>
          <rect x="108" y="100" width="194" height="190" rx="16" fill={box} />
          <path d="M286 100q16 0 16 16v158q0 16-16 16h-8V100z" fill={boxDark} />
          <g className="sp-face" style={{ transform: move(pose.turn ?? 0, 0) }}>
            <path
              d="M128 240h22M128 251h22M128 262h22M254 240h22M254 251h22M254 262h22"
              stroke={boxDark}
              strokeWidth="5"
              strokeLinecap="round"
            />
            <g
              fill={red}
              className="sp-blush"
              data-on={pose.blush || undefined}
            >
              <ellipse cx="142" cy="220" rx="20" ry="12" />
              <ellipse cx="262" cy="220" rx="20" ry="12" />
            </g>
            <Eye x={160} pose={pose} />
            <Eye x={244} pose={pose} />
            {(["browL", "browR"] as const).map((b, i) => (
              <g key={b} transform={`translate(${i ? 244 : 160} 146)`}>
                <g
                  className="sp-look"
                  style={{
                    transform: move(0, pose[b][0], (i ? 1 : -1) * pose[b][1]),
                  }}
                >
                  <path
                    d={
                      i
                        ? "M-24 4Q-8-14 30-2 6 0-22 13z"
                        : "M24 4Q8-14-30-2-6 0 22 13z"
                    }
                    fill="#6d6551"
                    stroke="#6d6551"
                    strokeWidth="5"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
            ))}
            {/* The power button. */}
            <g className="sp-nose">
              <circle
                cx="202"
                cy="208"
                r="20"
                fill={off ? "#8d8a78" : "#4f9a76"}
              />
              <circle cx="202" cy="208" r="15" fill={skin} />
              <path
                d="M197 204a7 7 0 1 0 10 0M202 200v8"
                {...line}
                strokeWidth={3.5}
              />
            </g>
            <g
              key={pose.mouth}
              className="sp-mouth"
              transform="translate(202 246)"
            >
              {mouths[pose.mouth]}
            </g>
          </g>
        </g>

        {/* Nightcap: his memory. It swells with every story. */}
        <g transform="translate(205 112)">
          <g
            className="sp-cap"
            style={{
              transform: `scale(${0.68 + mem * 0.0062}, ${0.76 + mem * 0.004})`,
            }}
          >
            <path d="M-92 0Q-86-92 6-96 78-96 92 0z" fill={wears.mem} />
            <path
              d="M-84-34Q-66-92 6-96q-104-4-140 70 20-14 50-8z"
              fill="#63245a"
            />
            <path
              d="M-54-76q30 20 34 76M10-96q26 30 24 96"
              stroke="#985089"
              strokeWidth="9"
              fill="none"
            />
            <circle cx="-134" cy="-14" r="17" fill={linen} />
          </g>
          <rect
            x="-106"
            y="-16"
            width="212"
            height="27"
            rx="13.5"
            fill={linen}
          />
        </g>

        <g fill={linen}>
          {[116, 146, 176, 206, 236, 266, 296].map((x) => (
            <circle key={x} cx={x} cy="297" r="17" />
          ))}
        </g>
        <path
          d="M108 304q14 14 30 0t30 0 30 0 30 0 30 0 30 0"
          stroke="#9fbfcd"
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

/** Drawn over the sheet, so they get their own copy of the lean. */
export function Arms({
  pose = moods.proud,
  meal = 0,
}: {
  pose?: Pose;
  /** Counts the helpings; a new one restarts the paper. */
  meal?: number;
}) {
  // Seen from behind, he has folded them on the other side.
  if (pose.back) return null;
  return (
    <g className="sp-body" style={{ transform: `rotate(${pose.lean}deg)` }}>
      {pose.hand === "paper" && (
        <g key={meal} className="sp-meal">
          <path d="M150 254h110l-6 74H158z" fill="#fff" />
          <path
            d="M166 270h78M166 283h60M166 296h72M167 309h48"
            stroke="#7d8f88"
            strokeWidth="5"
          />
        </g>
      )}
      <Arm at={shoulders.left} hand={pose.left} side={-1} />
      <Arm at={shoulders.right} hand={pose.right} side={1}>
        {pose.hand && hands[pose.hand]}
      </Arm>
    </g>
  );
}

/** The bed in front of him. The belly is the disk: 0 to 100. */
export function Blanket({
  disk,
  flat = false,
}: {
  disk: number;
  flat?: boolean;
}) {
  return (
    <>
      <path d="M60 330h770v44H60z" fill={linen} />
      <g transform="translate(0 322)">
        <g
          className="sp-belly"
          style={{
            transform: `scaleY(${flat ? 0.08 : Math.max(0.1, (disk - 34) / 66)})`,
          }}
        >
          <path
            d="M296 4C376 4 380-176 520-176S650 4 800 4z"
            fill={wears.disk}
          />
          <path
            d="M352 4C410-6 410-148 520-148S626-6 700 4M420 4c26-8 34-118 100-118S600-6 640 4"
            fill="none"
            stroke="#5b9bc9"
            strokeWidth="9"
          />
        </g>
      </g>
      <path
        d="M84 321v39q13 10 26 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0q20 14 40 0v-39z"
        fill={wears.disk}
      />
      <path d="M84 342h746" stroke="#5b9bc9" strokeWidth="6" />
      <path d="M78 334v-12q2-14 24-14h206q16 0 16 14t-16 14z" fill="#fff" />
    </>
  );
}

/** His socks: the load. */
export const Toes = () => (
  <g className="sp-toes" fill={wears.load}>
    <path d="M782 330v-46q0-20 17-20t17 20v46z" />
    <path d="M812 330v-36q0-20 17-20t15 20v36z" />
    <path d="M783 284q16-8 32 0" stroke={linen} strokeWidth="6" fill="none" />
  </g>
);

/** Only when he runs: under the bed you see the rest of him. */
export const Legs = () => (
  <g className="sp-legs" fill={wears.load}>
    <path d="M160 330h24v88h-24zM154 414h22q14 0 14 24h-44q0-24 8-24z" />
    <path d="M224 330h24v88h-24zM218 414h22q14 0 14 24h-44q0-24 8-24z" />
  </g>
);

export const Bed = () => (
  <g fill={brass}>
    <path d="M40 366h820v16H40z" />
    <path d="M36 128h18v312H36zM846 236h18v204h-18z" />
    <circle cx="45" cy="118" r="17" />
    <circle cx="855" cy="226" r="17" />
    <path d="M36 200h18v8H36zM846 290h18v8h-18z" fill="#8d6d38" />
  </g>
);

/** The pillow, and what sticks out from under it. */
export const Pillow = ({ junk }: { junk: number }) => (
  <>
    <path d="M58 180q8-46 60-36l200 14q32 8 28 60l-8 100H70z" fill={linen} />
    <path
      d="M62 246q-14-44 4-74M334 230q8-24-2-52"
      stroke="#c9d6cd"
      strokeWidth="6"
      fill="none"
      strokeLinecap="round"
    />
    {junk > 0 && (
      <g className="sp-junk">
        <path d="M330 244l62 14-10 46-62-12z" fill="#ead9a4" />
        <path d="M341 260l36 8M338 272l36 8" stroke="#a48b4a" strokeWidth="5" />
        {junk > 1 && <path d="M322 270l52 26-14 24-48-20z" fill="#d9c383" />}
      </g>
    )}
  </>
);

/** cron, on its feet or on the floor. Around (0,0), 70 high. */
export function Clock({ broken }: { broken: boolean }) {
  return (
    <g>
      <path
        d="M-20 24l-10 12M20 24l10 12"
        stroke={ink}
        strokeWidth="7"
        strokeLinecap="round"
      />
      <circle cx="-18" cy="-29" r="11" fill={brass} />
      <circle cx="18" cy="-29" r="11" fill={brass} />
      <circle r="32" fill={red} />
      <circle r="23" fill={linen} />
      <path
        d={broken ? "M-10-8l8 8M-2-8l-8 8M4 2l8 8M12 2l-8 8" : "M0-13V0l10 5"}
        {...line}
        strokeWidth={4.5}
      />
      {broken && (
        <path
          d="M30-12q14-12 8-22t10-18"
          fill="none"
          stroke="#7d8f88"
          strokeWidth="4"
        />
      )}
    </g>
  );
}
