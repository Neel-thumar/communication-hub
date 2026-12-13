import { useCallback, useEffect, useRef, useState } from "react";

type Line = {
  /** device: a sensor or machine; human: a person; agent: an AI agent. */
  kind: "device" | "human" | "agent";
  from: string;
  text: string;
};

type Scenario = {
  sector: string;
  channel: string;
  devices: number;
  transport: string;
  // Full class strings, so Tailwind sees them literally.
  dot: string;
  agent: string;
  chip: string;
  lines: Line[];
};

const scenarios: Scenario[] = [
  {
    sector: "Data centre · IoT",
    channel: "server-room",
    devices: 3,
    transport: "chat channel · REST",
    dot: "bg-indigo-500",
    agent: "bg-indigo-600 text-white",
    chip: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    lines: [
      { kind: "device", from: "sensor-7", text: "temp=21.4C humidity=48%" },
      { kind: "human", from: "phone", text: "Is the server room OK?" },
      {
        kind: "agent",
        from: "ai-agent",
        text: "Yes. Within range for the last 6 hours.",
      },
      { kind: "device", from: "sensor-7", text: "temp=26.9C humidity=51%" },
      {
        kind: "agent",
        from: "ai-agent",
        text: "Temperature rising. Notifying on-call.",
      },
    ],
  },
  {
    sector: "Healthcare",
    channel: "ward-3-monitors",
    devices: 4,
    transport: "chat channel · WebSocket",
    dot: "bg-rose-500",
    agent: "bg-rose-600 text-white",
    chip: "bg-rose-50 text-rose-700 ring-rose-200",
    lines: [
      { kind: "device", from: "bed-12", text: "SpO2 91% · HR 112" },
      {
        kind: "agent",
        from: "triage-agent",
        text: "Below 92% for 3 min. Paging the on-call nurse.",
      },
      { kind: "human", from: "nurse-station", text: "On my way to bed 12." },
      { kind: "device", from: "bed-12", text: "SpO2 96% · HR 94" },
      {
        kind: "human",
        from: "nurse-station",
        text: "Stable now, oxygen adjusted.",
      },
    ],
  },
  {
    sector: "Logistics",
    channel: "fleet-west",
    devices: 12,
    transport: "json channel · REST",
    dot: "bg-amber-500",
    agent: "bg-amber-500 text-white",
    chip: "bg-amber-50 text-amber-800 ring-amber-200",
    lines: [
      { kind: "device", from: "van-14", text: '{"stop":7,"eta":"14:20"}' },
      {
        kind: "human",
        from: "dispatcher",
        text: "Ring Rd is jammed. Reroute?",
      },
      {
        kind: "agent",
        from: "route-agent",
        text: "Rerouted via Bay St. New ETA 14:05.",
      },
      {
        kind: "agent",
        from: "notify-bot",
        text: "Customer told: arriving around 14:05.",
      },
      {
        kind: "device",
        from: "van-14",
        text: '{"stop":7,"status":"delivered"}',
      },
    ],
  },
  {
    sector: "Agriculture",
    channel: "greenhouse-2",
    devices: 6,
    transport: "chat channel · WebSocket",
    dot: "bg-emerald-500",
    agent: "bg-emerald-600 text-white",
    chip: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    lines: [
      { kind: "device", from: "soil-probe-b", text: "moisture=18% temp=29C" },
      {
        kind: "agent",
        from: "farm-agent",
        text: "Under 22%. Starting zone B drip for 12 min.",
      },
      { kind: "human", from: "owner", text: "Skip zone A, it rained there." },
      {
        kind: "agent",
        from: "farm-agent",
        text: "Got it. Zone A paused until tomorrow.",
      },
      { kind: "device", from: "soil-probe-b", text: "moisture=27% ✓" },
    ],
  },
];

const N = scenarios.length;
const LINE_MS = 1400; // a new message
const HOLD_MS = 2600; // after the last message, before rotating
const CYCLE_MS = 900; // matches --animate-card-cycle
const SWAP_MS = 360; // old front card is invisible here: safe to change content
const PREVIEW = 2; // lines a waiting card shows, so promotion never changes it

// Position of a card by its distance from the front. Only transform and
// opacity change, so the browser composites the motion without layout.
const slots = [
  "z-30 translate-x-0 translate-y-0 rotate-0 scale-100 opacity-100",
  "z-20 translate-x-4 translate-y-3 rotate-[3deg] scale-[0.96] opacity-100",
  "z-10 -translate-x-4 translate-y-5 -rotate-[3deg] scale-[0.92] opacity-90",
  "z-0 translate-x-1 translate-y-8 rotate-[6deg] scale-[0.88] opacity-70",
];

const bubble = {
  device: "bg-slate-100 font-mono text-[12px] text-slate-800",
  human: "bg-sky-100 text-sky-950",
} as const;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

function Card({
  s,
  shown,
  typing,
}: {
  s: Scenario;
  shown: number;
  typing: boolean;
}) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10">
      <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3">
        <span className={`size-2.5 rounded-full ${s.dot}`} />
        <span className="text-sm font-semibold text-slate-800">
          # {s.channel}
        </span>
        <span
          className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${s.chip}`}
        >
          {s.devices} devices
        </span>
      </div>
      <div className="flex flex-1 flex-col justify-end gap-2.5 overflow-hidden p-4">
        {s.lines.slice(0, shown).map((m, i) => (
          <div
            key={i}
            className={`flex animate-pop-in flex-col ${m.kind === "human" ? "items-end" : "items-start"}`}
          >
            <span className="mb-0.5 px-1 text-[10px] font-medium text-slate-400">
              {m.from}
            </span>
            <span
              className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px] leading-5 ${
                m.kind === "agent" ? s.agent : bubble[m.kind]
              }`}
            >
              {m.text}
            </span>
          </div>
        ))}
        {typing && (
          <div className="flex gap-1 px-2 pt-1">
            {["", "[animation-delay:150ms]", "[animation-delay:300ms]"].map(
              (d) => (
                <span
                  key={d}
                  className={`size-1.5 animate-bounce rounded-full bg-slate-300 ${d}`}
                />
              ),
            )}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between bg-slate-900 px-4 py-3 font-mono text-[11px] leading-5 text-slate-300">
        <span>
          <span className="text-emerald-400">POST</span>{" "}
          /api/v1/channels/…/messages
        </span>
        <span className="text-slate-500">{s.transport}</span>
      </div>
    </div>
  );
}

/**
 * A stack of real-world example channels. The front card plays its
 * conversation, then rotates to the back; a click (or a dot) rotates at once.
 * Pauses while hovered, focused, off screen or in a hidden tab.
 */
export function LiveDemo() {
  const reduce = prefersReducedMotion();
  const [front, setFront] = useState(0);
  const [shown, setShown] = useState(
    reduce ? scenarios[0]!.lines.length : PREVIEW,
  );
  // The card flying to the back keeps the lines it had until it is invisible.
  const [exiting, setExiting] = useState<{
    index: number;
    shown: number;
  } | null>(null);
  const [hovered, setHovered] = useState(false);
  const [visible, setVisible] = useState(true);
  const root = useRef<HTMLDivElement | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const go = useCallback(
    (target?: number) => {
      // One rotation at a time: a click mid-flight is ignored, never glitchy.
      if (exiting !== null) return;
      const next = target ?? (front + 1) % N;
      if (next === front) return;
      const nextLines = scenarios[next]!.lines.length;
      setFront(next);
      // The new front already shows PREVIEW lines; keep them, type the rest.
      setShown(reduce ? nextLines : Math.min(PREVIEW, nextLines));
      if (reduce) return;
      setExiting({ index: front, shown });
      timers.current.push(
        setTimeout(
          () => setExiting((e) => (e ? { ...e, shown: PREVIEW } : e)),
          SWAP_MS,
        ),
        setTimeout(() => setExiting(null), CYCLE_MS),
      );
    },
    [exiting, front, reduce, shown],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  // Pause when scrolled away or the tab is hidden: no work nobody sees.
  useEffect(() => {
    const el = root.current;
    const update = (inView: boolean) =>
      setVisible(inView && document.visibilityState === "visible");
    let inView = true;
    const onVisibility = () => update(inView);
    document.addEventListener("visibilitychange", onVisibility);
    let io: IntersectionObserver | undefined;
    if (el && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(([entry]) => {
        inView = entry?.isIntersecting ?? true;
        update(inView);
      });
      io.observe(el);
    }
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      io?.disconnect();
    };
  }, []);

  // One timer drives both typing and rotation.
  const total = scenarios[front]!.lines.length;
  useEffect(() => {
    if (reduce || !visible || exiting !== null) return;
    // Hover or focus holds the finished card; typing still plays.
    if (hovered && shown >= total) return;
    const id = setTimeout(
      () => (shown < total ? setShown(shown + 1) : go()),
      shown < total ? LINE_MS : HOLD_MS,
    );
    return () => clearTimeout(id);
  }, [reduce, hovered, visible, exiting, shown, total, go]);

  return (
    <div ref={root} className="w-full max-w-md">
      <button
        type="button"
        onClick={() => go()}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        aria-label={`Example: ${scenarios[front]!.sector}. Show the next example`}
        className="grid w-full cursor-pointer rounded-2xl pb-8 text-left focus-visible:outline-offset-8"
      >
        {scenarios.map((s, i) => {
          const slot = (i - front + N) % N;
          const isFront = slot === 0;
          return (
            <div
              key={s.channel}
              aria-hidden="true"
              className={`col-start-1 row-start-1 h-[26rem] origin-bottom transition-[translate,rotate,scale,opacity] duration-[900ms] ease-[cubic-bezier(0.4,0,0.2,1)] will-change-[translate,rotate,scale,opacity] ${`${slots[slot]} ${exiting?.index === i ? "animate-card-cycle" : ""}`}`}
            >
              <Card
                s={s}
                shown={
                  exiting?.index === i
                    ? exiting.shown
                    : isFront
                      ? shown
                      : reduce
                        ? s.lines.length
                        : PREVIEW
                }
                typing={isFront && !reduce && shown < s.lines.length}
              />
            </div>
          );
        })}
      </button>
      <div className="mt-2 flex items-center justify-center gap-3">
        <span className="text-xs font-medium text-slate-500">
          {scenarios[front]!.sector}
        </span>
        <span className="flex gap-1.5">
          {scenarios.map((s, i) => (
            <button
              key={s.channel}
              type="button"
              aria-label={`Show ${s.sector} example`}
              aria-current={i === front}
              onClick={() => go(i)}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === front
                  ? `w-5 ${s.dot}`
                  : "w-1.5 bg-slate-300 hover:bg-slate-400"
              }`}
            />
          ))}
        </span>
      </div>
    </div>
  );
}
