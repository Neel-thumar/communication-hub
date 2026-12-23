import "./cover.css";
import { Fringe, Moth, Patch, Threads } from "./scarf-art";
import { start } from "./scarf-state";

/** Three patches, one thread snapped, and the inspector has seen it. */
export default function Cover() {
  const [a, b, c] = [start.rows[1]!, start.rows[2]!, start.rows[3]!];
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path d="M0 0h400v300H0z" fill="#b3a2b3" />
      <svg x="-14" y="128" width="32" height="128" viewBox="0 0 4 16">
        <Fringe whole down={false} />
      </svg>
      <svg x="18" y="128" width="128" height="128" viewBox="0 0 16 16">
        <Patch hash={a.hash} seq={a.seq} />
      </svg>
      <svg
        x="146"
        y="128"
        width="13"
        height="128"
        viewBox="0 0 1.6 16"
        overflow="visible"
      >
        <Threads
          at={[2, 5, 8, 11, 14]}
          down={false}
          snapped={false}
          color="#efe3cc"
        />
      </svg>
      <svg x="159" y="128" width="128" height="128" viewBox="0 0 16 16">
        <Patch hash={b.hash} seq={b.seq} />
      </svg>
      <g className="sn-cover-end">
        <svg
          x="290"
          y="136"
          width="18"
          height="128"
          viewBox="0 0 1.6 16"
          overflow="visible"
        >
          <Threads
            at={[2, 5, 8, 11, 14]}
            down={false}
            snapped
            color="#efe3cc"
          />
        </svg>
        <svg x="308" y="146" width="128" height="128" viewBox="0 0 16 16">
          <Patch hash={c.hash} seq={c.seq} />
        </svg>
      </g>
      <svg x="166" y="27" width="114" height="104.5" viewBox="0 0 120 110">
        <Moth mood="stern" busy={false} />
      </svg>
    </svg>
  );
}
