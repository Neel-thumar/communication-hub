import { fill, ink, stroke } from "./coop-cast";

/* The coop, in its own coordinates: see `door` and `perch` in coop-plan.ts. */

const wall = "#a4483a";
const board = "#8b3a30";
const trim = "#f0dfc2";
const wood = "#b98753";
const woodDark = "#96683c";

export const coopView = "-120 -480 660 520";

/** Behind the hens: the room, two perches and the bulb. */
export function CoopBack({ lamp }: { lamp: boolean }) {
  return (
    <>
      <path d="M8-368H492V-50H8Z" style={fill(lamp ? "#dea653" : "#5d3738")} />
      {lamp && <circle cx="328" cy="-306" r="92" fill="#eec274" />}
      <path
        d="M178-222H478V-200H178ZM178-84H478V-60H178Z"
        style={fill("#74492a")}
      />
      <path d="M328-370V-332" stroke={ink} strokeWidth="3" />
      <circle
        cx="328"
        cy="-322"
        r="11"
        {...(lamp ? { fill: "#fff3cf" } : { style: fill("#a08a7a") })}
      />
    </>
  );
}

/** In front of the hens: a wall with a doorway and a big window. */
export function CoopFront() {
  return (
    <>
      <path d="M36-54H132L40 22H-64Z" style={fill(wood)} />
      <path
        d="M14-36H110M-6-19H90M-27-2H69M-48 14H48"
        style={stroke(woodDark)}
        strokeWidth="5"
      />
      <path
        d="M150-52V2M470-52V2M310-52V0"
        style={stroke("#6a4a3c")}
        strokeWidth="16"
      />
      <path
        fillRule="evenodd"
        d="M0-372H500V-50H0ZM26-54V-190H142V-54ZM178-346V-62H478V-346Z"
        style={fill(wall)}
      />
      <path
        d="M160-370V-52M0-300H26M0-230H26M0-160H26M0-100H26M489-370V-52"
        style={stroke(board)}
        strokeWidth="4"
      />
      <path
        d="M20-54V-196H148V-54M172-56V-352H484V-56Z"
        fill="none"
        style={stroke(trim)}
        strokeWidth="11"
      />
      {/* The rails of the door. */}
      <path
        d="M20-196V-340M148-196V-340"
        style={stroke(trim)}
        strokeWidth="7"
      />
      <path
        d="M-34-366L250-472 534-366 526-344 250-446-26-344Z"
        style={fill("#4f3346")}
      />
      <path d="M-26-344L250-446 526-344V-338H-26Z" style={fill(wall)} />
      <path
        d="M250-420c-9-12-24-2-16 10l16 17 16-17c8-12-7-22-16-10Z"
        style={fill("#5d3738")}
      />
      <path d="M12-52H488" style={stroke("#6a4a3c")} strokeWidth="9" />
    </>
  );
}

/** Drawn around the middle of the threshold. A rubber edge, for Brenda. */
export const DoorPanel = () => (
  <>
    <rect x="-61" y="-138" width="122" height="134" style={fill("#d9b98a")} />
    <path
      d="M-30-138V-6M0-138V-6M30-138V-6"
      style={stroke("#bd9a68")}
      strokeWidth="4"
    />
    <path
      d="M-58-112H58M-58-34H58M-54-38L54-108"
      style={stroke("#b08650")}
      strokeWidth="11"
    />
    <path d="M-61-4H61" stroke={ink} strokeWidth="9" />
  </>
);

/** Around its foot. The flag is up while a message waits inside. */
export const Hub = ({ full }: { full: boolean }) => (
  <>
    <path d="M0 0V-66" style={stroke("#6a4a3c")} strokeWidth="11" />
    <path
      d="M-40-62V-92C-40-108-30-114-20-114H20C32-114 42-106 42-92V-62Z"
      style={fill("#3f7078")}
    />
    <path
      d="M-40-62V-92C-40-108-30-114-20-114S0-108 0-92V-62Z"
      style={fill("#335b63")}
    />
    {full && <path d="M-36-98H-8V-80H-36Z" fill="#f8eedb" />}
    <path d="M-32-82H-10" stroke={ink} strokeWidth="5" strokeLinecap="round" />
    <g className="gh-flag" data-up={full || undefined}>
      <path
        d="M26-84V-126M26-126H46V-112H26"
        fill="none"
        style={stroke("#e3bd4a")}
        strokeWidth="6"
      />
      <path d="M26-126H46V-112H26Z" style={fill("#e3bd4a")} />
    </g>
  </>
);

/** Around the foot of its post. */
export const Pi = ({ on }: { on: boolean }) => (
  <>
    <path d="M0 0V-100" style={stroke("#6a4a3c")} strokeWidth="12" />
    <path
      d="M-26-118C-60-116-64-70-92-74"
      fill="none"
      stroke={ink}
      strokeWidth="3"
    />
    <path d="M26-136V-186" stroke={ink} strokeWidth="4" strokeLinecap="round" />
    <circle cx="26" cy="-188" r="5" fill={ink} />
    <rect
      x="-34"
      y="-146"
      width="68"
      height="48"
      rx="6"
      style={fill("#5f7f52")}
    />
    <path d="M-24-134H-2V-114H-24ZM6-134H24V-126H6Z" style={fill("#2f2838")} />
    <circle cx="10" cy="-112" r="5" fill={on ? "#f3d26e" : "#d8483f"} />
    <circle cx="23" cy="-112" r="3" style={fill("#2f2838")} />
    {on && (
      <path
        className="gh-waves"
        d="M16-200Q26-210 36-200M8-209Q26-226 44-209"
        fill="none"
        style={stroke("#f3e6d0")}
        strokeWidth="4"
        strokeLinecap="round"
      />
    )}
  </>
);

export const Bucket = () => (
  <>
    <path d="M-22-40C-14-56 14-56 22-40Z" style={fill("#e9c04f")} />
    <path
      d="M-14-46l4 2M0-50l4 1M10-45l5 1M-4-43l5 1"
      style={stroke("#c08f2c")}
      strokeWidth="3"
      strokeLinecap="round"
    />
    <path d="M-27-41H27L20 0H-20Z" style={fill("#8894a0")} />
    <path d="M-24-24H24" style={stroke("#6b7682")} strokeWidth="4" />
  </>
);

/** Two layers of hills with your house on them; feet on y = 0. */
export const Hills = () => (
  <>
    <path
      d="M0 2V-52C160-96 340-80 500-58 660-34 780-16 940-14 1060-12 1160-20 1290-46 1440-78 1560-84 1700-62 1900-30 2060-88 2200-90 2300-90 2360-76 2400-66V2Z"
      className="gh-far"
    />
    <path
      d="M0 2V-26C200-54 380-34 560-18 700-6 800-6 980-6 1180-6 1320-34 1500-34 1700-34 1900-8 2060-20 2200-32 2320-40 2400-32V2Z"
      className="gh-near"
    />
  </>
);

export const House = ({ lit }: { lit: boolean }) => (
  <>
    <path d="M-34 0V-34L0-58 34-34V0Z" style={fill("#e9d8bb")} />
    <path
      d="M-42-30L0-62 42-30"
      fill="none"
      style={stroke("#6d3b46")}
      strokeWidth="8"
    />
    <path d="M14-64V-50" style={stroke("#6d3b46")} strokeWidth="9" />
    <rect
      x="-9"
      y="-34"
      width="18"
      height="17"
      {...(lit ? { fill: "#ffd977" } : { style: fill("#5d4a5c") })}
    />
  </>
);

/** Your feet, at the other end of the bed. */
export const Toes = () => (
  <>
    {[0, 74].map((x) => (
      <g key={x} transform={`translate(${x} 0)`}>
        <g className="gh-toe">
          <path
            d="M0 60V26C0 4 12-6 28-6S58 4 58 26V60Z"
            style={fill("#d9d0dc")}
          />
          <path
            d="M0 26C0 4 12-6 28-6S58 4 58 26C40 34 18 34 0 26Z"
            style={fill("#c9584a")}
          />
          <path
            d="M0 44C18 52 40 52 58 44"
            fill="none"
            style={stroke("#c9584a")}
            strokeWidth="6"
          />
        </g>
      </g>
    ))}
  </>
);

/** A fence and some grass, 1440 wide, with the horizon at y = 0. */
export const Ground = () => (
  <>
    <path
      d="M404 26H834M404 44H834"
      style={stroke("#8a6a48")}
      strokeWidth="7"
    />
    <path
      d="M430 62V10M512 62V10M594 62V10M676 62V10M758 62V10"
      style={stroke("#a07c54")}
      strokeWidth="11"
      strokeLinecap="round"
    />
    <path
      className="gh-tufts"
      d="M420 196l-5-13M426 196l1-17M432 196l6-12M604 122l-5-12M610 122l1-16M616 122l6-11M716 204l-5-12M722 204l1-16M728 204l6-11M880 128l-4-10M886 128l1-13M1010 196l-5-13M1016 196l1-17M1022 196l6-12M1206 178l-5-12M1212 178l1-16M1218 178l6-11M500 106h26M690 160h34M840 200h22M1090 186h40M1270 204h28"
    />
  </>
);
