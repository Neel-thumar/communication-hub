import { useRef, useState, type PointerEvent } from "react";
import { Quill } from "./Quill";
import { wears } from "./Montague";
import {
  cores,
  gauges,
  KEEPS,
  peak,
  time,
  type Gauge,
  type Ward,
} from "./ward-state";

const label: Record<Gauge, string> = {
  disk: "disk",
  mem: "memory",
  load: "load",
};

/** One path per number; a gap where he was off. */
function path(ward: Ward, gauge: Gauge) {
  let pen = "M";
  return ward.chart
    .map(({ values }, i) => {
      if (!values) {
        pen = "M";
        return "";
      }
      const point = `${pen}${(i / (KEEPS - 1)) * 100} ${100 - values[gauge]}`;
      pen = "L";
      return point;
    })
    .join("");
}

export function Chart({
  ward,
  onMark,
}: {
  ward: Ward;
  onMark: (mark: number) => void;
}) {
  const plot = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<number | null>(null);
  const last = ward.chart.length - 1;
  const shown = ward.chart[over ?? last] ?? ward.chart[last]!;

  const heightOf = (e: PointerEvent) => {
    const box = plot.current!.getBoundingClientRect();
    return 100 - ((e.clientY - box.top) / box.height) * 100;
  };

  return (
    <div className="sp-chart">
      <div className="sp-paper">
        <h2>
          vitals <span>json channel, keeps {KEEPS}</span>
        </h2>
        <div className="sp-slide">
          <label htmlFor="sp-mark">
            Call me at <b>{ward.mark}%</b>
          </label>
          <input
            id="sp-mark"
            type="range"
            min="50"
            max="100"
            value={ward.mark}
            aria-valuetext={`${ward.mark} percent`}
            onChange={(e) => onMark(Number(e.target.value))}
          />
        </div>
        <div
          ref={plot}
          className="sp-plot"
          aria-hidden="true"
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const at = ((e.clientX - box.left) / box.width) * (KEEPS - 1);
            setOver(Math.max(0, Math.min(last, Math.round(at))));
          }}
          onPointerLeave={() => setOver(null)}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <path className="sp-grid" d="M0 0h100M0 25h100M0 50h100M0 75h100" />
            {over !== null && (
              <path
                className="sp-grid sp-hair"
                d={`M${(over / (KEEPS - 1)) * 100} 0v100`}
              />
            )}
            {gauges.map((g) => (
              <path key={g} d={path(ward, g)} stroke={wears[g]} />
            ))}
          </svg>
          {ward.chart[last]!.values &&
            gauges.map((g) => (
              <i
                key={g}
                style={{
                  background: wears[g],
                  top: `${100 - ward.chart[last]!.values![g]}%`,
                }}
              />
            ))}
          {/* The slider above does the same, for keys and small fingers. */}
          <span
            className="sp-mark"
            style={{ top: `${100 - ward.mark}%` }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              e.preventDefault();
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                onMark(heightOf(e));
            }}
          >
            <b />
          </span>
        </div>
        <dl className="sp-legend">
          {gauges.map((g) => (
            <div key={g}>
              <dt>
                <i style={{ background: wears[g] }} />
                {label[g]}
              </dt>
              <dd>
                {!shown.values
                  ? "no news"
                  : g === "load"
                    ? `${cores(shown.values.load)} of 4`
                    : `${shown.values[g]}%`}
              </dd>
            </div>
          ))}
          <div>
            <dt>{over === null ? "now" : "then"}</dt>
            <dd>{time(shown.minute)}</dd>
          </div>
        </dl>
      </div>
      <Quill
        value={peak(ward)}
        asleep={ward.off > 0}
        stomps={ward.stomps}
        minute={ward.minute}
      />
    </div>
  );
}
