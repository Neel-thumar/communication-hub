import { useEffect, useState } from "react";

type Msg = { who: "agent" | "sensor" | "you"; text: string };

const script: Msg[] = [
  { who: "sensor", text: "temp=21.4C humidity=48%" },
  { who: "you", text: "Is the server room OK?" },
  { who: "agent", text: "Yes. Within range for the last 6 hours." },
  { who: "sensor", text: "temp=26.9C humidity=51%" },
  { who: "agent", text: "Warning: temperature rising. Notifying on-call." },
];

const style = {
  agent: "bg-indigo-600 text-white",
  sensor: "bg-slate-100 text-slate-800",
  you: "bg-emerald-100 text-emerald-900",
} as const;
const names = { agent: "ai-agent", sensor: "sensor-7", you: "phone" } as const;

/** A looping, purely decorative preview of a channel with live messages. */
export function LiveDemo() {
  const reduce =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  const [count, setCount] = useState(reduce ? script.length : 1);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(
      () => setCount((c) => (c >= script.length + 2 ? 1 : c + 1)),
      1700,
    );
    return () => clearInterval(id);
  }, [reduce]);
  const shown = script.slice(0, Math.min(count, script.length));
  const typing = count < script.length;

  return (
    <div
      aria-hidden="true"
      className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-indigo-900/10 ring-1 ring-slate-900/5"
    >
      <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
        <span className="relative flex size-2.5 rounded-full bg-emerald-500 animate-pulse-ring" />
        <span className="text-sm font-semibold text-slate-800">
          # server-room
        </span>
        <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200">
          3 devices
        </span>
      </div>
      <div className="flex h-72 flex-col justify-end gap-2.5 overflow-hidden p-4">
        {shown.map((m, i) => (
          <div
            key={`${i}-${m.text}`}
            className={`flex animate-pop-in flex-col ${m.who === "you" ? "items-end" : "items-start"}`}
          >
            <span className="mb-0.5 px-1 text-[10px] font-medium text-slate-400">
              {names[m.who]}
            </span>
            <span
              className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px] leading-5 ${style[m.who]}`}
            >
              {m.text}
            </span>
          </div>
        ))}
        {typing && (
          <div className="flex gap-1 px-2 pt-1">
            {[0, 150, 300].map((d) => (
              <span
                key={d}
                className="size-1.5 animate-bounce rounded-full bg-slate-300"
                style={{ animationDelay: `${d}ms` }}
              />
            ))}
          </div>
        )}
      </div>
      <div className="border-t border-slate-100 bg-slate-900 px-4 py-3 font-mono text-[11px] leading-5 text-slate-300">
        <span className="text-emerald-400">POST</span>{" "}
        /api/v1/channels/…/messages
        <span className="ml-1 inline-block h-3 w-1.5 translate-y-0.5 animate-blink bg-slate-300" />
      </div>
    </div>
  );
}
