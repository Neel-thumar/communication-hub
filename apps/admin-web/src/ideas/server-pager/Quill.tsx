import { useId } from "react";

/**
 * The bird: a secretary bird, because she is one. She is the script. Drawn in
 * a 170 by 330 box, looking left, feet at 330; the pen's tip is at x = 4.
 */
const ink = "#17332c";
const grey = "#e9ece4";
const wing = "#aab8b1";
const leg = "#d98a5f";

/** Bird units for one percent. */
export const STEP = 2.1;

export function Quill({
  value = 71,
  asleep = false,
  stomps = 0,
  minute = 0,
}: {
  value?: number;
  asleep?: boolean;
  stomps?: number;
  minute?: number;
}) {
  const clip = useId();
  // Her neck comes out of the body as far as the chart needs; the clip hides the rest.
  const up = asleep ? 76 : Math.max(38, value) * STEP;
  return (
    <svg viewBox="0 0 170 330" className="sp-quill" aria-hidden="true">
      {/* Tail */}
      <path d="M112 196l52 92-14 4-52-72z" fill={wing} />
      <path d="M152 268l12 20-14 4-8-14z" fill={ink} />
      <clipPath id={clip}>
        <path d="M-40-80h260v290H-40z" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <g className="sp-neck" style={{ transform: `translateY(${-up}px)` }}>
          <g key={minute} className="sp-write">
            {/* Crest: her other pens. */}
            <g className="sp-crest" fill={ink}>
              <path d="M92 214q34-22 62-14-4 14-24 14t-38 8z" />
              <path d="M92 222q36-10 60 8-8 12-26 4t-34-4z" />
              <path d="M90 230q32 4 44 26-12 8-24-6t-22-12z" />
              <path d="M88 208q22-34 48-38 2 14-16 24t-28 22z" />
            </g>
            <path d="M66 232q0-20 18-20t18 24l4 200H58z" fill={grey} />
            <ellipse cx="74" cy="222" rx="28" ry="23" fill={grey} />
            <path d="M50 214q22-14 40-2 4 18-14 24-20 2-28-8z" fill="#e2703a" />
            {asleep ? (
              <path
                d="M62 222q9 8 18 0"
                stroke={ink}
                strokeWidth="4"
                fill="none"
                strokeLinecap="round"
              />
            ) : (
              <>
                <circle cx="71" cy="221" r="7" fill={ink} />
                <circle cx="68.500" cy="218.500" r="2.300" fill="#fff" />
                <path
                  d="M78 214l9-6M79 219l11-2M62 214h17"
                  stroke={ink}
                  strokeWidth="3.500"
                  strokeLinecap="round"
                />
              </>
            )}
            <path d="M52 216q-20 0-22 20 10-6 22-4z" fill="#5f716b" />
            {!asleep && (
              <>
                <path
                  d="M52 228L14 240"
                  stroke="#c9564a"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
                <path d="M15 236l-11 7 13 1z" fill={ink} />
              </>
            )}
          </g>
        </g>
      </g>
      {/* Legs, with black breeches */}
      <g
        stroke={leg}
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <path d="M112 250v74M100 326h22" />
      </g>
      <path d="M94 226h34l-8 48h-16z" fill={ink} />
      <g key={stomps} className={stomps ? "sp-stomp" : undefined}>
        <path
          d="M82 250l-4 74M64 326h24"
          stroke={leg}
          strokeWidth="7"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M62 226h36l-10 48H72z" fill={ink} />
      </g>
      <path
        d="M50 190q-2-34 34-36 40 0 52 36 6 34-24 46-58 6-62-46z"
        fill={grey}
      />
      <path d="M80 176q34-14 60 26 6 20-10 26-44 0-50-52z" fill={wing} />
      <path d="M104 214q24 2 32-6-2 16-14 20z" fill={ink} />
      {/* A nurse's watch: once a minute. */}
      <path d="M66 184v12" stroke={ink} strokeWidth="3" />
      <circle
        cx="66"
        cy="204"
        r="9"
        fill="#fff"
        stroke="#b08d4f"
        strokeWidth="4"
      />
      <path d="M66 199v5h4" stroke={ink} strokeWidth="2.500" fill="none" />
      {/* The bell she steps on. */}
      <g>
        <path d="M14 322a20 18 0 0 1 40 0z" fill="#b08d4f" />
        <path d="M10 322h48v8H10z" fill={ink} />
        <circle cx="34" cy="301" r="4.500" fill={ink} />
      </g>
    </svg>
  );
}
