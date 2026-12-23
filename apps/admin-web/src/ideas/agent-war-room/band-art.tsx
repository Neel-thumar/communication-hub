import type { Player } from "./band-state";

const night = "#1d1b33";
const brass = "#e8b45e";
const smoke = "#ebe6f4";

/** Paper colours, dark enough to read as notes. */
export const inks: Record<Player | "you", string> = {
  you: "#1d1b33",
  coder: "#9a4f08",
  reviewer: "#12615f",
  tester: "#a02748",
};

type Mood = "plays" | "crowded" | "rests";

function Face({ x, y, mood }: { x: number; y: number; mood: Mood }) {
  if (mood === "rests")
    return (
      <path
        d={`M${x - 20} ${y}q7 6 14 0M${x + 6} ${y}q7 6 14 0`}
        stroke={smoke}
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
      />
    );
  const r = mood === "crowded" ? 9 : 6;
  return (
    <g fill={smoke}>
      <circle cx={x - 13} cy={y} r={r} />
      <circle cx={x + 13} cy={y} r={r} />
      {mood === "crowded" && (
        <g fill={night}>
          <circle cx={x - 13} cy={y} r="3" />
          <circle cx={x + 13} cy={y} r="3" />
        </g>
      )}
    </g>
  );
}

/** Trumpet, sunglasses, very sure of himself. */
function Coder({ mood }: { mood: Mood }) {
  return (
    <>
      <path d="M92 250v-46M136 250v-46" stroke="#8a5a22" strokeWidth="18" />
      <path
        d="M72 258h34M126 258h34"
        stroke="#5d3b16"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path d="M74 128h80l10 84H64z" fill="#c9823a" />
      <path
        d="M114 134v70M100 150h28M100 166h28"
        stroke="#8a5a22"
        strokeWidth="4"
      />
      <path d="M114 128v-14" stroke="#8a5a22" strokeWidth="16" />
      <path
        d="M80 52h68q12 0 12 12v40q0 12-12 12H80q-12 0-12-12V64q0-12 12-12z"
        fill="#e09a4a"
      />
      <path d="M78 62h72v32H78z" fill={night} />
      <Face x={114} y={78} mood={mood} />
      <path d="M94 52V34" stroke="#c9823a" strokeWidth="5" />
      <circle cx="94" cy="31" r="7" fill="#c76b7e" />
      {/* The trumpet points out into the dark. */}
      <g className="aw-horn">
        <path
          d="M148 104h52"
          stroke={brass}
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path
          d="M164 104v22h26v-22"
          stroke={brass}
          strokeWidth="6"
          fill="none"
        />
        <path
          d="M168 96v-9M177 96v-9M186 96v-9"
          stroke={brass}
          strokeWidth="5"
        />
        <path d="M198 98q22-2 34-24v60q-12-22-34-24z" fill={brass} />
        <path
          d="M82 142q-26 24 4 32 60 0 90-46M150 142q26 4 30-14"
          stroke="#8a5a22"
          strokeWidth="13"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </>
  );
}

/** Double bass, one eyebrow, has read your code. */
function Reviewer({ mood }: { mood: Mood }) {
  return (
    <>
      <path d="M76 250v-50M112 250v-50" stroke="#27524f" strokeWidth="16" />
      <path
        d="M58 258h32M100 258h30"
        stroke="#173836"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path d="M64 114h60l6 98H58z" fill="#3d7a77" />
      <path d="M82 114h24l-12 40z" fill={smoke} />
      <path d="M94 116v-14" stroke="#27524f" strokeWidth="14" />
      <path
        d="M72 26h44q10 0 10 10v56q0 12-12 12H74q-12 0-12-12V36q0-10 10-10z"
        fill="#5b9e9b"
      />
      <path d="M70 48h48v26H70z" fill={night} />
      <Face x={94} y={62} mood={mood} />
      <path
        d="M70 42l16-2M100 38l18-7"
        stroke="#173836"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M82 90h24"
        stroke="#173836"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path d="M58 28q4-24 40-22 32 2 34 22z" fill="#c76b7e" />
      <path d="M96 6V0" stroke="#c76b7e" strokeWidth="6" />
      <path
        d="M178 252v10M178 116V24"
        stroke="#4a2417"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M178 108q30 0 28 28-2 14 4 24 22 14 18 48-4 42-50 42t-50-42q-4-34 18-48 6-10 4-24-2-28 28-28z"
        fill="#a4573a"
      />
      <path
        d="M154 178q-10 12 2 26M202 178q10 12-2 26"
        stroke="#4a2417"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M166 214h24" stroke="#4a2417" strokeWidth="7" />
      <g className="aw-strings">
        <path d="M174 26v188M182 26v188" stroke={smoke} strokeWidth="2.5" />
      </g>
      <path
        d="M118 126q34 10 58-44"
        stroke="#27524f"
        strokeWidth="13"
        fill="none"
        strokeLinecap="round"
      />
      <path
        className="aw-pluck"
        d="M72 126q-14 56 40 54 34-2 60-8"
        stroke="#27524f"
        strokeWidth="13"
        fill="none"
        strokeLinecap="round"
      />
    </>
  );
}

/** Drums, because a tester hits things to see what happens. */
function Tester({ mood }: { mood: Mood }) {
  return (
    <>
      <path d="M92 134h76l6 90H86z" fill="#c76b7e" />
      <path d="M130 134v-16" stroke="#7a3446" strokeWidth="14" />
      <circle cx="130" cy="84" r="40" fill="#dd8a9a" />
      <path d="M100 70h60v28h-60z" fill={night} />
      <Face x={130} y={84} mood={mood} />
      <path
        d="M114 108q16 12 32 0"
        stroke="#7a3446"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M86 62q44-44 88 0"
        stroke="#7a3446"
        strokeWidth="9"
        fill="none"
      />
      <circle cx="87" cy="84" r="9" fill="#7a3446" />
      <circle cx="173" cy="84" r="9" fill="#7a3446" />
      <path d="M36 258V122M226 258V134" stroke="#8f89a8" strokeWidth="5" />
      <ellipse
        className="aw-cymbal"
        cx="36"
        cy="120"
        rx="34"
        ry="7"
        fill={brass}
      />
      <path d="M200 156h52v34h-52z" fill="#4c8c8a" />
      <path d="M200 156h52" stroke={smoke} strokeWidth="7" />
      <circle cx="130" cy="214" r="48" fill={smoke} />
      <circle
        cx="130"
        cy="214"
        r="48"
        fill="none"
        stroke="#a02748"
        strokeWidth="9"
      />
      {/* A check mark, or a tick, or both. */}
      <path
        d="M112 214l13 14 24-30"
        stroke="#a02748"
        strokeWidth="9"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g className="aw-stick aw-stick-left">
        <path
          d="M96 142q-26 8-24 30"
          stroke="#7a3446"
          strokeWidth="13"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M76 172 34 128"
          stroke="#e6cfa5"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>
      <g className="aw-stick aw-stick-right">
        <path
          d="M164 142q26 6 22 26"
          stroke="#7a3446"
          strokeWidth="13"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M184 170l42-22"
          stroke="#e6cfa5"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>
    </>
  );
}

/** The three lights. */
export const spots: Record<Player, string> = {
  coder: "#e0a458",
  reviewer: "#5fb0ad",
  tester: "#dd7f93",
};

const cast = { coder: Coder, reviewer: Reviewer, tester: Tester };

export function Musician({
  who,
  mood,
  beat,
}: {
  who: Player;
  mood: Mood;
  /** Restarts the movement on each beat they play. */
  beat: number;
}) {
  const Body = cast[who];
  return (
    <svg viewBox="0 0 260 290" aria-hidden="true" className="aw-musician">
      <ellipse
        className="aw-pool"
        fill={spots[who]}
        opacity="0.35"
        cx="130"
        cy="258"
        rx="126"
        ry="24"
      />
      <g
        key={mood === "rests" ? "rest" : beat}
        className={mood === "rests" ? undefined : "aw-plays"}
        data-crowded={mood === "crowded" || undefined}
      >
        <Body mood={mood} />
      </g>
    </svg>
  );
}

/** Sleeps through music. Not through noise. */
export function Cat({ mood }: { mood: "sleeps" | "listens" | "offended" }) {
  const fur = "#4a4578";
  if (mood === "sleeps")
    return (
      <svg viewBox="0 0 140 90" aria-hidden="true">
        <path d="M20 84q-14-46 44-50 58-2 62 34 0 16-10 16z" fill={fur} />
        <path
          d="M22 60l2-26 16 12q8-2 14 0l16-12 0 28q0 22-24 22T22 60z"
          fill="#59538c"
        />
        <path
          d="M32 62q5 5 10 0M50 62q5 5 10 0"
          stroke={smoke}
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M46 70v3"
          stroke="#e8a6b2"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M122 70q10 14-18 14H66"
          stroke="#59538c"
          strokeWidth="10"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
    );
  const cross = mood === "offended";
  return (
    <svg viewBox="0 0 140 90" aria-hidden="true">
      <path
        d="M100 82q34 2 28-34"
        stroke="#59538c"
        strokeWidth="10"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M44 86q-4-44 28-46 38 2 36 46z" fill={fur} />
      <path
        d={
          cross
            ? "M42 34 22 24l28-6q12-6 24 0l28 6-20 12q0 24-20 24T42 34z"
            : "M42 30l2-26 16 12q8-2 14 0L90 4l0 28q0 24-24 24T42 30z"
        }
        fill="#59538c"
      />
      <circle cx="56" cy="34" r={cross ? 7 : 5} fill="#f0cb7e" />
      <circle cx="76" cy="34" r={cross ? 7 : 5} fill="#f0cb7e" />
      <path d="M56 30v8M76 30v8" stroke={night} strokeWidth="3" />
      <path
        d="M66 43v3"
        stroke="#e8a6b2"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}
