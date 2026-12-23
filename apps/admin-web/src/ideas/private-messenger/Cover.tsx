import { Bust, Hands, Head, Person } from "./tree-cast";
import { Canopy, HouseBack, HouseFront } from "./tree-scene";
import "./cover.css";

const crew = [
  ["mo", 118],
  ["you", 236],
  ["bea", 354],
] as const;

/** Three flat faces above, one normal child below. */
export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect width="400" height="300" fill="#39506b" />
      <circle cx="342" cy="104" r="30" fill="#dfd9c4" />
      <g transform="translate(-160 -4) scale(.5)">
        <Canopy />
      </g>
      <path
        d="M118 150H196C200 220 216 262 250 300H60C96 262 114 220 118 150Z"
        fill="#4a3a35"
      />
      <path d="M142 150h4L122 300h-7ZM172 150h-4L196 300h7Z" fill="#c9a878" />
      <path
        d="M138 182h38M133 212h49M127 252h62"
        stroke="#eab765"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <g transform="translate(8 26) scale(.47)">
        <HouseBack lights={false} />
        {crew.map(([who, x]) => (
          <g key={who} transform={`translate(${x} 154) scale(1.16)`}>
            <Bust who={who}>
              <Head who={who} mood="flat" look={[4, 3]} />
            </Bust>
            <Hands who={who} />
          </g>
        ))}
        <HouseFront lights={false} />
      </g>
      <path d="M0 284Q200 268 400 280V300H0Z" fill="#4e6647" />
      <g transform="translate(292 322) scale(.86)">
        <g className="th-cover-kevin">
          <Person who="kevin" look={[-4, -3]} />
        </g>
      </g>
    </svg>
  );
}
