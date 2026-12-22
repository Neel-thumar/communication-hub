/* The turning world of the Mobile scene: a disc of four floors, seen from
   above, with your feet on each. Centre 0,0 is under the phone; every place is
   drawn pointing up (y -500 to 0) and then turned to its quarter. */
import type { MouseEvent, ReactNode } from "react";
import { prefersReducedMotion } from "../Scene";

const mirrored = [-1, 1];

/** Feet, duck and cat react when you poke them. A joke, so pointer only. */
function poke(event: MouseEvent) {
  const el = (event.target as Element).closest("[data-poke]");
  if (!el) return;
  const squash = el.getAttribute("data-poke") === "duck";
  if (!prefersReducedMotion())
    el.animate(
      {
        rotate: ["0deg", "8deg", "-7deg", "4deg", "0deg"],
        scale: squash ? ["1", "1.12 0.8", "0.94 1.1", "1"] : ["1", "1"],
      },
      { duration: 550, easing: "ease-out" },
    );
  el.querySelector("[data-show]")?.animate(
    { opacity: [1, 1, 1, 0] },
    { duration: 1500 },
  );
}

/** Both feet, drawn once: the big toe side is towards x 0. */
const Pair = ({ gap, children }: { gap: number; children: ReactNode }) =>
  mirrored.map((side) => (
    <g key={side} transform={`scale(${side} 1) translate(${gap} 0)`}>
      <g data-poke="foot">{children}</g>
    </g>
  ));

const BareFoot = () => (
  <g className="mobile-skin">
    <path d="M-36-250C-40-300-44-340-38-372-20-396 26-388 38-352 44-316 36-280 34-250Z" />
    <circle cx="-24" cy="-392" r="19" />
    <circle cx="4" cy="-392" r="12" />
    <circle cx="23" cy="-381" r="11" />
    <circle cx="37" cy="-366" r="10" />
    <circle cx="46" cy="-349" r="9" />
    <path className="mobile-nail" d="M-34-399a10 9 0 0120 0l-2 6h-16z" />
  </g>
);

const foam = [
  [-300, -262, 44],
  [-240, -268, 40],
  [-190, -250, 46],
  [-132, -262, 38],
  [-82, -248, 42],
  [-20, -262, 36],
  [34, -248, 42],
  [92, -262, 40],
  [146, -250, 44],
  [204, -270, 42],
  [262, -258, 46],
  [306, -276, 34],
  [-262, -318, 22],
  [226, -326, 24],
  [262, -350, 13],
] as const;

const Bath = () => (
  <>
    <path className="mobile-rim" d="M-339-339A480 480 0 01339-339" />
    <g className="mobile-tap">
      <path d="M-14-500h28v70a14 14 0 01-28 0z" />
      <circle cx="-62" cy="-474" r="17" />
      <circle cx="62" cy="-474" r="17" />
    </g>
    <path
      className="mobile-ripple"
      d="M-250-400q14-10 28 0t28 0M170-398q14-10 28 0t28 0"
    />
    <Pair gap={62}>
      <BareFoot />
    </Pair>
    <g className="mobile-foam">
      <path d="M-262-250 0 0 262-250z" />
      {foam.map(([x, y, r]) => (
        <circle key={`${x} ${y}`} cx={x} cy={y} r={r} />
      ))}
    </g>
    {/* A duck, of course. */}
    <g transform="translate(-196 -336)">
      <g data-poke="duck">
        <path
          className="mobile-accent"
          d="M-40 8c14 8 24 4 34-4a24 24 0 1134 4c14 14 8 38-16 40h-22c-24 0-34-18-30-40z"
        />
        <path className="mobile-beak" d="M34-14l22 6-22 8z" />
        <circle cx="18" cy="-16" r="4" />
        <text data-show="" x="-52" y="-52">
          squeak
        </text>
      </g>
    </g>
  </>
);

const Bus = () => (
  <>
    <path
      className="mobile-ribs"
      d="M-260-480V-200M-208-480V-200M-156-480V-150M-104-490V-100M-52-500V-50M0-500V0M52-500V-50M104-490V-100M156-480V-150M208-480V-200M260-480V-200"
    />
    <path className="mobile-kerb" d="M-332-332A470 470 0 01332-332" />
    <g transform="translate(206 -330)">
      <circle className="mobile-pole-foot" r="44" />
      <circle className="mobile-pole" r="24" />
    </g>
    <g transform="translate(-206 -338) rotate(-24)">
      <path
        className="mobile-ticket"
        d="M-32-46h64v92l-8-7-8 7-8-7-8 7-8-7-8 7-8-7-8 7z"
      />
      <path className="mobile-ticket-ink" d="M-18-26h36M-18-10h36M-18 6h20" />
    </g>
    <Pair gap={64}>
      <path className="mobile-trouser" d="M-44-282h84l12 92h-108z" />
      <path
        className="mobile-sole"
        d="M-46-280V-372C-46-436 44-436 44-364V-280Z"
      />
      <path className="mobile-accent" d="M-36-280V-352H34V-280Z" />
      <path className="mobile-tongue" d="M-16-280V-356H14V-280Z" />
      <path className="mobile-lace" d="M-22-342H20M-22-322H20M-22-302H20" />
    </Pair>
  </>
);

const tiles = Array.from({ length: 60 }, (_, i) => [
  i % 10,
  (i / 10) | 0,
]).filter(([x, y]) => (x! + y!) % 2 === 0);

const Queue = () => (
  <>
    <g className="mobile-tile">
      {tiles.map(([x, y]) => (
        <path
          key={`${x}-${y}`}
          d={`M${-450 + x! * 90}-${500 - y! * 90}h90v90h-90z`}
        />
      ))}
    </g>
    {/* The basket: a baguette, milk and one lemon. */}
    <g transform="translate(-206 -322) rotate(-14)">
      <rect
        className="mobile-basket"
        x="-62"
        y="-78"
        width="124"
        height="150"
        rx="16"
      />
      <rect
        className="mobile-basket-in"
        x="-50"
        y="-66"
        width="100"
        height="126"
        rx="9"
      />
      <rect
        className="mobile-milk"
        x="-38"
        y="-52"
        width="38"
        height="52"
        rx="5"
      />
      <circle className="mobile-lemon" cx="-18" cy="30" r="17" />
      <path className="mobile-bread" d="M24 44V-88" />
      <path
        className="mobile-bread-cut"
        d="M15-62l18 10M15-34l18 10M15-6l18 10M15 22l18 10"
      />
    </g>
    {/* The person in front: only the heels. */}
    <g transform="translate(196 -470)">
      <path
        className="mobile-heel"
        d="M-48-20v60a19 22 0 0038 0v-60zM10-20v60a19 22 0 0038 0v-60z"
      />
    </g>
    <Pair gap={64}>
      <path className="mobile-pyjama" d="M-46-276h86l10 90h-104z" />
      <path
        className="mobile-slipper"
        d="M-44-272V-362C-44-424 46-424 46-354V-272Z"
      />
      <path
        className="mobile-slipper-in"
        d="M-30-272V-296a30 26 0 0160 0v24z"
      />
      {/* bunny slippers */}
      <path
        className="mobile-slipper"
        d="M-32-392c-16-30-10-58 2-58s18 28 12 56zM12-396c-2-30 10-54 22-50s8 34-6 60z"
      />
      <circle cx="-14" cy="-364" r="5" />
      <circle cx="18" cy="-364" r="5" />
      <path className="mobile-nose" d="M-6-350h14l-7 9z" />
    </Pair>
  </>
);

const Bed = () => (
  <>
    <path
      className="mobile-sheet-line"
      d="M-250-430q40 26 90 8M150-440q40 30 96 2"
    />
    <Pair gap={66}>
      <path
        className="mobile-sock"
        d="M-34-240V-360C-34-424 38-424 38-356V-240Z"
      />
      <path className="mobile-stripe" d="M-34-350H38M-34-318H38" />
    </Pair>
    {/* One of the socks has a hole. */}
    <circle className="mobile-skin" cx="42" cy="-392" r="15" />
    <path
      className="mobile-blanket"
      d="M-330-312Q-160-272 0-306T330-312L0 0Z"
    />
    <path className="mobile-hem" d="M-318-292Q-160-252 0-286T318-292" />
    {/* The cat was here first. */}
    <g transform="translate(208 -330)">
      <g data-poke="cat">
        <path
          className="mobile-cat"
          d="M-66 10a66 58 0 11132 0 66 50 0 01-132 0z"
        />
        <path
          className="mobile-cat"
          d="M-60-22l-6-40 30 18 20-2 26-20 2 42a36 34 0 11-72 2z"
        />
        <path
          className="mobile-cat-line"
          d="M-54-14q7 7 14 0M-24-14q7 7 14 0M62 24q-20 34-72 22"
        />
        <g data-show="">
          <path
            className="mobile-cat"
            d="M-60-20h22v16h-22zM-30-20h22v16h-22z"
          />
          <circle className="mobile-lemon" cx="-47" cy="-11" r="9" />
          <circle className="mobile-lemon" cx="-17" cy="-11" r="9" />
          <path className="mobile-cat" d="M-49-18h4v14h-4zM-19-18h4v14h-4z" />
        </g>
      </g>
    </g>
  </>
);

export function World() {
  return (
    <div className="mobile-world" aria-hidden="true" onClick={poke}>
      <svg viewBox="-500 -500 1000 1000">
        <defs>
          <clipPath id="mobile-quarter">
            <path d="M0 0-354-354A500 500 0 01354-354Z" />
          </clipPath>
        </defs>
        {[Bath, Bus, Queue, Bed].map((Place, i) => (
          <g key={i} transform={`rotate(${i * 90})`}>
            <g clipPath="url(#mobile-quarter)">
              <path
                className={`mobile-floor-${i + 1}`}
                d="M0 0-360-360V-500H360V-360Z"
              />
              <Place />
            </g>
          </g>
        ))}
        <path className="mobile-seam" d="M-360-360 360 360M360-360-360 360" />
      </svg>
    </div>
  );
}
