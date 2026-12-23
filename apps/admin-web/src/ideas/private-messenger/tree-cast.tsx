import { memo, type ReactNode } from "react";
import type { Visitor, Who } from "./tree-state";

/*
 * Heads are drawn around their own middle at (0,0), about 60 wide. Whole people
 * stand with their feet at (0,0). Kevin is twice as tall as anybody else.
 */
export const ink = "#121b26";
const white = "#fbf5e6";
const gold = "#eab765";

export type Mood = "fine" | "laugh" | "flat" | "cross" | "wide";
type Look = readonly [number, number];

interface Looks {
  skin: string;
  hair: string;
  shirt: string;
  shade: string;
  legs: string;
}
const looks: Record<Who, Looks> = {
  you: {
    skin: "#b97a52",
    hair: "#33231f",
    shirt: "#7d9a5c",
    shade: "#647f48",
    legs: "#2f3f55",
  },
  mo: {
    skin: "#8a5a3e",
    hair: "#2a1d20",
    shirt: "#e08a4a",
    shade: "#c56f33",
    legs: "#33506a",
  },
  bea: {
    skin: "#f0caa2",
    hair: "#22232e",
    shirt: "#c4523f",
    shade: "#a33f30",
    legs: "#2c3a4e",
  },
  ollie: {
    skin: "#f4d0b2",
    hair: "#cf6f33",
    shirt: "#4f8f95",
    shade: "#3c757b",
    legs: "#8a6a4a",
  },
  pim: {
    skin: "#dba277",
    hair: "#6b4430",
    shirt: "#e5c45c",
    shade: "#5f8a5a",
    legs: "#5f8a5a",
  },
  kevin: {
    skin: "#e8b790",
    hair: "#6a5a50",
    shirt: "#eef0ee",
    shade: "#cfd6d8",
    legs: "#4a5262",
  },
};

const line = {
  fill: "none",
  stroke: ink,
  strokeWidth: 3.4,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** One face for everybody. Brows first, then eyes, then the mouth. */
function Face({
  who,
  mood,
  look = [0, 0],
  toffee,
}: {
  who: Who;
  mood: Mood;
  look?: Look;
  toffee?: boolean;
}) {
  const eyes = [-11, 11] as const;
  const { skin } = looks[who];
  const laugh = mood === "laugh";
  const [dx, dy] = mood === "wide" ? [0, 0] : look;
  const brows = {
    fine: {
      you: "M-18-15q7-5 13-1M5-19q7-3 13 3",
      mo: "M-18-15q7-5 13-1M5-16q6-4 13 1",
      bea: "M-18-14h13M5-19q7-3 13 2",
      ollie: "M-18-16q7-5 12-1M6-17q5-4 12 1",
      pim: "M-17-12l12-2M5-14l12 2",
      kevin: "M-18-16q6-6 13-2M5-18q7-4 13 2",
    }[who],
    laugh: "M-18-16q7-6 13-1M5-17q6-5 13 1",
    flat: "M-18-14h13M5-14h13",
    cross: "M-19-18l14 6M5-12l14-6",
    wide: "M-18-19q7-5 13-1M5-20q6-4 13 1",
  }[mood];
  const mouth = {
    fine: {
      you: "M-8 15q9 4 15-4",
      mo: "",
      bea: "M-6 15h12",
      ollie: "M-8 13q8 7 16 0",
      pim: "",
      kevin: "M-9 20q9 5 18 0",
    }[who],
    laugh: "",
    flat: "M-7 16h14",
    cross: "M-8 18q8-6 16 0",
    wide: "",
  }[mood];
  const big =
    !toffee && (laugh || (mood === "fine" && (who === "mo" || who === "pim")));
  return (
    <>
      {eyes.map((x) =>
        laugh ? (
          <path key={x} {...line} d={`M${x - 7} 1q7-9 14 0`} />
        ) : (
          <g key={x}>
            <ellipse
              cx={x}
              rx={mood === "wide" ? 8.5 : 7.5}
              ry={mood === "wide" ? 10 : 8.5}
              fill={white}
            />
            <circle cx={x + dx} cy={dy} r="4.4" fill={ink} />
            <circle cx={x + dx + 1.5} cy={dy - 1.7} r="1.5" fill={white} />
            {/* A heavy lid says more than a mouth. */}
            {mood === "flat" && (
              <path d={`M${x - 8.5} 0a8.500 9 0 0 1 17 0Z`} fill={skin} />
            )}
          </g>
        ),
      )}
      <path {...line} strokeWidth="3.600" d={brows} />
      {toffee ? (
        <>
          <circle cx="-14" cy="14" r="7.500" fill={skin} />
          <path d="M-9 14q9 7 18 0" {...line} />
          <rect x="2" y="9" width="17" height="10" rx="4" fill="#8a4a26" />
          <path
            d="M6 12.500h8"
            stroke="#c98350"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      ) : big ? (
        <>
          <path d="M-11 10H11A11 11 0 0 1-11 10Z" fill={ink} />
          <path
            d={
              who === "pim"
                ? "M-8 10h6v4h-6ZM4 10h5v4h-5Z"
                : "M-6 10h5v5h-5ZM1 10h5v5h-5Z"
            }
            fill={white}
          />
        </>
      ) : mood === "wide" ? (
        <ellipse cy="15" rx="4.500" ry="5.500" fill={ink} />
      ) : (
        <path {...line} d={mouth} />
      )}
    </>
  );
}

/** Kevin’s disguises, over one and the same face. */
function Outfit({ n }: { n: number }) {
  const moustache = (color: string) => (
    <path
      d="M0 8C-5 3-15 4-19 9c-3 4-8 4-11 1 1 9 12 13 20 10 5-2 8-5 10-8 2 3 5 6 10 8 8 3 19-1 20-10-3 3-8 3-11-1C15 4 5 3 0 8Z"
      fill={color}
    />
  );
  switch (n) {
    case 0:
      return (
        <>
          {moustache("#2a1d20")}
          <path d="M-33-19C-31-50 31-50 33-19Z" fill="#c4523f" />
          <path d="M-11-19C-10-34-6-42 0-42S10-34 11-19Z" fill={gold} />
          <path
            d="M-38-18H22"
            stroke="#8f382b"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path d="M0-42V-52" stroke={ink} strokeWidth="4" />
          <g>
            <path
              d="M0-53C-8-62-24-60-26-54-22-49-8-48 0-53 8-62 24-60 26-54 22-49 8-48 0-53Z"
              fill={gold}
            />
          </g>
        </>
      );
    case 1:
      return (
        <>
          <path
            d="M-30-6C-46 6-52 26-40 40-32 34-28 18-26 6ZM30-6C46 6 52 26 40 40 32 34 28 18 26 6Z"
            fill={gold}
          />
          <path
            d="M-35-3l10 5M35-3l-10 5"
            stroke="#c4523f"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M-33-6C-38-48 38-48 33-6 22-12 12-22 6-28-2-18-18-10-33-6Z"
            fill={gold}
          />
          {moustache("#a8522e")}
        </>
      );
    case 2:
      return (
        <>
          {moustache("#3d5938")}
          <path
            d="M-30 4C-46 4-50-12-40-20-48-34-32-48-20-42-14-58 14-58 20-42 34-48 48-32 40-20 50-10 46 6 30 4 32-8 26-16 16-20 6-16-6-16-16-20-26-16-32-8-30 4Z"
            fill="#5f7a4a"
          />
          <path
            d="M-24-34q8 0 10 9M8-44q-8 2-9 11M30-28q-9-1-12 7"
            fill="none"
            stroke="#7f9a5f"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx="-34" cy="-16" r="4.500" fill="#c4523f" />
          <circle cx="24" cy="-40" r="4.500" fill="#c4523f" />
        </>
      );
    case 3:
      return (
        <>
          <path
            d="M-34 8C-40-26-38-46-34-56-26-50-18-44-12-42H12C18-44 26-50 34-56 38-46 40-26 34 8 30-14 14-20 0-14-14-20-30-14-34 8Z"
            fill="#7a5a44"
          />
          <path
            d="M-20-32q5 5 10 0M-5-30q5 5 10 0M10-32q5 5 10 0"
            fill="none"
            stroke="#a5805f"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {moustache("#2a1d20")}
          <path d="M-9 0H9L0 17Z" fill={gold} />
          <path d="M-9 2L-31-4M9 2L31-4" stroke={ink} strokeWidth="1.600" />
        </>
      );
    case 4:
      return (
        <>
          {moustache("#8a8f96")}
          <path d="M-32-16C-32-48 32-48 32-16Z" fill={gold} />
          <path
            d="M-39-16H39"
            stroke="#c9963f"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path d="M-7-39H7V-18H-7Z" fill="#c9963f" />
        </>
      );
    default:
      return null;
  }
}

/** Head only, with everything that belongs to it. */
export const Head = memo(function Head({
  who,
  mood = "fine",
  look,
  toffee,
  outfit = 0,
}: {
  who: Who;
  mood?: Mood;
  look?: Look | undefined;
  toffee?: boolean | undefined;
  outfit?: number | undefined;
}) {
  const { skin, hair, shirt, shade } = looks[who];
  const face = (
    <Face
      who={who}
      mood={mood}
      {...(look && { look })}
      {...(toffee && { toffee })}
    />
  );
  const ears = (
    <path d="M-30 2h60" stroke={skin} strokeWidth="13" strokeLinecap="round" />
  );
  switch (who) {
    case "you":
      return (
        <>
          <path d="M-33-4C-36-42 36-42 33-4L35 20H-35Z" fill={hair} />
          <circle r="29" fill={skin} />
          <path
            d="M-29-6C-26-32 26-32 29-6 14-13 2-15-6-22-12-14-20-9-29-6Z"
            fill={hair}
          />
          <path
            d="M-25-21L-30-49-14-37 0-55 14-37 30-49 25-21C10-27-10-27-25-21Z"
            fill={gold}
          />
          <circle cy="-35" r="4" fill="#c4523f" />
          {face}
        </>
      );
    case "mo":
      return (
        <>
          <path
            d="M-32 12C-50 8-50-12-42-18-46-36-28-46-20-42-12-56 12-56 20-42 30-46 46-36 42-18 50-12 50 8 32 12Z"
            fill={hair}
          />
          {ears}
          <path
            d="M-27-10C-22-24 22-24 27-10L28 6A28 25 0 0 1-28 6Z"
            fill={skin}
          />
          {face}
        </>
      );
    case "bea":
      return (
        <>
          <path
            d="M0-46C-34-40-42-12-36 22-20 40 20 40 36 22 42-12 34-40 0-46Z"
            fill={shirt}
          />
          <path
            d="M0-46C-14-44-24-38-30-29-16-36 16-36 30-29 24-38 14-44 0-46Z"
            fill={shade}
          />
          <circle cy="1" r="27" fill={skin} />
          <path
            d="M-27 4C-30-30 30-30 27 4 25-2 24-6 22-10H-22C-24-6-25-2-27 4Z"
            fill={hair}
          />
          {face}
        </>
      );
    case "ollie":
      return (
        <>
          <path
            d="M-36 2a7 7 0 1 0 8 8M36 2a7 7 0 1 1-8 8"
            fill={skin}
            stroke={skin}
            strokeWidth="6"
          />
          <circle r="29" fill={skin} />
          <path
            d="M-30-4C-36-20-30-30-24-30-24-40-10-46-6-38 0-50 14-46 13-38 22-44 32-34 27-27 34-22 33-10 30-4 26-10 24-14 20-17 14-12 8-18 4-19-2-12-8-18-13-18-20-14-26-10-30-4Z"
            fill={hair}
          />
          <path
            d="M-20 9h.1M-15 12h.1M15 12h.1M20 9h.1"
            stroke="#c98a62"
            strokeWidth="3.200"
            strokeLinecap="round"
          />
          {face}
        </>
      );
    case "pim":
      return (
        <>
          <path
            d="M-29 0C-40 10-38 22-32 24-26 18-26 10-24 4ZM29 0C40 10 38 22 32 24 26 18 26 10 24 4Z"
            fill={hair}
          />
          <circle r="28" cy="1" fill={skin} />
          {/* A saucepan, handle to the side. */}
          <path
            d="M28-31L62-38"
            stroke="#5a6a78"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M-31-15L-28-42Q0-49 28-42L31-15Q0-23-31-15Z"
            fill="#8c9dab"
          />
          <path
            d="M-32-15Q0-23 32-15"
            fill="none"
            stroke="#6e808f"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M-20-37l-1 13"
            stroke="#b9c6cf"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {face}
        </>
      );
    case "kevin":
      return (
        <>
          <path
            d="M-31-2h62"
            stroke={skin}
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d="M-27-14C-26-40 26-40 27-14V12C27 32 14 40 0 40S-27 32-27 12Z"
            fill={skin}
          />
          {/* He shaved this morning. It didn’t help. */}
          <path
            d="M-27 8C-20 16-14 6 0 6S20 16 27 8V12C27 32 14 40 0 40S-27 32-27 12Z"
            fill="#cda383"
          />
          <path
            d="M-28-6C-32-28-20-42 4-40 24-40 32-26 28-6 26-14 23-20 18-24 6-20-12-20-20-25-24-20-27-14-28-6Z"
            fill={hair}
          />
          {outfit >= 5 && (
            <path
              d="M-28-6C-30-14-28-22-24-27L-20-25C-24-20-27-14-28-6ZM28-6C30-14 28-22 22-28L18-24C23-20 26-14 28-6Z"
              fill="#a89a8e"
            />
          )}
          <g transform="translate(0 -3)">{face}</g>
          <Outfit n={outfit} />
          {toffee && (
            <rect x="4" y="16" width="19" height="11" rx="4" fill="#8a4a26" />
          )}
        </>
      );
  }
});

/** Head, shoulders and hands, behind the front planks of the house. */
export function Bust({ who, children }: { who: Who; children: ReactNode }) {
  const { shirt, skin } = looks[who];
  const wide = who === "kevin" ? 50 : who === "pim" ? 27 : 34;
  return (
    <>
      <path
        d={`M${-wide} 80C${-wide} 40 ${-wide + 10} 26 0 26S${wide} 40 ${wide} 80Z`}
        fill={shirt}
      />
      {who === "kevin" && <path d="M0 36L7 44 3 80H-3L-7 44Z" fill="#33506a" />}
      <path d="M-8 20h16v10a8 8 0 0 1-16 0Z" fill={skin} />
      {children}
    </>
  );
}
export const Hands = ({ who }: { who: Who }) => (
  <path
    d={who === "kevin" ? "M-41 57v6M41 57v6" : "M-27 57v5M27 57v5"}
    stroke={looks[who].skin}
    strokeWidth={who === "kevin" ? 17 : 13}
    strokeLinecap="round"
  />
);

export type Pose = "stand" | "climb" | "fall";

const limb = (color: string, d: string, width: number, className?: string) => (
  <path
    d={d}
    className={className}
    fill="none"
    stroke={color}
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

/** Somebody from the back, as you see them on a ladder: hair, back, soles. */
function BackOfHead({ who, outfit }: { who: Who; outfit: number }) {
  const { hair, shirt, skin } = looks[who];
  if (who === "bea")
    return (
      <path
        d="M0-46C-34-40-42-12-36 22-20 36 20 36 36 22 42-12 34-40 0-46Z"
        fill={shirt}
      />
    );
  if (who === "mo")
    return (
      <path
        d="M-32 14C-50 8-50-12-42-18-46-36-28-46-20-42-12-56 12-56 20-42 30-46 46-36 42-18 50-12 50 8 32 14Q0 28-32 14Z"
        fill={hair}
      />
    );
  return (
    <>
      <path
        d="M-30 4h60"
        stroke={skin}
        strokeWidth="13"
        strokeLinecap="round"
      />
      <circle r="29" fill={hair} />
      {who === "pim" && (
        <>
          <path
            d="M-28-31L-62-38"
            stroke="#5a6a78"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path d="M-31-8L-28-42Q0-49 28-42L31-8Q0-16-31-8Z" fill="#8c9dab" />
        </>
      )}
      {who === "kevin" && outfit === 0 && (
        <path d="M-33-6C-31-50 31-50 33-6ZM-3-60h6v18h-6Z" fill="#c4523f" />
      )}
      {who === "kevin" && outfit === 1 && (
        <path
          d="M-31-4C-36-46 36-46 31-4 46 6 52 26 40 40 32 34 28 18 26 12H-26C-28 18-32 34-40 40-52 26-46 6-31-4Z"
          fill={gold}
        />
      )}
      {who === "kevin" && outfit === 2 && (
        <path
          d="M-30 14C-46 10-50-8-40-16-48-32-32-48-20-42-14-58 14-58 20-42 34-48 48-32 40-16 50-6 46 12 30 14 14 30-14 30-30 14Z"
          fill="#5f7a4a"
        />
      )}
      {who === "kevin" && outfit === 3 && (
        <path
          d="M-34 14C-40-26-38-46-34-56-26-50-18-44-12-42H12C18-44 26-50 34-56 38-46 40-26 34 14Q0 34-34 14Z"
          fill="#7a5a44"
        />
      )}
      {who === "kevin" && outfit === 4 && (
        <path d="M-32-6C-32-48 32-48 32-6Z" fill={gold} />
      )}
    </>
  );
}

const heights: Record<Visitor, { head: number; scale: number }> = {
  mo: { head: -104, scale: 1 },
  bea: { head: -108, scale: 1 },
  ollie: { head: -98, scale: 1 },
  pim: { head: -76, scale: 0.92 },
  kevin: { head: -214, scale: 1 },
};
export const viewOf = (who: Visitor) =>
  who === "kevin" ? "-90 -284 180 300" : "-90 -174 180 190";

function KidBody({ who, pose }: { who: Visitor; pose: Pose }) {
  const { skin, shirt, shade, legs } = looks[who];
  const top = heights[who].head + 26;
  const hip = who === "pim" ? -26 : -36;
  const up = pose !== "stand";
  const arms = up
    ? [
        `M-19 ${top + 12}L-30 ${top - 24}L-22 ${top - 62}`,
        `M19 ${top + 12}L30 ${top - 18}L22 ${top - 46}`,
      ]
    : [
        `M-19 ${top + 12}Q-30 ${top + 24}-28 ${top + 42}`,
        `M19 ${top + 12}Q30 ${top + 24} 28 ${top + 42}`,
      ];
  return (
    <>
      {limb(
        who === "ollie" ? skin : legs,
        pose === "climb"
          ? `M-10 ${hip}L-16 -14M10 ${hip}L18 -22`
          : `M-10 ${hip}V-6M10 ${hip}V-6`,
        14,
      )}
      {pose === "climb" ? (
        <path
          d="M-25-14h17a6 6 0 0 1 0 12h-17a6 6 0 0 1 0-12ZM9-24h17a6 6 0 0 1 0 12H9a6 6 0 0 1 0-12Z"
          fill={who === "bea" ? gold : ink}
        />
      ) : (
        limb(who === "bea" ? gold : ink, "M-15-3h8M9-3h8", 10)
      )}
      <g>{limb(who === "pim" ? "#e5c45c" : shirt, arms.join(""), 13)}</g>
      <path
        d={`M-22 ${top + 14}Q-22 ${top} 0 ${top}T22 ${top + 14}L${who === "bea" ? 30 : 23} ${hip + 6}H${who === "bea" ? -30 : -23}Z`}
        fill={shirt}
      />
      {who === "pim" && (
        <path
          d={`M-15 ${top}v12h30v-12h7v${hip - top + 10}h-44v${top - hip - 10}Z`}
          fill={shade}
        />
      )}
      {who === "mo" && (
        <path
          d={`M-22 ${top + 18}H22M-23 ${top + 31}H23`}
          stroke={shade}
          strokeWidth="6"
        />
      )}
      {who === "ollie" && (
        <path
          d={`M-13 ${top + 2}V${top + 28}M13 ${top + 2}V${top + 28}`}
          stroke="#e08a4a"
          strokeWidth="6"
        />
      )}
      {who === "bea" && pose !== "climb" && (
        <path d={`M0 ${top + 4}V${hip + 4}`} stroke={shade} strokeWidth="3" />
      )}
      {/* Mo and Bea have an account: a badge everybody can see. */}
      {(who === "mo" || who === "bea") && pose !== "climb" && (
        <>
          <circle cx="12" cy={top + 16} r="7.500" fill={gold} />
          <path
            d={`M8.500 ${top + 16}l3 3 4.500-5.500`}
            fill="none"
            stroke={ink}
            strokeWidth="2.200"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {limb(
        skin,
        up
          ? `M-22 ${top - 62}v-3M22 ${top - 46}v-3`
          : `M-28 ${top + 44}v2M28 ${top + 44}v2`,
        12,
      )}
    </>
  );
}

function KevinBody({ pose, outfit }: { pose: Pose; outfit: number }) {
  const { skin, shirt, legs } = looks.kevin;
  const up = pose !== "stand";
  const wear =
    outfit === 2
      ? "#4c6640"
      : outfit === 3
        ? "#7a5a44"
        : outfit === 4
          ? "#e08a3c"
          : null;
  const sleeve = outfit === 3 ? "#7a5a44" : shirt;
  return (
    <>
      {/* Shorts, because children wear shorts. */}
      {limb(
        skin,
        pose === "climb"
          ? "M-17-92L-24-20M17-92L26-40"
          : "M-17-92V-10M17-92V-10",
        17,
      )}
      <path
        d="M-24-52l-4 3M-10-44l-4 3M-23-34l-4 3M10-50l-4 3M24-40l-4 3M11-30l-4 3"
        stroke="#8a6a52"
        strokeWidth="2.400"
        strokeLinecap="round"
      />
      {pose === "climb" ? (
        <path
          d="M-37-22h24a7 7 0 0 1 0 14h-24a7 7 0 0 1 0-14ZM13-44h24a7 7 0 0 1 0 14H13a7 7 0 0 1 0-14Z"
          fill="#3a2a22"
        />
      ) : (
        <>
          <path d="M-17-22v10M17-22v10" stroke={white} strokeWidth="17" />
          <path
            d="M-32-5h20M14-5h20"
            stroke="#3a2a22"
            strokeWidth="11"
            strokeLinecap="round"
          />
        </>
      )}
      <path d="M-32-116H32L31-66H4L0-84-4-66H-31Z" fill={legs} />
      <g>
        {limb(
          sleeve,
          up
            ? "M-30-164L-46-206L-32-252M30-164L46-200L32-236"
            : "M-32-162Q-50-138-46-104M32-162Q50-138 46-104",
          18,
        )}
        {limb(skin, up ? "M-32-252v-6M32-236v-6" : "M-46-100v5M46-100v5", 16)}
      </g>
      <path d="M-36-156Q-36-180 0-180T36-156L33-108H-33Z" fill={shirt} />
      {pose !== "climb" && (
        <path
          d="M-9-180H9L0-168ZM0-168L7-158 4-116 0-110-4-116-7-158Z"
          fill="#33506a"
        />
      )}
      {wear && (
        <path
          d={
            outfit === 2
              ? "M-40-150C-50-164-34-184-22-178-12-190 14-190 22-178 36-184 50-164 40-150 52-138 48-118 38-116 34-100 14-98 6-106-6-96-28-98-34-112-50-116-52-138-40-150Z"
              : outfit === 3
                ? "M-38-156Q-38-182 0-182T38-156L40-104Q20-88 0-96T-40-104Z"
                : "M-37-156Q-36-180-18-180L-8-108H-34ZM37-156Q36-180 18-180L8-108H34Z"
          }
          fill={wear}
        />
      )}
      {outfit === 2 && pose !== "climb" && (
        <path
          d="M-26-150q9 0 12 9M20-160q-9 2-11 11M10-128q-9 0-12 8"
          fill="none"
          stroke="#7f9a5f"
          strokeWidth="4"
          strokeLinecap="round"
        />
      )}
      {outfit === 3 && pose !== "climb" && (
        <path
          d="M-22-150q7 7 14 0M-6-138q7 7 14 0M8-152q7 7 14 0M-20-124q7 7 14 0M8-122q7 7 14 0"
          fill="none"
          stroke="#a5805f"
          strokeWidth="4"
          strokeLinecap="round"
        />
      )}
      {outfit === 4 && (
        <path
          d="M-35-142h25M10-142h25M-34-126h24M10-126h24"
          stroke="#fbe9a8"
          strokeWidth="6"
        />
      )}
      {outfit === 4 && pose === "stand" && (
        <path
          d="M34-112h30v38H34Z"
          fill="#a87b52"
          stroke="#eee6d2"
          strokeWidth="5"
        />
      )}
      {outfit === 1 && pose === "stand" && (
        <>
          <path d="M46-104V-134" stroke={white} strokeWidth="4" />
          <circle cx="46" cy="-146" r="14" fill="#c4523f" />
          <path
            d="M46-146m-7 0a7 7 0 1 1 7 7"
            fill="none"
            stroke="#f0c9a4"
            strokeWidth="4"
          />
        </>
      )}
      {outfit === 0 && pose === "stand" && (
        <>
          <path d="M34-92h30v24H34Z" fill="#6b4430" />
          <path
            d="M43-92v-7h12v7"
            fill="none"
            stroke="#6b4430"
            strokeWidth="4"
          />
        </>
      )}
      {outfit === 5 && pose === "stand" && (
        <>
          <path d="M46-94v14" stroke={ink} strokeWidth="3" />
          <path d="M34-80h24l4 32H30Z" fill={gold} />
          <path
            d="M32-80h28M29-48h34"
            stroke={ink}
            strokeWidth="6"
            strokeLinecap="round"
          />
        </>
      )}
    </>
  );
}

/** A whole person. */
export const Person = memo(function Person({
  who,
  pose = "stand",
  mood = "fine",
  look,
  outfit = 0,
}: {
  who: Visitor;
  pose?: Pose;
  mood?: Mood;
  look?: Look;
  outfit?: number;
}) {
  const { head, scale } = heights[who];
  return (
    <g transform={`scale(${scale})`}>
      {who === "kevin" ? (
        <KevinBody pose={pose} outfit={outfit} />
      ) : (
        <KidBody who={who} pose={pose} />
      )}
      <g>
        <g transform={`translate(0 ${head})`}>
          {pose === "climb" ? (
            <BackOfHead who={who} outfit={outfit} />
          ) : (
            <Head who={who} mood={mood} look={look} outfit={outfit} />
          )}
        </g>
      </g>
    </g>
  );
});

/** Linkwell: knows every ladder, and no faces. */
export const Owl = memo(function Owl({ busy }: { busy: boolean }) {
  return (
    <>
      <path
        d="M-30 0C-40-30-40-62-34-86-28-80-20-76-12-75H12C20-76 28-80 34-86 40-62 40-30 30 0Z"
        fill="#7a5a44"
      />
      <path d="M-18 0C-24-22-14-40 0-40S24-22 18 0Z" fill="#c7a47c" />
      <path
        d="M-9-28q4 5 9 0 5 5 9 0M-12-17q6 5 12 0 6 5 12 0M-9-6q4 5 9 0 5 5 9 0"
        fill="none"
        stroke="#7a5a44"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M-34-52C-46-36-42-14-30-6-26-22-28-40-34-52ZM34-52C46-36 42-14 30-6 26-22 28-40 34-52Z"
        fill="#5e4433"
      />
      <g>
        {[-14, 14].map((x) => (
          <g key={x}>
            <circle cx={x} cy="-57" r="15" fill="#f0dcb4" />
            <circle
              cx={x + (busy ? -4 : 0)}
              cy={busy ? -55 : -57}
              r="7"
              fill={ink}
            />
            <circle
              cx={x + (busy ? -2 : 2)}
              cy={busy ? -58 : -60}
              r="2.300"
              fill={white}
            />
            {!busy && (
              <path d={`M${x - 16}-57a16 16 0 0 1 32 0Z`} fill="#5e4433" />
            )}
          </g>
        ))}
      </g>
      <path d="M-5-50H5L0-39Z" fill={gold} />
      <path
        d="M-14 0v3M-8 0v3M8 0v3M14 0v3"
        stroke={gold}
        strokeWidth="5"
        strokeLinecap="round"
      />
    </>
  );
});
