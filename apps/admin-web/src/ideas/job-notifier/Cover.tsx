import "./cover.css";
import { Loaf } from "./Loaf";

/** The oven window, and a loaf that has just noticed you. */
export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path d="M0 0h400v300H0z" fill="#3a2a20" />
      <path d="M0 262h400v38H0z" fill="#8a5a36" />
      <rect x="42" y="14" width="316" height="272" rx="16" fill="#46566b" />
      <circle cx="74" cy="42" r="12" fill="#f0dcc0" />
      <circle cx="326" cy="42" r="12" fill="#f0dcc0" />
      <rect x="110" y="28" width="180" height="28" rx="5" fill="#1d130d" />
      <path d="M122 42h56M190 42h26" stroke="#f2b35e" strokeWidth="6" />
      <rect x="62" y="86" width="276" height="182" rx="10" fill="#8f4a20" />
      <path d="M62 268v-96q60-76 138-76t138 76v96z" fill="#d98a3d" />
      <path d="M94 268q10-92 106-92t106 92z" fill="#eda94f" />
      <path d="M62 250h276" stroke="#5e3018" strokeWidth="5" />
      <path d="M94 243h212l-7 12H101z" fill="#4a2a1c" />
      <g transform="translate(200 243) scale(.62)">
        <g className="jn-cover-loaf">
          <Loaf minute={30} nerves={1} end={null} />
        </g>
      </g>
      <path
        d="M80 208l84-112M88 232l24-32"
        stroke="#fff"
        strokeWidth="7"
        strokeLinecap="round"
        opacity="0.16"
      />
      <path
        d="M68 74h264"
        stroke="#f0dcc0"
        strokeWidth="9"
        strokeLinecap="round"
      />
    </svg>
  );
}
