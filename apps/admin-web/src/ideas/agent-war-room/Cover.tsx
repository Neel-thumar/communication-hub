import "./cover.css";
import { Musician, spots } from "./band-art";
import { conduct, players, start, type Action, type Band } from "./band-state";
import { Score } from "./Score";

/** Played for real: noise first, then the same band with all three rules. */
const rule = (rule: "addressed" | "notSelf" | "eight"): Action => ({
  type: "rule",
  rule,
  now: false,
});
const steps = (n: number) =>
  Array.from({ length: n }, (): Action => ({ type: "step" }));
const tune = [
  ...steps(2),
  rule("addressed"),
  rule("notSelf"),
  rule("eight"),
  ...steps(8),
].reduce<Band>(conduct, start);
/** Without the beats in which only the rules changed. */
const shown = tune.sheet.filter((b) => b.no > 1 && b.no !== 9 && b.no !== 10);
const place = (no: number) => shown.findIndex((b) => b.no === no);
const sheet = shown.map((b, i) => ({
  no: i,
  bar: b.bar,
  notes: b.notes.map((n) => ({
    ...n,
    beat: i,
    reply:
      n.reply && place(n.reply.beat) >= 0
        ? { ...n.reply, beat: place(n.reply.beat) }
        : null,
  })),
}));

export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path d="M0 0h400v300H0z" fill="#1d1b33" />
      {players.map((p, i) => (
        <g key={p} className="aw-cover-player">
          <path
            d={`M${84 + i * 116} 0h16l34 152h-84z`}
            fill={spots[p]}
            opacity="0.26"
          />
          <svg
            x={38 + i * 116}
            y="30"
            width="112"
            height="125"
            viewBox="0 0 260 290"
          >
            <Musician who={p} mood="plays" beat={0} />
          </svg>
        </g>
      ))}
      <path d="M0 166h400v134H0z" fill="#d8d2e4" />
      <svg x="6" y="168" width="388" height="132" viewBox="0 0 652 222">
        <Score sheet={sheet} beat={sheet.length} cols={sheet.length + 1} />
      </svg>
    </svg>
  );
}
