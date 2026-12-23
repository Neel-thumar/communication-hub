import "./cover.css";
import { Arms, Montague } from "./Montague";
import { moods } from "./poses";

const swoon = { ...moods.dying, left: [168, 306] } as const;

/** The end, at 71 percent. */
export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path d="M0 0h400v300H0z" fill="#d7e5dc" />
      <g transform="translate(38 50) scale(.62)">
        <path
          d="M52 178q8-46 60-36l210 14q32 8 28 60l-8 130H62z"
          fill="#f4f7f2"
        />
        <g className="sp-cover-lean" style={{ transformOrigin: "205px 330px" }}>
          <Montague pose={swoon} mem={52} />
        </g>
      </g>
      <path
        d="M0 262h210c34 0 40-74 96-74 50 0 60 40 94 52v60H0z"
        fill="#2f78ad"
      />
      <path
        d="M240 262c34-8 30-52 66-52 40 0 58 34 94 44"
        fill="none"
        stroke="#5b9bc9"
        strokeWidth="7"
      />
      <path d="M0 246h250q10 0 10 11t-10 11H0z" fill="#fff" />
      <g transform="translate(38 50) scale(.62)">
        <g className="sp-cover-lean" style={{ transformOrigin: "205px 330px" }}>
          <Arms pose={swoon} />
        </g>
      </g>
    </svg>
  );
}
