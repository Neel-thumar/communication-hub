import type { ReactNode } from "react";
import {
  berry,
  brass,
  cream,
  deep,
  ink,
  Person,
  sea,
  Sock,
  TheKey,
  vanilla,
  wine,
} from "./kiosk-cast";
import { nameOf, type Who } from "./kiosk-lines";
import type { Box, Plan } from "./kiosk-plan";
import {
  lineNos,
  visible,
  type Kiosk,
  type Line,
  type LineNo,
  type Side,
} from "./kiosk-state";

export const u = (n: number) => `calc(var(--u) * ${n})`;
const box = ({ x, y, w, h }: Box) => ({
  left: u(x),
  top: u(y),
  width: u(w),
  height: u(h),
});
export const lineName = (line: Line, i: number) =>
  line.who ? nameOf(line.who) : `Line ${i + 1}`;

/** Striped cloth with a wavy edge. */
function Awning({
  plan,
  w,
  colors,
}: {
  plan: Plan;
  w: number;
  colors: [string, string];
}) {
  const { y, h } = plan.awning;
  const count = Math.round(w / (plan.wide / 20));
  const s = w / count;
  return (
    <svg
      className="bk-awning"
      style={box({ x: 0, y, w, h })}
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, i) => (
        <path
          key={i}
          d={`M${i * s} 0h${s + 0.4}v${h - s / 2}a${s / 2} ${s / 2} 0 0 1 ${-s} 0z`}
          fill={colors[i % 2]}
        />
      ))}
    </svg>
  );
}

/** Letters on the roof. From behind you see their unpainted backs. */
function RoofSign({ plan, behind = false }: { plan: Plan; behind?: boolean }) {
  return (
    <div
      className="bk-sign"
      data-behind={behind || undefined}
      style={{ height: u(plan.awning.y) }}
      aria-hidden="true"
    >
      <span>Back in </span>
      <span>five minutes</span>
    </div>
  );
}

function Wall({
  side,
  plan,
  live,
  children,
}: {
  side: Side;
  plan: Plan;
  live: boolean;
  children: ReactNode;
}) {
  const w = side === "front" || side === "back" ? plan.wide : plan.deep;
  return (
    <div
      className={`bk-wall bk-${side}`}
      data-wall={side}
      inert={!live}
      style={box({
        x: plan.cx - w / 2,
        y: plan.top,
        w,
        h: plan.floor - plan.top,
      })}
    >
      <i className="bk-boards" style={{ top: u(plan.awning.y + 4) }} />
      {children}
      <Awning
        plan={plan}
        w={w}
        colors={side === "back" ? [deep, "#cfe0da"] : [berry, cream]}
      />
    </div>
  );
}

function Head({
  line,
  i,
  k,
  behind,
  pick,
}: {
  line: Line;
  i: LineNo;
  k: Kiosk;
  behind: boolean;
  pick: (i: LineNo) => void;
}) {
  const last = line.log.at(-1);
  const state = !line.who
    ? "free"
    : line.phase === "thinking"
      ? "thinks"
      : line.phase === "leaving"
        ? "leaves"
        : line.phase === "walking"
          ? "arrives"
          : line.slow
            ? "too fast"
            : last?.from === "you"
              ? "answered"
              : "waits";
  return (
    <button
      type="button"
      className="bk-head"
      aria-pressed={k.sel === i}
      aria-label={`${behind ? "Answer" : "Be"} ${lineName(line, i)}, line ${i + 1}, ${state}`}
      onClick={(e) => {
        e.stopPropagation();
        pick(i);
      }}
    >
      <b>{lineName(line, i)}</b>
      <span>{state}</span>
    </button>
  );
}

/** The chat as the customer's browser shows it: only since they arrived. */
function Widget({ line, k }: { line: Line; k: Kiosk }) {
  const mine = visible(line);
  return (
    <div
      className="bk-chat"
      tabIndex={0}
      role="group"
      aria-label={`What ${line.who ? nameOf(line.who) : "the next visitor"} sees`}
    >
      <div>
        {/* Not a message: the bubble shows this to everybody who opens it. */}
        <p className="bk-hello">Back in 5. Write anyway.</p>
        {mine.map((n) => (
          <p
            key={n.cursor}
            className="bk-note"
            data-mine={n.from !== "you" || undefined}
            data-new={n.cursor > k.seen.front || undefined}
          >
            {n.text}
          </p>
        ))}
        {line.slow && (
          <p className="bk-empty">Slow down, please. Try again in a moment.</p>
        )}
      </div>
    </div>
  );
}

/** What you find when you turn out a visitor's pockets. */
function Pockets({ line, i }: { line: Line; i: number }) {
  const n = visible(line).length;
  return (
    <div
      className="bk-chat bk-pockets"
      tabIndex={0}
      role="group"
      aria-label="What this browser holds"
    >
      <dl>
        <dt>Visitor number</dt>
        <dd>{["7c21", "b09e", "44fa"][i]}</dd>
        <dt>Own chat</dt>
        <dd>
          {n} message{n === 1 ? "" : "s"}
        </dd>
        <dt>The key</dt>
        <dd>
          <b>not here</b>
        </dd>
      </dl>
    </div>
  );
}

/** The same chat from the bath: the whole channel, also from before. */
function Channel({ line, i, k }: { line: Line; i: number; k: Kiosk }) {
  const before = line.log.filter((n) => n.cursor <= line.since || !line.who);
  return (
    <div
      className="bk-chat"
      tabIndex={0}
      role="group"
      aria-label={`Everything on line ${i + 1}`}
    >
      <div>
        {before.map((n) => (
          <p
            key={n.cursor}
            className="bk-note"
            data-old
            data-mine={n.from === "you" || undefined}
          >
            {n.from !== "you" && <b>{nameOf(n.from)}: </b>}
            {n.text}
          </p>
        ))}
        {line.who && before.length > 0 && (
          <p className="bk-since">{nameOf(line.who)} sees only this part</p>
        )}
        {visible(line).map((n) =>
          line.who ? (
            <p
              key={n.cursor}
              className="bk-note"
              data-mine={n.from === "you" || undefined}
              data-new={n.cursor > k.seen.back || undefined}
            >
              {n.text}
            </p>
          ) : null,
        )}
        {!line.who && <p className="bk-empty">Free for the next visitor.</p>}
      </div>
    </div>
  );
}

function Bays({
  plan,
  narrow,
  k,
  behind,
  pick,
}: {
  plan: Plan;
  narrow: boolean;
  k: Kiosk;
  behind: boolean;
  pick: (i: LineNo) => void;
}) {
  const left = (i: LineNo) =>
    plan.wide / 2 + plan.bays[i] * (behind ? -1 : 1) - plan.bay / 2;
  const { y, h } = plan.screen;
  const heads = behind && narrow ? [...lineNos].reverse() : lineNos;
  const screen = (i: LineNo) =>
    behind ? (
      <Channel line={k.lines[i]} i={i} k={k} />
    ) : k.searching && k.sel === i ? (
      <Pockets line={k.lines[i]} i={i} />
    ) : (
      <Widget line={k.lines[i]} k={k} />
    );
  return (
    <>
      {lineNos.map((i) => (
        // A big target for the mouse; the button in the head does the same.
        <div
          key={i}
          className="bk-bay"
          data-chosen={k.sel === i || undefined}
          style={box({
            x: left(i),
            y: behind ? plan.glass : y,
            w: plan.bay,
            h: plan.floor - plan.top - (behind ? plan.glass : y),
          })}
          onClick={() => pick(i)}
        >
          {behind && (
            <Shade who={k.lines[i].who} line={k.lines[i]} plan={plan} />
          )}
        </div>
      ))}
      {narrow ? (
        <div
          className="bk-screen"
          style={box({ x: 6, y, w: plan.wide - 12, h })}
        >
          <div className="bk-tabs">
            {heads.map((i) => (
              <Head key={i} {...{ line: k.lines[i], i, k, behind, pick }} />
            ))}
          </div>
          {screen(k.sel)}
        </div>
      ) : (
        heads.map((i) => (
          <div
            key={i}
            className="bk-screen"
            style={box({ x: left(i), y, w: plan.bay, h })}
            onClick={() => pick(i)}
          >
            <Head {...{ line: k.lines[i], i, k, behind, pick }} />
            {screen(i)}
          </div>
        ))
      )}
      {!narrow &&
        [-0.5, 0.5].map((side) => (
          <svg
            key={side}
            className="bk-slot"
            style={box({
              x: plan.wide / 2 + side * plan.bays[2] - 20,
              y: y + 46,
              w: 40,
              h: 100,
            })}
            viewBox="-20 0 40 100"
            aria-hidden="true"
          >
            <path
              d="M-20 100V20a20 20 0 0 1 40 0v80z"
              fill={behind ? "#cfe0da" : wine}
            />
            <path
              d={`M${behind ? -7 : 7} 2v40`}
              stroke={behind ? deep : vanilla}
              strokeWidth="2"
            />
            <g
              transform={`translate(${behind ? -7 : 7} 70) scale(${behind ? -0.72 : 0.72} .72)`}
            >
              <Sock color={behind ? berry : sea} />
            </g>
          </svg>
        ))}
    </>
  );
}

/** Somebody behind frosted glass. */
function Shade({
  who,
  line,
  plan,
}: {
  who: Who | null;
  line: Line;
  plan: Plan;
}) {
  const h = plan.floor - plan.top - plan.glass;
  return (
    <svg
      className="bk-glass"
      viewBox={`${-plan.bay / 2} ${-h} ${plan.bay} ${h}`}
      aria-hidden="true"
    >
      <path
        d={`M${plan.bay * 0.18} ${-h}h${plan.bay * 0.14}L${-plan.bay * 0.1} 0h${-plan.bay * 0.14}z`}
        fill="#dcebe6"
      />
      {who && (
        <g key={who} className="bk-shade" data-phase={line.phase}>
          <g transform={`scale(${-plan.person} ${plan.person})`}>
            <Person who={who} mood="calm" />
          </g>
        </g>
      )}
    </svg>
  );
}

export function Walls({
  plan,
  narrow,
  k,
  side,
  act,
}: {
  plan: Plan;
  narrow: boolean;
  k: Kiosk;
  side: Side;
  act: {
    pick: (i: LineNo) => void;
    key: () => void;
    cupboard: () => void;
    snail: () => void;
  };
}) {
  const h = plan.floor - plan.top;
  const bays = { plan, narrow, k, pick: act.pick };
  const climb = Math.min(1, (Math.abs(k.turned) + k.snail) / 28);
  return (
    <>
      <Wall side="front" plan={plan} live={side === "front"}>
        <RoofSign plan={plan} />
        <Bays {...bays} behind={false} />
      </Wall>
      <Wall side="back" plan={plan} live={side === "back"}>
        <RoofSign plan={plan} behind />
        <Bays {...bays} behind />
        <button
          type="button"
          className="bk-key"
          style={box({
            ...plan.key,
            x: plan.wide / 2 + plan.key.x - plan.key.w / 2,
          })}
          onClick={act.key}
        >
          <svg viewBox="-22 -12 48 112" aria-hidden="true">
            <path
              d="M0-8v14"
              stroke={ink}
              strokeWidth="5"
              strokeLinecap="round"
            />
            <g key={k.keyTakes + k.keyTries} className="bk-swing">
              <TheKey />
            </g>
          </svg>
          <span>The key</span>
        </button>
      </Wall>
      <Wall side="left" plan={plan} live={side === "left"}>
        <Role plan={plan} />
        <svg
          className="bk-side-art"
          viewBox={`0 0 ${plan.deep} ${h}`}
          aria-hidden="true"
        >
          <path
            d={`M${plan.deep * 0.5} ${h * 0.33}V${h * 0.5}`}
            stroke={ink}
            strokeWidth={plan.deep * 0.017}
          />
          <rect
            x={plan.deep * 0.25}
            y={h * 0.5}
            width={plan.deep * 0.5}
            height={h * 0.2}
            rx="6"
            fill={deep}
          />
          <circle
            cx={plan.deep * 0.5}
            cy={h * 0.57}
            r={plan.deep * 0.09}
            fill={cream}
          />
          <path
            d={`M${plan.deep * 0.5} ${h * 0.57}l${plan.deep * 0.05}-${h * 0.03}`}
            stroke={berry}
            strokeWidth="4"
          />
          <path
            d={`M${plan.deep * 0.84} ${h - 6}V${h * (0.93 - climb * 0.5)}`}
            stroke="#f4ead0"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <g
            transform={`translate(${plan.deep * 0.84} ${h * (0.93 - climb * 0.5)}) scale(${plan.deep / 300 + 0.35})`}
          >
            <path
              d="M8 16q-10-2-10-14V-16q0-8-6-10"
              fill="none"
              stroke="#c98d70"
              strokeWidth="9"
              strokeLinecap="round"
            />
            <path
              d="M-6-24l-9-6M-9-27l-3-10"
              stroke="#c98d70"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="12" cy="-2" r="16" fill={wine} />
            <path
              d="M12-2a5 5 0 1 1 5 5 9 9 0 1 1-9-13"
              fill="none"
              stroke="#e58fa8"
              strokeWidth="3"
            />
          </g>
        </svg>
        <p className="bk-meter" style={{ top: u(h * 0.635) }}>
          to Linkwell
        </p>
        <button
          type="button"
          className="bk-plate bk-snail"
          style={{ top: u(h * 0.8) }}
          onClick={act.snail}
        >
          Ask the snail
        </button>
      </Wall>
      <Wall side="right" plan={plan} live={side === "right"}>
        <Role plan={plan} />
        <Cupboard plan={plan} h={h} k={k} />
        <button
          type="button"
          className="bk-plate"
          style={{ top: u(h * 0.87) }}
          onClick={act.cupboard}
        >
          {k.cupboard === "shut" ? "Open it" : "Take one"}
        </button>
      </Wall>
    </>
  );
}

const Role = ({ plan }: { plan: Plan }) => (
  <p
    className="bk-role"
    style={{ top: u(plan.awning.y + plan.awning.h * 1.3) }}
  >
    Your server
  </p>
);

function Cupboard({ plan, h, k }: { plan: Plan; h: number; k: Kiosk }) {
  const w = plan.deep;
  const open = k.cupboard === "open";
  const [x, y, cw, ch] = [w * 0.16, h * 0.38, w * 0.68, h * 0.46];
  const s = w / 300;
  return (
    <svg className="bk-side-art" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <rect
        x={x - 6 * s}
        y={y - 6 * s}
        width={cw + 12 * s}
        height={ch + 12 * s}
        fill="#a9743f"
      />
      <rect {...{ x, y }} width={cw} height={ch} fill="#4b2c33" />
      {[0, 1, 2, 3].map((row) => (
        <g key={row}>
          {[0, 1, 2, 3].map((col) => (
            <g
              key={col}
              transform={`translate(${x + cw * (0.16 + col * 0.225)} ${y + ch * (0.16 + row * 0.245)}) scale(${-0.92 * s} ${0.92 * s}) rotate(${((row * 5 + col * 7) % 5) * 5 - 10})`}
            >
              {(k.rightSock && row === 1 && col === 2) || (
                <Sock
                  color={[berry, sea, brass, "#8d6a8a"][(row + col) % 4]!}
                />
              )}
            </g>
          ))}
        </g>
      ))}
      <g className="bk-door" data-open={open || undefined}>
        <rect {...{ x, y }} width={cw} height={ch} fill="#c98f58" />
        <rect
          x={x + 14 * s}
          y={y + 14 * s}
          width={cw - 28 * s}
          height={ch - 28 * s}
          fill="none"
          stroke="#a9743f"
          strokeWidth={5 * s}
        />
        <circle cx={x + cw - 26 * s} cy={y + ch / 2} r={8 * s} fill={ink} />
      </g>
      {!open && (
        // One of them didn't quite fit.
        <g
          transform={`translate(${x + cw + 1 * s} ${y + ch * 0.8}) scale(${-0.92 * s} ${0.92 * s}) rotate(16)`}
        >
          <Sock color={sea} />
        </g>
      )}
    </svg>
  );
}
