import type { ReactNode } from "react";
import type { HenId } from "./coop-state";

/*
 * Everybody is drawn around their own feet at (0,0). `Side` looks to the
 * right, `Front` sits on a perch or stands in a doorway.
 */

export const ink = "#1f1626";
const cream = "#f8eedb";
const beak = "#e0963a";
const red = "#c23b34";
const redDark = "#97292c";

/** A flat colour that takes on the light of the yard (see --tint, --amt). */
export const dusk = (color: string) =>
  `color-mix(in srgb, ${color}, var(--tint) var(--amt))`;
export const fill = (color: string) => ({ fill: dusk(color) });
export const stroke = (color: string) => ({ stroke: dusk(color) });

export type Eyes = "open" | "half" | "shut" | "one" | "wide" | "up";

interface Looks {
  body: string;
  shade: string;
  ring: string;
  /** Head: middle and radius, from the front and from the side. */
  front: readonly [number, number, number];
  side: readonly [number, number, number];
}
const looks: Record<HenId, Looks> = {
  margaret: {
    body: "#f1e6d2",
    shade: "#d3c1a6",
    ring: "#c23b34",
    front: [0, -84, 15],
    side: [16, -86, 14],
  },
  ines: {
    body: "#a59ab0",
    shade: "#6f6480",
    ring: "#3f7f9c",
    front: [0, -70, 15],
    side: [22, -66, 14],
  },
  agnes: {
    body: "#a59ab0",
    shade: "#6f6480",
    ring: "#e3bd4a",
    front: [0, -70, 15],
    side: [22, -66, 14],
  },
  pam: {
    body: "#7d4a3a",
    shade: "#5c3329",
    ring: "#7f9a5c",
    front: [0, -68, 14],
    side: [18, -68, 13],
  },
  dot: {
    body: "#4a3f63",
    shade: "#352c4a",
    ring: "#e58a5a",
    front: [0, -46, 14],
    side: [12, -46, 13],
  },
  brenda: {
    body: "#d47a35",
    shade: "#ad5a26",
    ring: "#f1e6d2",
    front: [0, -88, 18],
    side: [22, -86, 17],
  },
};

function Eye({
  x,
  y,
  r,
  eyes,
  look,
  second,
}: {
  x: number;
  y: number;
  r: number;
  eyes: Eyes;
  look: readonly [number, number];
  second?: boolean;
}) {
  if (eyes === "shut" || (eyes === "one" && second))
    return (
      <path
        d={`M${x - r} ${y}q${r} ${r * 0.9} ${r * 2} 0`}
        fill="none"
        stroke={ink}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    );
  const [dx, dy] = eyes === "up" ? [0, -r * 0.45] : look;
  const p = eyes === "wide" ? r * 0.36 : r * 0.54;
  return (
    <>
      <circle cx={x} cy={y} r={r} fill={cream} />
      <circle cx={x + dx} cy={y + dy} r={p} fill={ink} />
      <circle
        cx={x + dx + p * 0.35}
        cy={y + dy - p * 0.4}
        r={p * 0.32}
        fill={cream}
      />
    </>
  );
}

const combs: Record<HenId, string> = {
  margaret: "M-7-10V-19l3.500 4L0-21l3.500 6L7-19V-10Z",
  ines: "M-8-10c-3-9 2-12 4-7 0-9 7-9 7 0 3-5 8-1 5 7Z",
  agnes: "M-8-10c-3-9 2-12 4-7 0-9 7-9 7 0 3-5 8-1 5 7Z",
  pam: "",
  dot: "M-4-10c-2-8 9-8 8 0Z",
  // Hers has fallen over to one side.
  brenda:
    "M-10-13c-2-8 2-13 6-8 1-9 9-9 10-1 5-6 13-4 13 3 6-1 8 7 3 10-7 3-14-3-20-4Z",
};

/** `side` moves the face to the right, so she looks where she goes. */
function Head({
  who,
  side,
  eyes,
  look = [0, 0],
  helmet,
}: {
  who: HenId;
  side?: boolean;
  eyes: Eyes;
  look?: readonly [number, number];
  helmet?: boolean;
}) {
  const [x, y, r] = side ? looks[who].side : looks[who].front;
  const { body, shade } = looks[who];
  const eye = who === "dot" ? 6 : who === "brenda" ? 6 : 5;
  const gap = side ? 5.5 : who === "brenda" ? 8 : 7;
  const mid = side ? r * 0.42 : 0;
  const top = -r * 0.12;
  return (
    <g transform={`translate(${x} ${y})`}>
      {!helmet && <path d={combs[who]} style={fill(red)} />}
      <circle r={r} style={fill(body)} />
      {/* Wattles, then the beak over them. */}
      <path
        d={
          side
            ? `M${r * 0.75} ${r * 0.5}q7 2 5 9-4 5-8 0-2-5 3-9Z`
            : `M-1 ${r * 0.55}c-7 0-9 12-4 13 4 0 5-5 5-8 0 3 1 8 5 8 5-1 3-13-4-13Z`
        }
        style={fill(red)}
      />
      <path
        d={
          side
            ? `M${r * 0.7} ${-r * 0.1}L${r + 13} ${r * 0.35} ${r * 0.7} ${r * 0.72}Z`
            : `M-6.500 ${r * 0.14}h13L0 ${r * 0.14 + 11}Z`
        }
        style={fill(beak)}
      />
      {who !== "pam" && (
        <>
          <Eye x={mid + gap} y={top} r={eye} eyes={eyes} look={look} />
          <Eye x={mid - gap} y={top} r={eye} eyes={eyes} look={look} second />
          {/* Heavy lids: her resting face. */}
          {eyes === "half" && (
            <path
              d={[mid - gap, mid + gap]
                .map(
                  (at) =>
                    `M${at - eye - 1} ${top + 0.4}a${eye + 1} ${eye + 1} 0 0 1 ${eye * 2 + 2} 0Z`,
                )
                .join("")}
              style={fill(shade)}
            />
          )}
        </>
      )}
      {who === "margaret" && (
        <path
          d={`M${mid - 13} ${top}a6.500 6.500 0 1 0 13 0a6.500 6.500 0 1 0-13 0M${mid} ${top}a6.500 6.500 0 1 0 13 0a6.500 6.500 0 1 0-13 0`}
          fill="none"
          style={stroke("#8a4a2c")}
          strokeWidth="2"
        />
      )}
      {who === "pam" && (
        <g {...(side && { transform: "translate(-4 -5)" })}>
          <path
            d="M-24 5C-31-4-27-15-20-17-19-28-7-33 0-28 8-34 20-28 20-17 28-14 30-3 24 5 20 9 15 4 12 6 8 9 4 3 0 5-4 3-8 9-12 6-15 4-20 9-24 5Z"
            style={fill("#f3e2c0")}
          />
          <path
            d="M-15-4c1-8 4-12 8-14M-2-3c0-8 1-13 3-17M12-4c0-6-1-10-4-13"
            fill="none"
            style={stroke("#d3b98a")}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>
      )}
      {helmet && (
        <>
          <path
            d={`M${-r - 2}-7C${-r - 1}-34 ${r + 1}-34 ${r + 2}-7Z`}
            style={fill("#e8c04c")}
          />
          <path
            d={`M${-r - 7}-7H${r + 7}`}
            style={stroke("#c4952c")}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path d="M0-27V-12" style={stroke("#c4952c")} strokeWidth="5" />
        </>
      )}
    </g>
  );
}

const bars = (d: string, color: string) => (
  <path
    d={d}
    fill="none"
    style={stroke(color)}
    strokeWidth="3.4"
    strokeLinecap="round"
  />
);

const Spots = ({ at }: { at: readonly (readonly [number, number])[] }) => (
  <g style={fill(cream)}>
    {at.map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="2.300" />
    ))}
  </g>
);

const sides: Record<HenId, { body: string; wing: string; more?: ReactNode }> = {
  margaret: {
    body: "M-47-84C-34-80-26-62-14-58-2-55 2-66 3-88H30C32-62 32-46 24-32 16-16-6-12-20-18-40-26-50-58-47-84Z",
    wing: "M-24-50C-12-52 6-50 12-42 6-28-14-24-22-36Z",
    more: (
      <path d="M4-74l4 14 4-12 5 14 5-14 4 12 5-14Z" style={fill("#3c3346")} />
    ),
  },
  ines: {
    body: "M-46-54C-34-56-22-50-12-50 0-50 4-60 9-70H35C38-50 36-36 26-24 14-12-10-10-24-16-38-22-46-38-46-54Z",
    wing: "M-24-42C-10-46 8-44 14-34 6-22-14-20-22-30Z",
    more: bars(
      "M-39-46q5 8 1 13M-31-48q6 12 1 24M14-56q9 5 18 1M12-47q11 6 22 1M-14-36q8 5 20 1M-10-29q7 3 12 0",
      "#6f6480",
    ),
  },
  agnes: {
    body: "M-46-54C-34-56-22-50-12-50 0-50 4-60 9-70H35C38-50 36-36 26-24 14-12-10-10-24-16-38-22-46-38-46-54Z",
    wing: "M-24-42C-10-46 8-44 14-34 6-22-14-20-22-30Z",
    more: bars(
      "M-39-46q5 8 1 13M-31-48q6 12 1 24M14-56q9 5 18 1M12-47q11 6 22 1M-14-36q8 5 20 1M-10-29q7 3 12 0",
      "#6f6480",
    ),
  },
  pam: {
    body: "M-42-70C-32-72-24-56-14-52-4-50 2-58 6-70H30C33-50 32-36 23-24 12-13-8-11-20-17-34-24-44-46-42-70Z",
    wing: "M-22-44C-10-46 6-44 12-36 6-24-12-20-20-32Z",
  },
  dot: {
    body: "M-31-52C-24-50-18-40-10-38-2-37 0-42 2-48H24C27-34 24-22 16-15 8-9-8-8-16-13-27-20-33-36-31-52Z",
    wing: "M-16-31C-8-33 4-32 8-26 4-17-8-15-14-23Z",
    more: (
      <Spots
        at={[
          [-22, -34],
          [-14, -18],
          [-4, -27],
          [6, -16],
          [16, -28],
          [-6, -14],
        ]}
      />
    ),
  },
  brenda: {
    body: "M-58-66C-50-76-38-66-24-66-8-66 0-74 4-88H40C44-64 48-46 38-28 26-12 2-10-16-11-44-12-64-40-58-66Z",
    wing: "M-32-54C-14-60 12-58 20-44 12-26-20-22-32-38Z",
    more: (
      <path
        d="M-30-14q5 8 12 1 5 8 12 1 6 7 12 0 5 7 12-1C16-30 6-36-6-36S-28-30-30-14Z"
        style={fill("#e39a55")}
      />
    ),
  },
};

const legs: Record<HenId, readonly [number, number]> = {
  margaret: [-10, 8],
  ines: [-8, 8],
  agnes: [-8, 8],
  pam: [-7, 7],
  dot: [-5, 5],
  brenda: [-12, 8],
};

function Leg({ x, ring, side }: { x: number; ring?: string; side?: boolean }) {
  return (
    <>
      <path
        d={
          side
            ? `M${x}-20V-2M${x - 4}-1H${x + 9}`
            : `M${x}-14V-2M${x - 7}-1H${x + 7}`
        }
        fill="none"
        style={stroke(beak)}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {ring && (
        <path d={`M${x - 3.5}-9h7`} style={stroke(ring)} strokeWidth="5" />
      )}
    </>
  );
}

export function Side({
  who,
  eyes = "open",
  look = [1.6, 0.4],
}: {
  who: HenId;
  eyes?: Eyes;
  look?: readonly [number, number];
}) {
  const { body, wing, more } = sides[who];
  const c = looks[who];
  const [back, front] = legs[who];
  return (
    <>
      <g className="gh-leg">
        <Leg x={back} side />
      </g>
      <g className="gh-leg gh-leg-2">
        <Leg x={front} ring={c.ring} side />
      </g>
      <g className="gh-torso">
        <path d={body} style={fill(c.body)} />
        {more}
        <path
          d={wing}
          style={fill(who === "ines" || who === "agnes" ? c.body : c.shade)}
        />
        {(who === "ines" || who === "agnes") &&
          bars("M-14-37q9 5 21 1M-12-29q8 4 15 0", c.shade)}
        <g className="gh-head">
          <Head who={who} side eyes={eyes} look={look} />
        </g>
      </g>
    </>
  );
}

const fronts: Record<HenId, { body: string; wings: string; more?: ReactNode }> =
  {
    margaret: {
      body: "M-14-86H14C16-68 32-62 32-38 32-18 18-9 0-9S-32-18-32-38C-32-62-16-68-14-86Z",
      wings:
        "M-31-48C-36-30-32-16-22-15-20-28-22-42-31-48ZM31-48C36-30 32-16 22-15 20-28 22-42 31-48Z",
      more: (
        <path
          d="M-17-72l5 17 6-13 6 16 6-16 6 13 5-17Z"
          style={fill("#3c3346")}
        />
      ),
    },
    ines: {
      body: "M-14-72H14C16-58 33-52 33-32 33-15 19-9 0-9S-33-15-33-32C-33-52-16-58-14-72Z",
      wings: "",
      more: bars(
        "M-18-52q18 9 36 0M-25-42q25 12 50 0M-27-31q27 13 54 0M-23-20q23 10 46 0",
        "#6f6480",
      ),
    },
    agnes: {
      body: "M-14-72H14C16-58 33-52 33-32 33-15 19-9 0-9S-33-15-33-32C-33-52-16-58-14-72Z",
      wings: "",
      more: bars(
        "M-18-52q18 9 36 0M-25-42q25 12 50 0M-27-31q27 13 54 0M-23-20q23 10 46 0",
        "#6f6480",
      ),
    },
    pam: {
      body: "M-13-70H13C15-56 30-50 30-32 30-15 17-9 0-9S-30-15-30-32C-30-50-15-56-13-70Z",
      wings:
        "M-29-40C-34-26-30-14-21-14-19-24-21-35-29-40ZM29-40C34-26 30-14 21-14 19-24 21-35 29-40Z",
    },
    dot: {
      body: "M-13-46H13C15-38 23-34 23-24 23-12 13-8 0-8S-23-12-23-24C-23-34-15-38-13-46Z",
      wings:
        "M-22-28C-26-18-22-11-16-12-15-18-17-25-22-28ZM22-28C26-18 22-11 16-12 15-18 17-25 22-28Z",
      more: (
        <Spots
          at={[
            [-9, -25],
            [2, -20],
            [11, -26],
            [-4, -14],
            [9, -14],
          ]}
        />
      ),
    },
    brenda: {
      body: "M-17-90H17C20-72 47-64 49-36 50-16 34-8 0-8S-50-16-49-36C-47-64-20-72-17-90Z",
      wings:
        "M-47-46C-56-26-48-10-34-12-32-28-34-40-47-46ZM47-46C56-26 48-10 34-12 32-28 34-40 47-46Z",
      more: (
        <path
          d="M-26-9q6 8 13 1 6 7 13 0 7 7 13 0 7 7 13-1C26-26 12-34 0-34S-26-26-26-9Z"
          style={fill("#e39a55")}
        />
      ),
    },
  };

export function Front({
  who,
  eyes = "open",
  look,
  helmet,
}: {
  who: HenId;
  eyes?: Eyes;
  look?: readonly [number, number];
  helmet?: boolean;
}) {
  const { body, wings, more } = fronts[who];
  const c = looks[who];
  const [left, right] = who === "brenda" ? [-14, 14] : [-9, 9];
  return (
    <>
      <Leg x={left} />
      <Leg x={right} ring={c.ring} />
      <path d={body} style={fill(c.body)} />
      {more}
      <path d={wings} style={fill(c.shade)} />
      <g className="gh-head">
        <Head
          who={who}
          eyes={eyes}
          {...(look && { look })}
          {...(helmet && { helmet })}
        />
      </g>
    </>
  );
}

const fur = "#cf6a35";

/** On his way, or sitting in front of a shut door. */
export function FoxSide({ sits }: { sits?: boolean }) {
  return (
    <>
      <path
        d={
          sits
            ? "M-20-6C-58 2-80-10-76-32-60-20-40-26-22-24Z"
            : "M-44-44C-70-56-94-42-104-22-84-24-62-22-42-32Z"
        }
        style={fill(fur)}
      />
      <path
        d={
          sits
            ? "M-76-32C-81-17-74-5-62-3L-57-22Z"
            : "M-104-22C-102-38-92-46-82-48L-78-27Z"
        }
        style={fill(cream)}
      />
      {sits ? (
        <path d="M10-70C-10-60-32-30-30-4H28L30-60Z" style={fill(fur)} />
      ) : (
        <>
          <path
            d="M-36-26V-3h9M-22-26V-3h9M22-30V-3h9M34-30V-3h9"
            fill="none"
            style={stroke("#5a2d2a")}
            strokeWidth="8"
            strokeLinejoin="round"
          />
          <path
            d="M-48-36C-46-56-20-54 0-54L36-66 48-40C44-22 20-20 0-22-24-20-48-16-48-36Z"
            style={fill(fur)}
          />
        </>
      )}
      {sits && (
        <path
          d="M14-34V-3h10"
          fill="none"
          style={stroke("#5a2d2a")}
          strokeWidth="9"
          strokeLinejoin="round"
        />
      )}
      <g transform={sits ? "translate(16 -70)" : "translate(40 -62)"}>
        <path
          d="M-18-14L-16-40-2-24 12-40 16-16 44 6C38 14 18 18 4 16-12 14-20 2-18-14Z"
          style={fill(fur)}
        />
        <path d="M14 2L44 6C38 14 18 18 4 16Z" style={fill(cream)} />
        <circle cx="43" cy="5" r="4" fill={ink} />
        <circle cx="9" cy="-7" r="5.500" fill={cream} />
        <circle cx="11" cy="-7" r="3" fill={ink} />
        <path
          d="M2-14L16-11"
          stroke={ink}
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
    </>
  );
}

/** The seventh hen. The comb is a rubber glove. */
export function FoxHen() {
  return (
    <>
      <path d="M16-22C44-14 50 18 30 44 20 30 22 6 6-6Z" style={fill(fur)} />
      <path
        d="M30 44C20 38 17 26 20 16L42 18C42 28 38 38 30 44Z"
        style={fill(cream)}
      />
      <path
        d="M-16-62H16C28-46 30-10 20-4H-20C-30-10-28-46-16-62Z"
        style={fill(fur)}
      />
      <path
        d="M-10-52H10C14-34 12-14 0-12-12-14-14-34-10-52Z"
        style={fill(cream)}
      />
      <path
        d="M-10-3v-8M10-3v-8"
        style={stroke("#5a2d2a")}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <g transform="translate(0 -72)">
        <path
          d="M-15-20c-5-14-9-18-5-21 4-2 7 4 9 9-1-12-3-18 2-19 5 0 5 9 6 17 1-10 1-17 6-17 5 1 3 10 2 18 3-7 6-12 10-10 4 3-2 11-6 23Z"
          style={fill("#d8483f")}
        />
        <path
          d="M-15-21h25"
          style={stroke(redDark)}
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M-24-8L-26-30-10-19H10L26-30 24-8C20 6 8 18 0 20-8 18-20 6-24-8Z"
          style={fill(fur)}
        />
        <path
          d="M-23-2C-12-2-6 4 0 8 6 4 12-2 23-2 18 9 8 18 0 20-8 18-18 9-23-2Z"
          style={fill(cream)}
        />
        <circle cy="17" r="4" fill={ink} />
        <circle cx="-9" cy="-6" r="5.500" fill={cream} />
        <circle cx="9" cy="-6" r="5.500" fill={cream} />
        <circle cx="-6" cy="-6" r="3" fill={ink} />
        <circle cx="12" cy="-6" r="3" fill={ink} />
      </g>
    </>
  );
}
