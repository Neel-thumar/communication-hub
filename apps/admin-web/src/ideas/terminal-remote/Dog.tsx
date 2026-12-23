import {
  memo,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { routines, type Gaze, type Routine } from "./dog-acts";
import { draw, sit, stand, type Part, type Pose } from "./dog-rig";
import { DogBody } from "./DogBody";
import { depth, type Plan, type Spot } from "./plan";
import type { Show } from "./show-state";

type Joint = keyof Pose;
const joints = Object.keys(stand) as Joint[];

/** Stiffness and damping. Ears and tail are loose, so they arrive late. */
const spring = (joint: Joint): readonly [number, number] => {
  if (joint === "earL" || joint === "earR") return [130, 8];
  if (joint === "tag") return [90, 4];
  if (joint === "tail" || joint === "curl") return [80, 9];
  if (joint === "jaw" || joint === "lid") return [620, 42];
  if (joint === "spin") return [130, 20];
  if (joint === "hop" || joint === "squash") return [420, 26];
  if (/^(h[nf]|f[nf])/.test(joint)) return [420, 34];
  if (/^(hip|sho)/.test(joint)) return [190, 22];
  return [240, 21];
};
const springs = joints.map(spring);

const clamp = (n: number) => Math.max(-1, Math.min(1, n));
const paws = [
  ["hnX", "hnY", 0],
  ["ffX", "ffY", 0.2],
  ["hfX", "hfY", Math.PI],
  ["fnX", "fnY", Math.PI + 0.2],
] as const;

/** The wooden log he carries; the lines on it are lines of a log. */
export function Log({ long = 74 }: { long?: number }) {
  const lines = Array.from(
    { length: Math.floor((long - 22) / 17) },
    (_, i) => `M${-long / 2 + 12 + i * 17} ${[-4, 3, -1][i % 3]}h9`,
  );
  return (
    <>
      <rect
        x={-long / 2}
        y="-10"
        width={long}
        height="20"
        rx="9"
        fill="#8a5a34"
      />
      <path d={lines.join("")} stroke="#e7c48f" strokeWidth="3" />
      <ellipse cx={long / 2 - 6} rx="6" ry="10" fill="#e7c48f" />
      <ellipse cx={long / 2 - 6} rx="2.500" ry="4.500" fill="#b98450" />
    </>
  );
}

/**
 * The living dog. `dog` says what he is doing, `routines` where every joint
 * goes for that, and a spring per joint takes it there. All of it is written
 * straight to the svg, sixty times a second and past React.
 */
export const Dog = memo(function Dog({
  dog,
  plan,
  still,
  watch,
}: {
  dog: Show["dog"];
  plan: Plan;
  /** Show results, not movement. */
  still: boolean;
  /** What you are pointing at, in the plan's units. */
  watch: RefObject<Spot | null>;
}) {
  const root = useRef<SVGSVGElement>(null);
  const flip = useRef<SVGGElement>(null);
  const shadow = useRef<SVGEllipseElement>(null);
  const parts = useRef<Partial<Record<Part, SVGElement | null>>>({});
  const bind = useCallback(
    (part: Part) => (el: SVGElement | null) => {
      parts.current[part] = el;
    },
    [],
  );
  const [first] = useState(() => draw({ ...stand, ...sit }));
  const body = useRef<{
    pose: Pose;
    speed: Pose;
    at: Spot | null;
    face: number;
    side: 1 | -1;
  } | null>(null);

  useLayoutEffect(() => {
    const rest = { ...stand, ...sit };
    const b = (body.current ??= {
      pose: { ...rest },
      speed: Object.fromEntries(joints.map((j) => [j, 0])) as unknown as Pose,
      at: null,
      face: 1,
      side: 1,
    });
    const act = still ? dog.pose : dog.act;
    const routine: Routine = routines[act];
    const to = plan.dog[dog.at];
    const from = b.at ?? to;
    const walk = Math.hypot(to.x - from.x, to.y - from.y);
    const walks = !still && walk > 2;
    // After a reset, or when the ring changes shape, he just walks home.
    const time = dog.ms || 600;
    // Smaller steps where everything is smaller.
    const stride = 118 * plan.scale;
    const cadence = Math.min(1, (stride * 3.4 * (time / 1000)) / walk);
    b.side = routine.face
      ? routine.face
      : dog.at === "queue" && !walks
        ? -1
        : walks && Math.abs(to.x - from.x) > 8
          ? to.x > from.x
            ? 1
            : -1
          : b.side;
    if (b.pose.spin > 180) b.pose.spin -= 360;
    let beat = 0;
    // Now and then his eyes go somewhere else for a second.
    let glance = 0;
    let side: "queue" | "stranger" | "jury" = "queue";

    function aim(p: Pose, gaze: Gaze) {
      const at = b.at ?? to;
      const spot =
        gaze === "you"
          ? null
          : gaze === "free"
            ? glance > 0
              ? plan[side]
              : watch.current
            : plan[gaze];
      if (!spot) {
        p.turn = 0.1;
        p.lookX = 0;
        p.lookY = 0.1;
        return;
      }
      const s = plan.scale;
      const dx = spot.x - at.x - b.side * 45 * s;
      const dy = spot.y - at.y + 125 * s;
      p.turn = clamp(dx / (190 * s)) * b.side;
      p.lookX = clamp(dx / (120 * s)) * b.side;
      p.lookY = clamp(dy / (130 * s));
      p.nod = p.lookY * 0.6;
    }

    function goal(t: number): Pose {
      const p: Pose = { ...stand, ...routine.pose };
      if (routine.gaze) aim(p, routine.gaze);
      for (const [at, joints, gaze] of routine.cues ?? []) {
        if (t < at) break;
        if (gaze) aim(p, gaze);
        Object.assign(p, joints);
      }
      for (const [joint, a, z, size, hertz] of routine.shakes ?? [])
        if (t > a && t < z)
          p[joint] += Math.sin(((t - a) / 1000) * hertz * 2 * Math.PI) * size;
      // Under him is a hedgehog.
      if (dog.at === "queue" && !walks && p.hipY > -43) p.hipY = -43;
      return p;
    }

    function paint() {
      const { pose, at, face } = b;
      if (!at || !root.current) return;
      const all = draw(pose, beat);
      for (const part in all) {
        const el = parts.current[part as Part];
        if (el)
          for (const [name, value] of Object.entries(all[part as Part]))
            el.setAttribute(name, String(value));
      }
      const style = root.current.style;
      style.translate = `calc(var(--u) * ${at.x.toFixed(1)}) calc(var(--u) * ${at.y.toFixed(1)})`;
      style.scale = depth(plan, at.y).toFixed(3);
      style.zIndex = String(Math.round(at.y));
      flip.current?.setAttribute("transform", `scale(${face.toFixed(3)} 1)`);
      shadow.current?.setAttribute(
        "transform",
        `scale(${(1 - pose.hop / 90).toFixed(2)})`,
      );
    }

    if (still) {
      b.at = to;
      b.face = b.side;
      b.pose = goal(routine.still);
      for (const joint of joints) b.speed[joint] = 0;
      paint();
      return;
    }

    let blink = 1200 + Math.random() * 2500;
    let fidget = 2200 + Math.random() * 2500;
    let frame = 0;
    const begin = performance.now();
    let before = begin;

    const run = (now: number) => {
      const dt = Math.max(0, Math.min(48, now - before));
      const t = Math.max(0, now - begin);
      before = now;
      const p = goal(t);

      // The small things nobody asked him to do.
      blink -= dt;
      if (blink < 0 && p.lid > 0.5) p.lid = 0;
      if (blink < -110) blink = 1500 + Math.random() * 3500;
      if (dog.act === "wait") {
        glance -= dt;
        fidget -= dt;
        if (fidget < 0) {
          fidget = 2600 + Math.random() * 3600;
          const what = Math.random();
          if (what < 0.35) b.speed.earL += 900;
          else if (what < 0.5) b.speed.earR += 900;
          else {
            glance = 1100;
            side = what < 0.75 ? "queue" : what < 0.88 ? "stranger" : "jury";
          }
        }
        p.shoY += Math.sin(now / 520) * 0.9;
        p.headY += Math.sin(now / 520 - 0.6) * 1.1;
      }

      if (walks) {
        const far = Math.min(1, t / time);
        const eased = 0.6 * far + 0.4 * (0.5 - Math.cos(far * Math.PI) / 2);
        b.at = {
          x: from.x + (to.x - from.x) * eased,
          y: from.y + (to.y - from.y) * eased,
        };
        if (far < 1) {
          const back = (to.x - from.x) * b.side < -8 ? -1 : 1;
          const phase =
            ((eased * walk * cadence) / stride) * 2 * Math.PI * back;
          const hurry = dog.act === "reverse" ? 0.6 : 1;
          for (const [x, y, late] of paws) {
            p[x] += Math.cos(phase + late) * -19 * hurry;
            p[y] = Math.min(0, Math.sin(phase + late) * -17 * hurry);
            // The paws keep up with the ground, so no spring for them.
            b.pose[x] += (p[x] - b.pose[x]) * 0.6;
            b.pose[y] = p[y];
          }
          const bounce = Math.abs(Math.sin(phase)) * 7 * hurry;
          p.hipY -= bounce;
          p.shoY -= Math.abs(Math.sin(phase + 0.5)) * 7 * hurry;
          p.earL += bounce * 4;
          p.earR += bounce * 4;
          p.tag = Math.sin(phase) * 26;
          if (dog.act === "reverse") p.led = Math.sin(t / 90) > 0 ? 1 : 0;
        }
      } else b.at = to;

      for (let left = dt / 1000; left > 0; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        joints.forEach((joint, i) => {
          const [stiff, damp] = springs[i]!;
          b.speed[joint] +=
            ((p[joint] - b.pose[joint]) * stiff - b.speed[joint] * damp) * h;
          b.pose[joint] += b.speed[joint] * h;
        });
      }
      b.pose.led = p.led;
      // Turning round takes a moment, and in the middle he is very thin.
      b.face += (b.side - b.face) * Math.min(1, dt / 55);
      beat += (dt / 1000) * (8 + b.pose.wag * 0.45);
      paint();
      frame = requestAnimationFrame(run);
    };
    paint();
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [dog.act, dog.at, dog.ms, dog.n, dog.pose, plan, still, watch]);

  return (
    <svg
      ref={root}
      className="gc-dog"
      viewBox="-200 -250 400 300"
      aria-hidden="true"
    >
      <ellipse ref={shadow} rx="66" ry="9" fill="#2d2618" opacity="0.16" />
      <g ref={flip}>
        <DogBody
          parts={first}
          bind={bind as never}
          held={
            dog.holds && (
              <g transform="translate(0 9)">
                <Log long={dog.holds === "log" ? 236 : 74} />
              </g>
            )
          }
        />
      </g>
    </svg>
  );
});
