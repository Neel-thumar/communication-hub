import { memo } from "react";
import { inks } from "./band-art";
import { players, type Beat, type Note, type Player } from "./band-state";

/** Top line of everybody's staff; the lines are 8 apart. */
const top: Record<Player | "you", number> = {
  you: 5,
  coder: 50,
  reviewer: 112,
  tester: 174,
};
const HEAD = 44;
const HIGH = 226;

/** Slots are columns inside a beat, so notes at once stand on each other's toes. */
const px = (width: number, col: number, slot: number) =>
  HEAD + col * width + width * 0.28 + slot * width * 0.2;
const py = (from: Player | "you", pitch: number) => top[from] + 32 - pitch * 4;

/** Where the beam over a group starts and ends: it leans with its notes. */
function beam(group: readonly Note[]) {
  const ys = group.map((n) => py(n.from, n.pitch));
  const high = Math.min(...ys) - 17;
  const lean = Math.max(-9, Math.min(9, (ys.at(-1)! - ys[0]!) / 2));
  return [high - lean / 2, high + lean / 2] as const;
}

const Column = memo(function Column({
  beat,
  col,
  cols,
  width,
}: {
  beat: Beat;
  col: number;
  cols: number;
  width: number;
}) {
  return (
    <g className="aw-beat">
      {beat.bar && (
        <path
          d={`M${HEAD + col * width + 1} 50v156M${HEAD + col * width + 6} 50v156`}
          stroke="#1d1b33"
          strokeWidth="2.5"
        />
      )}
      {beat.notes.map((n) => (
        <Slur key={n.id} n={n} col={col} cols={cols} width={width} />
      ))}
      {players.map((p) => {
        // A beam over everything one player says at once.
        const many = beat.notes.filter((n) => n.from === p);
        if (many.length < 2) return null;
        const [from, to] = beam(many);
        return (
          <path
            key={p}
            d={`M${px(width, col, 0) + 4} ${from}L${px(width, col, many.length - 1) + 6.2} ${to}`}
            stroke="#1d1b33"
            strokeWidth="6"
          />
        );
      })}
      {beat.notes.map((n) => {
        const group = beat.notes.filter((m) => m.from === n.from);
        const [from, to] = beam(group);
        return (
          <Head
            key={n.id}
            n={n}
            x={px(width, col, n.slot)}
            stem={
              group.length > 1
                ? from + ((to - from) * n.slot) / (group.length - 1)
                : null
            }
          />
        );
      })}
    </g>
  );
});

/** From the answer back to what it answers: `replyTo`, drawn as a slur. */
function Slur({
  n,
  col,
  cols,
  width,
}: {
  n: Note;
  col: number;
  cols: number;
  width: number;
}) {
  const back = n.reply ? n.beat - n.reply.beat : 0;
  if (!n.reply || back < 1 || back > col || back > cols) return null;
  const x1 = px(width, col - back, n.reply.slot);
  const y1 = py(n.reply.from, n.reply.pitch);
  const x2 = px(width, col, n.slot);
  const y2 = py(n.from, n.pitch);
  const bow = n.stage === null ? 6 : 14;
  return (
    <path
      d={`M${x1} ${y1}Q${(x1 + x2) / 2 + bow} ${(y1 + y2) / 2 - bow} ${x2} ${y2}`}
      fill="none"
      stroke={n.stage === null ? "#1d1b33" : inks[n.from]}
      strokeWidth={n.stage === null ? 1.5 : 3.5}
      strokeLinecap="round"
      opacity={n.stage === null ? 0.7 : 1}
    />
  );
}

function Head({ n, x, stem }: { n: Note; x: number; stem: number | null }) {
  const y = py(n.from, n.pitch);
  if (n.paws)
    return (
      <g fill="#1d1b33">
        {[0, 1, 2, 3].map((i) => (
          <g
            key={i}
            transform={`translate(${x + i * 24} ${17 + (i % 2) * 11})`}
          >
            <ellipse rx="5" ry="4" />
            <circle cx="-5" cy="-6" r="2" />
            <circle cx="0" cy="-8" r="2" />
            <circle cx="5" cy="-6" r="2" />
          </g>
        ))}
      </g>
    );
  if (n.from === "you")
    return (
      <path
        d={`M${x} ${y - 11}l12 11-12 11-12-11z`}
        fill={inks.you}
        stroke="#d8d2e4"
        strokeWidth="2"
      />
    );
  const color = n.stage === null ? "#1d1b33" : inks[n.from];
  const big = n.stage !== null;
  return (
    <g>
      <path
        d={
          stem !== null
            ? `M${x + 5} ${y}V${stem}`
            : `M${x + (big ? 7 : 5)} ${y}v-30`
        }
        stroke={color}
        strokeWidth={big ? 3.4 : 2.6}
      />
      {big && stem === null && (
        <path
          d={`M${x + 7} ${y - 31}q3 9 11 12 3 6-1 12 0-10-10-13z`}
          fill={color}
        />
      )}
      <ellipse
        cx={x}
        cy={y}
        rx={big ? 8.5 : 6.2}
        ry={big ? 6.4 : 4.8}
        fill={color}
        transform={`rotate(-20 ${x} ${y})`}
      />
    </g>
  );
}

/**
 * The paper is used round and round, like an old monitor: the light runs to
 * the right, and in front of it the oldest beats disappear. So noise and tune
 * stand next to each other.
 */
export function Score({
  sheet,
  beat,
  cols,
}: {
  sheet: readonly Beat[];
  beat: number;
  cols: number;
}) {
  const width = 1056 / 24 / (cols / 24) / (cols < 20 ? 1.75 : 1);
  const full = HEAD + cols * width + 4;
  return (
    <svg
      viewBox={`0 0 ${full} ${HIGH}`}
      className="aw-paper"
      role="img"
      aria-label="The score. Every message is a note on its sender’s line. Coloured notes are about the bug, black ones are compliments."
    >
      <path
        d={[
          "M0 21H" + full,
          ...players.flatMap((p) =>
            [0, 8, 16, 24, 32].map((d) => `M0 ${top[p] + d}H${full}`),
          ),
        ].join("")}
        stroke="#8a83a3"
        strokeWidth="1.2"
      />
      <path d="M10 12l12 9-12 9-10-9z" fill={inks.you} />
      {players.map((p) => (
        <g key={p} fill={inks[p]}>
          <path d={`M4 ${top[p]}h6v32H4z`} />
          <rect x="15" y={top[p] + 4} width="22" height="19" rx="5" />
          <path
            d={`M21 ${top[p] + 13}h.1M31 ${top[p] + 13}h.1`}
            stroke="#d8d2e4"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>
      ))}
      <rect
        className="aw-light"
        opacity="0.55"
        x={HEAD}
        y="0"
        width={width}
        height={HIGH}
        fill="#fff"
        style={{ transform: `translateX(${(beat % cols) * width}px)` }}
      />
      {sheet
        .filter((b) => b.no > beat - cols + 2)
        .map((b) => (
          <Column
            key={b.no}
            beat={b}
            col={b.no % cols}
            cols={cols}
            width={width}
          />
        ))}
    </svg>
  );
}
