import { Board, cream, Vera } from "./game-lobby-cast";
import "./cover.css";

/** Red or cream, where it is in the air, and how far it has turned. */
const flying = [
  [true, 78, 62, 40, 0.75],
  [false, 74, 150, -25, 0.5],
  [false, 262, 58, 30, 0.6],
  [true, 318, 92, -35, 0.85],
  [false, 344, 158, 20, 0.45],
  [true, 58, 212, 12, 0.5],
  [true, 262, 136, -20, 0.55],
] as const;

export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="gl-cover"
    >
      <rect fill="#55643a" width="400" height="300" />
      <svg x="26" y="16" width="360" height="339">
        <Vera face="struck" lookX={4} lookY={4} cup="up" />
      </svg>
      <path fill="#333e24" d="M0 262H400V300H0Z" />
      <path fill="#94683a" d="M28 216L376 194L384 268L36 284Z" />
      <path
        d="M31 239L378 217M34 262L381 243"
        stroke="#7f572e"
        strokeWidth="4"
      />
      <g transform="translate(98 190) rotate(-14)">
        <svg width="200" height="181" overflow="visible">
          <Board />
        </svg>
      </g>
      <g className="gl-cover-discs">
        {flying.map(([red, x, y, turn, flat]) => (
          <g
            key={`${x} ${y}`}
            transform={`translate(${x} ${y}) rotate(${turn}) scale(1 ${flat})`}
          >
            <circle fill={red ? "#cf5a44" : cream} r="19" />
            <circle
              fill="none"
              stroke={red ? "#a8432f" : "#d8c394"}
              strokeWidth="3"
              r="11.5"
            />
          </g>
        ))}
      </g>
    </svg>
  );
}
