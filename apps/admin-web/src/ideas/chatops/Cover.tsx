import "./cover.css";
import { Stage } from "./curtain-cast";
import { start, type Evening } from "./curtain-state";

/** The show as it was sent: everything works, except the horse. */
const show: Evening = { ...start, phase: "over", beat: 5 };

export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path d="M0 0h400v300H0z" fill="#2a1416" />
      <path d="M22 30q0-12 12-12h332q12 0 12 12v218H22z" fill="#b98a3c" />
      <path
        d="M44 26h.1M70 26h.1M96 26h.1M122 26h.1M148 26h.1M174 26h.1M200 26h.1M226 26h.1M252 26h.1M278 26h.1M304 26h.1M330 26h.1M356 26h.1"
        stroke="#fff6d8"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <svg x="32" y="36" width="336" height="204" viewBox="0 0 900 470">
        <Stage e={show} />
      </svg>
      <g className="ct-cover-left">
        <path d="M32 36h48q-4 120-26 204H32z" fill="#7d2737" />
        <path
          d="M44 36h9q0 120-12 204h-9zM64 36h8q-4 120-22 204h-7z"
          fill="#551723"
        />
      </g>
      <g className="ct-cover-right">
        <path d="M368 36h-48q4 120 26 204h22z" fill="#7d2737" />
        <path
          d="M356 36h-9q0 120 12 204h9zM336 36h-8q4 120 22 204h7z"
          fill="#551723"
        />
      </g>
      <path
        d="M32 36h336q-28 34-56 0-28 34-56 0-28 34-56 0-28 34-56 0-28 34-56 0-28 34-56 0z"
        fill="#8a2c3d"
        stroke="#c99c4c"
        strokeWidth="3"
      />
      <g fill="#4b2c2a">
        <path d="M20 300q0-44 28-44t28 44zM96 300q2-34 34-34t34 34zM330 300q-2-46 26-46t30 46z" />
        <path
          d="M180 300v-20h-10v-6h16v-34h38v34h16v6h-10v20zM258 300q0-38 26-38t28 38z"
          fill="#3d2a38"
        />
      </g>
    </svg>
  );
}
