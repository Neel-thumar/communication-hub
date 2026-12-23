import {
  Bath,
  berry,
  cream,
  deep,
  Person,
  sea,
  TheKey,
  vanilla,
} from "./kiosk-cast";

/** The kiosk standing sideways: a customer, the wall, and you in the bath. */
export default function Cover() {
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path d="M-200 0h800v300h-800z" fill="#f2cfc0" />
      <circle cx="296" cy="78" r="34" fill={cream} />
      <path d="M-200 158h800v64h-800z" fill={sea} />
      <path
        d="M10 178h34M356 176h40M330 196h26"
        stroke="#8dbcc3"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M-200 216h800v90h-800z" fill="#d6a56c" />
      <path d="M-200 216h800v6h-800z" fill="#c08c55" />
      {/* The customers' half and yours, back to back. */}
      <path d="M126 58h30v194h-30z" fill={vanilla} />
      <path d="M156 58h30v194h-30z" fill="#3f7782" />
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          d={`M${120 + i * 18} 42h18.3v24a9 9 0 0 1-18 0z`}
          fill={[berry, cream, deep, "#cfe0da"][i]}
        />
      ))}
      <g transform="translate(171 84) scale(.6)">
        <g className="bk-cover-key">
          <TheKey />
        </g>
      </g>
      <g transform="translate(86 264) scale(.72)">
        <Person who="klink" mood="smug" look={[3.4, 0]} />
      </g>
      <g transform="translate(262 266) scale(.43)">
        <Bath mood="reading" />
      </g>
    </svg>
  );
}
