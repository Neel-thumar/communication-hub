export type Pose = "waits" | "reads" | "goes" | "files" | "proud";

const fur = "#4a4453";
const dark = "#353040";
const pink = "#e39a8c";
const claw = "#f6e3cf";
const wool = "#c25b3f";
const card = "#f7ebc9";

/** A digging hand, palm forward, thumb up. Origin: the wrist. */
function Hand() {
  return (
    <>
      <path
        d="M-24-12l-13-7M-27-2l-15-1M-25 9l-14 5M-14-18l-7-13"
        stroke={claw}
        strokeWidth="7"
        strokeLinecap="round"
      />
      <ellipse cx="-13" cy="-1" rx="18" ry="17" fill={pink} />
    </>
  );
}

function Card() {
  return (
    <>
      <path d="M-26-17h52v34h-52z" fill={card} />
      <path
        d="M-18-7h34M-18 1h26M-18 9h30"
        stroke="#8a6a48"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </>
  );
}

/**
 * The librarian, 170x200, looking left. He digs for a living, reads for love,
 * and owns two pairs of glasses because he can't find the first one.
 */
export function Mole({ pose }: { pose: Pose }) {
  const up = pose === "proud";
  const holds = pose === "reads" || pose === "goes";
  return (
    <svg viewBox="0 0 170 200" className="sb-mole" aria-hidden="true">
      <g key={pose} className={`sb-pose sb-${pose}`}>
        <path
          d="M78 178h-24q-12 0-12 12h36zM118 178h-24q-12 0-12 12h36z"
          fill={pink}
        />
        {/* The far arm. */}
        {up ? (
          <>
            <path
              d="M58 118Q30 96 34 58"
              stroke={dark}
              strokeWidth="22"
              strokeLinecap="round"
              fill="none"
            />
            <g transform="translate(34 50) rotate(72)">
              <Hand />
            </g>
          </>
        ) : null}
        <path
          d="M42 168q-12-92 40-124 54-18 66 50 6 48-6 74-14 18-52 18-40 0-48-18z"
          fill={fur}
        />
        {/* A waistcoat that was knitted for somebody longer. */}
        <path
          d="M46 122q42 16 98-6 4 34-4 54-18 14-50 14-34 0-44-14-4-26 0-48z"
          fill={wool}
        />
        <path
          d="M45 146q44 14 100-4M46 160q44 12 96-2"
          stroke="#e08a63"
          strokeWidth="6"
          fill="none"
        />
        <path
          d="M76 138h.1M75 154h.1M77 169h.1"
          stroke={card}
          strokeWidth="8"
          strokeLinecap="round"
        />
        {/* Snout to the left, and a nose that got there first. */}
        <path d="M62 62Q24 66 14 86q6 20 50 18z" fill={fur} />
        <path
          d="M22 96q16 9 34 3"
          stroke={dark}
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M26 88l-14 9M28 93l-9 13"
          stroke={dark}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <g className="sb-nose">
          <circle cx="13" cy="80" r="10.5" fill={pink} />
          <circle cx="10" cy="77" r="3" fill="#fff" opacity="0.7" />
        </g>
        {/* Reading glasses, square and thick. */}
        {up ? (
          <path
            d="M46 72q8-9 15 0M74 70q9-9 17 0"
            stroke={claw}
            strokeWidth="4.5"
            strokeLinecap="round"
            fill="none"
          />
        ) : (
          <>
            <path d="M40 58h25v24H40zM70 56h28v25H70z" fill="#dff0e8" />
            <circle
              cx={pose === "waits" ? 53 : 49}
              cy="71"
              r="4.5"
              fill="#1c1822"
            />
            <circle
              cx={pose === "waits" ? 85 : 80}
              cy="70"
              r="4.5"
              fill="#1c1822"
            />
          </>
        )}
        <path
          d="M40 58h25v24H40zM70 56h28v25H70zM65 68h5M98 66l26-3"
          stroke={claw}
          strokeWidth="4.5"
          strokeLinejoin="round"
          fill="none"
        />
        {/* The other pair, exactly where he won't look. */}
        <path
          d="M60 34l22-7 5 14-22 7zM88 25l22-5 4 14-21 6zM83 32l6-2"
          fill="#8fb7a4"
          stroke="#dba850"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M128 62q8-2 8 8"
          stroke={dark}
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />

        {/* The near arm. */}
        {up ? (
          <>
            <path
              d="M128 122q30-20 24-66"
              stroke={dark}
              strokeWidth="24"
              strokeLinecap="round"
              fill="none"
            />
            <g transform="translate(152 50) rotate(100)">
              <Hand />
            </g>
          </>
        ) : holds ? (
          <>
            <path
              d="M118 126q-24 26-58 4"
              stroke={dark}
              strokeWidth="24"
              strokeLinecap="round"
              fill="none"
            />
            <g transform="translate(40 118) rotate(-10)">
              <Card />
            </g>
            <g transform="translate(66 130)">
              <Hand />
            </g>
          </>
        ) : pose === "files" ? (
          <>
            <path
              d="M118 126Q80 146 44 122"
              stroke={dark}
              strokeWidth="24"
              strokeLinecap="round"
              fill="none"
            />
            <g transform="translate(40 120)">
              <Hand />
            </g>
          </>
        ) : (
          <>
            <path
              d="M126 124q8 34-28 30"
              stroke={dark}
              strokeWidth="24"
              strokeLinecap="round"
              fill="none"
            />
            <g transform="translate(102 154)">
              <Hand />
            </g>
          </>
        )}
      </g>
    </svg>
  );
}
