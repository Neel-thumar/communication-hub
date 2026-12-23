import type { ReactNode } from "react";
import "./Cover.css";
import type { Mood, Who } from "./kiosk-lines";

/*
 * Everybody is drawn around the floor between their feet: (0,0), up is
 * negative, about 230 high. We look at them from the front, so their right
 * foot is on the left. Seen through the glass at the back they are the same
 * drawings, mirrored and in one colour (`Shade`).
 */
export const ink = "#33202a";
export const cream = "#fbf5e6";
export const vanilla = "#f3e3b5";
export const berry = "#b23a5c";
export const wine = "#8a2a47";
export const sea = "#5f9aa6";
export const deep = "#2f6470";
export const brass = "#d9a441";
const straw = "#e8bd77";

const line = {
  fill: "none",
  stroke: ink,
  strokeWidth: 3.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

type Look = readonly [number, number];

function Eyes({
  y,
  gap = 19,
  r = 7,
  look,
  mood,
  lids,
}: {
  y: number;
  gap?: number;
  r?: number;
  look: Look;
  mood: Mood;
  /** Skin or make-up colour: heavy upper lids. */
  lids?: string;
}) {
  const xs = [-gap / 2, gap / 2];
  if (mood === "happy")
    return (
      <path
        {...line}
        d={xs
          .map((x) => `M${x - r + 1} ${y + 2}q${r - 1}-8 ${2 * r - 2} 0`)
          .join("")}
      />
    );
  return (
    <g className="bk-eyes">
      {xs.map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx={r} ry={r * 1.15} fill="#fff" />
          <circle cx={x + look[0]} cy={y + look[1]} r={r * 0.55} fill={ink} />
          <circle
            cx={x + look[0] + r * 0.2}
            cy={y + look[1] - r * 0.22}
            r={r * 0.18}
            fill="#fff"
          />
          {lids && (
            <path
              d={`M${x - r - 1} ${y}a${r + 1} ${r * 1.15 + 1} 0 0 1 ${2 * r + 2} 0z`}
              fill={lids}
            />
          )}
        </g>
      ))}
    </g>
  );
}

/** Brows and mouth around the eyes. */
function Brows({ y, gap = 19, mood }: { y: number; gap?: number; mood: Mood }) {
  const g = gap / 2;
  return (
    <path
      {...line}
      d={
        {
          calm: `M${-g - 7} ${y}q6-4 12-1M${g - 5} ${y - 1}q6-3 12 1`,
          doubt: `M${-g - 7} ${y - 1}l12 4M${g - 5} ${y - 5}q7-5 13 0`,
          happy: `M${-g - 7} ${y - 4}q6-5 12-1M${g - 5} ${y - 5}q6-4 12 1`,
          smug: `M${-g - 7} ${y + 1}h12M${g - 5} ${y - 4}q7-5 13 1`,
        }[mood]
      }
    />
  );
}
function Mouth({ y, mood, w = 8 }: { y: number; mood: Mood; w?: number }) {
  if (mood === "happy")
    return (
      <path
        d={`M${-w} ${y - 2}h${2 * w}q${-w} ${w * 1.7} ${-2 * w} 0z`}
        fill={ink}
      />
    );
  return (
    <path
      {...line}
      d={
        {
          calm: `M${-w} ${y}q${w} 4 ${2 * w} 0`,
          doubt: `M${-w} ${y + 2}q${w}-5 ${2 * w}-1`,
          smug: `M${-w + 2} ${y + 1}q${w + 2} 3 ${2 * w - 2}-5`,
        }[mood]
      }
    />
  );
}

interface Pose {
  mood: Mood;
  look: Look;
}
const limb = (d: string, color: string, w = 13) => (
  <path
    d={d}
    fill="none"
    stroke={color}
    strokeWidth={w}
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

/** Thin, patient, one shoe in his hand and one cold foot. */
function Plum({ mood, look }: Pose) {
  const skin = "#e8b79a";
  return (
    <>
      {limb("M-15-86V-14", skin, 11)}
      {limb("M17-86V-14", berry, 13)}
      <path d="M10-34h14M10-26h14" stroke={cream} strokeWidth="3" />
      <path d="M-34 0q-4-13 12-14h12v14z" fill={skin} />
      <path
        d="M-31-1v-4M-27-1v-5M-23-1v-5"
        stroke="#c98d70"
        strokeWidth="1.6"
      />
      <path d="M8 0v-13h12q17 1 17 13z" fill={ink} />
      <path d="M-29-112h58l-2 50h-20l-7-28-7 28h-20z" fill="#7d6470" />
      {limb("M27-158q14 26 1 46", "#476f73", 14)}
      <circle cx="27" cy="-108" r="7" fill={skin} />
      <path d="M-29-104q-7-66 29-68 36 2 29 68z" fill="#5b8a8c" />
      <path d="M-9-171 0-134l9-37z" fill={cream} />
      <path d="M0-160l-4 6 4 18 4-18z" fill={berry} />
      <path d="M0-134v28" stroke="#476f73" strokeWidth="2.5" />
      {limb("M-27-158q-17 24-20 44", "#476f73", 14)}
      <circle cx="-47" cy="-110" r="7" fill={skin} />
      <path d="M-56-107h17v20l-3 24q-14 4-16-8z" fill={ink} />
      <path d="M-57-107v14M-59-88v21" stroke="#a9743f" strokeWidth="4" />
      <rect x="-7" y="-184" width="14" height="16" fill="#d79f81" />
      <path d="M-23-206q0-31 23-31t23 31q0 34-23 34t-23-34z" fill={skin} />
      <circle cx="-24" cy="-203" r="6" fill={skin} />
      <circle cx="24" cy="-203" r="6" fill={skin} />
      <path
        d="M-25-210q-2-9 3-15M25-210q2-9-3-15"
        fill="none"
        stroke="#7d6470"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M-19-228q16-17 38-3M-15-234q16-12 32 1"
        fill="none"
        stroke="#7d6470"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <Eyes y={-209} look={look} mood={mood} r={6.5} />
      <Brows y={-221} mood={mood} />
      <path d="M-1-206q9 9 5 16-7 4-11-1" fill="#d79f81" />
      <Mouth y={-181} mood={mood} w={7} />
    </>
  );
}

const Key = ({ x, y, color }: { x: number; y: number; color: string }) => (
  <path
    d={`M${x} ${y}v24M${x} ${y + 17}h6M${x} ${y + 23}h7`}
    fill="none"
    stroke={color}
    strokeWidth="3.4"
  />
);

/** A large lady under a larger hat, with 211 keys. We see nine. */
function Klink({ mood, look }: Pose) {
  const skin = "#f0c9b0";
  const dress = "#6d4468";
  return (
    <>
      {limb("M-14-30V-6M14-30V-6", skin, 11)}
      <path d="M-26 0q0-10 10-10h9v10zM26 0q0-10-10-10H7v10z" fill={berry} />
      <path d="M-24-158Q-62-70-54-22q54 14 108 0 8-48-30-136z" fill={dress} />
      <path
        d="M-55-34q55 15 110 0"
        fill="none"
        stroke="#8a5d84"
        strokeWidth="5"
      />
      {limb("M-28-146q-24 26-8 48l26 6", "#5a3655", 15)}
      {limb("M28-146q24 26 8 48l-26 6", "#5a3655", 15)}
      <circle cx="-7" cy="-92" r="7.5" fill={skin} />
      <circle cx="7" cy="-92" r="7.5" fill={skin} />
      <path
        d="M-14-157q14 12 28 0"
        fill="none"
        stroke={brass}
        strokeWidth="4"
      />
      <circle cx="0" cy="-149" r="4.5" fill={brass} />
      <path d="M-31-184q-5 30 8 34 23 10 46 0 13-4 8-34z" fill="#8d4a35" />
      <circle cx="0" cy="-181" r="26" fill={skin} />
      <Eyes y={-184} look={look} mood={mood} r={6.5} lids="#c58aa5" />
      <Brows y={-196} mood={mood} />
      <path d="M-3-178q3 5 7 0" {...line} strokeWidth="2.6" />
      <circle cx="-17" cy="-173" r="4.5" fill="#e5a392" />
      <circle cx="17" cy="-173" r="4.5" fill="#e5a392" />
      {mood === "happy" ? (
        <path d="M-9-170h18q-9 14-18 0z" fill={berry} />
      ) : (
        <path d="M-8-167q5-5 8-2 3-3 8 2-8 7-16 0z" fill={berry} />
      )}
      <g className="bk-keys">
        {[-70, -52, -33, 33, 52, 70].map((x, i) => (
          <Key
            key={x}
            x={x}
            y={-203 + (70 - Math.abs(x)) * 0.16}
            color={i % 2 ? "#8b7a6a" : brass}
          />
        ))}
      </g>
      <ellipse cx="0" cy="-206" rx="80" ry="14" fill={straw} />
      <path d="M-33-208q0-32 33-32t33 32q-33 9-66 0z" fill={straw} />
      <path d="M-33-214q33 10 66 0v7q-33 10-66 0z" fill={berry} />
    </>
  );
}

/** A diver. Broad, cheerful, never quite dry. */
function Benno({ mood, look }: Pose) {
  const suit = "#38576b";
  const skin = "#b97a55";
  const orange = "#e2844a";
  return (
    <>
      {limb("M-18-90V-14M18-90V-14", suit, 23)}
      <path d="M-6-8q-3-11-14-11-9 0-16 8L-62 0h54z" fill={orange} />
      <path d="M6-8q3-11 14-11 9 0 16 8L62 0H8z" fill={orange} />
      <path d="M-44-4l14-7M44-4l-14-7" stroke="#b9612f" strokeWidth="3" />
      {limb("M-38-150q-22 26-16 58", "#2c475a", 18)}
      {limb("M38-150q22 26 16 58", "#2c475a", 18)}
      <circle cx="-54" cy="-86" r="9" fill={skin} />
      <circle cx="54" cy="-86" r="9" fill={skin} />
      <path d="M-34-78q-20-90 34-92 54 2 34 92z" fill={suit} />
      <path d="M-37-124h74v13h-74z" fill={orange} />
      <path d="M0-168v44" stroke="#2c475a" strokeWidth="3" />
      <path
        d="M40-186v-40q0-13 13-13"
        fill="none"
        stroke={orange}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path d="M-33-190q0-36 33-36t33 36q0 34-33 34t-33-34z" fill={suit} />
      <path d="M-25-188q0-25 25-25t25 25q0 26-25 26t-25-26z" fill={skin} />
      <rect x="-31" y="-210" width="62" height="33" rx="15" fill={ink} />
      <rect x="-26" y="-205" width="52" height="23" rx="11" fill="#cfe5e3" />
      <Eyes y={-194} look={look} mood={mood} gap={22} r={7} />
      <path d="M-20-200l7-4M-16-196l4-2" stroke="#fff" strokeWidth="2.5" />
      <path d="M31-178q12 0 9-12" fill="none" stroke={ink} strokeWidth="3.5" />
      <path d="M-5-179q5-7 10 0v5h-10z" fill="#9d6241" />
      <Mouth y={-168} mood={mood} w={9} />
    </>
  );
}

/** Needs exactly one left sock. The best customer this shop will ever have. */
function Greta({ mood, look }: Pose) {
  const skin = "#d9a27c";
  const coat = "#94304b";
  return (
    <>
      <path d="M-24-84h18l-5 78h-8z" fill="#a9743f" />
      <path d="M-22-70h14M-21-56h12" stroke="#7f5229" strokeWidth="3" />
      <rect x="-22" y="-7" width="14" height="7" rx="2" fill={ink} />
      {limb("M17-84V-20", "#d9c9a0", 16)}
      <path d="M7-44h21v28q14 3 15 16H7z" fill={ink} />
      {limb("M33-154q22 24 10 52", "#7a243c", 17)}
      <path
        d="M-32-164h64q13 60 16 106-20 8-42 3l-6-20-6 20q-22 5-42-3 3-46 16-106z"
        fill={coat}
      />
      <path d="M-13-164h26l-5 88H-8z" fill={cream} />
      <path d="M-34-108h68v11h-68z" fill={ink} />
      <rect x="-9" y="-111" width="18" height="17" rx="3" fill={brass} />
      <rect x="-4" y="-107" width="8" height="9" fill={ink} />
      <g fill={brass}>
        <circle cx="-21" cy="-142" r="3.4" />
        <circle cx="-22" cy="-124" r="3.4" />
        <circle cx="21" cy="-142" r="3.4" />
        <circle cx="22" cy="-124" r="3.4" />
      </g>
      {limb("M-33-154q-22 24-10 48l10 4", "#7a243c", 17)}
      <circle cx="-31" cy="-101" r="8" fill={skin} />
      <circle cx="44" cy="-98" r="8" fill={skin} />
      <g fill="#cfc4b4">
        <circle cx="-26" cy="-188" r="10" />
        <circle cx="26" cy="-188" r="10" />
        <circle cx="-28" cy="-173" r="10" />
        <circle cx="28" cy="-173" r="10" />
        <circle cx="-24" cy="-160" r="8" />
        <circle cx="24" cy="-160" r="8" />
      </g>
      <path d="M-24-190q0-22 24-22t24 22q0 32-24 32t-24-32z" fill={skin} />
      <Eyes y={-188} look={look} mood={mood} />
      <path d="M-20-196h20q0 17-10 17t-10-17z" fill={ink} />
      <path d="M-24-203 24-193" stroke={ink} strokeWidth="3" />
      <path d="M3-203q6-4 13 1" {...line} stroke="#8d8273" />
      <path d="M-2-184q8 7 3 11-5 3-8-1" fill="#bf8460" />
      <Mouth y={-167} mood={mood} w={8} />
      <circle
        cx="25"
        cy="-170"
        r="3.5"
        fill="none"
        stroke={brass}
        strokeWidth="2.5"
      />
      <path d="M22-228q20-22 36-12-6 14-32 20z" fill={sea} />
      <path d="M-50-206q8-34 50-30 42-4 50 30-18-10-50-10t-50 10z" fill={ink} />
      <path
        d="M-50-207q18-10 50-10t50 10"
        fill="none"
        stroke={cream}
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  );
}

/** Both his feet are left ones, and he makes the best of it. */
function Tilo({ mood, look }: Pose) {
  const skin = "#8f5b3f";
  return (
    <>
      {limb("M-9-100-20-52-14-14", ink, 16)}
      {limb("M9-100 16-52 20-14", ink, 16)}
      <path d="M-6 0v-14h-13q-18 2-20 14z" fill={berry} />
      <path d="M28 0v-14H15Q-3-12-5 0z" fill={berry} />
      <path d="M-9 0v6M25 0v6" stroke={wine} strokeWidth="5" />
      {limb("M22-150q26-12 26-42", "#e7dcc4", 14)}
      <path d="M41-196h14v10H41z" fill={cream} />
      {limb("M48-196v-12", skin, 10)}
      <path
        d="M44-214l-3-8M49-215v-9M53-213l4-8"
        stroke={skin}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M-24-156q24-10 48 0l-6 52h-36z" fill={cream} />
      <path d="M-9-160 0-126l9-34z" fill={skin} />
      <path
        d="M-11-160q3 14 9 20M11-160q-3 14-9 20"
        fill="none"
        stroke="#e7dcc4"
        strokeWidth="6"
      />
      <path d="M-20-118h40l2 24h-44z" fill={ink} />
      <path d="M-20-116h40v8h-40z" fill={berry} />
      {limb("M-22-150q-28 14-18 34l20 8", "#e7dcc4", 14)}
      <circle cx="-18" cy="-109" r="7" fill={skin} />
      <rect x="-7" y="-172" width="14" height="16" fill="#7a4a32" />
      <path d="M-22-194q0-25 22-25t22 25q0 32-22 32t-22-32z" fill={skin} />
      <path
        d="M-24-188q-6-38 26-38 28 0 22 38-3-14-10-18-18 4-26-4-8 6-12 22z"
        fill={ink}
      />
      <path
        d="M-3-212q-10 10 0 13 7 0 4-6"
        fill="none"
        stroke={ink}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <Eyes y={-189} look={look} mood={mood} r={6.5} lids="#6b3d2a" />
      <Brows y={-201} mood={mood} />
      <path d="M-1-186q7 7 3 11h-6" fill="#7a4a32" />
      <Mouth y={-169} mood={mood} w={7} />
      <circle cx="-14" cy="-175" r="1.8" fill={ink} />
    </>
  );
}

const people: Record<Who, (pose: Pose) => ReactNode> = {
  plum: Plum,
  klink: Klink,
  benno: Benno,
  greta: Greta,
  tilo: Tilo,
};
export function Person({
  who,
  mood,
  look = [0, -2],
}: {
  who: Who;
  mood: Mood;
  look?: Look;
}) {
  const Drawing = people[who];
  return <Drawing mood={mood} look={look} />;
}

/** Hanging in a window of the pillar: from the other side it points the other way. */
export function Sock({ color = berry }: { color?: string }) {
  return (
    <>
      <path
        d="M-11-40h22v40q0 14-14 16h-17q-11 0-11-9t10-10q10-1 10-9z"
        fill={color}
      />
      <path d="M-11-33h22M-11-25h22" stroke={cream} strokeWidth="4" />
    </>
  );
}

export const TheKey = () => (
  <g fill="none" stroke={brass}>
    <circle cx="0" cy="16" r="13" strokeWidth="8" />
    <path d="M0 29v64" strokeWidth="9" />
    <path d="M4 74h15M4 88h19" strokeWidth="8" />
  </g>
);

export function Gull({ typing = false }: { typing?: boolean }) {
  return (
    <>
      <path
        d="M-8 0v-14M4 0v-14M-14 0h9M-2 0h9"
        stroke="#d98a3d"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        d="M34-32Q14-8-12-13-30-18-27-38q20 8 34 2 14-6 27 4z"
        fill="#fff"
      />
      <path d="M40-33Q18-14-4-22q10-20 26-18z" fill="#8fa5a9" />
      <path d="M30-35l14 3-10 5z" fill={ink} />
      {typing && (
        <g>
          <path d="M-72 0l6-12h28l-4 12z" fill={ink} />
          <path d="M-64-3l3-6h17l-2 6z" fill={vanilla} />
        </g>
      )}
      <g className={typing ? "bk-peck" : undefined}>
        <path d="M-29-34q-4-26 12-27 14 1 11 29z" fill="#fff" />
        <path d="M-27-52l-20 6q8 7 20 4z" fill="#e2a03f" />
        <circle cx="-19" cy="-52" r="4.6" fill="#f3e3b5" />
        <circle cx="-20" cy="-52" r="2.6" fill={ink} />
        <path
          d="M-25-58l11 1"
          stroke={ink}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </g>
    </>
  );
}

export type Bather = "resting" | "reading" | "pleased";
/**
 * You: folded into a tin tub, head left, one sock on. Drawn from the side,
 * 440 wide. A cucumber slice goes up when there is something to read.
 */
export function Bath({ mood }: { mood: Bather }) {
  const skin = "#e3a684";
  const skinDark = "#cf8d6b";
  return (
    <>
      {/* The head lies on the rim, the towel holds the hair. */}
      {limb("M-150-118q-14-10-6-30", skinDark, 26)}
      <g>
        <path d="M-196-176q-10-38 22-52 40-10 46 26 6 22-6 32z" fill={berry} />
        <path
          d="M-186-212q24-22 48-6M-194-194q26-18 62-6"
          fill="none"
          stroke="#d0678a"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M-190-176q0-27 32-29 34 2 33 32 0 32-31 33-34-2-34-36z"
          fill={skin}
        />
        <path d="M-192-178q4-26 34-28 30 1 34 28-34-18-68 0z" fill={berry} />
        <path d="M-150-166q10 6 5 13-6 4-12 0" fill={skinDark} />
        {mood === "pleased" ? (
          <path d="M-168-151h22q-10 15-22 0z" fill={ink} />
        ) : (
          <path
            d={
              mood === "reading" ? "M-161-149h9q5-1 7-4" : "M-164-150q8 6 16 0"
            }
            {...line}
          />
        )}
        {mood === "reading" && (
          <g>
            <ellipse cx="-141" cy="-169" rx="7" ry="8" fill="#fff" />
            <circle cx="-138" cy="-166" r="4" fill={ink} />
            <circle cx="-137" cy="-168" r="1.3" fill="#fff" />
          </g>
        )}
        <g>
          <circle cx="-169" cy="-169" r="11" fill="#7fa35a" />
          <circle cx="-169" cy="-169" r="8.5" fill="#dbe8b5" />
          <path
            d="M-169-174v3M-173-168l3 1M-165-168l-3 1"
            stroke="#7fa35a"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
        <g className="bk-cucumber" data-up={mood === "reading" || undefined}>
          <circle cx="-141" cy="-169" r="11" fill="#7fa35a" />
          <circle cx="-141" cy="-169" r="8.5" fill="#dbe8b5" />
          <path
            d="M-141-174v3M-145-168l3 1M-137-168l-3 1"
            stroke="#7fa35a"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      </g>
      {/* Too long for the tub: the legs hang out at the other end. */}
      <g className="bk-foot">
        {limb("M96-104Q150-188 200-158", skinDark, 25)}
        {limb("M200-158L212-196", skinDark, 23)}
        <path
          d="M205-203v8M211-206v8M217-204v8"
          stroke="#a96a4b"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
      {limb("M76-104Q134-186 172-140L190-126", skin, 27)}
      {limb("M186-129L224-114L240-160", sea, 27)}
      <path d="M190-142l-9 24M201-137l-9 24" stroke={cream} strokeWidth="5" />
      <g className="bk-water">
        <path
          d="M-150-104q18-9 36 0t36 0 36 0 36 0 36 0 36 0 36 0 48 0v30h-300z"
          fill="#a9d0d0"
        />
      </g>
      {/* A yellow duck would be too easy: a paper boat. */}
      <g transform="translate(6 -9)">
        <path d="M46-124l13-24 13 24z" fill="#e6dcc0" />
        <path d="M34-126h50l-12 20H46z" fill={cream} />
      </g>
      <path d="M-206-108H206q-6 88-56 100h-300q-50-12-56-100z" fill="#c3cbc8" />
      <path d="M-195-68H195M-184-44H184" stroke="#a3aeab" strokeWidth="5" />
      <rect x="-216" y="-114" width="432" height="14" rx="7" fill="#dfe5e1" />
      <path
        d="M-150-10l-14 10M150-10l14 10M-130-10v10M130-10v10"
        stroke="#8a9693"
        strokeWidth="9"
        strokeLinecap="round"
      />
      {/* The board with the phone. */}
      <path d="M-96-124H16v10H-96z" fill="#a9743f" />
      <path
        d="M-24-126h26v-14h-26zM2-137q9 0 0 9"
        fill={cream}
        stroke={cream}
        strokeWidth="3"
      />
      <g transform="rotate(-14 -64 -124)">
        <rect x="-84" y="-170" width="30" height="48" rx="5" fill={ink} />
        <rect
          x="-80"
          y="-165"
          width="22"
          height="37"
          rx="2"
          fill={mood === "resting" ? "#597179" : vanilla}
        />
        {mood !== "resting" && (
          <path
            d="M-76-158h12M-76-151h9M-72-141h10"
            stroke={berry}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        )}
      </g>
      {limb("M-132-122Q-112-98-92-122L-82-136", skin, 15)}
    </>
  );
}
