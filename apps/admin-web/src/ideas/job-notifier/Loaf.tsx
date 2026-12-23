import type { End } from "./oven-state";

const ink = "#2a1710";
/** From dough to crust. */
const crusts = [
  ["#ecd6ab", "#dfc392"],
  ["#e7c68b", "#d6ac6a"],
  ["#dfaa5f", "#c98d43"],
  ["#d3913f", "#b1702b"],
  ["#c47d36", "#9a5a22"],
] as const;
/** Fully risen at this minute. */
const RISEN = 28;

function Eye({ x, r = 17 }: { x: number; r?: number }) {
  return (
    <>
      <circle cx={x} cy="0" r={r} fill="#fff" />
      <g className="jn-pupil">
        <circle cx={x} cy="1" r="8.5" fill={ink} />
        <circle cx={x + 3} cy="-2.5" r="2.6" fill="#fff" />
      </g>
    </>
  );
}

function Face({ nerves, end }: { nerves: number; end: End | null }) {
  const line = {
    fill: "none",
    stroke: ink,
    strokeWidth: 7,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  const blush = (
    <path
      d="M-84 26h20M64 26h20"
      stroke="#d9654a"
      strokeWidth="18"
      strokeLinecap="round"
      opacity="0.6"
    />
  );
  if (end === "done")
    return (
      <>
        {blush}
        <path d="M-60 0q16-22 32 0M28 0q16-22 32 0" {...line} />
        <path d="M-30 22q30 42 60 0z" fill="#5a1d16" />
        <path d="M-14 38q14-12 28 0-14 11-28 0z" fill="#d9654a" />
      </>
    );
  if (end === "door")
    return (
      <>
        <Eye x={-44} />
        <Eye x={44} />
        <path d="M-70-26l30-8M40-34l30 8" {...line} />
        <path d="M-20 27q10-9 20 0t20 0" {...line} />
      </>
    );
  if (nerves === 0)
    return (
      <>
        {blush}
        <path d="M-60 2q16-16 32 0M28 2q16-16 32 0" {...line} />
        <path d="M-14 22q14 13 28 0" {...line} />
      </>
    );
  if (nerves === 3)
    return (
      <>
        {blush}
        <Eye x={44} />
        <path d="M-10 30q10-7 20 0" {...line} />
        {/* It can't see you if it can't see you. It does have to check. */}
        <g fill="#c99a5b" stroke="#a97a3d" strokeWidth="4">
          <ellipse cx="-46" cy="0" rx="31" ry="24" />
          <ellipse cx="54" cy="20" rx="31" ry="20" />
          <path
            d="M-54-10v18M-40-11v18M46 10v16M60 10v16"
            strokeLinecap="round"
          />
        </g>
      </>
    );
  return (
    <>
      {nerves < 4 && blush}
      <Eye x={-44} r={nerves === 1 ? 20 : 17} />
      <Eye x={44} r={nerves === 1 ? 20 : 17} />
      {nerves === 1 && (
        <>
          <path d="M-60-34q16-8 30-2M30-36q16-6 30 2" {...line} />
          <circle cx="0" cy="30" r="7" fill={ink} />
        </>
      )}
      {nerves === 2 && (
        <>
          <path d="M-62-24l30-8M32-32l30 8" {...line} />
          <path d="M-22 28q11-9 22 0t22 0" {...line} />
        </>
      )}
      {nerves === 4 && (
        <>
          <path d="M-68-28l42 14M68-28l-42 14" {...line} />
          <path d="M-16 30h34" {...line} />
        </>
      )}
    </>
  );
}

/** Origin: the middle of its underside. 340 wide, 200 high when it's done. */
export function Loaf({
  minute,
  nerves,
  end,
}: {
  minute: number;
  nerves: number;
  end: End | null;
}) {
  const up = Math.min(1, minute / RISEN);
  const tall = end === "door" ? 0.4 : 0.55 + up * 0.45;
  const wide = end === "door" ? 1.12 : 0.88 + up * 0.12;
  const [crumb, crust] =
    crusts[Math.min(crusts.length - 1, Math.floor(minute / 9))]!;
  const away = nerves >= 5 && end === null;
  return (
    <g className="jn-loaf" data-nervous={(nerves > 1 && !end) || undefined}>
      <g className="jn-rise" style={{ transform: `scale(${wide}, ${tall})` }}>
        <path
          d="M-150 0v-66q-28-16-20-56 14-76 170-76t170 76q8 40-20 56V0q0 6-8 6h-284q-8 0-8-6z"
          fill={crumb}
        />
        <path
          d="M-150-66q-28-16-20-56 14-76 170-76t170 76q8 40-20 56-18-46-62-44-48 6-88 0-44 4-88 0-44-2-62 44z"
          fill={crust}
        />
        <path
          d="M-104-158q10 18 6 40M-36-172q10 20 4 44M34-172q8 22 0 44M100-158q2 20-8 40"
          stroke={crumb}
          strokeWidth="13"
          strokeLinecap="round"
          fill="none"
        />
      </g>
      {away ? (
        // Its back, with the apron's bow.
        <g key="back" className="jn-turn">
          <path d="M-152-52h304v14h-304z" fill="#f0dcc0" />
          <path
            d="M0-45q-46-34-50-8t50 8zM0-45q46-34 50-8t-50 8zM-4-42l-26 36 16-2 6 10 12-40zM4-42l26 36-16-2-6 10-12-40z"
            fill="#fbf1de"
          />
          <circle cx="0" cy="-45" r="10" fill="#e2cda9" />
        </g>
      ) : (
        <g
          transform={`translate(0 ${Math.round(-96 * tall + (end === "door" ? -4 : 8))})`}
        >
          <g key={`${nerves}${end}`} className="jn-face">
            <Face nerves={nerves} end={end} />
          </g>
          {nerves > 1 && nerves < 5 && !end && (
            <g className="jn-sweat" fill="#a9c9d6">
              <path d="M-112-34q-11 17 0 23 12-6 0-23z" />
              <path d="M116-20q-11 17 0 23 12-6 0-23z" />
            </g>
          )}
        </g>
      )}
    </g>
  );
}
