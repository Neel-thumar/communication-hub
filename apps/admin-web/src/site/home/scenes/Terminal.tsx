/* TerminalScene. Every class starts with .term- */
import { useState } from "react";
import {
  terminalApp,
  terminalAvailable,
  type TerminalRelease,
} from "../../terminalApp";
import { Scene } from "../Scene";
import "./Terminal.css";

type Place = "laptop" | "shelf";
interface Home {
  cat: Place;
  bright: boolean;
  /** What the phone shows, oldest first. */
  lines: { id: number; text: string; typed: boolean }[];
  /** What happened at home, in words. */
  news: string;
}

const atHome: Home = {
  cat: "laptop",
  bright: false,
  lines: [{ id: 0, text: "Connected to laptop.", typed: false }],
  news: "Meanwhile, at home.",
};

const dog = "play dog.mp3";
const tin = "play tin-opener.mp3";
const count = "ls backups | wc -l";
const light = "brightnessctl set 100%";
const dim = "brightnessctl set 5%";

/** A real shell does real things in the room the computer is in. */
function run(home: Home, command: string): Home {
  const next = home.lines.at(-1)!.id + 1;
  const effect: Partial<Home> & { out: string } =
    command === dog
      ? {
          cat: "shelf",
          out: "dog.mp3: 0:02, 100% played",
          news: "The keyboard is free.",
        }
      : command === tin
        ? {
            cat: "laptop",
            out: "tin-opener.mp3: 0:03, 100% played",
            news: "And it’s taken again.",
          }
        : command === light
          ? {
              bright: true,
              out: "Current brightness: 100%",
              news: "Oh. So that’s what that noise was.",
            }
          : command === dim
            ? {
                bright: false,
                out: "Current brightness: 5%",
                news: "Better not to know.",
              }
            : {
                out: "40",
                news: "All 40 are still there. backup-agent is waiting for you.",
              };
  const { out, ...change } = effect;
  return {
    ...home,
    ...change,
    lines: [
      ...home.lines,
      { id: next, text: command, typed: true },
      { id: next + 1, text: out, typed: false },
    ].slice(-5),
  };
}

const fur = "#e8c7a0";
const ink = "#1b1820";

/** Drawn sitting on 0,0. */
function Cat({ place }: { place: Place }) {
  return (
    <g key={place} className={`term-cat term-cat-${place}`}>
      <path
        className="loop term-tail"
        fill="none"
        stroke="#d3a878"
        strokeWidth="13"
        strokeLinecap="round"
        d={place === "laptop" ? "M58-12q38 10 34 48" : "M54-14q40-4 30-46"}
      />
      <path fill={fur} d="M-66 0C-82-44-46-64 4-62 52-62 80-38 68 0Z" />
      <path
        fill="#d3a878"
        d="M8-62q4 14-2 26 14-8 16-26ZM34-57q2 12-4 22 14-6 16-17Z"
      />
      <path fill={fur} d="M-74-88-68-122-46-104H-26L-4-122 0-88Z" />
      <ellipse fill={fur} cx="-37" cy="-78" rx="38" ry="31" />
      <g className="term-look">
        <ellipse fill="#c9dd8a" cx="-52" cy="-82" rx="9" ry="8" />
        <ellipse fill="#c9dd8a" cx="-22" cy="-82" rx="9" ry="8" />
        <ellipse
          fill={ink}
          cx="-52"
          cy="-82"
          rx={place === "shelf" ? 6 : 2.6}
          ry="7"
        />
        <ellipse
          fill={ink}
          cx="-22"
          cy="-82"
          rx={place === "shelf" ? 6 : 2.6}
          ry="7"
        />
      </g>
      <path
        fill="none"
        stroke={ink}
        strokeWidth="2.6"
        strokeLinecap="round"
        d="M-44-64q4 5 7 0 3 5 7 0M-74-72l-18-4M-74-66l-18 3M0-72l18-4M0-66l18 3"
      />
      <path fill="#b9706a" d="M-41-70h8l-4 5Z" />
      <path fill={fur} d="M-50-8h26a8 8 0 010 14h-26a8 8 0 010-14Z" />
    </g>
  );
}

function Room({ home }: { home: Home }) {
  return (
    <svg
      viewBox="0 0 640 500"
      className="term-room"
      data-bright={home.bright || undefined}
      data-moved={home.lines.length > 1 || undefined}
      aria-hidden="true"
    >
      <rect fill="#5d6675" width="640" height="410" />
      <rect fill="#6a4d3f" y="400" width="640" height="100" />
      <rect fill="#d9d2c4" y="396" width="640" height="9" />
      {/* Night outside. */}
      <rect fill="#d9d2c4" x="50" y="50" width="130" height="170" />
      <path fill="#1c2740" d="M60 60h50v150H60zM120 60h50v150h-50z" />
      <circle fill="#eee6cf" cx="146" cy="96" r="13" />
      {/* The shelf. */}
      <rect fill="#3f2d26" x="410" y="150" width="200" height="13" />
      <path fill="#8a4c4a" d="M430 96h16v54h-16zM450 104h12v46h-12z" />
      <path fill="#41706a" d="M466 90h15v60h-15z" />
      {/* What happened while you were out. */}
      <g>
        <path fill="#3f7d63" d="M96 440q-34-6-44-30M100 436q-14-26-6-42" />
        <path
          fill="none"
          stroke="#3f7d63"
          strokeWidth="7"
          strokeLinecap="round"
          d="M112 446q-34-4-52-26M110 440q-18-16-16-36"
        />
        <path fill="#b5654a" d="M112 428l52-8 8 44-44-2Z" />
        <path fill="#2f211c" d="M82 462q28-20 50-4l-6 12H78Z" />
        <circle fill="#f2ede2" cx="560" cy="446" r="21" />
        <circle fill="#a9967f" cx="560" cy="446" r="7" />
        <path
          fill="#f2ede2"
          d="M560 467h-88q-24 0-40-14l-8 9q20 18 48 18h88Z"
        />
        <path
          fill="#efe8da"
          d="M186 470l16-7 5 10ZM214 460l8-9 7 9ZM198 446l9 3-6 6Z"
        />
      </g>
      {/* The table and the laptop. */}
      <path
        stroke="#33241e"
        strokeWidth="13"
        d="M206 352 190 476M474 352l16 124"
      />
      <rect fill="#4a352c" x="170" y="342" width="340" height="16" rx="4" />
      <path
        fill="#23262d"
        d="M232 176h216a8 8 0 018 8v142H224V184a8 8 0 018-8Z"
      />
      <rect className="term-screen" x="234" y="187" width="212" height="130" />
      <g>
        <rect fill="#23262d" x="310" y="196" width="128" height="34" rx="5" />
        <text className="term-toast" x="321" y="217">
          Phone connected
        </text>
      </g>
      <path fill="#8d949f" d="M218 326h244l12 14H206Z" />
      <path className="term-dark" d="M0 0h640v500H0z" />
      <path className="term-beam" d="M234 187h212L640 60v440H0V60Z" />
      <g
        transform={
          home.cat === "laptop"
            ? "translate(330 336)"
            : "translate(530 150) scale(.92)"
        }
      >
        <Cat place={home.cat} />
      </g>
      {home.cat === "shelf" && (
        <g className="term-woof">
          <path
            fill="#f3eee4"
            d="M250 250h84a10 10 0 0110 10v30a10 10 0 01-10 10h-62l-16 14 2-14h-8a10 10 0 01-10-10v-30a10 10 0 0110-10Z"
          />
          <text x="292" y="283" textAnchor="middle">
            WOOF
          </text>
        </g>
      )}
    </svg>
  );
}

/** Your computer at home, its terminal in your hand, and a cat in between. */
export function TerminalScene({
  release = terminalApp,
}: {
  release?: TerminalRelease;
}) {
  const [home, setHome] = useState(atHome);
  const ready = terminalAvailable(release);
  const commands = [
    home.cat === "laptop" ? dog : tin,
    home.bright ? dim : light,
    count,
  ];
  return (
    <Scene
      id="terminal"
      theme="slate"
      labelledBy="terminal-title"
      className="term-scene"
    >
      <div className="term-in">
        <div className="term-words">
          <h2 id="terminal-title" className="title">
            Your laptop is at home. So is the cat.
          </h2>
          <p className="lead">
            {ready
              ? "Open your computer’s own terminal on your phone and type as if you sat there. Close the app, and what you started keeps running."
              : "Soon you can open your computer’s own terminal on your phone, and type as if you sat there. Close the app, and what you started keeps running."}
          </p>
        </div>
        <figure className="term-view">
          <Room home={home} />
          <figcaption role="status">{home.news}</figcaption>
        </figure>
        <div className="term-phone">
          <p className="term-bar">
            <b>laptop</b> <span>Try a command</span>
          </p>
          <ol className="term-lines">
            {home.lines.map((line) => (
              <li key={line.id} data-typed={line.typed || undefined}>
                {line.typed && <i aria-hidden="true">$ </i>}
                {line.text}
              </li>
            ))}
            <li aria-hidden="true">
              <i>$ </i>
              <span className="loop term-cursor" />
            </li>
          </ol>
          <div className="term-keys">
            {commands.map((command) => (
              <button
                key={command}
                type="button"
                onClick={() => setHome(run(home, command))}
              >
                {command}
              </button>
            ))}
          </div>
        </div>
        <div className="term-facts">
          <ul>
            <li>
              <b>Only your phone.</b> You pair it by scanning a code in the
              computer’s own terminal.
            </li>
            <li>
              <b>The hub can’t look.</b> It passes the bytes on, encrypted from
              phone to computer.
            </li>
            <li>
              <b>Linux first.</b> Windows and macOS come later.
            </li>
          </ul>
          <p className="term-get">
            {!ready && <span>Coming soon</span>}
            <a href="/terminal" className={ready ? "btn" : "btn btn-quiet"}>
              {ready ? "Get the terminal" : "See how it will work"}
            </a>
          </p>
        </div>
      </div>
    </Scene>
  );
}
