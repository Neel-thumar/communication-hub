/* What lies in the tray of the box. Each part sits in its own recess, in a
   220 x 200 drawing. */
const recess = "#b08649";
const paper = "#fffaf0";
const ink = "#1f2414";

export const Roll = () => (
  <>
    <rect fill={recess} x="0" y="30" width="220" height="140" rx="16" />
    <path fill={paper} d="M20 118H150V152H20l6 -9l-6 -8l6 -9Z" />
    <circle fill={paper} cx="146" cy="96" r="56" />
    <circle
      fill="none"
      stroke="#dccb9f"
      strokeWidth="4"
      cx="146"
      cy="96"
      r="40"
    />
    <circle fill="#8a6234" cx="146" cy="96" r="18" />
    {[44, 74, 104].map((x, i) => (
      <circle
        key={x}
        fill={i % 2 ? "#d8c394" : "#cf5a44"}
        cx={x}
        cy="135"
        r="9"
      />
    ))}
  </>
);

export const Stacks = () => (
  <>
    <rect fill={recess} x="8" y="24" width="98" height="152" rx="49" />
    <rect fill={recess} x="116" y="24" width="98" height="152" rx="49" />
    {[0, 1, 2, 3].map((i) => (
      <g key={i} transform={`translate(0 ${-i * 17})`}>
        <ellipse fill="#a8432f" cx="57" cy="142" rx="40" ry="25" />
        <ellipse fill="#cf5a44" cx="57" cy="133" rx="40" ry="25" />
        <ellipse fill="#d8c394" cx="165" cy="142" rx="40" ry="25" />
        <ellipse fill="#f5ead2" cx="165" cy="133" rx="40" ry="25" />
      </g>
    ))}
  </>
);

export const Server = () => (
  <>
    <rect fill={recess} x="16" y="30" width="188" height="140" rx="16" />
    <path fill="#333e24" d="M36 66H184V150H36Z" />
    <path fill="#55643a" d="M36 66L54 46H166L184 66Z" />
    <path
      d="M54 92H112M54 110H112M54 128H94"
      stroke="#55643a"
      strokeWidth="7"
      strokeLinecap="round"
    />
    {/* the token stays in here */}
    <g fill="none" stroke="#f0cf7c" strokeWidth="7" strokeLinecap="round">
      <circle cx="142" cy="96" r="13" />
      <path d="M142 109V134M142 124h11" />
    </g>
  </>
);

export const Leaflet = () => (
  <>
    <rect fill={recess} x="20" y="16" width="180" height="168" rx="16" />
    <path fill={paper} d="M44 40L112 32V160L44 168Z" />
    <path fill="#eadfc4" d="M112 32L178 42V170L112 160Z" />
    <path
      d="M58 62l38 -4M58 80l38 -4M58 98l26 -3"
      stroke="#8d7b4a"
      strokeWidth="5"
      strokeLinecap="round"
    />
    {[0, 1, 2, 3].map((i) => (
      <circle
        key={i}
        fill="#cf5a44"
        cx={130 + i * 11}
        cy={132 - i * 20}
        r="8"
      />
    ))}
    <path
      d="M60 128l9 9l18 -22"
      fill="none"
      stroke={ink}
      strokeWidth="6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </>
);

/** A recess in the shape of somebody we know. */
export const Nobody = () => (
  <>
    <path
      fill={recess}
      d="M84 30a26 17 0 0 1 52 0C164 34 178 56 172 88C168 104 160 108 154 104C152 116 142 126 130 130V138C160 144 180 160 184 190H36C40 160 60 144 90 138V130C78 126 68 116 66 104C60 108 52 104 48 88C42 56 56 34 84 30Z"
    />
    <g fill="none" stroke="#7d5829" strokeWidth="6">
      <circle cx="89" cy="82" r="17" />
      <circle cx="131" cy="82" r="17" />
      <path d="M106 80q4 -4 8 0" />
    </g>
  </>
);
