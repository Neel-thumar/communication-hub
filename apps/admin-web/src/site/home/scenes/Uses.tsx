/* UsesScene scene. Every class starts with .uses- */
import {
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
  useEffect,
  useRef,
} from "react";
import { Scene } from "../Scene";
import "./Uses.css";

type World = {
  id: "dawn" | "lunch" | "home" | "game" | "night";
  time: string;
  title: string;
  lead: string;
  /** The line through the hour, "x,y" in % of the panel. The message rides
      it, so the y values are repeated in the keyframes in Uses.css. */
  line: string;
  /** What the riding message says before and after x = `turn`. */
  reads: [string, string];
  turn: number;
  says: Say[];
  art: ReactNode;
};
type Say = {
  from: string;
  text: string;
  /** The spot on the line it belongs to, in %, and its room in % width. */
  x: number;
  y: number;
  w: number;
  below?: boolean;
};

const vars = (v: Record<`--${string}`, string | number>) => v as CSSProperties;

/* ---- The five drawings. Positions are % of the panel. ---- */

/* 06:40, the line is a drip hose. x and height of each tomato plant. */
const plants = [
  [8, 12],
  [21, 12],
  [30, 13],
  [44, 14],
  [53, 25],
  [61, 29],
  [80, 14],
  [89, 13],
] as const;

const dawnArt = (
  <>
    <span className="uses-sun" />
    <span className="uses-soil">
      <i />
    </span>
    {plants.map(([x, h]) => (
      <svg
        key={x}
        className="uses-plant"
        viewBox="0 0 60 90"
        style={vars({ "--x": x, "--size": h })}
      >
        <path d="M28 90V6h4v84z" />
        <path d="M30 80C12 80 3 68 2 52c18 0 28 12 28 28zM30 64c18 0 27-12 28-28-18 0-28 12-28 28zM30 42C16 42 9 32 8 18c14 0 22 10 22 24zM30 26c-8-8-8-18 0-26 8 8 8 18 0 26z" />
        <circle className="uses-tomato" cx="46" cy="60" r="8" />
        <circle className="uses-tomato" cx="13" cy="42" r="7" />
        <circle className="uses-tomato" cx="42" cy="28" r="6" />
      </svg>
    ))}
    {[15, 25, 35, 45, 55, 65, 75].map((x) => (
      <span key={x} className="uses-drop" style={vars({ "--x": x })} />
    ))}
  </>
);

/* 13:05, the line is a noodle. The laptop's bar fills on the way there. */
const lunchArt = (
  <>
    <span className="uses-table" />
    <svg className="uses-laptop" viewBox="0 0 200 128">
      <path
        className="uses-ink"
        d="M22 0h156q8 0 8 8v104H14V8q0-8 8-8zM0 114h200q0 14-14 14H14q-14 0-14-14z"
      />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect
          key={i}
          className="uses-block"
          style={vars({ "--x": 14 + i * 4 })}
          x={32 + i * 23.5}
          y="44"
          width="18"
          height="26"
        />
      ))}
    </svg>
    <Line points="40,44 45,56 46.5,68" className="uses-noodle" />
    <Line points="42,44 49.5,55 53,68" className="uses-noodle" />
    <span className="uses-stick" />
    <span className="uses-stick uses-stick-2" />
    <svg className="uses-bowl" viewBox="0 0 264 134">
      <path
        className="uses-green"
        d="M52 16C44 4 50-8 62-12c8 8 8 20 0 28zM76 16c-4-14 4-26 16-28 6 10 2 24-8 28z"
      />
      <path
        className="uses-noodles"
        d="M30 14c8-22 24-22 32 0s24 22 32-2 24-22 32 2 24 22 32-2 18-16 26 2"
      />
      <ellipse className="uses-cream" cx="206" cy="12" rx="26" ry="18" />
      <circle className="uses-yolk" cx="206" cy="10" r="10" />
      <path
        className="uses-china"
        d="M0 12h264c0 58-36 100-82 108v14H82v-14C36 112 0 70 0 12z"
      />
      <path className="uses-cream" d="M4 34h256q-2 8-4 14H8q-2-6-4-14z" />
    </svg>
  </>
);

/* 17:30, the line is a washing line: notes hang between the laundry. */
const sock = "M8 0h22v46l22 16q12 10 2 20t-24 4L8 66z";
const homeArt = (
  <>
    <span className="uses-grass" />
    <span className="uses-post" style={vars({ "--x": 8 })} />
    <span className="uses-post" style={vars({ "--x": 90 })} />
    <Hang x={13} y={55.5} w={8} box="0 0 62 90">
      <path className="uses-mustard" d={sock} />
      <path className="uses-cream" d="M8 0h22v10H8z" />
    </Hang>
    <Hang x={20.5} y={57.8} w={8} box="0 0 62 90">
      <path className="uses-pink" d={sock} />
      <path className="uses-cream" d="M8 0h22v10H8z" />
    </Hang>
    <Hang x={28} y={59.6} w={22} box="0 0 170 160">
      <path
        className="uses-pink"
        d="M44 0q40 22 82 0l44 34-24 32-18-12v106H42V54L24 66 0 34z"
      />
    </Hang>
    <Hang x={45} y={62} w={19} box="0 0 150 170">
      <path className="uses-cream" d="M0 0h150v136l-34 34H0z" />
      <path className="uses-fold" d="M150 136h-34v34z" />
      <text x="16" y="50">
        Pier
      </text>
      <text x="16" y="84">
        Pressure
      </text>
      <path className="uses-boat" d="M22 120h76l-14 22H36zM58 98v18h28z" />
    </Hang>
    <Hang x={61} y={60.5} w={12} box="0 0 94 110">
      <path className="uses-cream" d="M0 0h94v110H0z" />
      <text x="12" y="44">
        buy
      </text>
      <text x="12" y="76">
        milk
      </text>
    </Hang>
    <Hang x={74} y={58} w={17} box="0 0 130 100">
      <path className="uses-mustard" d="M6 0h118l6 100H74l-9-48-9 48H0z" />
      <path className="uses-cream" d="M6 0h118l1 14H5z" />
      <path
        className="uses-pink"
        d="M32 40l9 10 9-10 6 7-15 17-15-17zM84 62l9 10 9-10 6 7-15 17-15-17z"
      />
    </Hang>
  </>
);

function Hang({
  x,
  y,
  w,
  box,
  children,
}: {
  x: number;
  y: number;
  w: number;
  box: string;
  children: ReactNode;
}) {
  return (
    <svg
      className="uses-hang"
      viewBox={box}
      style={vars({ "--x": x, "--y": y, "--size": w })}
    >
      {children}
    </svg>
  );
}

/* 20:15, the line is the winning stroke. Column, row, and the x at which the
   move is played: a legal game, X (you) starts. */
const moves = [
  ["x", 0, 0, 12],
  ["o", 1, 1, 17],
  ["x", 2, 2, 22],
  ["o", 0, 1, 27],
  ["x", 2, 0, 32],
  ["o", 2, 1, 56],
] as const;

const gameArt = (
  <span className="uses-board">
    <i />
    <i />
    <i />
    <i />
    {moves.map(([who, col, row, x]) => (
      <svg
        key={`${col}${row}`}
        className={`uses-move uses-move-${who}`}
        viewBox="0 0 100 100"
        style={vars({ "--col": col, "--row": row, "--x": x })}
      >
        {who === "x" ? (
          <path d="M26 26l48 48M74 26L26 74" />
        ) : (
          <circle cx="50" cy="50" r="27" />
        )}
      </svg>
    ))}
  </span>
);

/* 03:12, the line is the cable from the server to the phone by the bed. */
const nightArt = (
  <>
    <span className="uses-boards" />
    <span className="uses-window">
      <i />
    </span>
    <svg className="uses-server" viewBox="0 0 120 210">
      <path
        className="uses-metal"
        d="M10 0h100q10 0 10 10v200H0V10Q0 0 10 0z"
      />
      <path
        className="uses-slot"
        d="M16 20h88v26H16zM16 56h88v26H16zM16 92h88v26H16z"
      />
      <circle className="uses-lamp loop" cx="30" cy="33" r="5" />
      <path className="uses-cream" d="M26 126l70-5 4 48-70 5z" />
      <text x="34" y="145" transform="rotate(-4 34 145)">
        do not
      </text>
      <text x="34" y="163" transform="rotate(-4 34 163)">
        unplug
      </text>
    </svg>
    <svg className="uses-stand" viewBox="0 0 150 150">
      <path className="uses-metal" d="M0 10h150v14H0zM12 24h126v126H12z" />
      <path className="uses-slot" d="M26 40h98v40H26zM26 92h98v40H26z" />
      <path className="uses-cream" d="M66 58h18v5H66zM66 110h18v5H66z" />
      <path className="uses-cream" d="M28 0h74q6 0 6 5t-6 5H28q-6 0-6-5t6-5z" />
    </svg>
    <svg className="uses-bed" viewBox="0 0 480 210">
      <path className="uses-metal" d="M0 26h16v184H0zM0 150h480v18H0z" />
      <path className="uses-cream" d="M16 122h464v30H16z" />
      <path className="uses-cream" d="M20 90q0-14 14-14h72q14 0 14 14v32H20z" />
      <circle className="uses-skin" cx="92" cy="68" r="27" />
      <path
        className="uses-hair"
        d="M66 78a27 27 0 0 1 48-24q-24-6-32 4t-16 20z"
      />
      <path
        className="uses-quilt"
        d="M108 140V102q4-20 34-22c60-4 90 10 140 10s120-10 198-6v56z"
      />
    </svg>
  </>
);

/* A made-up day; the lead says so. Projects match ../../../docs/ideas.ts. */
const worlds: World[] = [
  {
    id: "dawn",
    time: "06:40",
    title: "The tomatoes are up first",
    lead: "A Raspberry Pi, a soil sensor and a small pump.",
    line: "0,86 6,74 84,74 100,62",
    reads: ["Soil 18%", "Soil 31%"],
    turn: 66,
    says: [
      {
        from: "garden-pi",
        text: "Soil at 18%. The tomatoes would like breakfast.",
        x: 14.5,
        y: 74,
        w: 23,
      },
      {
        from: "you, one eye open",
        text: "Give them water.",
        x: 39,
        y: 74,
        w: 17,
      },
      {
        from: "garden-pi",
        text: "Pump ran for 12 minutes. Soil at 31%. Go back to sleep.",
        x: 74,
        y: 74,
        w: 24,
      },
    ],
    art: dawnArt,
  },
  {
    id: "lunch",
    time: "13:05",
    title: "It always finishes during lunch",
    lead: "One command wraps any long job and reports how it went.",
    line: "0,62 26,62 38,44 43,44 50,64 52.5,61 55,64 57.5,61 60,64 62.5,61 65,64 73,56 100,56",
    reads: ["Running", "Done"],
    turn: 46,
    says: [
      {
        from: "laptop, at 09:02",
        text: "Started train.py. This may take a while.",
        x: 5,
        y: 62,
        w: 22,
      },
      {
        from: "laptop",
        text: "Finished after 4 hours. Exit code 0.",
        x: 76,
        y: 56,
        w: 21,
      },
      {
        from: "you",
        text: "Proud of you. Noodles first.",
        x: 77.5,
        y: 56,
        w: 21,
        below: true,
      },
    ],
    art: lunchArt,
  },
  {
    id: "home",
    time: "17:30",
    title: "A great idea, on the bus",
    lead: "Text it to an inbox. An agent files it before you forget.",
    line: "0,56 8,54 24,59 45,62 66,60 90,54 100,44",
    reads: ["Boat idea", "Filed"],
    turn: 48,
    says: [
      {
        from: "you",
        text: "Boat name: Pier Pressure",
        x: 11,
        y: 55,
        w: 20,
      },
      {
        from: "notes-agent",
        text: "Filed in boats.md. You do not own a boat.",
        x: 40,
        y: 61.3,
        w: 27,
      },
      { from: "you", text: "Not yet.", x: 74, y: 58, w: 18 },
    ],
    art: homeArt,
  },
  {
    id: "game",
    time: "20:15",
    title: "Sam says it's just a game",
    lead: "Two players, one channel. Every move is a message.",
    line: "0,44 10,54 90,54 100,74",
    reads: ["Your go", "I win"],
    turn: 57,
    says: [
      { from: "you", text: "Top left. Beat that.", x: 5, y: 49, w: 20 },
      {
        from: "sam",
        text: "Middle. Obviously.",
        x: 13,
        y: 54,
        w: 17,
        below: true,
      },
      {
        from: "sam",
        text: "Three in a row. Again? I have all night.",
        x: 74,
        y: 54,
        w: 23,
      },
    ],
    art: gameArt,
  },
  {
    id: "night",
    time: "03:12",
    title: "Wednesday, technically",
    lead: "A server that calls for help, and knows exactly one word.",
    line: "0,74 5,82 70,82",
    reads: ["Disk 91%", "Goodnight"],
    turn: 53,
    says: [
      {
        from: "server",
        text: "Disk at 91%. Sorry about the hour.",
        x: 17,
        y: 82,
        w: 15,
      },
      { from: "you", text: "status", x: 33, y: 82, w: 9 },
      {
        from: "server",
        text: "disk 91%, load 0.4, failed units 0",
        x: 42.5,
        y: 82,
        w: 14.5,
      },
      { from: "you", text: "Then it can wait.", x: 58, y: 82, w: 10.5 },
    ],
    art: nightArt,
  },
];

function Line({ points, className }: { points: string; className: string }) {
  return (
    <svg
      className={`uses-line ${className}`}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline points={points} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const introLine = "0,86 100,86";

/* The browser cannot bring the link into view itself: the track is moved by a
   transform, and the next scene may lie on top. Both are right at the end of
   this scene, where the next one starts just below the screen. */
function reveal(event: FocusEvent<HTMLElement>) {
  const next = event.target.closest(".slot")?.nextElementSibling;
  if (!next || !event.target.matches(":focus-visible")) return;
  const { left, right, bottom } = event.target.getBoundingClientRect();
  const { top } = next.getBoundingClientRect();
  if (left < 0 || right > window.innerWidth || top < bottom)
    window.scrollBy({ top: top - window.innerHeight, behavior: "instant" });
}

/* How far the track moves, as a whole number of the screen's own pixels, and
   one step for each of them. Uses.css falls back to a plain 364vw. */
function useWholePixels() {
  const run = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const set = () => {
      const ratio = window.devicePixelRatio || 1;
      const steps = Math.round(3.64 * window.innerWidth * ratio);
      const { style } = run.current!;
      style.setProperty("--uses-steps", `steps(${Math.max(steps, 1)})`);
      style.setProperty("--uses-travel", `${-steps / ratio}px`);
    };
    set();
    window.addEventListener("resize", set);
    return () => window.removeEventListener("resize", set);
  }, []);
  return run;
}

export function UsesScene() {
  const run = useWholePixels();
  return (
    <Scene
      id="uses"
      theme="slate"
      labelledBy="uses-title"
      className="uses-scene"
    >
      <div ref={run} className="uses-run">
        <div className="uses-stage">
          <div className="uses-track">
            <div className="uses-intro">
              <Line points={introLine} className="uses-ahead" />
              <h2 id="uses-title" className="title uses-title">
                One Tuesday
              </h2>
              <p className="lead uses-lead">
                Five small projects, one made-up day. Each has something to tell
                you, and none of them cares where you are.
              </p>
            </div>
            {worlds.map((world) => (
              <div key={world.id} className={`uses-world uses-${world.id}`}>
                <div className="uses-head">
                  <h3>
                    <time dateTime={world.time}>{world.time}</time>{" "}
                    <span>{world.title}</span>
                  </h3>
                  <p>{world.lead}</p>
                </div>
                <div className="uses-art" aria-hidden="true">
                  <div className="uses-canvas">
                    {world.art}
                    <Line points={world.line} className="uses-ahead" />
                    {world.id === "night" && <span className="uses-climb" />}
                    {/* Phone: each hour has its own rider. */}
                    <div className="uses-ride">
                      <div className="uses-rider">
                        <Reads worlds={[world]} />
                      </div>
                    </div>
                  </div>
                </div>
                <ol className="uses-says">
                  {world.says.map((say) => (
                    <li
                      key={say.x}
                      className={`uses-say ${say.from.startsWith("you") ? "uses-you" : ""} ${say.below ? "uses-below" : ""}`}
                      style={vars({
                        "--x": say.x,
                        "--y": say.y,
                        "--width": say.w,
                      })}
                    >
                      <span className="uses-from">{say.from}</span>
                      <span className="uses-bubble">{say.text}</span>
                    </li>
                  ))}
                </ol>
                {world.id === "night" && (
                  <div className="uses-end">
                    <p>All five come with a prompt you can hand to your AI.</p>
                    <a href="/docs/ideas" className="btn" onFocus={reveal}>
                      Copy one and build it
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>
          {/* Pinned only: the part of the line the message has travelled. A
              second track in a box that ends where the message is. */}
          <div className="uses-drawn" aria-hidden="true">
            <div className="uses-track">
              <div className="uses-intro">
                <Line points={introLine} className="uses-done" />
              </div>
              {worlds.map((world) => (
                <div key={world.id} className={`uses-world uses-${world.id}`}>
                  <Line points={world.line} className="uses-done" />
                </div>
              ))}
            </div>
          </div>
          <div className="uses-rider uses-rider-main" aria-hidden="true">
            <Reads worlds={worlds} />
          </div>
        </div>
      </div>
    </Scene>
  );
}

/** The riding message: one bubble, its text changes on the way. */
function Reads({ worlds }: { worlds: World[] }) {
  return (
    <span className="msg uses-reads">
      {worlds.flatMap(({ id, reads, turn }) =>
        reads.map((text, i) => (
          <span
            key={id + text}
            className={`uses-${id}`}
            style={vars({ "--x": i ? turn : 0, "--to": i ? 100 : turn })}
          >
            {text}
          </span>
        )),
      )}
    </span>
  );
}
