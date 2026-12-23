import { ink } from "./DogBody";
import type { Show } from "./show-state";

const white = "#fffaf0";
const fence = "#f7f0e0";
const red = "#b5493b";
const wood = "#8a5a34";
const gold = "#e3b04b";

/** Two eyes in the hand of the rest of the site. */
function Eyes({
  x,
  y,
  gap,
  size = 1,
  look = [0, 0],
}: {
  x: number;
  y: number;
  gap: number;
  size?: number;
  look?: readonly [number, number];
}) {
  return [x - gap / 2, x + gap / 2].map((ex) => (
    <g key={ex} transform={`translate(${ex} ${y}) scale(${size})`}>
      <ellipse rx="8" ry="9.500" fill={white} />
      <circle cx={look[0]} cy={look[1]} r="4.800" fill={ink} />
      <circle cx={look[0] + 1.6} cy={look[1] - 1.8} r="1.500" fill={white} />
    </g>
  ));
}

/** A job in the queue, with its paperwork on its back. Feet at (0,0). */
export function Hedgehog({ curled }: { curled?: boolean }) {
  if (curled)
    return (
      <path
        fill="#6b4a2f"
        d="M0 0l-9-1-3 1-4-5-6-1 0-6-4-5 4-5-1-6 6-1 4-5 6 2 6-3 5 4 6-1 2 6 6 3-1 6 3 5-5 4 0 6-6 0-4 3z"
      />
    );
  return (
    <>
      <path d="M-8-5V-1M12-5V-1" stroke={ink} strokeWidth="5" />
      <path
        fill="#6b4a2f"
        d="M-14-3Q-14-14-8-19l-1-7 6 3 4-7 4 6 7-5 1 8 7-2-2 7 7 2-5 6 5 5-6 2 2 3z"
      />
      <path fill="#d9b183" d="M-8-3Q-8-16-14-16-20-14-26-6-26-3-20-3Z" />
      <circle cx="-26" cy="-6" r="3" fill={ink} />
      <circle cx="-15" cy="-10" r="2" fill={ink} />
      <path fill={fence} d="M-2-36H14V-24H-2Z" />
      <path d="M1-32H11M1-28H8" stroke={ink} strokeWidth="1.500" />
    </>
  );
}

/** The database. Feet at (0,0). */
export function Barrel({ copy }: { copy?: boolean }) {
  return (
    <>
      <path
        fill={copy ? "#6f98b5" : "#33607f"}
        d="M-38-84H38Q48-42 38 0H-38Q-48-42-38-84Z"
      />
      <path
        d="M-41-68H41M-41-14H41"
        stroke={copy ? "#33607f" : "#1d3a50"}
        strokeWidth="6"
      />
      <ellipse cy="-84" rx="38" ry="9" fill={copy ? "#a9c5d8" : "#5f8cab"} />
      {copy ? (
        <path fill={white} d="M-22-54H22V-28H-22Z" />
      ) : (
        <circle cy="-41" r="16" fill={gold} />
      )}
      <path
        d={copy ? "M-14-46H14M-14-37H6" : "M-7-41H7M0-48V-34"}
        stroke={ink}
        strokeWidth="3"
      />
    </>
  );
}

/** Where the website lives. The light in the window says it is running. */
export function Kennel({ on }: { on: boolean }) {
  return (
    <>
      <path fill={red} d="M-66-70L0-128 66-70 58-62H-58Z" />
      <path fill={fence} d="M-54-72L0-116 54-72V0H-54Z" />
      <path fill={ink} d="M-24 0V-34A24 24 0 0 1 24-34V0Z" />
      <circle cy="-82" r="13" fill={on ? "#f2c45f" : ink} />
      <path d="M-13-82H13M0-95V-69" stroke={fence} strokeWidth="3" />
      <path
        d="M-54-46H-32M32-46H54M-54-22H-32M32-22H54"
        stroke="#dccdb0"
        strokeWidth="3"
      />
    </>
  );
}

export function WoodStand({ full }: { full: boolean }) {
  return (
    <>
      <path
        d="M-88 0V-30M-60 0V-22M60 0V-22M88 0V-30"
        stroke={ink}
        strokeWidth="6"
      />
      <path d="M-92-8H92" stroke={ink} strokeWidth="6" />
      {full && (
        <g transform="translate(0 -21)">
          <rect x="-118" y="-10" width="236" height="20" rx="9" fill={wood} />
          <path
            d="M-104-3h9m9 6h9m9-4h9m9-2h9m9 7h9m9-5h9m9 0h9m9-3h9m9 6h9m9-3h9m9 0h9"
            stroke="#e7c48f"
            strokeWidth="3"
          />
          <ellipse cx="112" rx="6" ry="10" fill="#e7c48f" />
        </g>
      )}
    </>
  );
}

function Card({ n, x }: { n: number; x: number }) {
  return (
    <g className="gc-card" style={{ animationDelay: `${x + 90}ms` }}>
      <path d={`M${x} -40V-70`} stroke={wood} strokeWidth="6" />
      <rect x={x - 25} y="-124" width="50" height="58" rx="5" fill={white} />
      <text
        x={x}
        y="-83"
        textAnchor="middle"
        fontSize="36"
        fontWeight="800"
        fill={n === 0 ? red : ink}
      >
        {n}
      </text>
    </g>
  );
}

const cloth = "#24435c";

/**
 * Three judges behind a table; the table's feet are at y 0, its middle x 0.
 * Judge three says he is a man with glasses.
 */
export function Jury({
  jury,
  unmasked,
  best,
  ribbons,
}: Pick<Show, "jury" | "unmasked" | "best" | "ribbons">) {
  const sum = jury.cards?.reduce((a, b) => a + b, 0);
  const thrilled = sum !== undefined && sum >= 30;
  const shocked = sum === 0;
  const mouth = (x: number, y: number) =>
    shocked ? (
      <ellipse cx={x} cy={y + 2} rx="5" ry="7" fill={ink} />
    ) : (
      <path
        d={thrilled ? `M${x - 9} ${y - 2}q9 12 18 0` : `M${x - 7} ${y}h13`}
        fill="none"
        stroke={ink}
        strokeWidth="3.500"
        strokeLinecap="round"
      />
    );
  const look = [shocked ? 0 : -2, shocked ? 0 : 2.5] as const;
  const up = thrilled || best ? -6 : 0;
  return (
    <>
      {/* Mrs. Ashcroft has seen every dog since 1961. */}
      <g className="gc-judge" transform={`translate(-124 ${up})`}>
        <path fill="#8b3f5c" d="M-36-40Q-36-88 0-88T36-40Z" />
        <path fill="#e9e4da" d="M-27-122Q-34-178 0-182 34-178 27-122Z" />
        <rect x="-21" y="-140" width="42" height="56" rx="20" fill="#dba67f" />
        <path
          fill="#e9e4da"
          d="M-23-124Q-22-148 0-146 22-148 23-124 12-138 0-137T-23-124Z"
        />
        <Eyes x={0} y={-118} gap={20} size={0.9} look={look} />
        <circle
          cx="10"
          cy="-118"
          r="11"
          fill="none"
          stroke={gold}
          strokeWidth="3"
        />
        <path
          d="M20-114Q26-96 18-82"
          fill="none"
          stroke={gold}
          strokeWidth="2"
        />
        {mouth(0, -98)}
        <path
          d="M-18-82q18 12 36 0"
          fill="none"
          stroke={white}
          strokeWidth="6"
          strokeDasharray="0.1 7"
          strokeLinecap="round"
        />
      </g>
      {/* Mr. Plum cries at every show. In a good way. */}
      <g className="gc-judge" transform={`translate(0 ${up})`}>
        <path fill="#4f7a5c" d="M-46-40Q-48-86 0-86T46-40Z" />
        <circle cy="-106" r="33" fill="#e6b08c" />
        <path
          fill="#b9793f"
          d="M-33-108a33 33 0 0 1 12-24q-2 14-8 24zM33-108a33 33 0 0 0-12-24q2 14 8 24z"
        />
        <Eyes x={0} y={-112} gap={24} size={0.95} look={look} />
        <path
          fill="#b9793f"
          d="M0-98Q-8-104-16-98T-30-96Q-24-84-12-87-4-88 0-92 4-88 12-87 24-84 30-96 24-92 16-98T0-98Z"
        />
        {shocked && <ellipse cy="-82" rx="5" ry="6" fill={ink} />}
        {thrilled && (
          <path
            fill="#a9d3e6"
            d="M-20-96q-6 9 0 12 6-3 0-12zM20-96q-6 9 0 12 6-3 0-12z"
          />
        )}
        <path fill={red} d="M0-68L-16-76V-60ZM0-68L16-76V-60Z" />
      </g>
      {/* The third one gives low marks to dogs, on principle. */}
      <g className="gc-judge" transform="translate(124 0)">
        <path fill="#3a3f4a" d="M-34-40Q-34-84 0-84T34-40Z" />
        <path fill={white} d="M-9-84H9L0-58Z" />
        <path fill={red} d="M-4-80H4L6-56 0-48-6-56Z" />
        {unmasked && (
          <path fill="#7d828c" d="M-29-116L-27-146-8-132H8L27-146 29-116Z" />
        )}
        <rect x="-30" y="-134" width="60" height="54" rx="24" fill="#7d828c" />
        <Eyes
          x={0}
          y={-112}
          gap={26}
          size={unmasked ? 1.15 : 0.95}
          look={unmasked ? [-3, 3] : look}
        />
        {unmasked ? (
          <>
            <path fill="#e2a0a0" d="M-5-99H5L0-93Z" />
            <path
              d="M0-93V-89M-7-88q7 5 14 0M-14-94H-36M-14-90L-34-84M14-94H36M14-90L34-84"
              fill="none"
              stroke={ink}
              strokeWidth="2.500"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <g fill="none" stroke={ink} strokeWidth="3.500">
              <circle cx="-13" cy="-112" r="12" />
              <circle cx="13" cy="-112" r="12" />
            </g>
            <ellipse cy="-101" rx="8" ry="10" fill="#e6a987" />
            <path
              fill={ink}
              d="M0-94Q-10-98-22-88-8-84 0-89 8-84 22-88 10-98 0-94Z"
            />
          </>
        )}
        <g className="gc-hat" data-off={unmasked || undefined}>
          <path fill={ink} d="M-25-126V-172H25V-126Z" />
          <path fill={red} d="M-25-138H25V-128H-25Z" />
          <path
            d="M-40-126H40"
            stroke={ink}
            strokeWidth="7"
            strokeLinecap="round"
          />
        </g>
      </g>
      <path fill={cloth} d="M-186-46H186L180 0H-180Z" />
      <path fill={fence} d="M-192-54H192V-42H-192Z" />
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i} transform={`translate(${(i - 2) * 62} -26)`}>
          {i < ribbons ? (
            <g className="gc-pop">
              <Rosette />
            </g>
          ) : (
            <circle r="4" fill="#6f98b5" />
          )}
        </g>
      ))}
      {/* His tail hangs out under the tablecloth. It always has. */}
      <path
        className="gc-cat-tail"
        d="M140-6Q146 16 166 12T182-8"
        fill="none"
        stroke="#7d828c"
        strokeWidth="9"
        strokeLinecap="round"
      />
      {jury.cards && (
        <g key={jury.n} strokeLinecap="round">
          {jury.cards.map((n, i) => (
            <Card key={i} n={n} x={(i - 1) * 124 + 44} />
          ))}
        </g>
      )}
    </>
  );
}

/** One for every time he rightly did nothing. */
export function Rosette() {
  return (
    <>
      <path
        fill="#3f6c8f"
        d="M-9 4L-15 34-6 29 0 36 0 6 0 36 6 29 15 34 9 4Z"
      />
      <circle r="15" fill="#3f6c8f" />
      <circle
        r="15"
        fill="none"
        stroke="#a9c5d8"
        strokeWidth="5"
        strokeDasharray="4 4"
      />
      <circle r="9" fill={gold} />
    </>
  );
}

/**
 * Device 7f3e. The clothes change, the number on the chest doesn't.
 * Feet at (0,0), 172 high.
 */
export function Stranger({ outfit, hope }: { outfit: number; hope: boolean }) {
  const skin = "#c98f68";
  const coat = outfit === 2 ? "#4f7a5c" : outfit === 3 ? "#fbf1dc" : "#a08a5c";
  const trim = outfit === 2 ? "#3c6047" : outfit === 3 ? "#dcc6a0" : "#7f6c45";
  return (
    <>
      <path
        d="M-14-30V-6M14-30V-6"
        stroke={outfit === 3 ? trim : ink}
        strokeWidth="14"
      />
      <path fill={ink} d="M-26-8H-6V0H-28ZM6-8H28L30 0H6Z" />
      <path
        fill={coat}
        d={
          outfit === 2
            ? "M-32-26Q-36-104 0-104T32-26Z"
            : "M-36-18Q-38-106 0-106T36-18Z"
        }
      />
      <path
        d="M-30-86Q-46-66-38-46M30-86Q46-66 40-48"
        fill="none"
        stroke={trim}
        strokeWidth="13"
        strokeLinecap="round"
      />
      {outfit < 2 && (
        <path fill={trim} d="M0-92L-20-108H20ZM-37-42H37V-34H-37Z" />
      )}
      {outfit === 2 && <path fill={white} d="M-12-104H12L0-90Z" />}
      <rect x="-23" y="-132" width="46" height="46" rx="19" fill={skin} />
      <Eyes x={5} y={-114} gap={18} size={0.85} look={[hope ? 3 : 2, 0]} />
      <path
        d={hope ? "M-3-98q8 7 16-1" : "M-4-97q8 4 15-3"}
        fill="none"
        stroke={ink}
        strokeWidth="3.500"
        strokeLinecap="round"
      />
      {outfit < 2 && (
        <>
          <path fill="#5d4c31" d="M-24-124Q-24-152 0-150T24-124Z" />
          <path
            d="M-36-125H38"
            stroke="#5d4c31"
            strokeWidth="7"
            strokeLinecap="round"
          />
        </>
      )}
      {outfit === 1 && (
        <path
          fill={ink}
          d="M5-104Q-6-110-14-98-2-96 5-100 12-96 24-98 16-110 5-104Z"
        />
      )}
      {outfit === 2 && (
        <>
          <path fill={red} d="M-24-122Q-24-146 0-146T24-122Z" />
          <path
            d="M8-123H42"
            stroke={red}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path fill={ink} d="M-10-122H4V-111H-10ZM10-122H24V-111H10Z" />
          <path d="M4-118H10" stroke={ink} strokeWidth="3" />
        </>
      )}
      {outfit === 3 && (
        <>
          <path
            fill="#fbf1dc"
            d="M-30-116Q-30-152 0-152T30-116Q14-130 0-128T-30-116Z"
          />
          <path fill="#b9793f" d="M-20-146Q-8-152 0-150-2-132-14-128Z" />
          <g fill="#24435c">
            <path d="M-46-138L-26-146-18-116-38-110Z" />
            <path d="M46-138L26-146 18-116 38-110Z" />
          </g>
          <rect x="-4" y="-108" width="18" height="11" rx="5" fill={ink} />
          <path
            d="M-34-40Q-54-40-54-66"
            fill="none"
            stroke={ink}
            strokeWidth="6"
          />
          <path fill={ink} d="M-63-80H-45V-66H-63Z" />
        </>
      )}
      <rect x="-25" y="-76" width="50" height="26" fill={white} />
      <text
        y="-57"
        textAnchor="middle"
        fontSize="18"
        fontWeight="800"
        fill={ink}
      >
        7f3e
      </text>
    </>
  );
}

/** The way out of the ring, exactly one message wide. Its middle is x 0. */
export function Gate({ gap }: { gap: number }) {
  const x = gap / 2 + 6;
  return (
    <>
      <path d={`M${-x} 0V-190M${x} 0V-190`} stroke={fence} strokeWidth="12" />
      <path
        d={`M${-x} -10V-180M${x} -10V-180`}
        stroke={red}
        strokeWidth="12"
        strokeDasharray="16 30"
      />
      <path fill={ink} d={`M${-x - 12} -212H${x + 12}V-180H${-x - 12}Z`} />
      <text
        y="-189"
        textAnchor="middle"
        fontSize="19"
        fontWeight="700"
        fill={fence}
      >
        2,000 characters
      </text>
    </>
  );
}

/** Finished jobs go home through here. */
export function Exit() {
  return (
    <>
      <path fill={red} d="M-24 0V-34A24 24 0 0 1 24-34V0Z" />
      <path fill={ink} d="M-16 0V-32A16 16 0 0 1 16-32V0Z" />
    </>
  );
}
