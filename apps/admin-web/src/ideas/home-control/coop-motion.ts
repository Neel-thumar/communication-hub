import { useLayoutEffect, useRef, type RefObject } from "react";
import type { Coop, Hen, HenId, Light, Place } from "./coop-state";
import { route, sunAt, type Plan, type Point } from "./coop-plan";

/** Everything is placed in the plan's units, so it survives a resize. */
export const u = (n: number) => `calc(var(--u) * ${Math.round(n * 100) / 100})`;
export const move = ({ x, y }: Point) => `${u(x)} ${u(y)}`;

/**
 * Walks a hen along the ramp. Her place is already in the styles; this only
 * plays the way there, so without motion she simply stands where she belongs.
 */
export function useWalk(
  who: HenId,
  hen: Hen,
  plan: Plan,
  still: boolean,
): [RefObject<HTMLDivElement | null>, RefObject<SVGSVGElement | null>] {
  const body = useRef<HTMLDivElement>(null);
  const facing = useRef<SVGSVGElement>(null);
  const from = useRef<Place>(hen.at);
  useLayoutEffect(() => {
    const start = from.current;
    from.current = hen.at;
    if (!hen.walks || still || start === hen.at || !body.current?.animate)
      return;
    const way = route(plan, who, start, hen.at);
    const legs = way
      .slice(1)
      .map((p, i) => Math.hypot(p.x - way[i]!.x, p.y - way[i]!.y));
    const total = legs.reduce((a, b) => a + b, 0) || 1;
    let gone = 0;
    const offsets = [0, ...legs.map((leg) => (gone += leg) / total)];
    offsets[offsets.length - 1] = 1;
    const time = {
      duration: hen.leg,
      delay: hen.wait,
      fill: "backwards",
    } as const;
    const walk = body.current.animate(
      way.map((p, i) => ({ translate: move(p), offset: offsets[i]! })),
      time,
    );
    // Through the doorway: she appears or disappears on the threshold.
    const fade =
      hen.at === "in" || start === "in"
        ? body.current.animate(
            hen.at === "in"
              ? [
                  { opacity: 1, offset: 0 },
                  { opacity: 1, offset: 0.93 },
                  { opacity: 0, offset: 1 },
                ]
              : [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1 }],
            time,
          )
        : null;
    const turn = facing.current?.animate(
      way.map((p, i) => {
        const to = way[i + 1] ?? p;
        const back = way[i + 1] ? p : way[i - 1]!;
        return {
          scale: to.x < back.x ? "-1 1" : "1 1",
          offset: offsets[i]!,
          easing: "steps(1, end)",
        };
      }),
      time,
    );
    return () => {
      walk.cancel();
      fade?.cancel();
      turn?.cancel();
    };
  }, [who, hen, plan, still]);
  return [body, facing];
}

/** A folded note flies between the phone, the hub and the Pi. */
export function useLetter(c: Coop, plan: Plan, still: boolean) {
  const ref = useRef<SVGSVGElement>(null);
  const seen = useRef(c.flights);
  const { flight, flights } = c;
  useLayoutEffect(() => {
    if (seen.current === flights) return;
    seen.current = flights;
    if (!flight || still || !ref.current?.animate) return;
    const s = plan.scale;
    const hub = { x: plan.hub.x, y: plan.hub.y - 86 * s };
    const pi = { x: plan.pi.x, y: plan.pi.y - 124 * s };
    const way = {
      "phone-hub": [plan.phone, hub],
      "hub-pi": [hub, pi],
      "pi-phone": [pi, hub, plan.phone],
    }[flight];
    const frames = way.flatMap((p, i) => {
      const to = way[i + 1];
      if (!to) return [{ translate: move(p), opacity: 1 }];
      const top = Math.min(p.y, to.y) - Math.abs(to.x - p.x) * 0.16 - 20 * s;
      return [
        { translate: move(p), opacity: 1 },
        { translate: move({ x: (p.x + to.x) / 2, y: top }), opacity: 1 },
      ];
    });
    const fly = ref.current.animate(frames, {
      duration: flight === "pi-phone" ? 620 : 400,
      easing: "linear",
    });
    return () => fly.cancel();
  }, [flight, flights, plan, still]);
  return ref;
}

/** The sun rolls along its arc to where the light says it is. */
export function useSun(
  light: Light,
  plan: Plan,
  still: boolean,
): {
  sun: RefObject<HTMLDivElement | null>;
  /** The part people touch, in front of the hills. */
  grab: RefObject<HTMLDivElement | null>;
  /** While somebody holds it: put it here. */
  hold: (t: number) => void;
  letGo: () => void;
} {
  const sun = useRef<HTMLDivElement>(null);
  const grab = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const was = useRef(light / 4);
  const put = (t: number) => {
    was.current = t;
    for (const { current } of [sun, grab])
      if (current) current.style.translate = move(sunAt(plan, t));
  };
  const roll = () => {
    const from = was.current;
    const to = light / 4;
    put(to);
    if (still || Math.abs(from - to) < 0.01) return;
    const frames = Array.from({ length: 9 }, (_, i) => ({
      translate: move(sunAt(plan, from + ((to - from) * i) / 8)),
    }));
    for (const { current } of [sun, grab])
      current?.animate?.(frames, {
        duration: 220 + 500 * Math.abs(to - from),
        easing: "ease-out",
      });
  };
  useLayoutEffect(() => {
    if (!held.current) roll();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `still` alone must not move it
  }, [light, plan]);
  return {
    sun,
    grab,
    hold: (t) => {
      held.current = true;
      put(t);
    },
    letGo: () => {
      if (!held.current) return;
      held.current = false;
      roll();
    },
  };
}
