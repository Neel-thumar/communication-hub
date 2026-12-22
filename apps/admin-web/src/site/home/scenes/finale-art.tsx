import type { CSSProperties } from "react";
import { BackupHead } from "../BackupAgent";
import type { Phase } from "./finale-state";

const vars = (v: Record<string, number>) => v as CSSProperties;

/** Part of one column of old backups. Rows and columns as in the hero. */
function Stack({ c, from, to }: { c: number; from: number; to: number }) {
  const rows = Array.from({ length: to - from }, (_, i) => from + i);
  return (
    <svg
      viewBox={`0 0 40 ${rows.length * 43 - 3}`}
      className="finale-stack"
      style={vars({ "--c": c, "--r": from, "--rows": rows.length })}
    >
      {rows.map((r, i) => (
        <g key={r} transform={`translate(0 ${i * 43})`}>
          <rect width="40" height="40" rx="5" />
          <path d="M9 30h22" />
          <text x="20" y="21">
            {r * 8 + c + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** 36 to 40, near enough now to have faces. */
function Newest({ safe }: { safe: boolean }) {
  return (
    <svg viewBox="0 0 216 40" className="finale-newest">
      {[36, 37, 38, 39, 40].map((n, i) => (
        <g key={n} transform={`translate(${i * 44} 0)`}>
          <g className="finale-new" style={vars({ "--c": i })}>
            <rect x="1.5" y="1.5" width="37" height="37" rx="4" />
            {safe ? (
              <path d="M9 14q4-5 8 0M23 14q4-5 8 0M15 20q5 5 10 0" />
            ) : (
              <>
                <circle cx="13" cy="13" r="3.2" />
                <circle cx="27" cy="13" r="3.2" />
                <path d="M16 22q4-4 8 0" />
              </>
            )}
            <text x="20" y="35">
              {n}
            </text>
          </g>
        </g>
      ))}
    </svg>
  );
}

function Agent({ phase }: { phase: Phase }) {
  const free = phase === "done";
  return (
    <svg viewBox="0 0 300 200" className="finale-agent">
      <path className="finale-rope" d="M9 185 98 117 150 78" />
      <path
        className="finale-limb"
        d={
          free
            ? "M168 150 160 190M196 158 204 190"
            : "M164 150 118 190M196 158 164 190"
        }
      />
      <path
        className="finale-shoe"
        d={free ? "M146 193h18M190 193h18" : "M104 193h18M150 193h18"}
      />
      <g className="finale-lean">
        <path className="finale-limb" d="M168 128 118 104" />
        <g transform="translate(180 168) rotate(15)">
          <BackupHead
            mood={free ? "relieved" : "uneasy"}
            look={phase === "asking" ? [-4, 0] : [-5, 6]}
          />
        </g>
        {free ? (
          <path className="finale-limb finale-wave loop" d="M218 110 262 62" />
        ) : (
          <path className="finale-limb" d="M144 132 96 120" />
        )}
      </g>
      <g className="finale-pulley">
        <circle cx="15" cy="198" r="15" />
        <circle cx="15" cy="198" r="4" />
      </g>
    </svg>
  );
}

const columns = [0, 1, 2, 3, 4, 5, 6, 7];

/** The hero's picture on one screen: agent, ledge, 40 backups, bin. */
export function Art({ phase, again }: { phase: Phase; again: boolean }) {
  const done = phase === "done";
  return (
    <div
      className="finale-art"
      data-phase={phase}
      data-again={again || undefined}
      aria-hidden="true"
    >
      <div className="finale-hang">
        <div className="finale-load">
          <svg viewBox="0 0 360 264" className="finale-sling">
            <path
              className="finale-rope"
              d="M180-90V38M180 0 6 38V256M180 0 354 38V256"
            />
            <path className="finale-pallet" d="M0 258H360" />
          </svg>
          <Newest safe={done} />
          {columns.map((c) => (
            <Stack key={c} c={c} from={0} to={2} />
          ))}
          {/* The newest five sit under columns 4 to 8 of the last row. */}
          {columns.map((c) => (
            <Stack key={c} c={c} from={2} to={c < 3 ? 5 : 4} />
          ))}
        </div>
      </div>
      <p className="finale-quip">
        <b>38</b> Told you I’m from this week.
      </p>
      <div className="finale-bin">
        <span>Delete</span>
        <span>35 gone</span>
      </div>
      <div className="finale-ledge" />
      <Agent phase={phase} />
    </div>
  );
}
