import { memo } from "react";
import { COLS, ROWS } from "./game";

/* All memoised: during a replay ten lines a second go by, and these big
   drawings mostly stay the same.

   Everything on and behind the table is drawn on one grid: 100 units are one
   board cell, and 0 0 is the board's top left corner. */
export const ink = "#1f2414";
export const cream = "#f8eed8";
const skin = "#e6b594";
const wool = "#8b7ea3";
const woolDark = "#75688f";
const silver = "#d9d5c8";
const frame = "#7a2f3d";

export type Face =
  | "amused"
  | "thinking"
  | "innocent"
  | "stern"
  | "smug"
  | "sour"
  | "struck"
  | "fed"
  | "reading";

const brows: Record<Face, string> = {
  amused: "M208 -212q18 -12 38 -5M300 -222q22 -10 40 6",
  thinking: "M208 -208q18 -8 38 0M302 -224q20 -12 40 2",
  innocent: "M208 -224q18 -14 38 -4M302 -228q20 -10 40 4",
  stern: "M206 -214l40 14M344 -214l-40 14",
  smug: "M208 -204q18 -6 38 0M300 -224q20 -14 40 2",
  sour: "M208 -206h38M302 -222q20 -12 40 4",
  struck: "M206 -226q20 -12 40 -2M304 -228q20 -10 40 2",
  fed: "M208 -216q18 -12 38 -4M302 -220q20 -8 40 4",
  reading: "M208 -214q18 -10 38 -4M302 -218q20 -8 40 4",
};
const mouths: Record<Face, string> = {
  amused: "M252 -96q24 14 46 -4",
  thinking: "M260 -88h20q10 0 14 -8",
  innocent: "M266 -94a9 9 0 1 0 18 0a9 9 0 1 0 -18 0",
  stern: "M254 -90h42",
  smug: "M250 -96q30 20 52 -12",
  sour: "M256 -88h30q8 0 12 -4",
  struck: "M256 -90h38",
  fed: "M252 -98q24 22 46 0",
  reading: "M256 -94q20 6 38 -2",
};

/** The other side of the table. `lookX` and `lookY` move her eyes, in units. */
export const Vera = memo(function Vera({
  face,
  lookX,
  lookY,
  cup,
}: {
  face: Face;
  lookX: number;
  lookY: number;
  /** Where the cup is: on the table or safe in the air. */
  cup: "down" | "up";
}) {
  return (
    <svg viewBox="-160 -300 1020 960" className="gl-vera" aria-hidden="true">
      {/* the body, which you mostly see through the holes */}
      <path
        fill={wool}
        d="M-20 600C-40 330 0 70 170 0C230 -24 330 -24 390 0C560 70 640 330 620 600Z"
      />
      <path
        d="M96 600C90 470 96 300 122 190M508 600C514 470 508 300 482 190"
        fill="none"
        stroke={woolDark}
        strokeWidth="12"
      />
      <path fill={skin} d="M222 -70H330V-10Q276 40 222 -10Z" />
      <path
        fill={cream}
        d="M206 -22Q244 34 274 40Q250 74 214 66Q184 40 180 -4ZM346 -22Q308 34 274 40Q300 74 336 66Q366 40 370 -4Z"
      />
      <path d="M274 50V600" stroke={woolDark} strokeWidth="8" />
      {[120, 220, 320, 420, 520].map((y) => (
        <g key={y}>
          <circle fill={cream} cx="274" cy={y} r="15" />
          <path
            d={`M269 ${y}h.1M279 ${y}h.1`}
            stroke={woolDark}
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>
      ))}

      {cup === "down" ? (
        <g>
          <path
            d="M20 300C-50 380 -46 470 -56 562"
            fill="none"
            stroke={wool}
            strokeWidth="76"
            strokeLinecap="round"
          />
          <Cup x={-92} y={513} />
          <path
            d="M-60 572q-26 2 -40 -8M-58 554q-26 0 -42 -10"
            stroke={skin}
            strokeWidth="19"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      ) : (
        <g className="gl-cup-up" transform="translate(52 0)">
          <path
            d="M110 130C50 190 10 110 4 -10"
            fill="none"
            stroke={wool}
            strokeWidth="76"
            strokeLinecap="round"
          />
          <Cup x={-26} y={-104} />
          <path
            d="M6 -52q-24 2 -40 -8M8 -68q-24 0 -42 -10"
            stroke={skin}
            strokeWidth="19"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      )}

      <g className="gl-head">
        <path
          fill={silver}
          d="M230 -262a45 25 0 1 1 90 0ZM160 -140C140 -230 206 -272 276 -272S410 -230 390 -140C386 -104 366 -96 350 -110H200C182 -96 164 -104 160 -140Z"
        />
        <path
          d="M248 -270q26 10 52 0"
          fill="none"
          stroke="#b9b4a4"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          fill={skin}
          d="M186 -160C186 -224 222 -244 276 -244S364 -224 364 -160C364 -86 326 -48 276 -48S186 -86 186 -160Z"
        />
        <path
          fill={silver}
          d="M182 -168C186 -236 226 -256 300 -250C262 -236 214 -226 182 -168ZM368 -168C366 -226 340 -250 290 -252C322 -238 350 -216 368 -168Z"
        />
        <path
          fill="#d98f7c"
          d="M200 -112a18 11 0 1 0 36 0a18 11 0 1 0 -36 0M316 -112a18 11 0 1 0 36 0a18 11 0 1 0 -36 0"
          opacity=".6"
        />
        {/* earrings: one of each */}
        <circle fill="#cf5a44" cx="178" cy="-98" r="12" />
        <circle fill={cream} cx="372" cy="-98" r="12" />
        <path
          d="M276 -146q-12 26 2 28"
          fill="none"
          stroke="#c08663"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <g fill={cream} stroke={frame} strokeWidth="8">
          <circle cx="229" cy="-164" r="33" />
          <circle cx="321" cy="-164" r="33" />
        </g>
        <path
          d="M262 -168q13 -8 26 0M196 -168l-14 -4M354 -168l14 -4"
          fill="none"
          stroke={frame}
          strokeWidth="8"
        />
        <g className="gl-blink">
          <g
            className="gl-pupils"
            style={{ transform: `translate(${lookX}px, ${lookY}px)` }}
          >
            {[229, 321].map((x) => (
              <g key={x}>
                <circle fill={ink} cx={x} cy="-164" r="13" />
                <circle fill={cream} cx={x + 4} cy="-169" r="4" />
              </g>
            ))}
          </g>
        </g>
        <path
          d={brows[face]}
          fill="none"
          stroke="#9c9684"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path
          d={mouths[face]}
          fill={face === "innocent" ? ink : "none"}
          stroke="#8a3b36"
          strokeWidth="7"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
});

const Cup = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path
      d="M-26 18q-30 0 -26 26t30 18"
      fill="none"
      stroke={cream}
      strokeWidth="10"
    />
    <path fill={cream} d="M-30 0H42V50Q42 82 6 82T-30 50Z" />
    <path stroke="#cf5a44" strokeWidth="9" d="M-30 24H42" />
  </g>
);

/** Her playing arm, drawn around the column it reaches for. */
export const Arm = memo(() => (
  <svg viewBox="-60 -130 200 820" className="gl-arm-art" aria-hidden="true">
    <path
      d="M54 40C60 260 40 460 30 690"
      fill="none"
      stroke={woolDark}
      strokeWidth="74"
    />
    <path
      d="M50 24L54 48"
      stroke={cream}
      strokeWidth="80"
      strokeLinecap="butt"
    />
    <path
      d="M52 14C54 -20 46 -34 30 -44"
      fill="none"
      stroke={skin}
      strokeWidth="50"
      strokeLinecap="round"
    />
    <g className="gl-arm-disc">
      <circle fill={cream} cx="0" cy="-75" r="46" />
      <circle
        fill="none"
        stroke="#d8c394"
        strokeWidth="6"
        cx="0"
        cy="-75"
        r="29"
      />
    </g>
    <path
      d="M44 -42Q30 -62 8 -58M52 -24Q36 -34 14 -34"
      fill="none"
      stroke={skin}
      strokeWidth="18"
      strokeLinecap="round"
    />
    <path
      d="M12 -58h.1"
      stroke="#b8606a"
      strokeWidth="12"
      strokeLinecap="round"
    />
  </svg>
));

const cells = Array.from({ length: COLS * ROWS }, (_, i) => ({
  x: 70 + (i % COLS) * 100,
  y: 70 + Math.floor(i / COLS) * 100,
}));
const hole = ({ x, y }: { x: number; y: number }) =>
  `M${x - 41} ${y}a41 41 0 1 0 82 0a41 41 0 1 0 -82 0Z`;

/** The grid. The holes are real: whatever is behind it shows. */
export const Board = memo(() => (
  <svg viewBox="0 0 740 670" className="gl-board-art" aria-hidden="true">
    <path
      d="M-14 666L8 622H70L74 666ZM754 666L732 622H670L666 666Z"
      fill="#1b2417"
    />
    <path
      fill="#26331f"
      fillRule="evenodd"
      d={`M26 0H714A26 26 0 0 1 740 26V614A26 26 0 0 1 714 640H26A26 26 0 0 1 0 614V26A26 26 0 0 1 26 0Z${cells.map(hole).join("")}`}
    />
    <path
      fill="none"
      stroke="#3f5232"
      strokeWidth="5"
      d={cells.map(hole).join("")}
    />
    <path
      d="M28 9H712"
      stroke="#4d623e"
      strokeWidth="8"
      strokeLinecap="round"
    />
  </svg>
));

/** What nobody was meant to see. One scratch for every flip. */
export const Underside = memo(({ flips }: { flips: number }) => (
  <svg
    viewBox="0 0 1100 480"
    preserveAspectRatio="none"
    className="gl-underside"
    aria-hidden="true"
  >
    <rect fill="#94683a" width="1100" height="480" rx="10" />
    <path
      d="M0 120H1100M0 240H1100M0 360H1100"
      stroke="#7f572e"
      strokeWidth="5"
    />
    <path fill="#7f572e" d="M90 60H1010V96H90ZM90 384H1010V420H90Z" />
    {[
      [60, 34],
      [952, 34],
      [60, 358],
      [952, 358],
    ].map(([x, y]) => (
      <g key={`${x} ${y}`}>
        <rect fill="#5f3f1f" x={x} y={y} width="88" height="88" rx="8" />
        <rect
          fill="#b3834c"
          x={x! + 14}
          y={y! + 14}
          width="60"
          height="60"
          rx="5"
        />
      </g>
    ))}
    {/* her emergency discs */}
    {[600, 676, 752].map((x) => (
      <g key={x}>
        <circle fill={cream} cx={x} cy="180" r="42" />
        <circle
          fill="none"
          stroke="#d8c394"
          strokeWidth="6"
          cx={x}
          cy="180"
          r="27"
        />
      </g>
    ))}
    <path fill="#e4d6a6" d="M536 166L818 158V188L536 198Z" opacity=".92" />
    <path fill="#d98a9a" d="M452 306q8 -20 28 -14t24 18t-20 20t-32 -24Z" />
    <g stroke="#f0d9ac" strokeWidth="7" strokeLinecap="round" fill="none">
      {Array.from({ length: Math.min(flips, 20) }, (_, i) => {
        const x = 210 + Math.floor(i / 5) * 78 + (i % 5) * 14;
        return i % 5 === 4 ? (
          <path key={i} d={`M${x - 66} 196L${x - 2} 158`} />
        ) : (
          <path key={i} d={`M${x} 150l${(i % 3) - 1} 54`} />
        );
      })}
    </g>
  </svg>
));

export const Cake = memo(({ bites }: { bites: number }) => (
  <svg viewBox="0 0 170 110" className="gl-cake-art" aria-hidden="true">
    <ellipse fill="#8a6234" cx="85" cy="92" rx="80" ry="16" />
    <ellipse fill={cream} cx="85" cy="84" rx="80" ry="18" />
    <ellipse fill="#e3d3ab" cx="85" cy="82" rx="56" ry="10" />
    {bites > 0 && (
      <g>
        <path
          fill="#b5713f"
          d={
            bites === 3
              ? "M34 78V34H136V78Q86 92 34 78Z"
              : bites === 2
                ? "M34 78V34H94Q90 46 100 54Q94 66 104 81Q66 88 34 78Z"
                : "M34 78V34H58Q56 46 66 54Q60 68 70 83Q50 84 34 78Z"
          }
        />
        <path
          fill="none"
          stroke={cream}
          strokeWidth="8"
          d={`M34 56H${[0, 62, 96, 136][bites]}`}
        />
        <path
          fill="#cf5a44"
          d={`M30 40Q30 20 48 20H${[0, 54, 88, 122][bites]}Q${[0, 64, 100, 140][bites]} 20 ${[0, 62, 98, 140][bites]} 40Z`}
        />
        <circle fill="#7a2f3d" cx="48" cy="14" r="11" />
      </g>
    )}
    {bites === 0 && (
      <path
        d="M66 82h.1M84 86h.1M96 80h.1M108 85h.1"
        stroke="#b5713f"
        strokeWidth="6"
        strokeLinecap="round"
      />
    )}
  </svg>
));

/** Your own hand on the edge of the table. Mirrored for the other one. */
export const Hand = memo(() => (
  <svg viewBox="0 0 150 130" className="gl-hand-art" aria-hidden="true">
    <path fill="#cf5a44" d="M18 130L26 88H124L134 130Z" />
    <path fill="#a8432f" d="M22 84H128V102H22Z" />
    <path
      fill="#a9704b"
      d="M30 88C24 50 30 34 52 32L58 14Q64 0 76 4T84 22L82 40C116 34 126 56 122 88Z"
    />
    <path
      d="M58 34Q66 40 80 40"
      fill="none"
      stroke="#8a5636"
      strokeWidth="5"
      strokeLinecap="round"
    />
    <path fill="#e0b08d" d="M62 14q4 -8 11 -6t6 11q-9 4 -17 -5Z" />
  </svg>
));
