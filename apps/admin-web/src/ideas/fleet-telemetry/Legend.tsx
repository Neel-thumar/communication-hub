import type { ReactNode } from "react";
import { BOX, BoatArt, Wave } from "./boats-art";

const ink = "#243b53";
const plum = "#8a2656";

const Row = ({
  sign,
  title,
  children,
}: {
  sign: ReactNode;
  title: string;
  children: ReactNode;
}) => (
  <li>
    <svg viewBox="0 0 160 90" aria-hidden="true">
      {sign}
    </svg>
    <div>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  </li>
);

const Boat = ({ x }: { x: number }) => (
  <svg viewBox={BOX} x={x} y="8" width="88" height="72">
    <BoatArt id="left" />
    <Wave />
  </svg>
);

/** The corner of a chart that explains its signs. Here they are the parts. */
export function Legend({
  payload,
  name,
}: {
  payload: Record<string, string | number>;
  name: string;
}) {
  return (
    <section className="ft-legend" aria-labelledby="ft-legend">
      <div className="ft-legend-head">
        <h2 id="ft-legend">Signs used on this chart</h2>
        <p>
          They are also the parts you build: a small script on every boat, and
          one map that reads them all. It works the same for vans, buoys or the
          robot that mows the lawn.
        </p>
      </div>
      <ul>
        <Row
          title="A dot is one message"
          sign={
            <path
              d="M18 60h0M44 48h0M70 42h0M98 44h0M126 54h0"
              stroke={ink}
              strokeWidth="12"
              strokeLinecap="round"
            />
          }
        >
          The last one from <em>{name}</em>:
          <code>
            {Object.entries(payload).map(([key, value]) => (
              <span key={key}>
                {key}: {value}
              </span>
            ))}
          </code>
        </Row>
        <Row
          title="A hollow boat is your own guess"
          sign={
            <g className="ft-hollow">
              <Boat x={36} />
            </g>
          }
        >
          Linkwell only passes on what arrives. Your map compares the last dot
          with the clock and decides when to worry. Too early, and every
          submarine is an emergency.
        </Row>
        <Row
          title="A ring is a dot that came late"
          sign={
            <g strokeLinecap="round">
              <path
                d="M18 60h0M44 48h0M70 42h0M98 44h0M126 54h0"
                stroke={ink}
                strokeWidth="14"
              />
              <path
                d="M44 48h0M70 42h0M98 44h0"
                stroke="#f6edd6"
                strokeWidth="7"
              />
            </g>
          }
        >
          If the boat writes a log, it can post it later. Put the boat’s own
          time in the message: the hub only knows when it arrived.
        </Row>
        <Row
          title="A flag is a call that waits"
          sign={
            <g>
              <path
                d="M52 78V14"
                stroke={ink}
                strokeWidth="5"
                strokeLinecap="round"
              />
              <path d="M54 14H112L96 30L112 46H54Z" fill={plum} />
            </g>
          }
        >
          “Come home” is a message too. The boat reads on from its bookmark when
          it can, and answers when it has heard. Before that, you don’t know.
        </Row>
        <Row
          title="One channel for each boat"
          sign={
            <g strokeLinecap="round" strokeWidth="7" strokeDasharray="0 15">
              <path d="M16 22H150" stroke={ink} />
              <path d="M16 46H150" stroke={plum} />
              <path d="M16 70H150" stroke="#3e6350" />
            </g>
          }
        >
          Then no boat can read the others, or give them orders, and a chatty
          one can’t push out your call. The map’s device is assigned to all of
          them.
        </Row>
      </ul>
    </section>
  );
}
