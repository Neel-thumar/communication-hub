import "./Cover.css";
import { Dog, Furniture, Pan, Person } from "./dinner-cast";

/** The kitchen with the pan, and two rooms where nobody comes. */
export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path d="M0 0h400v300H0z" fill="#a9543f" />
      <path d="M-40 28h228v116H-40z" fill="#b9b3a2" />
      <path d="M208 28h232v116H208z" fill="#b7c0a4" />
      <path d="M-40 160h480v112H-40z" fill="#ecd9bd" />
      <g transform="translate(116 142) scale(.7)">
        <Person who="leo" mood="smug" look={1.5} holds />
        <Furniture who="leo" front />
        <rect x="37" y="-87" width="18" height="30" rx="4" fill="#2c1712" />
        <rect x="40" y="-83" width="12" height="21" rx="1" fill="#ffd97f" />
      </g>
      <g transform="translate(284 142) scale(.7)">
        <Person who="dad" mood="happy" />
        <Furniture who="dad" front />
      </g>
      <g transform="translate(137 270) scale(.66)">
        <Person who="mia" mood="happy" />
      </g>
      <path d="M62 226h150" stroke="#7a3526" strokeWidth="9" />
      <path d="M74 226v46M200 226v46" stroke="#5d261a" strokeWidth="9" />
      <path d="M72 222h130v24q-16 9-32 0t-33 0-33 0-32 0z" fill="#d8573f" />
      <path
        d="M88 220h30M122 220h30M157 220h30"
        stroke="#fffaf0"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <g transform="translate(236 271) scale(.72)">
        <Dog phone={false} eating={false} />
      </g>
      <g transform="translate(316 268) scale(.78)">
        <g className="db-cover-pan">
          <Pan />
        </g>
      </g>
    </svg>
  );
}
