import type { ReactNode, Ref } from "react";
import type { draw, Part } from "./dog-rig";

export const ink = "#2d2618";
const coat = "#fbf1dc";
const shade = "#dcc6a0";
const disk = "#24435c";

/** Ears are where a computer dog keeps his memory. */
const Ear = () => (
  <>
    <path fill={disk} d="M-15-4H11L15 0V35H-15Z" />
    <path fill={coat} d="M-10 2H10V16H-10Z" />
    <path stroke={disk} strokeWidth="2" d="M-7 7H7M-7 11.500H3" />
    <path fill="#b9b6ab" d="M-8 23H8V35H-8Z" />
    <path fill={disk} d="M2 26H6V33H2Z" />
  </>
);

/**
 * The drawing. `parts` comes from `draw`; `bind` lets the animation write the
 * same attributes later without React.
 */
export function DogBody({
  parts,
  bind,
  held,
}: {
  parts: ReturnType<typeof draw>;
  bind?: (part: Part) => Ref<never>;
  held?: ReactNode;
}) {
  const of = (part: Part) => ({
    ...parts[part],
    ...(bind && { ref: bind(part) }),
  });
  const leg = { fill: "none", strokeWidth: 17 };
  return (
    <g {...of("all")} strokeLinecap="round" strokeLinejoin="round">
      <path {...of("tail")} fill="none" stroke={ink} strokeWidth="7" />
      <g {...of("plug")} fill={ink}>
        <path stroke="#8d8778" strokeWidth="4" d="M-5-14V-22M5-14V-22" />
        <path d="M-11-15H11V-4Q11 3 4 4H-4Q-11 3-11-4Z" />
      </g>
      <path {...of("hindFar")} {...leg} stroke={shade} />
      <path {...of("foreFar")} {...leg} stroke={shade} />
      <path {...of("neck")} fill="none" stroke={coat} strokeWidth="40" />
      <g {...of("torso")}>
        <rect x="-64" y="-29" width="122" height="58" rx="21" fill={coat} />
        <path fill="#b9793f" d="M-26-29H10Q12-4-8-3T-26-29Z" />
        <path stroke={shade} strokeWidth="4.5" d="M-4 5V17M5 5V17M14 5V17" />
        <path
          fill="none"
          stroke={shade}
          strokeWidth="3.5"
          d="M-40-19Q-20-16-19 4"
        />
        <circle {...of("led")} cx="17" cy="-13" r="5" />
      </g>
      <path {...of("hindNear")} {...leg} stroke={coat} strokeWidth="19" />
      <path {...of("foreNear")} {...leg} stroke={coat} />
      <g {...of("collar")}>
        <rect x="-23" y="-6" width="46" height="12" rx="6" fill="#b5493b" />
        <g {...of("tag")}>
          <circle cx="0" cy="13" r="8.5" fill="#e3b04b" />
          <path
            stroke={ink}
            strokeWidth="2.5"
            d="M-3 11L0 13.500L-3 16"
            fill="none"
          />
        </g>
      </g>
      <g {...of("head")}>
        <rect x="-39" y="-34" width="78" height="66" rx="21" fill={coat} />
        <g {...of("face")}>
          <path
            fill="#b9793f"
            d="M-29-30Q-14-37-3-25 3-12-3 2-12 12-24 8-35-6-29-30Z"
          />
          <path {...of("eyeL")} fill="#fff" />
          <path {...of("eyeR")} fill="#fff" stroke={shade} strokeWidth="1.5" />
          {(["pupilL", "pupilR"] as const).map((part) => (
            <g key={part} {...of(part)}>
              <circle r="6.3" fill={ink} />
              <circle cx="2.200" cy="-2.400" r="2" fill="#fff" />
            </g>
          ))}
          <g fill="none" stroke={ink} strokeWidth="4">
            <path {...of("lidL")} />
            <path {...of("lidR")} />
            <path {...of("shutL")} />
            <path {...of("shutR")} />
            <path {...of("browL")} d="M-7 1Q0-3 7 1" />
            <path {...of("browR")} d="M-7 1Q0-3 7 1" />
          </g>
        </g>
        <g {...of("earL")}>
          <Ear />
        </g>
        <g {...of("earR")}>
          <Ear />
        </g>
        <g {...of("muzzle")}>
          <path {...of("throat")} fill="#6d2420" />
          <ellipse {...of("tongueIn")} rx="10" ry="6.5" fill="#d9776a" />
          <path {...of("chin")} fill="none" stroke={coat} strokeWidth="6" />
          <g {...of("tongueOut")}>
            <path fill="#d9776a" d="M-7 0H7V16A7 7 0 0 1-7 16Z" />
          </g>
          {held}
          <rect x="-26" y="-14" width="52" height="25" rx="12" fill="#fffaf0" />
          <path {...of("mouth")} fill="none" stroke={ink} strokeWidth="3.5" />
          <rect x="-10" y="-17" width="20" height="13" rx="5" fill={ink} />
          <path stroke="#8d8778" strokeWidth="2.500" d="M-4-13H1" />
        </g>
      </g>
    </g>
  );
}
