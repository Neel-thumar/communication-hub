import "./scene.css";
import type { Evening, Part, Person, Tests } from "./curtain-state";

const ink = "#1c0f10";
const gold = "#d9ae58";
const cream = "#f4e8cf";
const wine = "#7b2434";

/* ---- On stage. One picture, 900 x 470, floor at 400. ---- */

function Eyes({ x, y, r = 9 }: { x: number; y: number; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#fff" />
      <circle cx={x + r * 2.4} cy={y} r={r} fill="#fff" />
      <circle cx={x + 2} cy={y + 1} r={r * 0.45} fill={ink} />
      <circle cx={x + r * 2.4 + 2} cy={y + 1} r={r * 0.45} fill={ink} />
    </g>
  );
}

function Castle() {
  return (
    <g>
      <path
        d="M620 400V190h24v-22h22v22h22v-22h22v22h24v-80h22v-22h22v22h22v-22h22v22h22v290z"
        fill="#8d7f86"
      />
      <path d="M734 110h132v290H734z" fill="#75686f" />
      <path d="M655 400v-78q0-34 32-34t32 34v78z" fill="#4a2a20" />
      <path d="M687 288v112" stroke="#2e1812" strokeWidth="4" />
      <g className="ct-window" fill="#ffd77a">
        <path d="M648 262v-30q0-13 12-13t12 13v30zM700 262v-30q0-13 12-13t12 13v30zM782 190v-34q0-15 16-15t16 15v34zM782 290v-34q0-15 16-15t16 15v34z" />
      </g>
      <path
        d="M632 300h20M632 312h12M752 330h26M764 342h20M826 226h24M838 238h16M744 220h18"
        stroke="#5c5057"
        strokeWidth="5"
      />
    </g>
  );
}

/** The man who holds the castle, seen when the castle no longer hides him. */
function Holder() {
  return (
    <g>
      <path d="M748 400v-62q0-30 34-30t34 30v62z" fill="#43545e" />
      <path d="M764 400v-30M800 400v-30" stroke="#2f3c44" strokeWidth="4" />
      <circle cx="782" cy="282" r="28" fill="#c78f69" />
      <path d="M754 276q0-30 28-30t28 30z" fill="#b9893a" />
      <path d="M746 276h50" stroke="#93692a" strokeWidth="6" />
      <Eyes x={773} y={284} r={7} />
      <path
        d="M776 300h14"
        stroke={ink}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M816 344q26-10 18-38"
        stroke="#43545e"
        strokeWidth="14"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M814 298l20-22 24 16-18 22z" fill="#e8c88f" />
      <path d="M820 304l22-22" stroke="#7fa05a" strokeWidth="6" />
    </g>
  );
}

function Boots({ x, color }: { x: number; color: string }) {
  return (
    <g>
      <path d={`M${x} 328h20v58h-20z`} fill={color} />
      <path d={`M${x - 2} 400v-14q0-8 12-8t14 8l12 8v6z`} fill={ink} />
    </g>
  );
}

function HorseFront() {
  return (
    <g>
      <g className="ct-leg ct-leg-a">
        <Boots x={20} color="#4d6a78" />
      </g>
      <g className="ct-leg ct-leg-b">
        <Boots x={66} color="#4d6a78" />
      </g>
      <path
        d="M-2 236h62q8-54 34-86l26-20 12 22q42 26 56 54-2 26-30 24l-34-14q-14 34-14 70 0 52-52 52H-2z"
        fill="#c08a52"
      />
      <path
        d="M60 236q6-56 38-92l-14-10q-40 40-46 102zM100 146l10-34 16 30z"
        fill="#6d4426"
      />
      <path d="M170 196q16 4 18 14-6 20-30 20l-8-12z" fill="#e2bd8c" />
      <circle cx="176" cy="208" r="3.5" fill={ink} />
      <path d="M156 224q12 4 22-4" stroke={ink} strokeWidth="3" fill="none" />
      <Eyes x={122} y={170} r={8} />
      <path
        d="M4 246v80M20 236l-6 10M4 262h14"
        stroke="#9a6936"
        strokeWidth="3"
      />
    </g>
  );
}
function HorseBack() {
  return (
    <g>
      <path
        className="ct-tail"
        d="M-116 262q-40 10-34 80 20-8 26-44"
        fill="#6d4426"
      />
      <g className="ct-leg ct-leg-b">
        <Boots x={-92} color="#b5563f" />
      </g>
      <g className="ct-leg ct-leg-a">
        <Boots x={-44} color="#b5563f" />
      </g>
      <path d="M2 236h-76q-52 0-52 52t52 52H2z" fill="#c08a52" />
      <path
        d="M-4 246v80M-20 236l6 10M-4 262h-14"
        stroke="#9a6936"
        strokeWidth="3"
      />
      <ellipse cx="-66" cy="280" rx="20" ry="15" fill="#e2bd8c" />
    </g>
  );
}

function Singer({ ears, sings }: { ears: boolean; sings: boolean }) {
  return (
    <g>
      <path d="M70 400q4-150 62-150t62 150z" fill="#2f6b62" />
      <path
        d="M78 372q54 20 108 0M88 330q44 16 88 0"
        stroke="#e3bd6a"
        strokeWidth="5"
        fill="none"
      />
      {ears ? (
        <path
          d="M100 268q-34-30-6-62M164 268q34-30 6-62"
          stroke="#e0ab84"
          strokeWidth="14"
          strokeLinecap="round"
          fill="none"
        />
      ) : (
        <path
          d="M98 272q-36 8-46-24M166 272q36 8 46-24"
          stroke="#e0ab84"
          strokeWidth="14"
          strokeLinecap="round"
          fill="none"
        />
      )}
      <circle cx="132" cy="208" r="36" fill="#e0ab84" />
      <path
        d="M94 212q-10-50 38-52t40 52q-10-24-24-28-28 10-44 4-8 10-10 24z"
        fill="#a4432f"
      />
      <path d="M104 166l8-26 14 16 8-22 10 22 14-14 4 26z" fill="#e3bd6a" />
      {ears ? (
        <path
          d="M112 212l12 4-12 5M154 212l-12 4 12 5"
          stroke={ink}
          strokeWidth="3.5"
          fill="none"
        />
      ) : (
        <Eyes x={121} y={212} r={7} />
      )}
      {sings && !ears ? (
        <ellipse cx="132" cy="232" rx="8" ry="9" fill="#5a1a1c" />
      ) : (
        <path
          d={ears ? "M122 234q10-6 20 0" : "M122 231q10 6 20 0"}
          stroke={ink}
          strokeWidth="3.5"
          fill="none"
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

const note = "v-34l22-6v32";

export function Stage({ e }: { e: Evening }) {
  const { tests, beat } = e;
  // Before the show you see the stage as it waits, in working light.
  const on = e.phase === "show" || e.phase === "over";
  const done = (n: number) => on && beat >= n;
  const lamp = !done(1) ? "waiting" : tests.lights ? "on" : "off";
  const fallen = done(2) && !tests.set;
  const music = done(4) ? (tests.music ? "song" : "honk") : undefined;
  return (
    <svg
      className="ct-scene"
      viewBox="0 0 900 470"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      data-lamp={lamp}
      data-horse={tests.horse ? "whole" : "halves"}
      data-enter={done(3) || undefined}
      data-party={(e.phase === "over" && tests.lights) || undefined}
    >
      <path d="M0 0h900v470H0z" fill="#2c4a63" />
      <path d="M0 330q120-70 260-20t300-10 340 10v90H0z" fill="#24394b" />
      <g className="ct-moon">
        <circle cx="430" cy="104" r="50" fill="#f7e7b4" />
        <circle cx="414" cy="92" r="9" fill="#e5cf90" />
        <circle cx="446" cy="120" r="13" fill="#e5cf90" />
      </g>
      <path
        d="M90 70h.1M210 40h.1M300 130h.1M560 60h.1M590 150h.1M520 30h.1M40 160h.1M340 40h.1"
        stroke={cream}
        strokeWidth="7"
        strokeLinecap="round"
      />
      {/* Moved in, so the open curtain leaves the flag free. */}
      <g transform="translate(-34 0)">
        <Holder />
        <g className="ct-castle" data-fallen={fallen || undefined}>
          <Castle />
          <g className="ct-flag" data-up={(done(2) && tests.set) || undefined}>
            <path d="M800 92V40" stroke={ink} strokeWidth="5" />
            <path d="M800 40h48l-14 13 14 13h-48z" fill="#d8573f" />
          </g>
        </g>
      </g>
      <path d="M0 400h900v70H0z" fill="#8a5a38" />
      <path
        d="M0 424h900M0 448h900M80 400l-16 24M260 400l-10 24M450 400v24M640 400l10 24M820 400l16 24M150 424l-14 24M360 424l-6 24M540 424l6 24M750 424l14 24"
        stroke="#6b4329"
        strokeWidth="3"
      />
      <g transform="translate(34 0)">
        <Singer
          ears={!tests.music && (!on || done(4))}
          sings={music === "song"}
        />
      </g>
      <g className="ct-back">
        <HorseBack />
      </g>
      <g className="ct-front">
        <HorseFront />
      </g>
      <g className="ct-beams">
        <path
          d="M150-20 40 420h210zM770-20 640 420h240zM440-20 330 420h260z"
          fill="#fff3c9"
        />
      </g>
      <path className="ct-dark" d="M0 0h900v470H0z" fill="#0d0607" />
      {lamp === "off" && (
        <g className="ct-eyes">
          <Eyes x={155} y={212} r={7} />
          {tests.horse ? <Eyes x={492} y={170} /> : <Eyes x={532} y={170} />}
          {fallen && <Eyes x={739} y={284} r={7} />}
          <Eyes x={655} y={376} r={5} />
        </g>
      )}
      {music === "song" && (
        <g className="ct-notes" fill={cream} stroke={cream} strokeWidth="5">
          {[270, 345, 600, 690].map((x, i) => (
            <g key={x} className="ct-note">
              <path d={`M${x} ${[190, 146, 112, 88][i]!}${note}`} fill="none" />
              <circle cx={x - 6} cy={[190, 146, 112, 88][i]!} r="7" />
              <circle cx={x + 16} cy={[182, 138, 104, 80][i]!} r="7" />
            </g>
          ))}
        </g>
      )}
      {music === "honk" && (
        <g className="ct-honk">
          <path
            d="M352 60h196l22 40-22 40H470l-20 34-20-34h-78l-22-40z"
            fill={cream}
          />
          {/* A drawing of a sound; the caption says it in words. */}
          <path
            d="M376 82v36M376 100h20M396 82v36M412 82h22v36h-22zM450 118V82l22 36V82M488 82v36M508 82l-20 18 20 18M526 82v22M526 116v2"
            fill="none"
            stroke="#7b2434"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
}

/* ---- In the house ---- */

function Balcony({ y }: { y: number }) {
  return (
    <g>
      <path d={`M0 ${y}h200v14H0z`} fill={gold} />
      <path d={`M6 ${y + 14}h188l-14 52H20z`} fill={wine} />
      <path
        d={`M20 ${y + 24}q20 26 40 0t40 0 40 0 40 0`}
        fill="none"
        stroke={gold}
        strokeWidth="5"
      />
      <path d={`M14 ${y + 66}h172`} stroke={gold} strokeWidth="6" />
    </g>
  );
}

export function Booth({ who, said }: { who: Person; said: boolean }) {
  return (
    <svg
      className="ct-booth"
      data-said={said || undefined}
      viewBox="0 0 200 220"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      <path
        d="M14 220V74q0-60 86-60t86 60v146z"
        fill={said ? "#6b4a2c" : "#2f1a1c"}
      />
      <path
        d="M14 160V74q0-60 86-60t86 60v86"
        fill="none"
        stroke={gold}
        strokeWidth="6"
      />
      <g className="ct-person">
        {who === "ada" ? (
          <>
            <path d="M52 160q0-52 44-52t44 52z" fill="#cc7a4a" />
            <path d="M84 110l12 20 12-20z" fill={cream} />
            <path d="M62 96q-10-54 34-56 44 2 34 56z" fill="#efe9df" />
            <circle cx="96" cy="80" r="27" fill="#a8714f" />
            <path
              d="M68 78q2-32 28-32t28 32q-20-2-34-16-6 12-22 16z"
              fill="#efe9df"
            />
            <path
              d="M80 74q5-4 10 0M102 74q5-4 10 0"
              stroke={ink}
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx="86" cy="82" r="3.6" fill={ink} />
            <circle cx="107" cy="82" r="3.6" fill={ink} />
            <path
              d={said ? "M86 93q10 10 20 0z" : "M88 95q8 4 16-1"}
              fill={said ? ink : "none"}
              stroke={ink}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="69" cy="94" r="4" fill={gold} />
            <circle cx="123" cy="94" r="4" fill={gold} />
          </>
        ) : (
          <>
            <path d="M42 160q0-56 58-56t58 56z" fill="#33465e" />
            <path d="M82 106h36l-18 34z" fill={cream} />
            <path d="M84 116l16 8 16-8v18l-16-8-16 8z" fill="#d8573f" />
            <path
              d="M68 82q0-38 32-38t32 38v14q0 26-32 26T68 96z"
              fill="#d9a67f"
            />
            <path d="M68 92q32-14 64 0v8q-2 34-32 34t-32-34z" fill="#8c4a2a" />
            <path
              d="M92 104q8 5 16 0"
              stroke={said ? cream : ink}
              strokeWidth={said ? 6 : 3}
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M80 70l14 2M120 70l-14 2"
              stroke="#8c4a2a"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <circle cx="88" cy="80" r="3.6" fill={ink} />
            <circle cx="112" cy="80" r="3.6" fill={ink} />
          </>
        )}
      </g>
      {/* The lever they pull. */}
      <g className="ct-lever">
        <path
          d="M168 158V98"
          stroke={cream}
          strokeWidth="7"
          strokeLinecap="round"
        />
        <circle cx="168" cy="94" r="12" fill="#d8573f" />
      </g>
      <Balcony y={154} />
    </svg>
  );
}

export function Pip({ shouts }: { shouts: number }) {
  return (
    <svg
      className="ct-booth"
      viewBox="0 0 200 170"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      <path d="M14 170V74q0-60 86-60t86 60v96z" fill="#2f1a1c" />
      <path
        d="M14 106V74q0-60 86-60t86 60v32"
        fill="none"
        stroke={gold}
        strokeWidth="6"
      />
      <g key={shouts} className={shouts ? "ct-shout" : undefined}>
        <path d="M58 110q0-36 34-36t34 36z" fill="#5f7f4d" />
        <path
          d="M118 92 146 72"
          stroke="#5f7f4d"
          strokeWidth="13"
          strokeLinecap="round"
        />
        <circle cx="92" cy="56" r="23" fill="#f0c6a0" />
        <path
          d="M68 54q-2-28 26-28 10-8 18-2-2 6-6 6 12 6 10 24-10-14-22-14-18 0-26 14z"
          fill="#d07a34"
        />
        <circle cx="85" cy="57" r="3.4" fill={ink} />
        <circle cx="102" cy="57" r="3.4" fill={ink} />
        <path
          d="M78 64h.1M83 67h.1M106 64h.1"
          stroke="#c98a5e"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path d="M112 64l40-24v44L112 74z" fill={cream} />
        <path
          d="M152 36v52"
          stroke="#d8573f"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>
      {shouts > 0 && (
        <g key={`slip${shouts}`} className="ct-slip">
          <path d="M20 26h58v34H20z" fill={cream} />
          <path
            d="M30 36v8h9M39 34v16M48 34h9v16h-9zM64 34h8v8h-6 6v8h-8"
            fill="none"
            stroke="#a8322a"
            strokeWidth="3.4"
          />
        </g>
      )}
      <Balcony y={102} />
    </svg>
  );
}

export function Critic({ stars }: { stars: number | null }) {
  return (
    <svg
      className="ct-booth"
      viewBox="0 0 200 170"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      <path d="M14 170V74q0-60 86-60t86 60v96z" fill="#2f1a1c" />
      <path
        d="M14 106V74q0-60 86-60t86 60v32"
        fill="none"
        stroke={gold}
        strokeWidth="6"
      />
      <path d="M60 110q0-34 40-34t40 34z" fill="#4c4450" />
      <path d="M86 78l14 16 14-16z" fill={cream} />
      <path d="M78 48q0-24 22-24t22 24v12q0 24-22 24T78 60z" fill="#e6bf9c" />
      <path
        d="M76 52q-2-32 24-32t24 32q-4-14-10-18-16 6-28 0-6 6-10 18z"
        fill="#77707c"
      />
      <path
        d="M84 50l12 3M116 50l-12 3"
        stroke={ink}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      {stars === 5 ? (
        <path
          d="M86 58q4 4 8 0M106 58q4 4 8 0M88 64v8M112 64v8"
          stroke={ink}
          strokeWidth="3"
          fill="none"
        />
      ) : (
        <>
          <circle cx="90" cy="59" r="3.4" fill={ink} />
          <circle cx="110" cy="59" r="3.4" fill={ink} />
        </>
      )}
      <path
        d={stars !== null && stars > 3 ? "M91 72q9 7 18 0" : "M92 74h16"}
        stroke={ink}
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M132 74l40 6-6 34-40-6z" fill={cream} />
      <path d="M138 86l24 4M136 95l18 3" stroke="#77707c" strokeWidth="3" />
      <Balcony y={102} />
    </svg>
  );
}

/** The house manager is the deploy script. */
export function Manager({ hat, happy }: { hat: boolean; happy: boolean }) {
  return (
    <svg viewBox="0 0 130 200" aria-hidden="true">
      <path d="M44 196v-60M82 196v-60" stroke="#5b3b55" strokeWidth="20" />
      <path
        d="M32 200h24M74 200h24"
        stroke={cream}
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path d="M26 150q0-68 37-68t37 68l10 24H16z" fill="#5b3b55" />
      <path d="M50 84h26l-13 48z" fill={cream} />
      <path d="M50 90l13 6 13-6v12l-13-6-13 6z" fill={gold} />
      <path
        d="M26 96q-20 26 2 44"
        stroke="#5b3b55"
        strokeWidth="13"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M12 122h34v42H12z" fill={cream} />
      <path d="M18 132h22M18 141h22M18 150h14" stroke={wine} strokeWidth="3" />
      <path d="M42 50q0-22 21-22t21 22v14q0 24-21 24T42 64z" fill="#c89a78" />
      <path
        d="M51 49h9M66 49h9"
        stroke={ink}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="56" cy="59" r="3" fill={ink} />
      <circle cx="71" cy="59" r="3" fill={ink} />
      <path
        d={happy ? "M54 72q9 8 18 0" : "M55 74h16"}
        stroke={ink}
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      {hat && (
        <path
          d="M46 42q16-10 34 0"
          stroke="#4a352c"
          strokeWidth="6"
          fill="none"
        />
      )}
      {/* The arm and the hat go together: on a Friday he takes it off. */}
      <g className="ct-hat" data-off={hat || undefined}>
        <path d="M46 38V6h34v32z" fill="#5b3b55" />
        <path d="M46 30h34" stroke={wine} strokeWidth="7" />
        <path
          d="M34 39h58"
          stroke="#5b3b55"
          strokeWidth="8"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

/** Seen from behind, so they are only hair and hats. */
const heads = [
  ["#4b2c2a", "M10 80q0-44 28-44t28 44"],
  ["#5a3a2c", "M4 80q2-54 34-54t34 54"],
  ["#3d2a38", "M12 80V46h-8v-6h68v6h-8v34M20 40V8h36v32"],
  ["#51332a", "M8 80q-4-30 14-36 2-24 16-24t16 24q18 6 14 36"],
  ["#462a30", "M10 80q0-46 28-46t28 46M26 36a12 12 0 1 1 24 0"],
  ["#5e4034", "M12 80q0-40 26-40t26 40"],
  ["#402830", "M2 58q36-14 72 0-8-30-36-30T2 58M14 80q0-30 24-30t24 30"],
] as const;

export function Audience({
  mood,
}: {
  mood: "calm" | "cough" | "clap" | "wild" | "gone";
}) {
  return (
    <div className="ct-audience" data-mood={mood} aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => {
        const [color, path] = heads[(i * 3) % heads.length]!;
        return (
          <svg key={i} viewBox="0 0 76 100" data-odd={i % 2 ? "" : undefined}>
            <path
              className="ct-hands"
              d="M8 40 0 14M68 40l8-26"
              stroke="#a8714f"
              strokeWidth="11"
              strokeLinecap="round"
            />
            <path d="M-6 100q4-26 44-26t44 26z" fill="#2c1719" />
            <path d={path} fill={color} />
          </svg>
        );
      })}
    </div>
  );
}

/** A footlight in its shell, with a picture of what it stands for. */
export function Footlight({ part, tests }: { part: Part; tests: Tests }) {
  const lit = tests[part];
  const picture: Record<Part, string> = {
    lights: "M40 22a12 12 0 0 1 7 22v6H33v-6a12 12 0 0 1 7-22M34 55h12",
    set: "M26 54V30h5v5h5v-5h8v5h5v-5h5v24zM37 54v-8h6v8",
    horse: "M28 54q0-22 14-28l3-7 4 8 8 10-4 6-9-3q-4 6 0 14",
    music:
      "M32 50V28l18-5v22M32 50a4 4 0 1 1-4-4 4 4 0 0 1 4 4M50 45a4 4 0 1 1-4-4 4 4 0 0 1 4 4",
  };
  return (
    <svg viewBox="0 0 80 66" aria-hidden="true">
      <path
        d="M4 62Q2 6 40 6t36 56z"
        fill={lit ? gold : "#3b2224"}
        stroke={lit ? "#f1d38f" : "#8a5a50"}
        strokeWidth="3"
      />
      <path
        d={picture[part]}
        fill="none"
        stroke={lit ? ink : "#d9a79b"}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
