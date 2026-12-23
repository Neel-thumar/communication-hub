import { BOX, BoatArt, Wave } from "./boats-art";
import { coast } from "./chart";
import { sheets } from "./Chart";
import "./cover.css";

const ink = "#243b53";
const land = coast(
  [
    [-80, -80],
    [150, -80],
    [128, 10],
    [140, 54],
    [104, 88],
    [96, 136],
    [52, 160],
    [40, 214],
    [10, 250],
    [16, 380],
    [-80, 380],
  ],
  12,
);
const trail =
  "M64 250h0M82 243h0M100 237h0M118 232h0M137 228h0M156 224h0M175 219h0M193 212h0M210 203h0";

/** The swan has a signal. The one it is looking for has not. */
export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path fill="#a9c7c9" d="M0 0H400V300H0Z" />
      <path
        stroke={ink}
        strokeWidth=".8"
        opacity=".3"
        d="M120 300L400 60M120 300L340 0M120 300L220 0M120 300L400 180M0 262H400M330 0V300"
      />
      {(
        [
          [44, "#8fb3b8"],
          [41, "#bcd5cf"],
          [27, "#8fb3b8"],
          [24, "#c9ddd3"],
          [12, "#7ea6ae"],
          [9, "#d8e6d8"],
        ] as const
      ).map(([width, color]) => (
        <path
          key={width}
          d={land}
          fill="none"
          stroke={color}
          strokeWidth={width}
          strokeLinejoin="round"
        />
      ))}
      <path d={land} fill="#ead9ac" stroke={ink} strokeWidth="2.4" />
      <path d={trail} stroke={ink} strokeWidth="8" strokeLinecap="round" />
      <g className="ft-cover-fog">
        <svg
          x="110"
          y="-32"
          width="350"
          height="240"
          viewBox="-190 -130 380 260"
        >
          {sheets}
        </svg>
      </g>
      <g className="ft-hollow">
        <svg x="188" y="86" width="150" height="123" viewBox={BOX}>
          <BoatArt id="unsinkable" />
          <Wave />
        </svg>
      </g>
      <svg x="22" y="150" width="154" height="126" viewBox={BOX}>
        <BoatArt id="admiral" />
        <Wave />
      </svg>
    </svg>
  );
}
