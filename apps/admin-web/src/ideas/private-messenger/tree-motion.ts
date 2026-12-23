import { useLayoutEffect, useRef, type RefObject } from "react";
import type { Place } from "./tree-state";

/** How big somebody is at the hatch, compared with down here. */
export const FAR = 0.5;

/**
 * Moves one figure between its place on the grass, the foot of the ladder and
 * the hatch. Distances are measured when a move starts, so every layout works.
 * The state decides what is true; without motion nobody is ever in between.
 */
export function useTravel(
  at: Place,
  still: boolean,
): RefObject<HTMLDivElement | null> {
  const figure = useRef<HTMLDivElement>(null);
  const was = useRef(at);
  useLayoutEffect(() => {
    const from = was.current;
    was.current = at;
    const el = figure.current;
    const slot = el?.parentElement;
    const ladder = el
      ?.closest(".th-stage")
      ?.querySelector(".th-ladder")
      ?.getBoundingClientRect();
    if (!el?.animate || !slot || !ladder || still || from === at) return;
    const home = slot.getBoundingClientRect();
    const x = ladder.left + ladder.width / 2 - (home.left + home.width / 2);
    const foot = `${x}px ${ladder.bottom - home.bottom}px`;
    // At the top the hair just touches the hatch.
    const hatch = `${x}px ${ladder.top + el.offsetHeight * FAR * 0.86 - home.bottom}px`;
    const go = (frames: Keyframe[], duration: number, easing = "linear") =>
      el.animate(frames, { duration, easing, fill: "forwards" });
    const move =
      at === "foot"
        ? go([{ translate: "0 0" }, { translate: foot }], 520, "ease-in-out")
        : at === "up"
          ? // Every step looks smaller than the one before.
            go(
              [
                { translate: foot, scale: 1 },
                { translate: hatch, scale: FAR },
              ],
              1650,
              "cubic-bezier(0.25, 0.4, 0.6, 1)",
            )
          : at === "falls"
            ? go(
                [
                  { translate: hatch, scale: FAR, rotate: "0deg" },
                  {
                    translate: `${x * 0.7}px ${(ladder.top - home.bottom) * 0.55}px`,
                    scale: 0.75,
                    rotate: "170deg",
                    offset: 0.6,
                  },
                  { translate: "0 0", scale: 1, rotate: "360deg" },
                ],
                960,
                "cubic-bezier(0.5, 0, 0.9, 0.6)",
              )
            : at === "ground" && from === "foot"
              ? go(
                  [{ translate: foot }, { translate: "0 0" }],
                  460,
                  "ease-in-out",
                )
              : null;
    // Resting places need no animation to hold them.
    if (at === "ground")
      move?.finished.then(
        () => move.cancel(),
        () => {},
      );
    return () => move?.cancel();
  }, [at, still]);
  return figure;
}
