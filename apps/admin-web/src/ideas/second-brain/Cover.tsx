import "./cover.css";
import { Mole } from "./Mole";

/** Drawers from edge to edge, and somebody with a card for one of them. */
export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path d="M0 0h400v300H0z" fill="#5b3b24" />
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3].map((c) => (
          <g
            key={`${r}${c}`}
            transform={`translate(${c * 100 + 3} ${r * 75 + 3})`}
          >
            <path d="M0 0h94v69H0z" fill="#2c1b10" />
            {r === 2 && c === 0 && (
              <path
                d="M10 4h26v40H10zM32 9h26v36H32zM56 3h26v40H56z"
                fill="#f3e3bb"
                stroke="#b99a63"
                strokeWidth="2"
              />
            )}
            <g
              className={r === 2 && c === 0 ? "sb-cover-open" : undefined}
              transform={r === 2 && c === 0 ? "translate(0 30)" : undefined}
            >
              <path
                d={r === 2 && c === 0 ? "M0 0h94v39H0z" : "M0 0h94v69H0z"}
                fill="#93663f"
              />
              <path
                d="M21 13h52v17H21z"
                fill="#f3e3bb"
                stroke="#dba850"
                strokeWidth="3"
              />
              {!(r === 2 && c === 0) && (
                <circle cx="47" cy="48" r="6" fill="#dba850" />
              )}
            </g>
          </g>
        )),
      )}
      <path
        d="M190 0v300M262 0v300M190 40h72M190 100h72M190 160h72M190 220h72M190 280h72"
        stroke="#c99a5b"
        strokeWidth="11"
      />
      <g className="sb-cover-mole">
        <svg x="86" y="34" width="216" height="254" overflow="visible">
          <Mole pose="goes" />
        </svg>
      </g>
    </svg>
  );
}
