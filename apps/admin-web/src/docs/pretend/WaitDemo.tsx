import { useState } from "react";

const span = 30;
const every = 5;
const hold = 25;
const at = (second: number) => `${(second / span) * 100}%`;

/** What each way costs and when it knows, for a message at one moment. */
export function waits(wrote: number) {
  const polls = Math.max(1, Math.ceil(wrote / every));
  const held = Math.max(1, Math.ceil(wrote / hold));
  return [
    {
      name: "Ask every 5 seconds",
      asks: Array.from({ length: polls }, (_, i) => (i + 1) * every),
      knows: polls * every,
      cost: `${polls} ${polls === 1 ? "request" : "requests"}`,
    },
    {
      name: "One waiting request",
      asks: Array.from({ length: held }, (_, i) => i * hold),
      knows: wrote,
      // Each wait, and one more to read the message itself.
      cost: `${held + 1} requests`,
    },
    {
      name: "WebSocket",
      asks: [0],
      knows: wrote,
      cost: "1 connection, open all the time",
    },
  ];
}

/** Move the message in time and compare the three ways. No timers. */
export function WaitDemo() {
  const [wrote, setWrote] = useState(11);
  return (
    <section className="d-toy d-wait" aria-labelledby="wait-title">
      <label id="wait-title" htmlFor="wait-at" className="d-try-title">
        <b>Move the message.</b> The phone writes after {wrote}{" "}
        {wrote === 1 ? "second" : "seconds"}
      </label>
      <input
        id="wait-at"
        type="range"
        min={1}
        max={span}
        value={wrote}
        onChange={(event) => setWrote(+event.target.value)}
      />
      <ul className="d-wait-list">
        {waits(wrote).map((way) => (
          <li key={way.name}>
            <p>
              <b>{way.name}</b>
              <span>
                {way.knows === wrote
                  ? "Knows at once"
                  : `Knows ${way.knows - wrote} s later`}
                . {way.cost}
              </span>
            </p>
            <div className="d-wait-line" aria-hidden="true">
              {way.name !== "Ask every 5 seconds" && (
                <s style={{ width: at(way.knows) }} />
              )}
              {way.asks.map((second) => (
                <i key={second} style={{ left: at(second) }} />
              ))}
              <b style={{ left: at(way.knows) }} />
              <u style={{ left: at(wrote) }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="d-wait-key">
        <span>
          <i /> a request
        </span>
        <span>
          <u /> the phone writes
        </span>
        <span>
          <b /> your script knows
        </span>
      </p>
    </section>
  );
}
