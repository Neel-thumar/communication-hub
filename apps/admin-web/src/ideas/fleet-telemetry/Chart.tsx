import { memo, type ReactNode } from "react";
import { coast, depthAt, lands, rose, type Plan } from "./chart";

const ink = "#243b53";
const plum = "#8a2656";
const paper = "#f6edd6";
const all = lands.map((land, i) => coast(land, 7 + i)).join("");

/** Holes in the sea floor: the same rough outline, on water. */
const deeps = [
  coast(
    [
      [640, 250],
      [700, 210],
      [770, 215],
      [742, 300],
      [724, 420],
      [650, 480],
      [560, 440],
      [610, 340],
    ],
    31,
  ),
  coast(
    [
      [420, 640],
      [540, 690],
      [690, 660],
      [900, 740],
      [1150, 720],
      [1400, 900],
      [900, 1100],
      [300, 1000],
      [240, 780],
    ],
    32,
  ),
  coast(
    [
      [1010, 300],
      [1100, 290],
      [1240, 380],
      [1300, 560],
      [1090, 560],
      [1000, 480],
      [960, 440],
    ],
    33,
  ),
  coast(
    [
      [660, -400],
      [840, -380],
      [860, -20],
      [820, 110],
      [740, 130],
      [690, 20],
    ],
    34,
  ),
].join("");

/** The engraver's lines along a coast: strokes laid over each other. */
const ripples = [
  [46, "#9dbfc2"],
  [44, "#b0ccca"],
  [31, "#8fb3b8"],
  [29, "#bcd5cf"],
  [19, "#8fb3b8"],
  [17, "#c9ddd3"],
  [9, "#7ea6ae"],
  [7, "#d8e6d8"],
] as const;

const spokes = (r1: number, r2: number, n: number, skip = 0) =>
  Array.from({ length: n }, (_, i) => {
    if (skip && i % skip === 0) return "";
    const a = (i / n) * Math.PI * 2;
    return `M${(Math.sin(a) * r1).toFixed(1)} ${(-Math.cos(a) * r1).toFixed(1)}L${(Math.sin(a) * r2).toFixed(1)} ${(-Math.cos(a) * r2).toFixed(1)}`;
  }).join("");

const point = (long: number, wide: number, turn: number) => (
  <g key={turn} transform={`rotate(${turn})`}>
    <path fill={paper} d={`M0 ${-long}L${-wide} ${-wide}L0 0Z`} />
    <path fill={ink} d={`M0 ${-long}L${wide} ${-wide}L0 0Z`} />
  </g>
);

const Rose = () => (
  <g stroke={ink} strokeWidth="1.2" strokeLinejoin="round">
    <circle r="50" fill="#c9ddd3" />
    <circle r="56" fill="none" />
    <path d={spokes(50, 56, 72)} strokeWidth=".8" />
    {[45, 135, 225, 315].map((a) => point(44, 7, a))}
    {[90, 180, 270, 0].map((a) => point(66, 9, a))}
    <circle r="5" fill={plum} />
    <path
      fill={plum}
      stroke="none"
      d="M0-88Q8-80 3-73Q12-79 13-71Q11-66 4-68L5-65H-5L-4-68Q-11-66-13-71Q-12-79-3-73Q-8-80 0-88Z"
    />
  </g>
);

const Hill = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path
      fill="#dcc48c"
      stroke={ink}
      strokeWidth="1.6"
      strokeLinejoin="round"
      d="M-24 0Q-15-3-10-16Q-2-31 5-19Q11-5 25 0"
    />
    <path
      stroke={ink}
      strokeWidth="1.1"
      fill="none"
      d="M3-18Q5-10 9-3M7-13Q9-7 14-2M0-20Q0-10 4-2"
    />
  </g>
);
const Tree = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`} stroke={ink} strokeWidth="1.4">
    <path d="M0 0V-7" />
    <circle cy="-11" r="5.5" fill="#8fa47c" />
  </g>
);
const House = ({
  x,
  y,
  roof = "#b5523b",
}: {
  x: number;
  y: number;
  roof?: string;
}) => (
  <g
    transform={`translate(${x} ${y})`}
    stroke={ink}
    strokeWidth="1.4"
    strokeLinejoin="round"
  >
    <path fill={paper} d="M-8 0V-11H8V0Z" />
    <path fill={roof} d="M-11-10L0-20L11-10Z" />
    <path d="M-2 0V-6H2V0" fill={ink} />
  </g>
);

const Town = ({ quay }: { quay: boolean }) => (
  <g>
    {quay && (
      <path
        stroke={ink}
        strokeWidth="3"
        d="M226 6V34M284 6V32M342 8V34M400 4V28"
      />
    )}
    <g stroke={ink} strokeWidth="1.4" strokeLinejoin="round">
      <path fill={paper} d="M316-6V-34H330V-6Z" />
      <path fill={ink} d="M314-33L323-62L332-33Z" />
      <path fill={paper} d="M330-6V-22H352V-6Z" />
      <path fill="#b5523b" d="M328-21L341-33L355-21Z" />
      <path fill="none" d="M323-62V-70M320-67H326" />
    </g>
    <House x={296} y={2} roof="#8a2656" />
    <House x={272} y={-2} />
    <House x={372} y={0} roof="#d9a441" />
    <House x={248} y={3} roof="#5b7a86" />
    <Tree x={230} y={2} />
    <Tree x={394} y={-4} />
    <Tree x={216} y={-4} />
  </g>
);

const Light = () => (
  <g>
    <g
      stroke={ink}
      strokeWidth="1.4"
      strokeLinejoin="round"
      fill={paper}
      transform="translate(566 134)"
    >
      <path d="M-7 0L-4.5-30H4.5L7 0Z" />
      <path fill="#b5523b" stroke="none" d="M-5.8-10H5.8L5.2-17H-5.2Z" />
      <path fill="#d9a441" d="M-5-30V-38H5V-30Z" />
      <path fill={ink} d="M-7-38L0-45L7-38Z" />
    </g>
  </g>
);

/** Water depths. The nearer the coast, the smaller the number. */
const depths = (() => {
  const out: { x: number; y: number; text: string }[] = [];
  let n = 5;
  for (let y = -330; y < 1100; y += 47)
    for (let x = 130; x < 1500; x += 61) {
      n = (n * 73 + 41) % 1009;
      const px = x + (n % 34) - 17;
      const py = y + ((n * 7) % 26) - 13;
      const d = depthAt(px, py);
      const inRose = Math.hypot(px - rose.x, py - rose.y) < 100;
      if (d < 52 || inRose || n % 3 === 0) continue;
      out.push({ x: px, y: py, text: String(Math.round(d / 4 + (n % 7))) });
    }
  // Three that the surveyor didn't finish.
  if (out[40]) out[40].text = "deep";
  if (out[74]) out[74].text = "wet";
  if (out[95]) out[95].text = "no";
  return out;
})();

interface Label {
  text: string;
  x: number;
  y: number;
  /** Where it goes when the chart is turned. */
  turned?: readonly [number, number];
  kind: "land" | "sea" | "small" | "boat" | "note";
}
const labels: readonly Label[] = [
  { text: "Isle of", x: 846, y: 372, kind: "land", turned: [838, 366] },
  { text: "Maybe", x: 846, y: 390, kind: "land", turned: [871, 366] },
  { text: "Lunch", x: 971, y: 636, kind: "land" },
  { text: "Not", x: 1040, y: 58, kind: "land", turned: [1034, 66] },
  { text: "Greenland", x: 1040, y: 76, kind: "land", turned: [1067, 66] },
  { text: "Home", x: 176, y: 380, kind: "land", turned: [390, 290] },
  { text: "Sea of", x: 652, y: 256, kind: "sea", turned: [716, 372] },
  { text: "Mild Concern", x: 652, y: 280, kind: "sea", turned: [750, 372] },
  { text: "Unsinkable (I)", x: 876, y: 272, kind: "small", turned: [842, 232] },
  { text: "coffee,", x: 116, y: 734, kind: "note" },
  { text: "not a reef", x: 116, y: 748, kind: "note" },
];

const sizes = { land: 17, sea: 23, small: 12, boat: 13, note: 12 };

/** Keeps a small drawing on its feet when the chart is turned. */
function Upright({
  plan,
  x,
  y,
  children,
}: {
  plan: Plan;
  x: number;
  y: number;
  children: ReactNode;
}) {
  const p = plan.spot({ x, y });
  const s = plan.turn ? 1.25 : 1;
  return (
    <g
      transform={`translate(${p.x} ${p.y}) scale(${s}) translate(${-x} ${-y})`}
    >
      {children}
    </g>
  );
}

/** Everything that is printed. It never changes, only the plan does. */
export const Chart = memo(function Chart({
  plan,
  world,
}: {
  plan: Plan;
  world: (n: number) => string;
}) {
  const turned = plan.turn !== undefined;
  const type = turned ? 1.9 : 1;
  return (
    <svg
      className="ft-chart"
      viewBox={`-900 -700 ${plan.w + 1800} ${plan.h + 1400}`}
      style={{
        left: world(-900),
        top: world(-700),
        width: world(plan.w + 1800),
        height: world(plan.h + 1400),
      }}
      aria-hidden="true"
    >
      <g transform={plan.turn}>
        <path fill="#a9c7c9" d="M-900-900H2200V1800H-900Z" />
        <path
          fill="#9bbcc0"
          stroke="#7ea6ae"
          strokeWidth="1.2"
          strokeDasharray="7 4"
          d={deeps}
        />
        <g
          transform={`translate(${rose.x} ${rose.y})`}
          stroke={ink}
          fill="none"
        >
          <path strokeWidth=".8" opacity=".28" d={spokes(56, 1600, 32)} />
        </g>
        <path
          stroke={ink}
          strokeWidth=".8"
          opacity=".3"
          d="M-900 150H2200M-900 450H2200M-900 750H2200M400-900V1800M800-900V1800M1200-900V1800"
        />
        {ripples.map(([width, color]) => (
          <path
            key={width}
            d={all}
            fill="none"
            stroke={color}
            strokeWidth={width * (turned ? 1.2 : 1)}
            strokeLinejoin="round"
          />
        ))}
        <path
          d={all}
          fill="#ead9ac"
          stroke={ink}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* The light, as charts draw it: how far, and in which direction. */}
        <g fill="none" stroke={plum} strokeWidth="1.4">
          <path strokeDasharray="5 4" d="M572 104L752 10M572 104L706 252" />
          <path
            strokeWidth="4"
            opacity=".5"
            d="M731 21A180 180 0 0 1 693 238"
          />
        </g>
        <g transform={`translate(${rose.x} ${rose.y})`}>
          <Rose />
        </g>
        {/* A cup stood here. */}
        <g
          fill="none"
          stroke="#8a5a2f"
          transform="translate(118 690)"
          strokeLinecap="round"
        >
          <circle
            r="62"
            strokeWidth="7"
            opacity=".26"
            strokeDasharray="300 26 40 24"
          />
          <circle
            r="58"
            strokeWidth="1.6"
            opacity=".5"
            strokeDasharray="210 12 120 30"
          />
          <circle
            r="66"
            strokeWidth="1.2"
            opacity=".4"
            strokeDasharray="90 40 200 60"
          />
        </g>
      </g>

      {/* The quay runs down the turned chart, so the town stands beside it. */}
      <g
        transform={
          turned ? "translate(144 230) scale(1.1)" : "translate(0 398)"
        }
      >
        <Town quay={!turned} />
      </g>
      <Upright plan={plan} x={566} y={134}>
        <Light />
      </Upright>
      {(
        [
          [40, 470, 0.9],
          [536, 36, 0.8],
          [510, 22, 0.9],
          [20, 640, 1],
          [44, 662, 0.8],
          [812, 344, 0.9],
          [842, 346, 1.1],
          [872, 352, 0.8],
          [1000, 28, 0.9],
          [1080, 112, 1.2],
          [1120, 128, 0.9],
        ] as const
      )
        // Turned, the names need the room.
        .filter(([x]) => !turned || x < 800)
        .map(([x, y, s]) => (
          <Upright plan={plan} key={`${x} ${y}`} x={x} y={y}>
            <Hill x={x} y={y} s={s} />
          </Upright>
        ))}
      {(
        [
          [478, 172],
          [462, 186],
          [474, 200],
          [952, 618],
          [992, 617],
          [34, 730],
          [20, 742],
        ] as const
      ).map(([x, y]) => (
        <Upright plan={plan} key={`${x} ${y}`} x={x} y={y}>
          <Tree x={x} y={y} />
        </Upright>
      ))}
      {/* The usual sign for a wreck. */}
      <Upright plan={plan} x={812} y={268}>
        <path
          stroke={ink}
          strokeWidth="1.8"
          d="M796 268H828M812 261V275M802 263.500V272.500M822 263.500V272.500"
        />
      </Upright>

      <g fill={ink} className="ft-print" textAnchor="middle">
        <g opacity=".62" fontSize={11 * (turned ? 1.6 : 1)}>
          {depths
            .filter((_, i) => !turned || i % 2)
            .map(({ x, y, text }) => {
              const p = plan.spot({ x, y });
              return (
                <text key={`${x} ${y}`} x={p.x} y={p.y}>
                  {text}
                </text>
              );
            })}
        </g>
        {labels.map(({ text, x, y, kind, turned: at }) => {
          const p = plan.spot(turned && at ? { x: at[0], y: at[1] } : { x, y });
          return (
            <text
              key={text}
              x={p.x}
              y={p.y}
              data-kind={kind}
              fontSize={
                sizes[kind] * (kind === "sea" ? Math.min(type, 1.4) : type)
              }
            >
              {text}
            </text>
          );
        })}
        {[
          ["E", 76, 0],
          ["S", 0, 76],
          ["W", -76, 0],
        ].map(([text, dx, dy]) => {
          const p = plan.spot({ x: rose.x + +dx!, y: rose.y + +dy! });
          return (
            <text
              key={text}
              x={p.x}
              y={p.y + 5}
              fontSize={14 * type}
              fontWeight="700"
            >
              {text}
            </text>
          );
        })}
      </g>
      {/* It was folded to fit a pocket. */}
      <path
        stroke="#fff"
        opacity=".35"
        strokeWidth="2"
        d={`M${plan.w * 0.36}-700V${plan.h + 700}M${plan.w * 0.74}-700V${plan.h + 700}M-900 ${plan.h * 0.49}H${plan.w + 900}`}
      />
      <path
        stroke={ink}
        opacity=".16"
        strokeWidth="1.6"
        d={`M${plan.w * 0.36 + 2}-700V${plan.h + 700}M${plan.w * 0.74 + 2}-700V${plan.h + 700}M-900 ${plan.h * 0.49 + 2}H${plan.w + 900}`}
      />
    </svg>
  );
});

export function Monster({ got }: { got: number }) {
  return (
    <svg viewBox="-60 -56 120 76" aria-hidden="true">
      <g
        fill="#c3d8d0"
        stroke={ink}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M-56 8Q-58-14-44-20Q-50-6-42 8Z" />
        <path d="M-38 8Q-34-18-22-18T-6 8H-16Q-20-4-24-4T-29 8Z" />
        <path d="M-6 8Q-2-22 10-22T26 8H16Q12-7 9-7T3 8Z" />
        <path d="M26 8Q34-6 28-20Q24-40 40-44Q58-46 57-33Q56-27 45-28Q40-26 42-14Q44 0 40 8Z" />
        <path
          fill="none"
          d="M-26-13l2 3M-20-14l2 4M6-17l2 4M12-18l2 4M35-12h5M35-4h6"
        />
        <path fill="none" d="M46-33Q51-31 55-34" />
        <path fill="none" d="M60-42q4-4 2-8M57-46q1-4-2-6" strokeWidth="1.5" />
        <circle cx="43" cy="-38" r="1.8" fill={ink} />
        <path fill="none" d="M39-43q4-2 7 0" />
      </g>
      {got > 0 && (
        <circle
          cx="34"
          cy="-12"
          r="8.5"
          fill="none"
          stroke="#b5523b"
          strokeWidth="5"
          strokeDasharray="7.6 5.7"
        />
      )}
      {got > 1 && (
        <g stroke={ink} strokeWidth="1.6" strokeLinejoin="round">
          <path fill="#d9a441" d="M0-22L20-32V-22Z" />
          <circle cx="13" cy="-25.5" r="1.5" fill={ink} />
        </g>
      )}
      {got > 2 && (
        <path
          fill={plum}
          stroke={ink}
          strokeWidth="1.6"
          d="M35-45L43-60L49-46Z"
        />
      )}
      <path
        stroke={ink}
        strokeWidth="1.6"
        strokeLinecap="round"
        d="M-56 13h20M-28 13h24M4 13h14M26 13h26M-40 18h14M10 18h20"
      />
    </svg>
  );
}

/** The wind in the corner. Old charts always had one, and it never helped. */
export function Wind({ face }: { face: number }) {
  return (
    <svg viewBox="-60 -60 120 120" aria-hidden="true">
      <g transform={`rotate(${face})`}>
        <g
          stroke={ink}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <path
            fill={paper}
            d="M-6 40Q-24 48-34 34Q-52 32-48 14Q-60 0-46-12Q-48-32-28-32Q-18-50 2-40Q18-48 24-32Q30-24 22-20L0 30Z"
          />
          <path
            fill="#e8bd98"
            d="M20-24Q28-18 26-6Q30-2 38 0L36 5Q40 7 37 10Q40 14 35 17Q24 36 2 30Q-20 26-22 4Q-22-18-2-24Q12-30 20-24Z"
          />
          <path fill="none" d="M10 6Q22 0 26 12Q24 24 10 20" />
          <path fill="none" d="M6-10Q12-16 18-10M8-4q5-3 9 0" />
          <path
            fill="none"
            d="M-30-20q8-8 14 0M-38 0q6-8 12 0M-32 20q6-8 12 0M-8-34q8-5 14 0"
          />
        </g>
        <circle cx="13" cy="-4.5" r="2" fill={ink} />
        <g
          className="ft-breath"
          stroke={ink}
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M44 3Q50 0 58 1M44 9H60M43 15Q50 18 57 17" />
        </g>
      </g>
    </svg>
  );
}

const puff = (r: number, n: number, bump: number, flat = 0.86) => {
  const p = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const wave = 1 + (i % 3 === 0 ? 0.07 : i % 3 === 1 ? -0.05 : 0);
    return [Math.cos(a) * r * wave, Math.sin(a) * r * flat * wave] as const;
  });
  return `M${p[0]![0].toFixed(1)} ${p[0]![1].toFixed(1)}${p
    .map((_, i) => {
      const [x, y] = p[(i + 1) % n]!;
      return `A${bump} ${bump * 0.86} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join("")}Z`;
};
/** Four sheets of fog. The page lets each one arrive a little later. */
export const sheets: readonly ReactNode[] = [
  <path key="0" fill="#e6e9dc" opacity=".55" d={puff(124, 13, 32)} />,
  <path key="1" fill="#e3e6da" d={puff(111, 11, 34)} />,
  <path
    key="2"
    fill="#eff0e4"
    d={puff(90, 9, 34)}
    transform="translate(-8 -8)"
  />,
  <g key="3">
    <path fill="#faf8ec" d={puff(60, 7, 31)} transform="translate(-16 -16)" />
    <path
      fill="none"
      stroke="#8fa6ab"
      strokeWidth="2.2"
      strokeLinecap="round"
      d="M-80-6q11-13 24-4t22-4M-26 46q13-11 26-2t26-6M44-14q11-11 24-2M-36-54q11-9 22-2t20-6M54 26q9-7 18-2M-72 30q8-6 16-1"
    />
  </g>,
];
