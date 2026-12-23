/** The mole's things: on his desk, and in the empty end of his cabinet. */
const ink = "#281a10";
const brass = "#dba850";
const cream = "#f7ebc9";
const red = "#a8402f";
const green = "#3f6b52";

const thing = { className: "sb-thing", "aria-hidden": true } as const;

export function Lamp({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 120 110" {...thing}>
      <path d="M28 102q0-12 32-12t32 12z" fill={brass} />
      <path d="M60 94V34" stroke={brass} strokeWidth="7" />
      {!off && <path d="M20 48h80l-6 9H26z" fill="#fff3c4" />}
      <path d="M12 50Q16 14 44 12h32q28 2 32 38z" fill={green} />
      <path
        d="M26 42q4-18 20-20"
        stroke="#8fb7a4"
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M56 5h8v9h-8zM84 50v24"
        fill={brass}
        stroke={brass}
        strokeWidth="2.5"
      />
      <circle cx="84" cy="77" r="5" fill={brass} />
    </svg>
  );
}

/** A lunch tin that somebody packed in a hurry. A worm looks out. */
export function Tin() {
  return (
    <svg viewBox="0 0 120 90" {...thing}>
      <path
        d="M42 26V14h36v12"
        stroke={ink}
        strokeWidth="6"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d="M88 48q2-24 16-22 9 2 8 11"
        stroke="#d98b84"
        strokeWidth="9"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="111" cy="35" r="2" fill={ink} />
      <path d="M12 28h84q8 0 8 8v40q0 8-8 8H18q-8 0-8-8V30z" fill={red} />
      <path d="M10 48h94" stroke="#7c2c20" strokeWidth="4" />
      <path d="M50 42h16v14H50z" fill={brass} />
      <path
        d="M22 66h22M22 74h14"
        stroke={cream}
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Bell() {
  return (
    <svg viewBox="0 0 120 90" {...thing}>
      <path d="M54 14h12v14H54z" fill={ink} />
      <path d="M46 10q14-9 28 0v7H46z" fill={ink} />
      <path d="M20 70q2-44 40-44t40 44z" fill={brass} />
      <path
        d="M33 60q4-20 18-24"
        stroke="#f7dfa4"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M10 70h100v13H10z" fill={ink} />
    </svg>
  );
}

/** Blown up, and ready to be hit. */
export function Bag() {
  return (
    <svg viewBox="0 0 120 90" {...thing}>
      <path
        d="M48 26Q16 34 20 60q4 24 40 24t40-24q4-26-28-34z"
        fill="#e0c592"
      />
      <path d="M48 26L38 8l12 5 10-9 9 9 13-4-10 17z" fill="#c9a86e" />
      <path
        d="M46 28q14 5 28 0"
        stroke={red}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M36 50l10 7M82 46l-8 9M44 74l8-7"
        stroke="#b18d53"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Basket({ full }: { full: boolean }) {
  return (
    <svg viewBox="0 0 120 90" {...thing}>
      {full && (
        <>
          <path d="M30 34l6-20 20-4 10 14-6 14z" fill={cream} />
          <path d="M58 34l4-18 18-8 14 12-4 16z" fill="#e8d3a0" />
          <path
            d="M40 18l10 8M72 14l4 12"
            stroke="#b18d53"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </>
      )}
      <path d="M22 32h76L88 84H32z" fill="#5b3b24" />
      <path
        d="M38 36l6 44M60 36v44M82 36l-6 44M26 50h68M30 66h60"
        stroke="#b28549"
        strokeWidth="4"
      />
      <path d="M18 32h84" stroke={ink} strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

/** His helmet and scarf hang here, unless he's out. */
export function Hook({ out }: { out: boolean }) {
  return (
    <svg viewBox="0 0 120 120" {...thing}>
      <path d="M14 8h92v14H14z" fill="#80562f" />
      <path
        d="M36 20v16q0 7 8 6M84 20v16q0 7-8 6"
        stroke={brass}
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      {!out && (
        <>
          <path d="M22 38h22v70H22z" fill="#8fb7a4" />
          <path
            d="M22 50h22v10H22zM22 72h22v10H22zM22 94h22v8H22z"
            fill={red}
          />
          <path
            d="M25 108v8M33 108v8M41 108v8"
            stroke="#8fb7a4"
            strokeWidth="4"
          />
          <path d="M56 66q0-32 28-32t28 32z" fill={brass} />
          <path
            d="M50 66h66"
            stroke="#a87a30"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <circle
            cx="84"
            cy="50"
            r="9"
            fill="#fff3c4"
            stroke={ink}
            strokeWidth="4"
          />
        </>
      )}
    </svg>
  );
}

/** Mole of the month. There's only one candidate. */
export function Portrait() {
  return (
    <svg viewBox="0 0 120 100" {...thing}>
      <path d="M22 4h76v92H22z" fill={brass} />
      <path d="M30 12h60v76H30z" fill={green} />
      <path d="M42 88q-6-54 22-58 22 0 20 58z" fill="#4a4453" />
      <path d="M58 46q-16 2-20 11 4 8 20 7z" fill="#4a4453" />
      <circle cx="38" cy="54" r="5" fill="#e39a8c" />
      <path
        d="M50 42h12v11H50zM65 41h13v12H65z"
        fill="#dff0e8"
        stroke="#f6e3cf"
        strokeWidth="3"
      />
      <circle cx="55" cy="48" r="2.4" fill={ink} />
      <circle cx="70" cy="47" r="2.4" fill={ink} />
      <path d="M46 72q18 8 38 0v16H45z" fill="#c25b3f" />
    </svg>
  );
}

export function Stool() {
  return (
    <svg viewBox="0 0 120 84" {...thing}>
      <path
        d="M34 14L20 82M86 14l14 68M30 52h62"
        stroke="#a87a48"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path d="M22 8h76v13H22z" fill="#c99a5b" />
      <path d="M46 8q14-10 30 0z" fill={cream} />
      <path d="M44 4h34v5H44z" fill={red} />
    </svg>
  );
}
