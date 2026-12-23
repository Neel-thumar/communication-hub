import { useMemo } from "react";
import { stitches, type Scarf } from "./scarf-state";

const ink = "#2b2030";
const cream = "#efe3cc";
const wools = ["#c48a1c", "#5f7142", "#7b4f76"] as const;
export const wool = (seq: number) => wools[seq % 3]!;

/** One knit stitch, a small V, in a 1x1 cell. */
const v = (x: number, y: number) => `M${x + 0.17} ${y + 0.08}l.33.68.33-.68`;

/** A hash as wool: 16 rows of 16 stitches, dark for 1 and light for 0. */
export function Patch({ hash, seq }: { hash: string; seq: number }) {
  const columns = useMemo(() => {
    const bits = stitches(hash);
    return Array.from({ length: 16 }, (_, x) => {
      const paths = ["", ""];
      for (let y = 0; y < 16; y++) paths[bits[y * 16 + x] ? 1 : 0] += v(x, y);
      return paths;
    });
  }, [hash]);
  return (
    <svg
      className="sn-patch"
      viewBox="0 0 16 16"
      fill="none"
      strokeWidth=".36"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M0 0h16v16H0z" fill="#d3c09a" />
      {columns.map(([light, dark], x) => (
        <g
          key={x}
          className="sn-column"
          style={{ animationDelay: `${x * 0.035}s` }}
        >
          <path d={`M${x} 0h1v16h-1z`} fill={cream} opacity=".55" />
          <path d={light} stroke={cream} />
          <path d={dark} stroke={wool(seq)} strokeWidth=".42" />
        </g>
      ))}
    </svg>
  );
}

/**
 * Threads across a gap of 1.6 stitches. `down` draws them for a gap below
 * something, otherwise for a gap beside it.
 */
export function Threads({
  at,
  down,
  snapped,
  color,
}: {
  at: readonly number[];
  down: boolean;
  snapped: boolean;
  color: string;
}) {
  const p = (along: number, across: number) =>
    down ? `${across} ${along}` : `${along} ${across}`;
  const d = at
    .map((y, i) =>
      snapped
        ? // Two curled ends that no longer meet.
          `M${p(-0.3, y)}C${p(0.5, y)} ${p(0.75, y + 0.2)} ${p(0.55, y + (i % 2 ? 0.9 : -0.8))}M${p(1.9, y)}C${p(1.2, y)} ${p(0.95, y - 0.2)} ${p(1.15, y + (i % 2 ? -0.8 : 0.9))}`
        : `M${p(-0.3, y)}C${p(0.4, y - 0.5)} ${p(1.2, y + 0.5)} ${p(1.9, y)}`,
    )
    .join("");
  return (
    <svg
      className={`sn-threads ${down ? "sn-threads-down" : "sn-threads-side"}`}
      viewBox={down ? "0 0 16 1.6" : "0 0 1.6 16"}
      aria-hidden="true"
    >
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth=".34"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** The old end: a fringe, or loose loops if the beginning is gone. */
export function Fringe({ whole, down }: { whole: boolean; down: boolean }) {
  const lines = Array.from({ length: 8 }, (_, i) => {
    const y = 1 + i * 2;
    const long = whole ? 0.4 + (i % 3) * 0.35 : 2.4 + (i % 3) * 0.5;
    const bend = whole ? 0.3 : i % 2 ? 1 : -1;
    return down
      ? `M${y} 4.2Q${y + bend} 2.6 ${y} ${long}`
      : `M4.2 ${y}Q2.6 ${y + bend} ${long} ${y}`;
  });
  return (
    <svg
      className="sn-fringe"
      viewBox={down ? "0 0 16 4" : "0 0 4 16"}
      aria-hidden="true"
    >
      <path
        d={lines.join("")}
        fill="none"
        stroke={whole ? wools[1] : cream}
        strokeWidth={whole ? 0.62 : 0.34}
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Needles in the newest patch, and the wool they are waiting for. */
export function Needles() {
  return (
    <svg className="sn-needles" viewBox="0 0 90 160" aria-hidden="true">
      <path
        d="M2 74c16 0 10 30 26 34s22 14 24 24"
        fill="none"
        stroke={cream}
        strokeWidth="4"
      />
      <circle cx="56" cy="130" r="26" fill={cream} />
      <path
        d="M34 118q22-14 44 0M31 130q25-13 50 1M36 144q20-12 41-1M44 107q-14 24 2 46M66 106q14 24-1 47"
        fill="none"
        stroke="#cbb68c"
        strokeWidth="3"
      />
      <g className="sn-needle sn-needle-a">
        <path
          d="M4 92 62 18"
          stroke="#8a5a3c"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <circle cx="64" cy="15" r="8" fill="#b8483a" />
      </g>
      <g className="sn-needle sn-needle-b">
        <path
          d="M4 52 72 62"
          stroke="#a87048"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <circle cx="76" cy="62" r="8" fill="#b8483a" />
      </g>
    </svg>
  );
}

/** The inspector. Feet at the bottom of a 120x110 box. */
export function Moth({ mood, busy }: { mood: Scarf["mood"]; busy: boolean }) {
  return (
    <svg
      className="sn-moth-art"
      data-busy={busy || undefined}
      viewBox="0 0 120 110"
      aria-hidden="true"
    >
      <g className="sn-wing sn-wing-l">
        <path
          d="M54 52Q14 12 6 40q-4 20 18 26-12 22 8 28 18 2 24-26z"
          fill="#d3b39c"
        />
        <circle cx="25" cy="45" r="7" fill="#c48a1c" />
        <circle cx="25" cy="45" r="3" fill={ink} />
        <path
          d="M30 80q6 2 12-4"
          stroke="#a9826b"
          strokeWidth="3"
          fill="none"
        />
      </g>
      <g className="sn-wing sn-wing-r">
        <path
          d="M66 52q40-40 48-12 4 20-18 26 12 22-8 28-18 2-24-26z"
          fill="#d3b39c"
        />
        <circle cx="95" cy="45" r="7" fill="#c48a1c" />
        <circle cx="95" cy="45" r="3" fill={ink} />
        <path
          d="M90 80q-6 2-12-4"
          stroke="#a9826b"
          strokeWidth="3"
          fill="none"
        />
      </g>
      <path
        d="M52 96v10h-7M68 96v10h7"
        fill="none"
        stroke={ink}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M42 60q0-16 18-16t18 16v22q0 18-18 18T42 82z" fill="#8b6a55" />
      <path d="M43 78h34M44 88h32" stroke="#6d4f3e" strokeWidth="4" />
      {/* A collar and tie: he takes this seriously. */}
      <path d="M50 65h20l-10 8z" fill="#fff" />
      <path d="M57 71h6l2 13-5 5-5-5z" fill="#b8483a" />
      <path
        d="M44 26Q34 14 28 18M76 26q10-12 16-8"
        fill="none"
        stroke={ink}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="60" cy="46" r="21" fill="#a5826a" />
      <g fill="#fff" stroke={ink} strokeWidth="2.5">
        <circle cx="51" cy="45" r="8.5" />
        <circle cx="69" cy="45" r="8.5" />
      </g>
      <path d="M59 44h2" stroke={ink} strokeWidth="2.5" />
      <g fill={ink} className="sn-moth-eyes">
        <circle cx={mood === "guilty" ? 47 : 52} cy="46" r="3.6" />
        <circle cx={mood === "guilty" ? 65 : 70} cy="46" r="3.6" />
      </g>
      <g fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round">
        {mood === "stern" && (
          <path d="M43 33l12 4M77 33l-12 4M55 60q5-4 10 0" />
        )}
        {mood === "calm" && (
          <path d="M44 33q6-3 11 0M65 33q6-3 11 0M55 59q5 2 10 0" />
        )}
        {mood === "happy" && (
          <path d="M44 33q6-4 11-1M65 32q6-3 11 1M53 57q7 7 14 0" />
        )}
        {mood === "guilty" && (
          <>
            <path d="M44 32q6-4 11 0M65 32q6-4 11 0M54 59h12" />
            <path d="M65 59q8 2 6 10t4 12" stroke="#c48a1c" />
          </>
        )}
      </g>
      <path d="M39 29h42" stroke={ink} strokeWidth="6" strokeLinecap="round" />
      <path d="M45 28q0-20 15-20t15 20z" fill={ink} />
      <path d="M46 23h28" stroke="#b8483a" strokeWidth="4" />
    </svg>
  );
}

export function Tin({ left }: { left: number }) {
  // Three layers of eight; you eat from the top.
  const shown = Math.min(24, left);
  return (
    <svg viewBox="0 0 140 110" aria-hidden="true">
      <path d="M14 40h112v18H14z" fill="#7d352c" />
      {Array.from({ length: shown }, (_, i) => (
        <g
          key={i}
          transform={`translate(${26 + (i % 8) * 12.6} ${54 - Math.floor(i / 8) * 13})`}
        >
          <circle r="10.5" fill="#d59a55" />
          <path
            d="M-4-4h.1M3-5h.1M0 0h.1M5 1h.1M-5 3h.1"
            stroke="#7a4a24"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </g>
      ))}
      <path d="M10 54h120v44q0 8-8 8H18q-8 0-8-8z" fill="#b8483a" />
      <path d="M10 62h120" stroke="#9a392d" strokeWidth="4" />
      <ellipse cx="70" cy="84" rx="38" ry="15" fill={cream} />
      <path d="M48 84h44M54 78h32M54 90h32" stroke="#b8483a" strokeWidth="3" />
    </svg>
  );
}

export function Pigeon({
  swatch,
  cross,
}: {
  swatch: Scarf["swatch"];
  /** It has seen another scarf than this one. */
  cross: boolean;
}) {
  return (
    <svg viewBox="0 0 140 110" aria-hidden="true">
      <path
        d="M52 90v14h-8M70 90v14h-8"
        fill="none"
        stroke="#b8483a"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M10 82 44 62l8 28-20 4z" fill="#4b4557" />
      <path
        d="M30 78q2-34 38-36 24 2 22 26-4 26-32 26-22 0-28-16z"
        fill="#6e667c"
      />
      <path d="M36 72q18-16 38-8-4 22-24 22-12-2-14-14z" fill="#565063" />
      <path d="M66 58q-2-40 20-42 20 0 18 22-2 24-16 34z" fill="#6e667c" />
      <path d="M68 50q14 10 32 4-4 12-12 18-18-2-20-22z" fill="#5f7f6d" />
      <circle cx="89" cy="31" r="7" fill="#e9933f" />
      <circle cx="90" cy="31" r="3.6" fill={ink} />
      <path
        d={cross ? "M79 18l15 8" : "M80 21q7-4 14 0"}
        stroke={ink}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M103 32l14 6-14 4z" fill="#3d3547" />
      {swatch && (
        <g className="sn-swatch" key={swatch.hash}>
          <path d="M114 38v14" stroke={cream} strokeWidth="3" />
          <svg x="95" y="50" width="38" height="38" viewBox="0 0 16 16">
            <Patch hash={swatch.hash} seq={swatch.seq} />
          </svg>
        </g>
      )}
    </svg>
  );
}

export function Box({ patches }: { patches: number | null }) {
  if (patches === null)
    return (
      <svg viewBox="0 0 140 110" aria-hidden="true">
        <path
          d="M26 52h88v52H26z"
          fill="none"
          stroke={ink}
          strokeWidth="3"
          strokeDasharray="7 7"
        />
      </svg>
    );
  return (
    <svg viewBox="0 0 140 110" aria-hidden="true">
      <path d="M26 52h88v20H26z" fill="#7a5636" />
      {Array.from({ length: Math.min(patches, 4) }, (_, i) => (
        <path
          key={i}
          d={`M${36 + i * 17} ${36 - (i % 2) * 7}h26v40h-26z`}
          fill={wools[(i + 1) % 3]}
          stroke={cream}
          strokeWidth="3"
        />
      ))}
      <path d="M22 62h96l-4 42H26z" fill="#b98a5a" />
      <path d="M22 62 8 76l10 6 8-14zM118 62l14 14-10 6-8-14z" fill="#a27547" />
      <path
        d="M58 82h24"
        stroke="#7a5636"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}
