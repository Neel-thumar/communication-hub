export const ink = "#2a160c";
export const white = "#fbf4e6";

export type Expression =
  | "smug"
  | "glad"
  | "sly"
  | "worried"
  | "stunned"
  | "asleep"
  | "shocked"
  | "suspicious"
  | "soft"
  | "laughing";

/** Brows and mouth for eyes at x = -19 and 19, y = 0. */
const lines: Record<Expression, readonly [brows: string, mouth: string]> = {
  smug: ["M-28 -18L-10 -20M9 -23Q18 -31 28 -24", "M-10 28Q4 32 12 21"],
  glad: ["M-28 -21Q-19 -27 -10 -21M10 -21Q19 -27 28 -21", ""],
  sly: ["M-28 -16L-10 -20M10 -24Q18 -32 28 -26", "M-12 26Q2 32 13 23"],
  worried: ["M-29 -17L-12 -24M29 -17L12 -24", "M-12 28q6 -6 12 0t12 0"],
  stunned: ["M-28 -26H-10M10 -26H28", "M-7 27H7"],
  asleep: ["M-27 -14H-12M12 -14H27", "M-8 26Q0 31 8 26"],
  shocked: ["M-28 -27Q-19 -35 -10 -29M10 -29Q19 -35 28 -27", ""],
  suspicious: ["M-29 -21L-9 -14M29 -21L9 -14", "M-11 28L11 25"],
  soft: ["M-28 -20Q-19 -26 -10 -23M10 -23Q19 -26 28 -20", "M-12 23Q0 34 12 23"],
  laughing: ["M-28 -23Q-19 -31 -10 -24M10 -24Q19 -31 28 -23", ""],
};

/** One face for the whole family; `s` scales it, the mood does the rest. */
export function Face({
  x,
  y,
  s = 1,
  mood,
  look = [2, 0],
  brow = ink,
  mouth = true,
}: {
  x: number;
  y: number;
  s?: number;
  mood: Expression;
  look?: readonly [number, number];
  /** "none": he had eyebrows a moment ago. */
  brow?: string;
  mouth?: boolean;
}) {
  const [brows, lips] = lines[mood];
  const closed = mood === "asleep" || mood === "laughing";
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {closed ? (
        <path
          fill="none"
          stroke={ink}
          strokeWidth="5"
          strokeLinecap="round"
          d={
            mood === "asleep"
              ? "M-28 0Q-19 8 -10 0M10 0Q19 8 28 0"
              : "M-28 4Q-19 -8 -10 4M10 4Q19 -8 28 4"
          }
        />
      ) : (
        [-19, 19].map((ex) => (
          <g key={ex}>
            <ellipse cx={ex} cy="0" rx="12" ry="14" fill={white} />
            <circle
              cx={ex + look[0]}
              cy={look[1]}
              r={mood === "shocked" ? 5.5 : 7}
              fill={ink}
            />
            <circle
              cx={ex + look[0] + 2.3}
              cy={look[1] - 2.6}
              r="2.2"
              fill={white}
            />
          </g>
        ))
      )}
      {brow !== "none" && (
        <path
          fill="none"
          stroke={brow}
          strokeWidth="5"
          strokeLinecap="round"
          d={brows}
        />
      )}
      {mouth &&
        (lips ? (
          <path
            fill="none"
            stroke={ink}
            strokeWidth="5"
            strokeLinecap="round"
            d={lips}
          />
        ) : mood === "shocked" ? (
          <ellipse cx="0" cy="30" rx="7" ry="9" fill={ink} />
        ) : (
          <path fill={ink} d="M-14 21H14A14 14 0 0 1 -14 21Z" />
        ))}
    </g>
  );
}

/** In a 150 x 145 box; used in her chair and, smaller, at the lake. */
export function GranHead({
  mood,
  look,
}: {
  mood: Expression;
  look: readonly [number, number];
}) {
  return (
    <>
      <circle cx="75" cy="16" r="21" fill="#e9e2d4" />
      <path
        fill="none"
        stroke="#cfc5b2"
        strokeWidth="4"
        strokeLinecap="round"
        d="M64 12Q75 2 86 12M62 20Q75 10 88 20"
      />
      <circle cx="75" cy="76" r="55" fill="#efc49f" />
      <path
        fill="#e9e2d4"
        d="M18 84Q8 26 75 22T132 84Q134 100 124 98Q126 58 92 50Q62 62 30 56Q24 76 28 98Q18 100 18 84Z"
      />
      <circle cx="37" cy="104" r="9" fill="#e39c80" />
      <circle cx="113" cy="104" r="9" fill="#e39c80" />
      <Face x={75} y={80} mood={mood} look={look} brow="#b9ae98" />
      <g fill="none" stroke="#3f7473" strokeWidth="5">
        <circle cx="54" cy="81" r="19.5" />
        <circle cx="96" cy="81" r="19.5" />
        <path
          strokeLinecap="round"
          d="M73.5 79Q75 76 76.5 79M34 78L22 74M116 78L128 74"
        />
      </g>
    </>
  );
}

/** Also the one with its head in your lens, larger. */
export function GooseHead({ cross }: { cross: boolean }) {
  return (
    <>
      <circle cx="0" cy="0" r="23" fill={white} />
      <path fill="#d9853b" d="M-13 6Q0 -3 13 6Q17 20 0 27Q-17 20 -13 6Z" />
      <path
        fill="none"
        strokeLinecap="round"
        stroke="#a85f22"
        strokeWidth="2.6"
        d="M-12 13Q0 20 12 13M-3 6v2M3 6v2"
      />
      <circle cx="-9" cy="-5" r="4.4" fill={ink} />
      <circle cx="9" cy="-5" r="4.4" fill={ink} />
      <circle cx="-7.7" cy="-6.5" r="1.4" fill={white} />
      <circle cx="10.3" cy="-6.5" r="1.4" fill={white} />
      <path
        fill="none"
        strokeLinecap="round"
        stroke={ink}
        strokeWidth="3.4"
        d={
          cross
            ? "M-18 -16L-5 -10M18 -16L5 -10"
            : "M-17 -13L-6 -13M17 -13L6 -13"
        }
      />
    </>
  );
}
