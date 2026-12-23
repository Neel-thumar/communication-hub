import { DogBody } from "./DogBody";
import { draw, sit, stand } from "./dog-rig";
import "./cover.css";

const parts = draw({
  ...stand,
  ...sit,
  headY: -56,
  tilt: 21,
  turn: 0,
  lookX: 0,
  smile: -0.1,
  earL: 88,
  earR: 14,
  brow: 0.3,
  browL: 1,
});

/** He has been asked to delete everything. */
export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path fill="#3f6c8f" d="M0 0H400V300H0Z" />
      <path fill="#2c5270" d="M0 168H400V300H0Z" />
      <ellipse cx="200" cy="262" rx="250" ry="74" fill="#d9b27c" />
      <path
        d="M-10 214Q200 150 410 214M30 204V178M86 190V164M142 183V157M200 181V155M258 183V157M314 190V164M370 204V178"
        transform="translate(0 -14)"
        fill="none"
        stroke="#f7f0e0"
        strokeWidth="7"
      />
      <ellipse cx="150" cy="262" rx="90" ry="18" fill="#b5493b" />
      <g transform="translate(142 262) scale(1.25)">
        <DogBody parts={parts} />
      </g>
      <g transform="translate(-26 8)">
        <g className="gc-cover-card">
          <path d="M318 330V120" stroke="#8a5a34" strokeWidth="9" />
          <rect x="270" y="58" width="96" height="96" rx="9" fill="#fffaf0" />
          <path
            d="M290 86L300 78V134M343 78a14 20 0 0 1 14 20V114a14 20 0 0 1-28 0V98a14 20 0 0 1 14-20Z"
            transform="translate(-3 0)"
            fill="none"
            stroke="#2d2618"
            strokeWidth="11"
            strokeLinejoin="round"
          />
        </g>
      </g>
    </svg>
  );
}
