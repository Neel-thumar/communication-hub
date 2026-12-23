import type { CSSProperties } from "react";
import { Front } from "./coop-cast";
import { CoopBack, CoopFront, DoorPanel } from "./coop-scene";
import "./cover.css";

/** The door has met Brenda. */
export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="gh-cover"
      style={{ "--tint": "#5a2340", "--amt": "16%" } as CSSProperties}
    >
      <rect width="400" height="300" fill="#9c4748" />
      <circle cx="66" cy="120" r="210" fill="#a84f4a" />
      <circle cx="66" cy="120" r="140" fill="#b95a4b" />
      <circle cx="66" cy="120" r="84" fill="#d2744f" />
      <circle cx="66" cy="120" r="46" fill="#f3b765" />
      <path d="M0 214C70 190 130 200 400 206V300H0Z" fill="#643643" />
      <path d="M0 238H400V300H0Z" fill="#7c5340" />
      <g transform="translate(108 336) scale(1.24)">
        <CoopBack lamp />
        <g style={{ "--amt": "0%" } as CSSProperties}>
          <g transform="translate(222 -84) scale(.92)">
            <Front who="pam" />
          </g>
        </g>
        <CoopFront />
        <g className="gh-cover-brenda">
          <g transform="translate(84 -54) scale(1 .95)">
            <Front who="brenda" eyes="up" />
          </g>
        </g>
        <g className="gh-cover-door">
          <g transform="translate(84 -163)">
            <DoorPanel />
          </g>
        </g>
      </g>
    </svg>
  );
}
