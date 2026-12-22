const ink = "#2a1318";
const white = "#fbf4ee";

type Face = "fine" | "miffed" | "asleep";

/** Two eyes and a mouth, in the same hand as backup-agent. */
function Features({
  x,
  y,
  gap = 38,
  face,
  look = [2, -4],
  mood,
}: {
  x: number;
  y: number;
  gap?: number;
  face: Face;
  look?: [number, number];
  /** What it looks like when all is well. */
  mood?: "eager" | "dry" | "smug";
}) {
  const eyes = [x - gap / 2, x + gap / 2];
  const [dx, dy] = face === "miffed" ? [0, 4] : look;
  return (
    <>
      {face !== "asleep" &&
        eyes.map((ex) => (
          <g key={ex}>
            <ellipse fill={white} cx={ex} cy={y} rx="12" ry="14" />
            <g className="features-pupil loop">
              <circle fill={ink} cx={ex + dx} cy={y + dy} r="7" />
              <circle
                fill={white}
                cx={ex + dx + 2.3}
                cy={y + dy - 2.6}
                r="2.2"
              />
            </g>
          </g>
        ))}
      <g
        fill="none"
        stroke={ink}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {face === "asleep" && (
          <path d={eyes.map((ex) => `M${ex - 10} ${y}q10 9 20 0`).join("")} />
        )}
        {face === "miffed" ? (
          <path
            d={`M${x - gap / 2 - 11} ${y - 21}l20 5M${x + gap / 2 + 11} ${y - 21}l-20 5M${x - 9} ${y + 29}h18`}
          />
        ) : (
          <path
            d={
              face === "asleep" || !mood
                ? `M${x - 9} ${y + 25}q9 9 18 0`
                : mood === "dry"
                  ? `M${eyes[0]! - 8} ${y - 19}l15 -4M${eyes[1]! + 8} ${y - 19}l-15 -4M${x - 9} ${y + 28}q5 -5 9 0t9 0`
                  : `M${x - 9} ${y + 27}q12 3 19 -7M${eyes[1]! - 9} ${y - 22}q9 -8 19 -2`
            }
            opacity={mood === "eager" && face === "fine" ? 0 : 1}
          />
        )}
      </g>
      {mood === "eager" && face === "fine" && (
        <path fill={ink} d={`M${x - 13} ${y + 21}h26a13 13 0 0 1 -26 0Z`} />
      )}
    </>
  );
}

const Legs = ({ color }: { color: string }) => (
  <>
    <path
      d="M58 136V162M102 136V162"
      stroke={color}
      strokeWidth="13"
      strokeLinecap="round"
    />
    <path
      d="M46 166h18M96 166h18"
      stroke={ink}
      strokeWidth="9"
      strokeLinecap="round"
    />
  </>
);

/** `n` is the number of attempts: a new one restarts the little jump. */
export function Bell({ face, n }: { face: Face; n: number }) {
  return (
    <svg viewBox="0 0 160 170" className="features-body">
      <Legs color="#c98f2e" />
      <g key={n} className={face === "fine" ? "features-ring" : undefined}>
        <rect fill="#dba43f" x="30" y="10" width="100" height="136" rx="34" />
        <Features x={80} y={50} face={face} mood="eager" />
        <circle fill="#b87f22" cx="80" cy="115" r="19" />
        <circle fill={white} cx="80" cy="113" r="14" />
      </g>
    </svg>
  );
}

export function Plant({ face, n }: { face: Face; n: number }) {
  return (
    <svg viewBox="0 0 160 170" className="features-body">
      <Legs color="#a9563a" />
      <g
        className="features-leaves"
        data-wilted={face === "miffed" || undefined}
      >
        <g key={n} className={face === "fine" ? "features-rustle" : undefined}>
          <path
            fill="#5f7f55"
            d="M80 70C76 44 60 30 34 28C36 54 52 68 80 70ZM80 70C84 40 100 24 130 22C128 50 110 68 80 70Z"
          />
          <path
            fill="#78996a"
            d="M80 72C64 52 64 22 82-6C100 22 98 52 80 72Z"
          />
        </g>
      </g>
      <path
        fill="#bd6748"
        d="M38 74H122L114 138A10 10 0 0 1 104 147H56A10 10 0 0 1 46 138Z"
      />
      <rect fill="#a9563a" x="30" y="62" width="100" height="18" rx="7" />
      <Features x={80} y={104} face={face} mood="dry" />
    </svg>
  );
}

export function Toaster({ face, n }: { face: Face; n: number }) {
  return (
    <svg viewBox="0 0 160 170" className="features-body">
      <Legs color="#71858f" />
      <g key={n} className={face === "fine" ? "features-pop" : undefined}>
        <path
          fill="#a8683a"
          d="M50 28a12 12 0 0 1 8-20H102a12 12 0 0 1 8 20V80H50Z"
        />
        <path
          fill="#e9c48f"
          d="M57 28a7 7 0 0 1 4-13H99a7 7 0 0 1 4 13V80H57Z"
        />
      </g>
      <path
        fill="#8fa3ad"
        d="M48 46H112A34 34 0 0 1 146 80V138A9 9 0 0 1 137 147H23A9 9 0 0 1 14 138V80A34 34 0 0 1 48 46Z"
      />
      <path d="M44 52H116" stroke={ink} strokeWidth="7" strokeLinecap="round" />
      <rect fill={ink} x="144" y="84" width="13" height="20" rx="5" />
      <Features x={80} y={90} face={face} mood="smug" />
    </svg>
  );
}

export const PhoneFace = ({ face }: { face: Face }) => (
  <svg viewBox="40 0 80 58" className="features-phone-face">
    <g transform="translate(0 -62)">
      <Features x={80} y={86} face={face} look={[-4, -3]} />
    </g>
  </svg>
);

/** Not a device. `n` changes when it has to knock something off. */
export function Cat({ n }: { n: number }) {
  return (
    <svg viewBox="0 0 150 140" className="features-cat" aria-hidden="true">
      <path
        className="features-tail loop"
        d="M34 128C4 130 0 100 16 86"
        fill="none"
        stroke={ink}
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        fill={ink}
        d="M26 140C22 96 40 74 66 70H96C112 84 114 112 112 140Z"
      />
      <g key={`head${n}`} className={n ? "features-nod" : undefined}>
        <path
          fill={ink}
          d="M44 52L46 8L68 24H94L116 8L118 52C118 74 102 84 81 84C60 84 44 74 44 52Z"
        />
        {[65, 97].map((x) => (
          <g key={x}>
            <ellipse fill="#f0d9a0" cx={x} cy="48" rx="11" ry="10" />
            <rect fill={ink} x={x} y="39" width="6" height="18" rx="3" />
            <path fill={ink} d={`M${x - 13} 34H${x + 13}V44H${x - 13}Z`} />
          </g>
        ))}
        <path
          d="M76 65l5 4 5-4"
          fill="none"
          stroke="#e8a59c"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g key={`paw${n}`} className={n ? "features-paw" : undefined}>
        <path
          d="M98 100L108 132"
          stroke={ink}
          strokeWidth="19"
          strokeLinecap="round"
        />
        <path
          d="M104 134v3M111 133v4"
          stroke="#e8a59c"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
