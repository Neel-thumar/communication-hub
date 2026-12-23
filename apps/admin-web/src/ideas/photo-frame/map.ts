/**
 * Where everything stands at the campsite, in scene units (1100 x 1000), and
 * what a crop of it contains. The drawing, the viewfinder, the photos and
 * grandma's replies all use these numbers, so they can't disagree.
 */
export const SCENE = { w: 1100, h: 1000 } as const;
export const LENS = { min: 180, max: 620, thumb: 560 } as const;

/** What can differ between two photos of the same spot. */
export interface Look {
  /** Smoke, flames, no eyebrows. 0 is a cold grill. */
  readonly fire: 0 | 1 | 2 | 3;
  /** Slices the dog has had; 3 is all of it. */
  readonly cake: 0 | 1 | 2 | 3;
  /** How far the car is in. */
  readonly car: 0 | 1 | 2;
  /** Three scoops, five, on his hat, and (once grandma is there) a salad. */
  readonly ice: 0 | 1 | 2 | 3;
  readonly tentUp: boolean;
  readonly ronUnder: boolean;
  readonly duckFar: boolean;
  /** How angry; at 3 it is in front of your lens. */
  readonly goose: 0 | 1 | 2 | 3;
  readonly gnome: 0 | 1 | 2;
  readonly monster: boolean;
  /** Ben's phone, so also Ben. */
  readonly benOn: boolean;
  readonly granHere: boolean;
}

export const firstLook: Look = {
  fire: 1,
  cake: 0,
  car: 0,
  ice: 0,
  tentUp: false,
  ronUnder: false,
  duckFar: false,
  goose: 0,
  gnome: 0,
  monster: false,
  benOn: true,
  granHere: false,
};

export type Box = readonly [x: number, y: number, w: number, h: number];
export interface Crop {
  readonly x: number;
  readonly y: number;
  /** The height is always three quarters of it. */
  readonly w: number;
}

export type Thing =
  | "monster"
  | "gull"
  | "raft"
  | "ron"
  | "duck"
  | "car"
  | "jumper"
  | "caravan"
  | "arthur"
  | "dad"
  | "tent"
  | "table"
  | "ben"
  | "goose"
  | "gran"
  | "gnome";

interface Place {
  /** As it is called in "In the picture". */
  readonly name: string;
  readonly box: Box | null;
  /** People don't like losing this part. */
  readonly head?: Box;
  /** Widest crop at which grandma can still make it out. */
  readonly near: number;
}

const gnomeSpots: readonly Box[] = [
  [1024, 322, 34, 52],
  [30, 516, 34, 52],
  [704, 566, 34, 52],
];

/** Back to front: also the order of drawing and, reversed, of tapping. */
export const order: readonly Thing[] = [
  "gull",
  "monster",
  "raft",
  "ron",
  "duck",
  "car",
  "jumper",
  "arthur",
  "caravan",
  "gnome",
  "dad",
  "tent",
  "ben",
  "table",
  "goose",
  "gran",
];

export function place(thing: Thing, look: Look): Place {
  switch (thing) {
    case "gull":
      return {
        name: "a gull with a sausage",
        box: [560, 96, 110, 70],
        near: 420,
      };
    case "monster":
      return {
        name: look.monster ? "something large in the lake" : "some bubbles",
        box: look.monster ? [770, 338, 170, 120] : [806, 424, 70, 34],
        near: look.monster ? 520 : 300,
      };
    case "raft":
      return { name: "the twins’ raft", box: [92, 322, 220, 196], near: 500 };
    case "ron":
      return look.ronUnder
        ? { name: "Uncle Ron’s snorkel", box: [420, 440, 80, 50], near: 360 }
        : {
            name: "Uncle Ron",
            box: [392, 386, 136, 108],
            head: [434, 392, 52, 50],
            near: 460,
          };
    case "duck":
      return {
        name: "a duck in swimming trunks",
        box: look.duckFar ? [650, 396, 80, 66] : [548, 440, 80, 66],
        near: 440,
      };
    case "car":
      return {
        name: "the car",
        box: look.car === 2 ? [846, 520, 210, 70] : [836, 476, 224, 130],
        near: 520,
      };
    case "jumper":
      return { name: "a jumper on a pole", box: [196, 520, 96, 96], near: 420 };
    case "caravan":
      return { name: "the caravan", box: [36, 606, 300, 196], near: 520 };
    case "arthur":
      return {
        name: "Grandpa Arthur",
        box: [318, 600, 96, 200],
        head: [334, 622, 58, 56],
        near: 460,
      };
    case "dad":
      return {
        name: "Dad at the grill",
        box: [462, 610, 216, 196],
        head: [480, 624, 64, 62],
        near: 500,
      };
    case "tent":
      return {
        name: look.tentUp ? "Aunt Jo and her tent" : "Aunt Jo, under her tent",
        box: look.tentUp ? [736, 612, 250, 168] : [736, 668, 260, 112],
        near: 520,
      };
    case "ben":
      return {
        name: "Cousin Ben",
        box: [752, 806, 330, 164],
        head: [800, 832, 58, 56],
        near: 520,
      };
    case "table":
      return {
        name: "the dog and the cake",
        box: [96, 820, 300, 158],
        near: 500,
      };
    case "goose":
      return {
        name: "the goose",
        // From here on grandma has it under her arm.
        box: look.granHere ? null : [496, 836, 126, 132],
        near: 500,
      };
    case "gran":
      return {
        name: "Grandma",
        box: look.granHere ? [470, 800, 176, 180] : null,
        head: [532, 806, 66, 62],
        near: 520,
      };
    case "gnome":
      return {
        name: "a garden gnome",
        box: gnomeSpots[look.gnome]!,
        near: 270,
      };
  }
}

/** Ben's upper arm. Read it only from close by. */
export const TATTOO = { box: [868, 868, 42, 34] as Box, near: 320 } as const;

const height = (crop: Crop) => crop.w * 0.75;

export function clampCrop(crop: Crop): Crop {
  const w = Math.min(LENS.max, Math.max(LENS.min, crop.w));
  return {
    w,
    x: Math.min(SCENE.w - w, Math.max(0, crop.x)),
    y: Math.min(SCENE.h - w * 0.75, Math.max(0, crop.y)),
  };
}

/** The same lens, pointed at the middle of a box. */
export const centred = ([x, y, w, h]: Box, lens: number): Crop =>
  clampCrop({ w: lens, x: x + w / 2 - lens / 2, y: y + h / 2 - lens * 0.375 });

/** How much of the box is in the crop, 0 to 1. */
export function cover([x, y, w, h]: Box, crop: Crop): number {
  const across = Math.min(x + w, crop.x + crop.w) - Math.max(x, crop.x);
  const down = Math.min(y + h, crop.y + height(crop)) - Math.max(y, crop.y);
  return across <= 0 || down <= 0 ? 0 : (across * down) / (w * h);
}

export interface Sight {
  readonly thing: Thing;
  /** "part": enough to recognise. */
  readonly how: "whole" | "part" | "headless";
  /** Close enough for grandma. */
  readonly near: boolean;
  /** Bigger and more central is higher. */
  readonly weight: number;
}

/** Everything recognisable in the crop, the most prominent first. */
export function sights(crop: Crop, look: Look): Sight[] {
  const found: Sight[] = [];
  for (const thing of order) {
    const { box, head, near } = place(thing, look);
    if (!box) continue;
    const share = cover(box, crop);
    if (share < 0.3) continue;
    const headless = head !== undefined && cover(head, crop) < 0.35;
    const dx = (box[0] + box[2] / 2 - crop.x - crop.w / 2) / crop.w;
    const dy = (box[1] + box[3] / 2 - crop.y - height(crop) / 2) / height(crop);
    found.push({
      thing,
      how: headless ? "headless" : share > 0.85 ? "whole" : "part",
      near: crop.w <= near,
      weight: share - Math.hypot(dx, dy),
    });
  }
  return found.sort((a, b) => b.weight - a.weight);
}

export const inFocus = (crop: Crop, look: Look) => {
  const seen = sights(crop, look)
    .slice(0, 3)
    .map(({ thing, how, near }) => {
      const { name } = place(thing, look);
      if (thing === "gnome" && !near) return "something small with a red hat";
      if (how === "headless") return `${name}, minus the head`;
      return how === "part" ? `half of ${name}` : name;
    });
  if (seen.length === 0) {
    const middle = crop.y + height(crop) / 2;
    return middle < 250 ? "sky" : middle < 560 ? "water" : "grass";
  }
  return seen.join("; ");
};

/** What a tap at this point hits; small things come before large ones. */
export function hit(x: number, y: number, look: Look): Thing | null {
  let best: Thing | null = null;
  let area = Infinity;
  for (const thing of order) {
    const { box } = place(thing, look);
    if (!box) continue;
    const [bx, by, w, h] = box;
    // Fingers are bigger than gnomes.
    const pad = Math.max(0, 34 - w / 2);
    const inside =
      x > bx - pad && x < bx + w + pad && y > by - pad && y < by + h + pad;
    if (inside && w * h <= area) {
      best = thing;
      area = w * h;
    }
  }
  return best;
}
