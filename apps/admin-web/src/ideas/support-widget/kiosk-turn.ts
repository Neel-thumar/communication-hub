import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type PointerEvent,
  type RefObject,
} from "react";
import { pose, sides, type Plan } from "./kiosk-plan";
import type { Side } from "./kiosk-state";

/** A drawing that travels round with the kiosk, always facing us. */
interface Traveller {
  readonly el: HTMLElement;
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly fling: number;
  /** Everybody wobbles at their own speed. */
  readonly stiff: number;
}
interface Turning {
  angle: number;
  speed: number;
  /** The motor. The heavy kiosk hangs behind it on a spring. */
  motor: number;
  motorSpeed: number;
  target: number;
  frame: number;
  last: number;
  /** Tilt and its speed, one pair per traveller. */
  tilt: number[];
  tiltSpeed: number[];
  drag: { id: number; x: number; from: number; moved: boolean } | null;
}
const TOOTH = 22.5;

/**
 * Turns the kiosk. React only knows where it should stand (`turned`); every
 * frame in between is written straight to the few elements that move. At rest
 * nothing has a 3D transform any more, so all text is sharp.
 */
export function useTurn({
  world,
  plan,
  turned,
  reduced,
  onTurn,
  onTooth,
  onStop,
}: {
  world: RefObject<HTMLElement | null>;
  plan: Plan;
  turned: number;
  reduced: boolean;
  onTurn: (by: number) => void;
  onTooth: () => void;
  onStop: () => void;
}) {
  const target = turned * 90;
  // It comes in turning, from the bath side, so everybody sees that it can.
  const t = useRef<Turning>({
    angle: reduced ? target : target - 180,
    speed: 0,
    motor: reduced ? target : target - 180,
    motorSpeed: 0,
    target,
    frame: 0,
    last: 0,
    tilt: [],
    tiltSpeed: [],
    drag: null,
  });
  const parts = useRef<{
    faces: Partial<Record<Side, HTMLElement>>;
    people: Traveller[];
  }>({ faces: {}, people: [] });
  const calls = useRef({ onTurn, onTooth, onStop });

  const draw = useCallback(() => {
    const { angle, tilt } = t.current;
    const now = pose(plan, angle);
    for (const side of sides) {
      const el = parts.current.faces[side];
      if (!el) continue;
      const { seen, transform } = now.faces[side];
      el.style.visibility = seen ? "visible" : "hidden";
      if (seen) el.style.transform = transform;
    }
    parts.current.people.forEach(({ el, x, z, y, fling }, i) => {
      const at = now.place(x, z, y, fling);
      el.style.zIndex = String(at.layer);
      el.style.transform = `translate(calc(var(--u) * ${at.x.toFixed(2)}), calc(var(--u) * ${(at.y - y).toFixed(2)})) scale(${at.scale.toFixed(4)}) rotate(${(tilt[i] ?? 0).toFixed(2)}deg)`;
    });
  }, [plan]);

  const run = useCallback(() => {
    const s = t.current;
    if (s.frame) return;
    world.current?.setAttribute("data-turning", "");
    s.last = performance.now();
    const step = (time: number) => {
      // Two short steps instead of one long one keep the springs calm.
      const dt = Math.min(0.05, Math.max(0.001, (time - s.last) / 1000)) / 2;
      s.last = time;
      const tooth = Math.floor(s.angle / TOOTH);
      let restless = false;
      for (let half = 0; half < 2; half++) {
        const before = s.speed;
        if (!s.drag) {
          const left = s.target - s.motor;
          const want =
            Math.sign(left) *
            Math.min(
              // Many turns at once are made quickly, not one after the other.
              Math.max(250, Math.abs(left) * 2),
              Math.abs(left) * 5,
            );
          s.motorSpeed += (want - s.motorSpeed) * Math.min(1, dt * 7);
          s.motor += s.motorSpeed * dt;
          s.speed += (90 * (s.motor - s.angle) - 13 * s.speed) * dt;
          s.angle += s.speed * dt;
        }
        // A hand that holds still has no swing left when it lets go.
        else s.speed *= Math.exp(-14 * dt);
        const push = (s.speed - before) / dt;
        parts.current.people.forEach(({ stiff }, i) => {
          const tilt = s.tilt[i] ?? 0;
          let v = s.tiltSpeed[i] ?? 0;
          v += (-push * 0.42 - stiff * tilt - 5 * v) * dt;
          s.tiltSpeed[i] = v;
          s.tilt[i] = Math.max(-16, Math.min(16, tilt + v * dt));
          if (Math.abs(v) > 0.6 || Math.abs(tilt) > 0.06) restless = true;
        });
      }
      if (Math.floor(s.angle / TOOTH) !== tooth) calls.current.onTooth();
      const there =
        !s.drag &&
        Math.abs(s.target - s.angle) < 0.03 &&
        Math.abs(s.speed) < 0.3;
      if (there && !restless) {
        Object.assign(s, {
          angle: s.target,
          motor: s.target,
          speed: 0,
          motorSpeed: 0,
          frame: 0,
          tilt: [],
          tiltSpeed: [],
        });
        world.current?.removeAttribute("data-turning");
        draw();
        calls.current.onStop();
        return;
      }
      if (there) s.angle = s.target;
      draw();
      s.frame = requestAnimationFrame(step);
    };
    s.frame = requestAnimationFrame(step);
  }, [draw, world]);

  // After every render: somebody may have come or gone.
  useLayoutEffect(() => {
    calls.current = { onTurn, onTooth, onStop };
    const root = world.current;
    if (!root) return;
    const faces: Partial<Record<Side, HTMLElement>> = {};
    root.querySelectorAll<HTMLElement>("[data-wall]").forEach((el) => {
      faces[el.dataset.wall as Side] = el;
    });
    const people = [...root.querySelectorAll<HTMLElement>("[data-spot]")].map(
      (el, i) => {
        const [x = 0, z = 0, y = 0, fling = 0] = el.dataset
          .spot!.split(" ")
          .map(Number);
        return { el, x, z, y, fling, stiff: 90 + ((i * 37) % 80) };
      },
    );
    parts.current = { faces, people };
    draw();
  });

  useEffect(() => {
    const s = t.current;
    s.target = target;
    if (reduced) {
      s.angle = s.motor = target;
      draw();
    } else if (s.angle !== target) run();
  }, [target, reduced, draw, run]);
  useEffect(() => {
    const s = t.current;
    return () => {
      cancelAnimationFrame(s.frame);
      s.frame = 0;
    };
  }, []);

  /** Pull the kiosk sideways and it follows your hand. */
  const hand = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (reduced || e.button !== 0) return;
      const s = t.current;
      s.drag = { id: e.pointerId, x: e.clientX, from: s.angle, moved: false };
      // Not a drag yet, but a turning kiosk stops under your hand.
      if (!s.frame) return;
      s.speed = 0;
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const s = t.current;
      if (!s.drag || s.drag.id !== e.pointerId) return;
      const by = e.clientX - s.drag.x;
      if (!s.drag.moved) {
        if (Math.abs(by) < 8) return;
        s.drag.moved = true;
        s.drag.x = e.clientX;
        // Only now, or a plain click would never reach its button.
        e.currentTarget.setPointerCapture(e.pointerId);
        run();
        return;
      }
      const width = e.currentTarget.clientWidth;
      const to = s.drag.from + (by / width) * 230;
      s.speed = s.speed * 0.6 + (to - s.angle) * 60 * 0.4;
      s.angle = s.motor = to;
    },
    onPointerUp: letGo,
    onPointerCancel: letGo,
    onClickCapture(e: { stopPropagation: () => void }) {
      if (justDragged.current) e.stopPropagation();
      justDragged.current = false;
    },
  };
  const justDragged = useRef(false);
  function letGo(e: PointerEvent<HTMLElement>) {
    const s = t.current;
    if (!s.drag || s.drag.id !== e.pointerId) return;
    const { moved } = s.drag;
    s.drag = null;
    if (!moved) return;
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 0);
    s.speed = Math.max(-400, Math.min(400, s.speed));
    s.motor = s.angle;
    s.motorSpeed = s.speed;
    const by = Math.round((s.angle + s.speed * 0.2) / 90) - s.target / 90;
    if (by) calls.current.onTurn(by);
    run();
  }
  return hand;
}
