import type { Desk } from "./desk-state";

const ink = "#1c2420";
const fur = "#d08a4e";

function Cat({ where }: { where: Desk["cat"] }) {
  const asleep = where !== "bowl";
  return (
    <g className={`tm-cat tm-cat-${where}`}>
      <path
        fill="none"
        stroke={fur}
        strokeWidth="13"
        strokeLinecap="round"
        d={asleep ? "M52-10Q86-2 60-34" : "M52-14Q88-24 78-62"}
      />
      <path fill={fur} d="M-56 0Q-62-52-6-54 60-54 60 0Z" />
      <path
        fill="none"
        stroke="#b06f38"
        strokeWidth="6"
        strokeLinecap="round"
        d="M10-52v14M26-49v14M42-42v13"
      />
      <g transform={asleep ? "translate(-34 -34)" : "translate(-52 -22)"}>
        <path
          fill={fur}
          d="M-27-16-24-42-9-29H9L24-42 27-16Q30 20 0 20T-27-16Z"
        />
        <path
          fill="none"
          stroke={ink}
          strokeWidth="3.500"
          strokeLinecap="round"
          d={
            asleep
              ? "M-17-5q5 5 10 0M7-5q5 5 10 0M-6 7q3 4 6 0 3 4 6 0"
              : "M-6 7q3 4 6 0 3 4 6 0"
          }
        />
        {!asleep && (
          <path
            stroke={ink}
            strokeWidth="8"
            strokeLinecap="round"
            d="M-12-5h.1M12-5h.1"
          />
        )}
      </g>
    </g>
  );
}

/** Home, with nobody in it but the cat. Everything here follows the shell. */
export function DeskScene({ desk }: { desk: Desk }) {
  const { heat, cat, tray, mug, saying, build } = desk;
  return (
    <svg aria-hidden="true" viewBox="0 0 760 430" className="tm-scene">
      {/* Over the whole width of the window; the page clips it. */}
      <rect className="tm-floor" x="-3000" y="392" width="7000" height="38" />
      <rect fill="#f2efe2" x="26" y="26" width="206" height="176" />
      <rect fill="#8fb0b5" x="38" y="38" width="182" height="152" />
      <path fill="#6f9481" d="M38 160q40-34 86-12t96-16v58H38Z" />
      <path stroke="#f2efe2" strokeWidth="9" d="M129 38V190" />
      <rect fill="#f2efe2" x="8" y="198" width="242" height="15" rx="3" />
      <path fill="#4b5f56" d="M34 392h78l-9-26H43Z" />

      {/* Table, laptop, mug. */}
      <path stroke="#6d4a32" strokeWidth="15" d="M318 312V396M654 312V396" />
      <rect fill="#8a6042" x="284" y="300" width="404" height="17" rx="4" />
      <rect fill="#2b3531" x="352" y="112" width="236" height="164" rx="10" />
      <rect fill="#e9ecdf" x="363" y="123" width="214" height="142" />
      <g className="tm-screen-text" fill={ink}>
        <rect fill="#fff" x="371" y="131" width="198" height="36" rx="6" />
        <text x="381" y="156">
          Phone connected
        </text>
        {cat === "laptop" && (
          <text x="376" y="190">
            jjjjjjjkkkk;;
          </text>
        )}
      </g>
      <g className="tm-tray" data-out={tray || undefined}>
        <rect fill="#55625c" x="536" y="284" width="66" height="7" rx="2" />
      </g>
      <path
        fill="#3a4641"
        d="M336 276H604V292Q604 300 596 300H344Q336 300 336 292Z"
      />
      {heat > 0 && (
        <g
          className={build !== null ? "tm-fan" : undefined}
          fill="none"
          stroke="#f6f3e6"
          strokeWidth="5"
          strokeLinecap="round"
        >
          <path d="M322 280q-12-6-24 0" />
          {heat > 2 && <path d="M324 290q-18 7-36 0" />}
          {heat > 4 && <path d="M322 270q-16-10-32-3" />}
        </g>
      )}
      <g className="tm-mug" data-off={!mug || undefined}>
        <g transform="translate(652 300)">
          <path
            fill="none"
            stroke="#f2efe2"
            strokeWidth="6"
            d="M14-28q17 0 14 11T12-9"
          />
          <path fill="#f2efe2" d="M-17-37H17V-6Q17 0 10 0H-10Q-17 0-17-6Z" />
          <path stroke="#4f7a70" strokeWidth="7" d="M-17-23H17" />
          {!mug && (
            <path
              fill="none"
              stroke={ink}
              strokeWidth="3"
              d="M-7-37 0-24-6-15 3-4"
            />
          )}
        </g>
      </g>
      <Cat where={cat} />
      {saying && (
        <g className="tm-loud">
          <path
            fill="#fffdf4"
            d="M356 28H584a14 14 0 0 1 14 14V74a14 14 0 0 1-14 14H484l-14 16-14-16H356a14 14 0 0 1-14-14V42a14 14 0 0 1 14-14Z"
          />
          <text x="470" y="69" textAnchor="middle" fill={ink}>
            {saying}
          </text>
        </g>
      )}
    </svg>
  );
}
