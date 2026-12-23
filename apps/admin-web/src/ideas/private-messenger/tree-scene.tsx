import { memo } from "react";
import { ink } from "./tree-cast";
import type { Rules } from "./tree-state";

const wood = "#a87b52";
const woodDark = "#7d5738";
const gold = "#eab765";
const cream = "#f4ead2";
const red = "#c4523f";
const round = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** A mass of leaves: circles that share one colour. */
const Leaves = ({
  color,
  at,
}: {
  color: string;
  at: readonly (readonly [number, number, number])[];
}) => (
  <g fill={color}>
    {at.map(([x, y, r]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r={r} />
    ))}
  </g>
);

const strokes = "M0 0q9-15 26-13M34 16q-2-17 12-26M66-6q14-8 27 1";
const Veins = ({
  color,
  at,
}: {
  color: string;
  at: readonly (readonly [number, number, number])[];
}) => (
  <g fill="none" stroke={color} strokeWidth="7" {...round}>
    {at.map(([x, y, r]) => (
      <path
        key={`${x} ${y}`}
        d={strokes}
        transform={`translate(${x} ${y}) rotate(${r})`}
      />
    ))}
  </g>
);

// Memoised: most presses change none of the scenery.
/** Behind the tree: the other end of the wood. */
export const Sky = memo(function Sky() {
  return (
    <>
      <g fill="#c9d3dc">
        {[
          [410, 300],
          [96, 520],
          [1010, 262],
          [1112, 190],
          [352, 236],
          [1052, 420],
          [430, 470],
          [990, 560],
          [40, 440],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="2.200" />
        ))}
      </g>
      <Leaves
        color="#334862"
        at={[
          [-300, 720, 190],
          [-60, 730, 130],
          [110, 760, 120],
          [270, 730, 110],
          [420, 770, 100],
          [560, 790, 80],
          [860, 790, 90],
          [1000, 750, 110],
          [1150, 770, 100],
          [1300, 730, 130],
          [1480, 740, 130],
          [1720, 720, 190],
        ]}
      />
    </>
  );
});

/** The crown of the tree, seen from below: open in the middle. 1440x700. */
export const Canopy = memo(function Canopy() {
  return (
    <>
      <Leaves
        color="#2f4a4a"
        at={[
          [-260, 40, 260],
          [40, -30, 190],
          [240, 0, 150],
          [400, 20, 130],
          [560, -40, 150],
          [890, -40, 150],
          [1050, 20, 140],
          [1220, 0, 160],
          [1430, 0, 200],
          [1700, 60, 260],
          [-170, 300, 130],
          [1610, 330, 150],
        ]}
      />
      <Leaves
        color="#42603f"
        at={[
          [-300, 0, 230],
          [-60, -60, 190],
          [140, -70, 150],
          [330, -70, 130],
          [470, -40, 100],
          [980, -60, 120],
          [1130, -70, 140],
          [1300, -70, 150],
          [1500, -40, 190],
          [1740, 20, 230],
        ]}
      />
      <Leaves
        color="#5f7a4a"
        at={[
          [-330, -60, 210],
          [-100, -140, 180],
          [160, -140, 130],
          [1290, -140, 140],
          [1520, -130, 190],
          [1780, -50, 210],
        ]}
      />
      <Veins
        color="#5f7a4a"
        at={[
          [420, 26, 8],
          [1010, 20, -6],
          [-140, 104, 20],
          [1560, 100, -14],
        ]}
      />
      <Veins
        color="#42603f"
        at={[
          [250, 92, 4],
          [1150, 104, -10],
          [70, 116, 12],
          [1380, 140, 6],
        ]}
      />
    </>
  );
});

/** Branches that carry the house. Same box as the house. */
export const Branches = memo(function Branches() {
  return (
    <path
      d="M250 420C240 330 180 270 60 210L-60 176-54 158 70 186C200 226 262 250 300 330V60H352V330C390 240 450 210 580 176L700 132 706 150 590 200C470 262 420 330 410 420Z"
      fill="#4a3a35"
    />
  );
});

export const houseView = "-20 -64 680 386";
/** Where faces are in the house, in per cent of its box. */
export const seats = [
  ["mo", 18.8],
  ["bea", 30.9],
  ["you", 42.9],
  ["ollie", 55],
  ["pim", 67.1],
  ["kevin", 79.4],
] as const;

export const HouseBack = memo(function HouseBack({
  lights,
}: {
  lights: boolean;
}) {
  return (
    <>
      <path d="M36 108L320 16 604 108V250H36Z" fill={wood} />
      <path
        d="M112 84V250M196 58V250M280 32V250M364 32V250M448 58V250M532 84V250"
        stroke={woodDark}
        strokeWidth="4"
      />
      {/* Planks that were a door once. */}
      <path d="M449 60L531 86V104H449Z" fill="#5d7f86" />
      <circle cx="466" cy="80" r="5" fill={gold} />
      <path d="M62 102H578V250H62Z" fill="#3b2820" />
      <path d="M170 102H470V250H170Z" fill={lights ? "#8a5830" : "#553726"} />
      <path d="M232 102H408V250H232Z" fill={lights ? "#b57a3c" : "#76492c"} />
      <path d="M62 102H578V112H62Z" fill="#2b1d19" />
    </>
  );
});

/** Tin on the shelf: full, or what Kevin leaves. */
export function Tin({ full }: { full: boolean }) {
  return (
    <>
      {full && (
        <g fill="#d69a55">
          <circle cx="-9" cy="-28" r="9" />
          <circle cx="9" cy="-29" r="9" />
          <circle cx="0" cy="-34" r="9" />
          <path
            d="M-11-29h.1M-6-33h.1M7-31h.1M12-28h.1M1-37h.1"
            stroke="#6b4430"
            strokeWidth="4"
            {...round}
          />
        </g>
      )}
      <path d="M-20-26H20V0H-20Z" fill={red} />
      <path d="M-22-26H22" stroke="#8f382b" strokeWidth="5" {...round} />
      <path d="M-12-13h24" stroke={cream} strokeWidth="6" {...round} />
      {!full && (
        <path
          d="M-34-1h.1M-28-2h.1M29-1h.1M36-2h.1M25-2h.1"
          stroke="#d69a55"
          strokeWidth="5"
          {...round}
        />
      )}
    </>
  );
}

const bulbs = [
  [8, 122],
  [62, 111],
  [114, 96],
  [166, 80],
  [218, 63],
  [270, 46],
  [320, 34],
  [370, 46],
  [422, 63],
  [474, 80],
  [526, 96],
  [578, 111],
  [632, 122],
] as const;

/** Old strings of lights, from the roof into the leaves. */
const strands = [
  [-60, 146],
  [-112, 158],
  [-166, 160],
  [-220, 152],
  [-274, 136],
  [-328, 114],
  [-382, 86],
  [700, 146],
  [752, 158],
  [806, 160],
  [860, 152],
  [914, 136],
  [968, 114],
  [1022, 86],
] as const;

export const HouseFront = memo(function HouseFront({
  lights,
}: {
  lights: boolean;
}) {
  return (
    <>
      {/* The roof hangs over: from down here you see its underside. */}
      <path d="M-14 116L320 2 654 116 640 124 320 20 0 124Z" fill="#6b4c3b" />
      <path d="M-18 104L320-14 658 104 654 118 320 4-14 118Z" fill="#3f2c26" />
      <path d="M306-34h28v32h-28Z" fill="#8c9dab" />
      <path d="M296-40h48l-8 12h-32Z" fill="#6e808f" />
      <path
        d="M-14 118Q-200 210 -440 40M654 118Q840 210 1080 40M0 126Q62 112 114 98T218 66 320 34 422 66 526 98 640 126"
        fill="none"
        stroke={ink}
        strokeWidth="3"
      />
      {[...bulbs, ...strands].map(([x, y], i) => (
        <g
          key={x}
          data-on={lights || undefined}
          style={{ transitionDelay: `${i * 0.09}s` }}
        >
          {lights && (
            <circle cx={x} cy={y + 7} r="17" fill={gold} opacity=".28" />
          )}
          <circle
            cx={x}
            cy={y + 7}
            r="8"
            fill={lights ? "#ffdf9a" : "#59636b"}
          />
          <path d={`M${x} ${y - 4}v5`} stroke={ink} strokeWidth="6" />
        </g>
      ))}
      <path d="M22 216H156V262H22Z" fill="#b98a5e" />
      <path d="M160 212H290V263H160Z" fill={wood} />
      <path d="M294 217H438V262H294Z" fill="#b98a5e" />
      <path d="M442 213H620V264H442Z" fill="#9c6f48" />
      <path
        d="M22 239H156M160 237H290M294 240H438M442 238H620"
        stroke={woodDark}
        strokeWidth="4"
      />
      <path
        d="M34 226h.1M34 251h.1M146 226h.1M146 251h.1M172 223h.1M172 251h.1M280 223h.1M280 252h.1M306 227h.1M306 252h.1M428 227h.1M428 252h.1M456 224h.1M456 252h.1M608 224h.1M608 252h.1"
        stroke={ink}
        strokeWidth="6"
        {...round}
      />
      {/* The floor, from below. */}
      <path d="M12 262H628L556 316H84Z" fill="#54392c" />
      <path
        d="M120 262L160 316M232 262L250 316M408 262L390 316M520 262L480 316"
        stroke="#3f2a22"
        strokeWidth="9"
      />
      <path d="M12 262H628L621 270H19Z" fill="#3f2a22" />
    </>
  );
});

/** Light and darkness of the hatch, 120x60, ladder in its middle. */
export function Hatch({ rolled }: { rolled: boolean }) {
  return (
    <>
      <path d="M4 6H116L104 54H16Z" fill={gold} />
      <path d="M4 6H116L113 16H7Z" fill="#b98237" />
      {rolled && (
        <g>
          <path
            d="M22 46C22 26 98 26 98 46V66C98 76 22 76 22 66Z"
            fill="#c9a878"
          />
          <path
            d="M36 34v40M50 31v44M70 31v44M84 34v40"
            stroke="#8d6b46"
            strokeWidth="6"
          />
          <path d="M14 52H106" stroke={woodDark} strokeWidth="9" {...round} />
          <path
            d="M60 72q-3 12 5 22"
            fill="none"
            stroke="#c9a878"
            strokeWidth="5"
            {...round}
          />
        </g>
      )}
    </>
  );
}

/** 400x600, stretched to the height there is. */
export const Trunk = memo(function Trunk() {
  return (
    <>
      <path
        d="M150 0H250C258 210 300 400 356 520 376 562 420 588 470 600H-70C-20 588 24 562 44 520 100 400 142 210 150 0Z"
        fill="#4a3a35"
      />
      <path
        d="M250 0C258 210 300 400 356 520 376 562 420 588 470 600H330C290 440 226 220 218 0Z"
        fill="#3e302d"
      />
      <path
        d="M172 20C168 180 140 330 100 470M192 120C190 260 168 390 140 520M236 90C242 230 262 330 292 430M212 220C214 340 232 460 262 560M66 540C50 566 30 580 0 590M330 500C346 540 372 566 400 580"
        fill="none"
        stroke="#5c4a42"
        strokeWidth="6"
        {...round}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
});

const leaf = "M0 0C-7-8-6-19 0-25 6-19 7-8 0 0Z";
const pegAt = (n: number) =>
  Array.from({ length: n }, (_, i) => 100 + (i - (n - 1) / 2) * 22);

/** Each rule is another thing found in the shed. 200x60, held at both ends. */
export const Rung = memo(function Rung({
  field,
  rules,
  left = rules.maxUses,
  daysLeft = rules.ttlDays,
}: {
  field: keyof Rules;
  rules: Rules;
  left?: number | null;
  daysLeft?: number;
}) {
  switch (field) {
    case "audience":
      return rules.audience === "account" ? (
        // A big key.
        <>
          <path d="M44 30H192" stroke={gold} strokeWidth="12" {...round} />
          <path d="M158 30V52M178 30V46" stroke={gold} strokeWidth="11" />
          <path
            d="M8 30a22 21 0 1 0 44 0a22 21 0 1 0-44 0M22 30a9 8 0 1 0 18 0a9 8 0 1 0-18 0"
            fill={gold}
            fillRule="evenodd"
          />
        </>
      ) : (
        // A skateboard: all aboard.
        <>
          <circle cx="54" cy="45" r="10" fill={cream} />
          <circle cx="146" cy="45" r="10" fill={cream} />
          <path
            d="M8 20Q18 31 36 31H164Q182 31 192 20"
            fill="none"
            stroke={red}
            strokeWidth="12"
            {...round}
          />
          <circle cx="54" cy="45" r="3.500" fill={ink} />
          <circle cx="146" cy="45" r="3.500" fill={ink} />
        </>
      );
    case "role":
      return rules.role === "member" ? (
        // A trumpet: may speak.
        <>
          <path d="M10 30H150" stroke="#d99a4e" strokeWidth="9" {...round} />
          <path
            d="M148 24C168 22 180 14 192 6V54C180 46 168 38 148 36Z"
            fill={gold}
          />
          <path
            d="M60 30C40 52 116 54 112 30"
            fill="none"
            stroke="#d99a4e"
            strokeWidth="8"
          />
          <path
            d="M74 12v16M88 12v16M102 12v16"
            stroke={gold}
            strokeWidth="8"
            {...round}
          />
        </>
      ) : (
        // A toffee: mouth full.
        <>
          <path
            d="M46 30L10 10 16 30 10 50ZM154 30L190 10 184 30 190 50Z"
            fill={cream}
          />
          <rect x="40" y="13" width="120" height="34" rx="12" fill="#8a4a26" />
          <path
            d="M64 13L52 47M88 13L76 47M112 13L100 47M136 13L124 47"
            stroke="#c98350"
            strokeWidth="7"
          />
        </>
      );
    case "ttlDays": {
      const n = Math.min(daysLeft, 13);
      return (
        <>
          <path
            d="M8 34C60 26 130 40 192 30"
            fill="none"
            stroke="#7d5738"
            strokeWidth="11"
            {...round}
          />
          <g fill="#8fae66">
            {Array.from({ length: n }, (_, i) => {
              const x = n === 1 ? 100 : 24 + (i * 152) / (n - 1);
              return (
                <path
                  key={i}
                  d={leaf}
                  transform={`translate(${x} ${i % 2 ? 36 : 30}) rotate(${i % 2 ? 160 : 14})`}
                />
              );
            })}
          </g>
        </>
      );
    }
    case "maxUses":
      return (
        <>
          <path d="M8 26H168" stroke="#c9a878" strokeWidth="11" {...round} />
          <path d="M160 14L192 6V48L160 38Z" fill="#d99a4e" />
          <path
            d="M172 14L190 10M172 26H190M172 36L190 42"
            stroke="#a8702f"
            strokeWidth="3"
          />
          {/* A peg for every use that is left. */}
          {pegAt(left === null ? 6 : left).map((x) => (
            <path
              key={x}
              d={`M${x - 6} 12h12l-2 40h-3l-1-16-1 16h-3Z`}
              fill={red}
            />
          ))}
        </>
      );
    case "history":
      return rules.history === "all" ? (
        // Yesterday’s paper.
        <>
          <rect x="8" y="15" width="184" height="30" rx="14" fill={cream} />
          <path
            d="M34 24h44M34 34h34M92 24h30M92 34h54M136 24h22"
            stroke="#8c8a80"
            strokeWidth="4"
            {...round}
          />
          <path d="M80 13v34" stroke={red} strokeWidth="7" />
          <ellipse cx="184" cy="30" rx="8" ry="14" fill="#cfc4a8" />
        </>
      ) : (
        // A pencil: everything starts now.
        <>
          <path d="M26 20H154V40H26Z" fill={gold} />
          <path d="M26 30H154" stroke="#c9963f" strokeWidth="6" />
          <path d="M154 20L192 30 154 40Z" fill={cream} />
          <path
            d="M180 27L192 30 180 33Z"
            fill={ink}
            stroke={ink}
            strokeWidth="2"
          />
          <path
            d="M14 20h14v20H14a8 8 0 0 1-6-10a8 8 0 0 1 6-10Z"
            fill="#d98a86"
          />
        </>
      );
    case "requireApproval":
      return (
        <>
          <path d="M8 24H192" stroke="#7d5738" strokeWidth="13" {...round} />
          <path
            d="M40 21h40M100 27h50"
            stroke="#a87b52"
            strokeWidth="4"
            {...round}
          />
          {rules.requireApproval && (
            <>
              <path d="M100 18v14" stroke={ink} strokeWidth="5" />
              <path d="M78 54C82 48 82 28 100 28S118 48 122 54Z" fill={gold} />
              <circle cx="100" cy="56" r="5.500" fill={ink} />
            </>
          )}
        </>
      );
  }
});

/** The ground under the visitors: grass over the full width. */
export const Grass = memo(function Grass() {
  return (
    <>
      <path
        d="M-800 40C-400 8 100 26 420 16S1000 6 1440 26 2000 20 2240 40V400H-800Z"
        fill="#4e6647"
      />
      <g fill="none" stroke="#66804f" strokeWidth="5" {...round}>
        <path d="M70 90l-6-16M80 90v-20M90 90l6-16M360 150l-5-14M369 150v-18M378 150l5-14M1010 160l-6-14M1019 160v-18M1028 160l6-14M1340 84l-6-16M1350 84v-20M1360 84l6-16M-150 100l-6-16M-140 100v-20M1580 120v-20M1590 120l6-16" />
      </g>
    </>
  );
});

/** What Kevin lands in. */
export const LeafPile = () => (
  <>
    <path
      d="M-84 8C-86-14-60-30-34-28-24-44 22-46 34-30 60-34 88-14 84 8Z"
      fill="#a8622f"
    />
    <path
      d="M-60-4q8-14 22-12M-20-20q12-10 24-2M26-8q10-14 26-8M-26 0q10-10 22-4M8-30q8-6 14 0"
      fill="none"
      stroke="#d08a4a"
      strokeWidth="6"
      {...round}
    />
  </>
);
