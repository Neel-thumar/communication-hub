import { memo, useLayoutEffect, useRef } from "react";
import { ROWS, type Side } from "./game";
import type { Disc as DiscState } from "./game-lobby-state";

type Place = DiscState["at"];
interface Pose {
  /** In cells, from the top left cell of the board. */
  x: number;
  y: number;
  turn: number;
  /** 1 is upright, less is lying down. */
  flat: number;
}

const HELD = -1.27; // where a hand lets go
const fraction = (n: number) => n - Math.floor(n);
/** Always the same spot for the same disc, so a mess stays put. */
const chance = (id: number, salt: number) =>
  fraction(Math.sin(id * 12.9898 + salt * 78.233) * 43758.5453);

function pose(id: number, at: Place, oldest: boolean): Pose {
  if (typeof at === "object")
    return { x: at.col, y: ROWS - 1 - at.row, turn: 0, flat: 1 };
  // The first disc of the game has a better place than the floor.
  if (oldest) return { x: 2.06, y: -3.57, turn: -5, flat: 0.34 };
  return {
    x: chance(id, 1) * 6.2,
    y: 5.95 + chance(id, 2) * 0.5,
    turn: chance(id, 3) * 24 - 12,
    flat: 0.36 + chance(id, 4) * 0.12,
  };
}

/** --spread is 0 on a phone and more where the floor is wider. */
const css = ({ x, y, turn, flat }: Pose, spread = 0) =>
  `translate(calc(${x * 100}% + ${spread.toFixed(3)} * var(--spread)), ${y * 100}%) rotate(${turn}deg) scaleY(${flat})`;

function drop(from: number, to: Pose): [Keyframe[], number] {
  const height = Math.max(0.6, to.y - from);
  const at = (y: number, offset: number, easing?: string): Keyframe => ({
    transform: css({ ...to, y }),
    offset,
    ...(easing && { easing }),
  });
  const fall = "cubic-bezier(0.45, 0, 0.9, 0.55)";
  const rise = "cubic-bezier(0.2, 0.6, 0.6, 1)";
  const bounce = Math.min(0.3, height * 0.05);
  return [
    [
      at(from, 0, fall),
      at(to.y, 0.66, rise),
      at(to.y - bounce, 0.82, fall),
      at(to.y, 1),
    ],
    240 + Math.sqrt(height) * 130,
  ];
}

/** Up, over, down, and two small jumps before it lies still. */
function fly(id: number, from: Pose, to: Pose, spread: number) {
  const frames: Keyframe[] = [];
  const peak = Math.min(from.y, to.y) - 1.2 - chance(id, 5) * 2.4;
  const spins = 2 + Math.floor(chance(id, 6) * 3);
  const land = 0.68;
  const top = 0.24;
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const along = Math.min(1, t / 0.86);
    const y =
      t < top
        ? from.y + (peak - from.y) * (1 - (1 - t / top) ** 2)
        : t < land
          ? peak + (to.y - peak) * ((t - top) / (land - top)) ** 2
          : to.y -
            Math.abs(Math.sin(((t - land) / (1 - land)) * Math.PI * 2)) *
              0.55 *
              (1 - t) *
              3;
    const spin = Math.min(1, t / land);
    frames.push({
      transform: css(
        {
          x: from.x + (to.x - from.x) * along,
          y,
          turn: from.turn + (to.turn + 360 - from.turn) * along,
          flat: Math.max(
            0.12,
            Math.abs(Math.cos(spin * spins * Math.PI)) * (1 - spin) +
              to.flat * spin,
          ),
        },
        spread * along,
      ),
    });
  }
  return frames;
}

function Piece({
  id,
  by,
  at,
  oldest,
  still,
}: {
  id: number;
  by: Side;
  at: Place;
  oldest: boolean;
  still: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const was = useRef<Pose | null>(null);
  const to = pose(id, at, oldest);
  const lying = typeof at === "string" && !oldest;
  const spread = lying ? chance(id, 9) : 0;
  const key = css(to, spread);

  useLayoutEffect(() => {
    const el = ref.current;
    const from = was.current;
    was.current = to;
    // The first time on the page the game is already going on.
    if (!el?.animate || still || (from === null && id <= 10 && id > 0)) return;
    if (from && css(from) === css(to)) return;
    let frames: Keyframe[];
    let duration: number;
    let delay = 0;
    if (typeof at === "string") {
      if (!from) return;
      frames = fly(id, from, to, spread);
      duration = 1150 + chance(id, 7) * 550;
      delay = 90 + chance(id, 8) * 90;
    } else {
      [frames, duration] = drop(HELD, to);
      if (from) {
        // Back from the floor: first up to its column, then down again.
        const up = 0.42;
        frames = [
          { transform: css(from, from.y > 5 ? chance(id, 9) : 0), offset: 0 },
          ...frames.map((f) => ({
            ...f,
            offset: up + (f.offset as number) * (1 - up),
          })),
        ];
        frames[0]!.easing = "cubic-bezier(0.2, 0.7, 0.3, 1)";
        duration = duration / (1 - up);
      }
    }
    // Never cancelled: a later one simply wins, and all of them end at rest.
    el.animate(frames, { duration, delay, fill: "backwards" });
    // `key` says everything about where it lies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <span
      ref={ref}
      className="gl-disc"
      data-by={by}
      style={{ transform: key, zIndex: lying ? Math.round(to.y * 100) : 0 }}
    />
  );
}

export const Disc = memo(Piece);

/** A move the rules threw out: it hits the rim and is gone. */
export function Rejected({ by, col }: { by: Side; col: number }) {
  return (
    <span
      className="gl-disc gl-bounced"
      data-by={by}
      style={{ transform: `translate(${col * 100}%, ${HELD * 100}%)` }}
    >
      <span className="gl-disc" data-by={by} />
    </span>
  );
}
