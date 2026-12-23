import type { Mood } from "./post-state";

const ink = "#0f262b";
const cream = "#f1e6cf";
const brass = "#c49a52";
const oxblood = "#7a2e2e";

/** 60x92. Open ones have a window with a letter in it, sealed ones a lock. */
export function Capsule({ sealed }: { sealed: boolean }) {
  return (
    <svg viewBox="0 0 60 92" aria-hidden="true">
      <rect x="7" y="10" width="46" height="72" rx="12" fill={oxblood} />
      <path
        d="M13 24v44"
        stroke="#a85450"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <rect x="2" y="4" width="56" height="13" rx="6.5" fill={brass} />
      <rect x="2" y="75" width="56" height="13" rx="6.5" fill={brass} />
      {sealed ? (
        <>
          <path
            d="M22 44v-6q0-8 8-8t8 8v6"
            fill="none"
            stroke={brass}
            strokeWidth="5"
          />
          <rect x="17" y="43" width="26" height="21" rx="4" fill={brass} />
          <path
            d="M30 51v6"
            stroke={oxblood}
            strokeWidth="5"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <rect x="19" y="27" width="24" height="38" rx="4" fill={cream} />
          <path
            d="M24 36h14M24 43h14M24 50h9"
            stroke={ink}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

export function KeyShape() {
  return (
    <svg viewBox="0 0 40 84" aria-hidden="true">
      <circle
        cx="20"
        cy="18"
        r="12"
        fill="none"
        stroke={brass}
        strokeWidth="8"
      />
      <path
        d="M20 32v46M20 62h13M20 74h10"
        stroke={brass}
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

function Face({ mood }: { mood: Mood }) {
  const up = mood === "thrilled";
  return (
    <g stroke={ink} strokeLinecap="round" fill="none">
      {mood === "puzzled" ? (
        <path d="M182 126q12-12 24-6M232 116q12-4 22 6" strokeWidth="6" />
      ) : up ? (
        <path d="M180 118q12-12 24-4M230 114q12-8 24 4" strokeWidth="6" />
      ) : (
        <path d="M182 124q11-6 22-2M232 122q11-4 22 2" strokeWidth="6" />
      )}
      <g fill="#fff" stroke="none">
        <ellipse cx="195" cy="142" rx="12" ry={up ? 14 : 11} />
        <ellipse cx="241" cy="142" rx="12" ry={up ? 14 : 11} />
      </g>
      {/* He looks at the letter, or at the tube when there is none. */}
      <g fill={ink} stroke="none">
        <circle
          cx={mood === "waits" ? 201 : 198}
          cy={mood === "waits" ? 142 : mood === "puzzled" ? 137 : 147}
          r="5.5"
        />
        <circle
          cx={mood === "waits" ? 247 : 244}
          cy={mood === "waits" ? 142 : mood === "puzzled" ? 137 : 147}
          r="5.5"
        />
      </g>
      {mood === "thrilled" && (
        <path d="M202 190q18 20 36 0z" fill="#4a1a1c" stroke="none" />
      )}
      {mood === "puzzled" && <path d="M212 194q10-6 18 1" strokeWidth="5" />}
      {(mood === "reads" || mood === "waits") && (
        <path d="M208 191q11 7 22 0" strokeWidth="5" />
      )}
    </g>
  );
}

/** 440x400. The tube is on his left-hand side, so he reaches to the right. */
export function Clerk({ mood }: { mood: Mood }) {
  const skin = "#d9a27a";
  return (
    <svg viewBox="0 0 440 400" aria-hidden="true">
      {/* Pigeonholes full of what he has read. */}
      <path d="M0 0h440v400H0z" fill="#e2b768" />
      <path d="M0 0h440v250H0z" fill="#8a5a36" />
      {[0, 1, 2, 3, 4].map((c) =>
        [0, 1, 2].map((r) => (
          <g
            key={`${c}${r}`}
            transform={`translate(${12 + c * 86} ${12 + r * 78})`}
          >
            <path d="M0 0h72v64H0z" fill="#5d3a22" />
            {(c * 3 + r) % 4 !== 1 && (
              <path
                d={`M8 64V${26 + ((c + r) % 3) * 8}h20v${38 - ((c + r) % 3) * 8}zM32 64V18l22 4v42z`}
                fill={(c + r) % 2 ? cream : "#d9c39a"}
              />
            )}
          </g>
        )),
      )}
      {/* The lamp he holds things against. */}
      <path d="M330 0v46" stroke={ink} strokeWidth="5" />
      <path d="M296 82q4-38 34-38t34 38z" fill="#2f6b75" />
      <path
        d="M296 82h68l44 250H252z"
        fill="#fff3c4"
        opacity={mood === "puzzled" ? 0.55 : 0.16}
      />
      <ellipse cx="330" cy="84" rx="17" ry="9" fill="#fff3c4" />

      <g key={mood} className="ho-clerk">
        <path d="M118 372q-4-138 62-150h76q66 12 62 150z" fill={cream} />
        <path
          d="M146 372q-6-120 46-150l26 44 26-44q52 30 46 150z"
          fill="#1f4a52"
        />
        <path d="M218 272v90" stroke={ink} strokeWidth="3" />
        <path
          d="M218 288h.1M218 314h.1M218 340h.1"
          stroke={brass}
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path d="M218 238l-26-13v28zM218 238l26-13v28z" fill={oxblood} />
        <circle cx="218" cy="239" r="7" fill="#a04040" />
        <path d="M196 196h44v34h-44z" fill="#c08a62" />
        <path d="M162 118q0-54 56-54t56 54v36q0 56-56 56t-56-56z" fill={skin} />
        <circle cx="160" cy="146" r="13" fill={skin} />
        <circle cx="276" cy="146" r="13" fill={skin} />
        <path d="M158 110q0-52 60-52t60 52q-60-14-120 0z" fill="#3b2a22" />
        <path d="M148 112q70-26 140 0l-8 15q-62-20-124 0z" fill="#3f8a7a" />
        <Face mood={mood} />
        <path
          d="M218 152q12 14 0 20"
          stroke="#b57c56"
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M218 176q-20-12-34 2-8 8-20 4 10 18 32 12 14-3 22-10 8 7 22 10 22 6 32-12-12 4-20-4-14-14-34-2z"
          fill="#3b2a22"
        />
        {/* Arms and what he holds. */}
        {mood === "puzzled" ? (
          <>
            <path
              d="M296 270q64 0 46-94"
              stroke={cream}
              strokeWidth="32"
              fill="none"
              strokeLinecap="round"
            />
            <path d="M318 250l40 8" stroke={oxblood} strokeWidth="9" />
            <svg x="308" y="84" width="62" height="95">
              <Capsule sealed />
            </svg>
            <circle cx="341" cy="174" r="17" fill={skin} />
            <path
              d="M138 270q-34 50 34 66"
              stroke={cream}
              strokeWidth="32"
              fill="none"
              strokeLinecap="round"
            />
          </>
        ) : mood === "waits" ? (
          <>
            <path
              d="M138 270q-40 50 22 70"
              stroke={cream}
              strokeWidth="32"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M298 270q34 46-22 60"
              stroke={cream}
              strokeWidth="32"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M238 304h42v34q0 10-10 10h-22q-10 0-10-10z"
              fill="#a04040"
            />
            <path
              d="M238 312q-18 0-16 12t18 10"
              stroke="#a04040"
              strokeWidth="7"
              fill="none"
            />
            <circle cx="276" cy="330" r="16" fill={skin} />
          </>
        ) : (
          <>
            <path
              d="M138 270q-40 46 24 56M298 270q40 46-24 56"
              stroke={cream}
              strokeWidth="32"
              fill="none"
              strokeLinecap="round"
            />
            <path d="M164 256h108l8 92H156z" fill="#fffaf0" />
            <path
              d="M178 276h78M176 292h82M175 308h60"
              stroke="#8b8f86"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <circle cx="160" cy="326" r="16" fill={skin} />
            <circle cx="276" cy="326" r="16" fill={skin} />
          </>
        )}
      </g>
      <path d="M0 356h440v44H0z" fill="#5d3a22" />
      <path d="M0 356h440v9H0z" fill="#a87443" />
      <g transform="translate(40 326)">
        <path d="M0 30h54v-9H0zM10 21h34V11H10z" fill={oxblood} />
        <path
          d="M27 11V-4"
          stroke={ink}
          strokeWidth="9"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

/** The other machine. Very small, and proud of its light. */
export function Pi({ happy, hasKey }: { happy: boolean; hasKey: boolean }) {
  return (
    <svg viewBox="0 0 260 150" aria-hidden="true">
      <path d="M0 132h260v18H0z" fill="#5d3a22" />
      <path d="M26 128h140v-10H26z" fill={ink} />
      <rect x="22" y="38" width="148" height="82" rx="10" fill="#4f8a5c" />
      <path d="M34 50h26v18H34zM34 76h26v14H34z" fill="#c9ced0" />
      <path d="M146 48h18v20h-18zM146 74h18v20h-18z" fill="#c9ced0" />
      <path
        d="M36 110h92"
        stroke={brass}
        strokeWidth="6"
        strokeDasharray="4 5"
      />
      <rect x="72" y="50" width="62" height="48" rx="5" fill={ink} />
      <circle cx="90" cy="70" r="5" fill={cream} />
      <circle cx="116" cy="70" r="5" fill={cream} />
      <path
        d={happy ? "M92 82q11 10 22 0" : "M95 85h16"}
        stroke={cream}
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="154" cy="108" r="5" fill={happy ? "#ffdf7a" : "#a8503f"} />
      {/* The hook for the key. */}
      <path
        d="M218 20v12q0 9 9 9"
        stroke="#8b8f86"
        strokeWidth="6"
        fill="none"
        strokeLinecap="round"
      />
      {hasKey && (
        <svg x="206" y="28" width="38" height="80">
          <KeyShape />
        </svg>
      )}
    </svg>
  );
}
