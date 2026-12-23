import type { ReactNode } from "react";
import type { BoatId } from "./fleet";

/**
 * Ten boats in profile, as mapmakers used to draw them. The water line is
 * y = 0, the bow points right. `n` counts trips through the fog: most of them
 * bring something back.
 */
const ink = "#243b53";
const white = "#fbf6e9";
const cream = "#f3e6c4";
const wood = "#a8703f";
const gold = "#d9a441";
const brick = "#b5523b";
const plum = "#8a2656";
const green = "#5f8265";
const steel = "#5b7a86";

const Head = ({
  x,
  y,
  hair = ink,
}: {
  x: number;
  y: number;
  hair?: string;
}) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r="4" fill="#e2b48c" />
    <path fill={hair} d="M-4.4 0A4.4 4.4 0 0 1 4.4-1Q0-2-4.4 0Z" />
  </g>
);
const Belt = ({ x, y }: { x: number; y: number }) => (
  <circle
    cx={x}
    cy={y}
    r="2.7"
    fill="none"
    stroke={brick}
    strokeWidth="2.2"
    strokeDasharray="2.6 1.6"
  />
);

function Unsinkable({ n }: { n: number }) {
  return (
    <>
      <path fill={gold} d="M-13-38H-5V-24H-13ZM3-38H11V-24H3Z" />
      <path fill={ink} d="M-14-42H-4V-36H-14ZM2-42H12V-36H2Z" />
      <path fill={white} d="M-22-27H20L23-19H29L31-12H-29L-27-19H-23Z" />
      <path
        stroke={steel}
        strokeWidth="2.6"
        strokeDasharray="2.6 3"
        d="M-17-23H17M-22-15.5H24"
      />
      <path fill={ink} d="M-35-12H38Q35 0 30 5H-28Q-33-2-35-12Z" />
      <path fill={plum} d="M-32-2.5H33.5Q32 2 30 5H-28Q-30.5 1.5-32-2.5Z" />
      {[-24, -14, -4, 6, 16, 26].slice(0, 3 + n).map((x) => (
        <g key={x}>
          <circle cx={x} cy="-7" r="3.9" fill={white} />
          <Belt x={x} y={-7} />
        </g>
      ))}
    </>
  );
}

function Smuggler({ n }: { n: number }) {
  return (
    <>
      <path stroke={ink} strokeWidth="2" d="M-20-22V-40" />
      <path fill={ink} d="M-20-40L-8-36.5L-20-33Z" />
      <path fill={steel} d="M-28-26H-11V-10H-28Z" />
      <path fill={ink} d="M-30-29H-9V-25H-30Z" />
      {/* Somebody looks out through the blinds. */}
      <path fill={gold} d="M-24-21H-14V-15H-24Z" />
      <path stroke={ink} strokeWidth="1.3" d="M-24-19.5H-14M-24-16.5H-14" />
      <circle cx="-17" cy="-18" r="1.3" fill={ink} />
      <g fill={wood} stroke={ink} strokeWidth="1.2">
        {(
          [
            [-6, -20],
            [6, -20],
            [18, -18],
            [0, -31],
            [12, -30],
            [6, -41],
          ] as const
        )
          .slice(0, 2 + n)
          .map(([x, y]) => (
            <path key={`${x} ${y}`} d={`M${x} ${y}h11v11h-11zl11 11`} />
          ))}
      </g>
      {/* The cloth is meant to hide them. It is one crate wide. */}
      <path fill={cream} d="M-8-12Q-6-22 0-22T8-12Z" />
      <path fill="#33353f" d="M-34-11H34L27 5H-29Z" />
      <path fill={gold} d="M20-5h7l-1 3h-7z" />
    </>
  );
}

function Left({ n }: { n: number }) {
  return (
    <>
      <g transform="rotate(-15)">
        <path stroke={wood} strokeWidth="2.6" d="M2-6V-50" />
        <path fill={brick} d="M0-49Q-22-32-24-12L0-10Z" />
        <path fill={white} d="M5-46Q17-28 20-11L5-10Z" />
        <path fill={white} d="M-8-27l-6 4 6 4v-2.6h5v-2.8h-5z" />
      </g>
      <Head x={12} y={-15} hair={n ? "#e9e3d2" : wood} />
      <path fill={gold} d="M7-11H17V-4H7Z" />
      <path fill={wood} d="M-24-8H26Q22 3 14 5H-14Q-21 2-24-8Z" />
      <path fill={cream} d="M-24-8H26L25-4.5H-23Z" />
      <path stroke={wood} strokeWidth="3" d="M-24-8L-31 4" />
    </>
  );
}

function Dear({ n }: { n: number }) {
  // They sit a little closer after every fog.
  const near = Math.min(n, 3) * 4;
  return (
    <>
      <path stroke={wood} strokeWidth="2.4" d="M0-6V-52" />
      <path fill={green} d="M-3-50Q-6-26-28-15H-3Z" />
      <path fill={gold} d="M3-50Q6-26 28-15H3Z" />
      <path fill={white} d="M0-52L9-55V-49Z" />
      <Head x={-23 + near} y={-13} hair="#e9e3d2" />
      <Head x={23 - near} y={-13} hair={brick} />
      <path fill={plum} d={`M${-28 + near}-9h10v5h-10z`} />
      <path fill={steel} d={`M${18 - near}-9h10v5h-10z`} />
      <path fill={white} d="M-33-7H33Q29 4 20 5H-20Q-29 4-33-7Z" />
      <path fill={green} d="M-31-2.5H31Q27 4 20 5H-20Q-27 4-31-2.5Z" />
    </>
  );
}

function Admiral({ n }: { n: number }) {
  return (
    <>
      <path
        fill="none"
        stroke={white}
        strokeWidth="7"
        strokeLinecap="round"
        d="M17-6Q30-15 21-25T21-41"
      />
      <circle cx="23" cy="-41" r="6" fill={white} />
      <path fill={gold} d="M28-43L38-39L28-37Z" />
      <circle cx="25" cy="-42" r="1.4" fill={ink} />
      <path fill={ink} d="M12-45Q22-60 33-45Q22-49 12-45Z" />
      <path stroke={gold} strokeWidth="2" d="M22-54V-48" />
      <path
        fill={white}
        d="M-30-22Q-30-6-24 0H20Q28-6 24-15Q8-22 0-12Q-12-24-30-22Z"
      />
      <path
        fill="none"
        stroke="#c9bd9c"
        strokeWidth="1.8"
        strokeLinecap="round"
        d="M-24-14Q-14-14-9-7M-18-8Q-11-8-7-3"
      />
      <Head x={2} y={-21} />
      <path fill={plum} d="M-3-17H7V-9H-3Z" />
      <path fill={brick} d="M-24 0H22L18 5H-20Z" />
      {[0, 1, 2].slice(0, n).map((i) => (
        <path
          key={i}
          fill={gold}
          d={`M${-20 + i * 7}-20l1.8 3.6 3.8.4-2.8 2.7.8 3.9-3.6-1.9-3.6 1.9.8-3.9-2.8-2.7 3.8-.4z`}
        />
      ))}
    </>
  );
}

function Cod({ n }: { n: number }) {
  return (
    <>
      <path
        fill="none"
        stroke={ink}
        strokeWidth="1.8"
        d="M8-10V-44M8-42L32-12M8-42L-14-30"
      />
      <path fill={white} d="M-24-30H-6V-10H-24Z" />
      <path fill={brick} d="M-27-34H-4V-29H-27Z" />
      <path fill={steel} d="M-20-25H-10V-18H-20Z" />
      {/* Every fog, the fish gets bigger. */}
      <g transform={`translate(20 -17) scale(${0.65 + n * 0.32})`}>
        <path fill={steel} d="M-11 0Q-3-9 8 0Q-3 9-11 0ZM-9 0L-17-6V6Z" />
        <circle cx="2.5" cy="-1.5" r="1.3" fill={white} />
      </g>
      <path fill={brick} d="M-33-12H36Q32 2 26 5H-26Q-31 0-33-12Z" />
      <path fill={white} d="M-32.5-9H34.5L33.5-5.5H-31.5Z" />
    </>
  );
}

function Angry({ n }: { n: number }) {
  return (
    <>
      <path fill={ink} d="M-19-44H-7V-20H-19Z" />
      <path fill={gold} d="M-19-38H-7V-33H-19Z" />
      <path fill={gold} d="M-6-33H20V-10H-6Z" />
      <path fill={ink} d="M-9-37H23V-32H-9Z" />
      <path fill={white} d="M-2-27H6V-18H-2ZM9-27H17V-18H9Z" />
      <circle cx="4" cy="-21.5" r="1.9" fill={ink} />
      <circle cx="13" cy="-21.5" r="1.9" fill={ink} />
      <path stroke={ink} strokeWidth="3" d="M-4-29L6-25M19-29L9-25" />
      <path fill={plum} d="M-30-13H31Q31-1 25 5H-24Q-30 0-30-13Z" />
      <path
        fill="none"
        stroke={ink}
        strokeWidth="3.2"
        d="M-20-3a4.5 4.5 0 1 0 .1 0M-4-3a4.5 4.5 0 1 0 .1 0M12-3a4.5 4.5 0 1 0 .1 0"
        transform="translate(0 -2)"
      />
      {/* Bumps are treated the usual way. */}
      {n > 0 && (
        <path
          stroke={cream}
          strokeWidth="3.6"
          strokeLinecap="round"
          d={
            n > 1
              ? "M22-9l6 5M28-9l-6 5M-13-31l5 4M-8-31l-5 4"
              : "M22-9l6 5M28-9l-6 5"
          }
        />
      )}
    </>
  );
}

function Nobody({ n, under }: { n: number; under: boolean }) {
  return (
    <g>
      {!under && (
        <>
          <path fill={steel} d="M-36 3Q-34-9-18-10H22Q35-9 38 3Z" />
          <path fill={steel} d="M-8-26H12L15-9H-11Z" />
          <path fill={ink} d="M-8-26H12L12.7-22H-8.7Z" />
          <circle cx="-22" cy="-3" r="2.4" fill={gold} />
          <circle cx="24" cy="-3" r="2.4" fill={gold} />
          <path fill={ink} d="M-39-6h5v10h-5z" />
        </>
      )}
      <g transform={under ? "translate(0 22)" : undefined}>
        <path
          fill="none"
          stroke={ink}
          strokeWidth="4"
          strokeLinejoin="round"
          d="M2-26V-42H11"
        />
        <circle cx="12" cy="-42" r="4.2" fill={white} />
        <circle cx="13.5" cy="-42" r="2" fill={ink} />
      </g>
      {n > 0 && !under && (
        <path fill={plum} d="M-6-26L-18-32V-20ZM-18-32h-3v12h3z" />
      )}
    </g>
  );
}

function Song({ n }: { n: number }) {
  return (
    <>
      <path stroke={ink} strokeWidth="2" d="M-28-10V-44M28-10V-44" />
      <path fill="none" stroke={ink} strokeWidth="1.3" d="M-28-43Q0-30 28-43" />
      <path fill={gold} d="M-22-40l6 3-4 5zM16-37l6-3-2 8zM-3-37h6l-3 6z" />
      <path fill={plum} d="M-13-38l6 1.5-4.5 5zM7-36.5l6-1.5-1.5 6.5z" />
      <path fill={ink} d="M-26-24H-15V-10H-26Z" />
      <circle cx="-20.5" cy="-14.5" r="3" fill={cream} />
      <circle cx="-20.5" cy="-20.5" r="1.7" fill={cream} />
      <g>
        <Head x={-4} y={-23} hair={gold} />
        <path fill={brick} d="M-8-19H0V-10H-8Z" />
        <path
          fill="none"
          stroke="#e2b48c"
          strokeWidth="2.4"
          strokeLinecap="round"
          d="M-8-18l-4-6M0-18l5-5"
        />
      </g>
      {n > 0 && (
        <g>
          {/* Nobody saw the flamingo get on. */}
          <path
            fill="none"
            stroke="#d98a92"
            strokeWidth="3"
            strokeLinecap="round"
            d="M13-19q6-4 2-9t4-7"
          />
          <ellipse cx="11" cy="-18" rx="6" ry="4" fill="#d98a92" />
          <path stroke="#d98a92" strokeWidth="1.5" d="M11-15V-9" />
          <path fill={ink} d="M19-36l5 3-4 1z" />
        </g>
      )}
      {n > 1 && (
        <g>
          <Head x={23} y={-20} hair={plum} />
          <path fill={green} d="M19-16H27V-10H19Z" />
        </g>
      )}
      <path fill={green} d="M-36-10H36V-3L30 5H-30L-36-3Z" />
      <path
        stroke={white}
        strokeWidth="2"
        strokeDasharray="4 4"
        d="M-32-5.5H33"
      />
    </>
  );
}

function Greenland({ n }: { n: number }) {
  return (
    <>
      <path stroke={wood} strokeWidth="2.6" d="M0-6V-50" />
      <path fill={white} d="M-20-46H20Q25-32 20-18H-20Q-15-32-20-46Z" />
      <path
        fill={brick}
        d="M-12-46H-4Q1-32-4-18H-12Q-7-32-12-46ZM4-46H12Q17-32 12-18H4Q9-32 4-46Z"
      />
      <path
        fill={wood}
        d="M-38-30Q-32-28-32-19Q-31-8-20-8H20Q31-8 31-24Q31-34 40-32L41-27Q36-28 37-22Q38 5 18 5H-18Q-38 4-37-20Q-37-26-41-26Z"
      />
      <circle cx="36" cy="-30" r="1.3" fill={ink} />
      <g stroke={ink} strokeWidth="1.3">
        <circle cx="-19" cy="-5" r="4.8" fill={gold} />
        <circle cx="-6.5" cy="-5" r="4.8" fill={plum} />
        <circle cx="6" cy="-5" r="4.8" fill={gold} />
        <circle cx="18.5" cy="-5" r="4.8" fill={steel} />
      </g>
      {[24, -26, -14].slice(0, n).map((x) => (
        <g key={x} transform={`translate(${x} -14)`}>
          <circle cx="-3" r="4" fill={white} />
          <circle cx="1" cy="-1" r="4" fill={white} />
          <circle cx="5" cy="-2" r="2.7" fill={ink} />
        </g>
      ))}
    </>
  );
}

const drawings: Record<
  BoatId,
  (props: { n: number; under: boolean }) => ReactNode
> = {
  unsinkable: Unsinkable,
  smuggler: Smuggler,
  left: Left,
  dear: Dear,
  admiral: Admiral,
  cod: Cod,
  angry: Angry,
  nobody: Nobody,
  song: Song,
  greenland: Greenland,
};

export const BOX = "-44 -62 88 74";
export function BoatArt({
  id,
  n = 0,
  under = false,
}: {
  id: BoatId;
  n?: number;
  under?: boolean;
}) {
  const Drawing = drawings[id];
  return <Drawing n={Math.min(n, 3)} under={under} />;
}

/** Two pen strokes that make a boat sit in the water. */
export const Wave = () => (
  <path
    fill="none"
    stroke={ink}
    strokeWidth="1.6"
    strokeLinecap="round"
    d="M-40 6q5-4 10 0t10 0 10 0 10 0 10 0 10 0 10 0 10 0M-24 10q4-3 8 0t8 0M10 10q4-3 8 0"
  />
);
