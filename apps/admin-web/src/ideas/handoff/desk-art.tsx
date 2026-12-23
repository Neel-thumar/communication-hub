import type { Kind } from "./post-state";
import { Capsule } from "./post-art";

const ink = "#0f262b";
const cream = "#f1e6cf";
const brass = "#c49a52";
const skin = "#93603f";
const wool = "#7a5470";
const shade = "#5f3f58";

/**
 * 440x400, the lower edge is the desk. She holds the capsule herself in
 * `Hands`; here her arms only go down to her elbows, so every size fits.
 */
export function Writer({ mood }: { mood: "holds" | "gone" | "empty" }) {
  const gone = mood === "gone";
  return (
    <svg viewBox="0 0 440 400" className="ho-writer" aria-hidden="true">
      {/* A round window, late afternoon. */}
      <g className="ho-view">
        <path d="M20 400V200a200 200 0 0 1 400 0v200z" fill="#8a5a36" />
        <path d="M36 400V200a184 184 0 0 1 368 0v200z" fill="#8fb4b5" />
        <circle cx="330" cy="142" r="34" fill="#f3d9a0" />
        <path
          d="M36 400V262h44v-30h36v44h52v-58l30-26 30 26v70h64v-40h48v26h64v126z"
          fill="#4b7c82"
        />
        <path
          d="M60 288h12v16H60zM92 262h12v16H92zM136 300h12v16h-12zM316 276h12v16h-12zM366 300h12v16h-12zM344 330h12v16h-12z"
          fill="#f3d9a0"
        />
        <path d="M30 192h380v12H30z" fill="#8a5a36" />
      </g>
      {/* The other post. It has noticed that nobody needs it any more. */}
      <g className="ho-pigeon">
        <path d="M34 186l-30 12 32 6z" fill="#5d6f7c" />
        <path
          d="M26 192q4-46 44-44l16-22q26-8 24 22-2 50-50 50z"
          fill="#8497a3"
        />
        <path d="M36 184q6-26 40-22-4 30-40 22z" fill="#5d6f7c" />
        <circle cx="93" cy="133" r="19" fill="#5d6f7c" />
        <path d="M110 130l16 7-16 6z" fill={brass} />
        <circle cx="98" cy="130" r="8" fill="#fff" />
        <circle className="ho-side-eye" cx="101" cy="132" r="4" fill={ink} />
        <path
          d="M88 121l20 3"
          stroke={ink}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M82 152q-16 10-24 26"
          stroke="#7a2e2e"
          strokeWidth="5"
          fill="none"
        />
        <path d="M42 172h28v22H42z" fill="#7a2e2e" />
        <path
          d="M42 172l14 11 14-11"
          stroke={cream}
          strokeWidth="3"
          fill="none"
        />
      </g>

      <g key={mood} className="ho-nods">
        <path
          d="M116 128q-14-100 104-104t104 104q26 40 0 74t-54 26H170q-32 8-54-26t0-74z"
          fill="#2b1d1c"
        />
        <path d="M194 206h52v52h-52z" fill="#7d4f33" />
        {/* Arms, down to where the elbows meet the desk. */}
        <path
          d="M142 300Q96 340 92 400"
          stroke={shade}
          strokeWidth="50"
          fill="none"
          className="ho-elbow"
        />
        <path
          d="M298 300q46 40 50 100"
          stroke={shade}
          strokeWidth="50"
          fill="none"
          className="ho-elbow"
        />
        <path
          d="M296 296q54 116 128 98"
          stroke={shade}
          strokeWidth="44"
          fill="none"
          strokeLinecap="round"
          className="ho-stretch"
        />
        <path d="M112 400q-14-140 74-154h68q88 14 74 154z" fill={wool} />
        <path d="M186 244q34 30 68 0l8 12q-42 36-84 0z" fill={cream} />
        <path d="M136 330h168M130 352h180" stroke={cream} strokeWidth="9" />

        <path d="M154 130q0-62 66-62t66 62v34q0 58-66 58t-66-58z" fill={skin} />
        <circle cx="152" cy="156" r="13" fill={skin} />
        <circle cx="288" cy="156" r="13" fill={skin} />
        <circle cx="151" cy="174" r="6" fill={brass} />
        <circle cx="289" cy="174" r="6" fill={brass} />
        <path
          d="M148 142q-4-76 72-78t72 78q-16-14-22-36-46 16-82-6-10 28-40 42z"
          fill="#2b1d1c"
        />
        {/* The pencil she is looking for. */}
        <path
          d="M276 128l56-30"
          stroke="#c25b4a"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <g stroke="#2b1d1c" strokeWidth="6" strokeLinecap="round" fill="none">
          {mood === "empty" ? (
            <path d="M178 120q12-10 24-2M238 128q12-6 24 0" />
          ) : gone ? (
            <path d="M178 118q12-10 24-3M238 115q12-7 24 3" />
          ) : (
            <path d="M178 126q12-7 24-2M238 124q12-5 24 2" />
          )}
        </g>
        <ellipse cx="191" cy="148" rx="12" ry={gone ? 14 : 12} fill="#fff" />
        <ellipse cx="249" cy="148" rx="12" ry={gone ? 14 : 12} fill="#fff" />
        <g className="ho-looks" fill="#1c1414">
          <circle cx="191" cy={mood === "empty" ? 147 : 153} r="6.5" />
          <circle cx="249" cy={mood === "empty" ? 147 : 153} r="6.5" />
        </g>
        <path
          d="M220 158q9 12-3 16"
          stroke="#6d432b"
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M168 178h20M252 178h20"
          stroke="#b9684d"
          strokeWidth="13"
          strokeLinecap="round"
          opacity="0.55"
        />
        {gone ? (
          <path d="M202 189q18 20 36 0z" fill="#4a1a1c" />
        ) : (
          <path
            d={mood === "empty" ? "M208 195h22" : "M202 190q18 14 36 0"}
            stroke="#4a1a1c"
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />
        )}
      </g>
    </svg>
  );
}

/** Her hands above the funnel, 220x112; the capsule is 60 wide in the middle. */
export function Hands({ sealed, gone }: { sealed: boolean; gone: boolean }) {
  return (
    <svg
      viewBox="-80 0 220 112"
      className="ho-held"
      data-gone={gone || undefined}
    >
      {!gone && (
        <svg x="0" y="0" width="60" height="92">
          <Capsule sealed={sealed} />
        </svg>
      )}
      {[1, -1].map((side) => (
        <g
          key={side}
          transform={side === 1 ? undefined : "translate(60) scale(-1 1)"}
          className={side === 1 ? undefined : "ho-second"}
        >
          <g className="ho-hand">
            <path
              d="M-54 118L-18 62"
              stroke={wool}
              strokeWidth="28"
              strokeLinecap="round"
            />
            <path d="M-29 58l23 15" stroke={cream} strokeWidth="8" />
            <circle cx="-5" cy="47" r="14" fill={skin} />
            <path
              d={
                gone
                  ? "M-4 42L10 28M2 46l17-6M2 52l16 4"
                  : "M-2 39h16M0 48h17M-2 57h15"
              }
              stroke={skin}
              strokeWidth="8.5"
              strokeLinecap="round"
            />
          </g>
        </g>
      ))}
    </svg>
  );
}

/** Under the desk: 320x260, seen between the drawers. */
export function Feet() {
  return (
    <svg
      viewBox="0 0 320 260"
      className="ho-feet"
      preserveAspectRatio="xMidYMin slice"
      aria-hidden="true"
    >
      <path d="M0 0h320v260H0z" fill="#3a2418" />
      <path d="M62 0h42l-6 118H70zM216 0h42l-8 118h-28z" fill="#33566b" />
      <path d="M70 118h28v52H70z" fill={brass} />
      <path d="M70 130h28M70 146h28M70 162h28" stroke={cream} strokeWidth="6" />
      <path d="M222 118h28v52h-28z" fill="#6f8f6a" />
      <path
        d="M230 132h.1M243 142h.1M230 154h.1"
        stroke={cream}
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M36 196q0-30 36-30h28v30zM284 196q0-30-36-30h-28v30z"
        fill="#a5463c"
      />
      <path d="M34 192h68v10H34zM218 192h68v10h-68z" fill={cream} />
      <path d="M0 202h320v58H0z" fill="#2a1912" />
    </svg>
  );
}

/** What lies in a drawer, 200x60. */
export function Inside({ kind }: { kind: Kind }) {
  return (
    <svg viewBox="0 0 200 60" aria-hidden="true">
      {/* Links. Of sausages. */}
      {kind === "link" && (
        <g strokeLinecap="round" fill="none">
          <path d="M10 22q90 22 180 0" stroke="#d98a6c" strokeWidth="4" />
          <path
            d="M26 27q12 6 24 5M72 34h22M116 34q13 0 24-3M160 28l14-5"
            stroke="#b5553f"
            strokeWidth="21"
          />
          <path
            d="M27 22q10 5 20 5M73 29h18M117 29q9 0 18-2M160 22l9-3"
            stroke="#d98a6c"
            strokeWidth="4"
          />
        </g>
      )}
      {kind === "recipe" && (
        <g>
          <ellipse cx="100" cy="50" rx="66" ry="9" fill={cream} />
          {[44, 35, 26].map((y) => (
            <g key={y}>
              <ellipse cx="100" cy={y} rx="46" ry="8" fill="#a8683a" />
              <ellipse cx="100" cy={y - 3} rx="46" ry="8" fill="#e0a95f" />
            </g>
          ))}
          <path
            d="M70 22q30-8 58 0 4 16-3 18t-5-12q-8 2-10 0-1 20-8 20t-6-20q-20 2-26-6z"
            fill="#7a3b1c"
          />
          <path d="M92 10h18v10H92z" fill="#f6dc86" />
        </g>
      )}
      {kind === "password" && (
        <g>
          <path d="M28 10l44-4 4 44-44 4z" fill="#f0cf6b" />
          <path d="M80 8h44v44H80z" fill="#e59b86" />
          <path d="M132 6l44 5-5 43-43-5z" fill="#a9c79a" />
          <path
            d="M38 24l26-2M39 34l18-2M89 22h26M89 32h26M89 42h12M141 21l25 3M140 31l16 2"
            stroke={ink}
            strokeWidth="4"
            strokeLinecap="round"
          />
        </g>
      )}
      {kind === "key" && (
        <g>
          <path d="M20 12h160v40H20z" fill="#7a2e2e" />
          <g fill="none" stroke="#e2bd74" strokeWidth="8" strokeLinecap="round">
            <circle cx="66" cy="31" r="11" />
            <path d="M78 31h60M118 31v11M134 31v9" />
          </g>
        </g>
      )}
    </svg>
  );
}
