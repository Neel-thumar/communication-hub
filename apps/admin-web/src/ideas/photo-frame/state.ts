/**
 * The toy's rules. They copy the hub's: a file goes through sealed; it is
 * deleted as soon as every device that should have it has confirmed, or after
 * 14 days; after that it is a 410; too many waiting files is a 403. What a
 * device has saved, it keeps. Nothing here talks to the API.
 */
import {
  firstLook,
  place,
  sights,
  type Crop,
  type Look,
  type Thing,
} from "./map";
import { reply, type Key, type Mood, type Photo, type Topic } from "./replies";

export const LIMIT_DAYS = 14;
/** The hub counts bytes for the whole account; the toy counts to four. */
export const ROOM = 4;
/** With this many questions she stops asking and comes over. */
export const ENOUGH = 7;
const KEPT = 4;

export const people = ["frame", "jo", "ben"] as const;
export type Who = (typeof people)[number];
export const names: Record<Who, string> = {
  frame: "The frame",
  jo: "Aunt Jo",
  ben: "Ben",
};

export interface Parcel {
  readonly photo: Photo;
  readonly mb: string;
  readonly waiting: readonly Who[];
  readonly days: number;
  /** flying: on its way in. done: everyone has it, the ticket burns. */
  readonly stage: "flying" | "held" | "done";
  /** Somebody was away, and the caption has said so. */
  readonly stuck: boolean;
}

export interface Toy {
  readonly look: Look;
  readonly parcels: readonly Parcel[];
  readonly nextId: number;
  readonly frameOn: boolean;
  readonly crooked: boolean;
  /** The frame's own copies, newest last. */
  readonly saved: readonly Photo[];
  readonly showing: number | null;
  /** On the frame, but she hasn't said anything about it yet. */
  readonly unseen: Photo | null;
  readonly missed: Readonly<Record<Who, number>>;
  /** The last delivery, for the flight from the hub. */
  readonly delivery: { readonly n: number; readonly to: Who };
  readonly day: number;
  readonly noticed: readonly Topic[];
  readonly told: Readonly<Record<string, number>>;
  readonly sawCake: boolean;
  readonly says: string;
  readonly mood: Mood;
  readonly pressed: { readonly n: number; readonly key: Key } | null;
  readonly gone: boolean;
  /** How often each thing was poked: picks its line, restarts its hop. */
  readonly pokes: Readonly<Partial<Record<Thing, number>>>;
  readonly straightened: number;
  readonly caption: string;
  /** She has just said something, so the live line reads it out too. */
  readonly spoke: boolean;
}

const firstPhoto: Photo = {
  id: 1,
  crop: { x: 452, y: 850, w: 200 },
  look: firstLook,
  goose: false,
};

/** One picture is already on its way, so the page starts by showing how. */
export const start: Toy = {
  look: firstLook,
  parcels: [
    {
      photo: firstPhoto,
      mb: "1.6",
      waiting: people,
      days: 0,
      stage: "flying",
      stuck: false,
    },
  ],
  nextId: 2,
  frameOn: true,
  crooked: false,
  saved: [],
  showing: null,
  unseen: null,
  missed: { frame: 0, jo: 0, ben: 0 },
  delivery: { n: 0, to: "frame" },
  day: 1,
  noticed: [],
  told: {},
  sawCake: false,
  says: "Nothing new since Tuesday.",
  mood: "smug",
  pressed: null,
  gone: false,
  pokes: {},
  straightened: 0,
  spoke: false,
  caption:
    "The family is camping, Grandma is at home. Point the camera, tap whatever looks odd, and send her a picture.",
};

const reachable = (toy: Toy, who: Who) =>
  who === "frame" ? toy.frameOn : who === "ben" ? toy.look.benOn : true;

/** The oldest file that somebody can collect now, and who. */
function nextPickup(toy: Toy): { parcel: Parcel; who: Who } | null {
  for (const parcel of toy.parcels) {
    if (parcel.stage !== "held") continue;
    const who = parcel.waiting.find((w) => reachable(toy, w));
    if (who) return { parcel, who };
  }
  return null;
}

const leaving = (toy: Toy) => !toy.gone && toy.noticed.length >= ENOUGH;

export const busy = (toy: Toy): boolean =>
  toy.unseen !== null ||
  toy.parcels.some((p) => p.stage !== "held") ||
  nextPickup(toy) !== null ||
  leaving(toy);

const list = (who: readonly Who[]) => {
  const all = who.map((w) => names[w]);
  return all.length < 2
    ? (all[0] ?? "")
    : `${all.slice(0, -1).join(", ")} and ${all.at(-1)!.replace(/^The/, "the")}`;
};

const absent = (who: readonly Who[]) =>
  who.length === 1
    ? who[0] === "frame"
      ? "The frame is unplugged"
      : "Ben’s phone is off"
    : "The frame is unplugged and Ben’s phone is off";

const swap = (toy: Toy, id: number, next: Parcel) =>
  toy.parcels.map((p) => (p.photo.id === id ? next : p));

/** What she did about the last picture, for the summary. */
const verdict = (toy: Toy, photo: Photo) =>
  toy.gone
    ? photo.look.granHere &&
      sights(photo.crop, photo.look).some((s) => s.thing === "gran")
      ? "Grandma’s wall now has Grandma on it. "
      : "Nobody is home, and the frame collected it anyway. "
    : toy.pressed?.key === "heart"
      ? "Grandma pressed the heart. "
      : "Grandma pressed “Ring me”. ";

function collect(toy: Toy, parcel: Parcel, who: Who): Toy {
  const { photo } = parcel;
  const waiting = parcel.waiting.filter((w) => w !== who);
  const done = waiting.length === 0;
  let next: Toy = {
    ...toy,
    delivery: { n: toy.delivery.n + 1, to: who },
    parcels: swap(toy, photo.id, {
      ...parcel,
      waiting,
      stage: done ? "done" : "held",
    }),
  };
  if (who === "frame")
    next = {
      ...next,
      saved: [...toy.saved, photo].slice(-KEPT),
      showing: photo.id,
      unseen: toy.gone ? null : photo,
    };
  // The picture that arrives by itself at the start explains itself.
  if (photo.id === 1) return next;
  if (done)
    return {
      ...next,
      caption: `${parcel.stuck ? "" : verdict(next, photo)}All three have the file, so the hub deleted it at once.`,
    };
  if (!waiting.some((w) => reachable(next, w))) {
    const has = people.filter((w) => !waiting.includes(w));
    return {
      ...next,
      parcels: next.parcels.map((p) =>
        p.photo.id === photo.id ? { ...p, stuck: true } : p,
      ),
      caption: `${list(has)} ${has.length > 1 ? "have" : "has"} it. ${absent(waiting)}, so the file waits at the hub, for ${LIMIT_DAYS} days at most.`,
    };
  }
  return next;
}

function react(toy: Toy, photo: Photo): Toy {
  const said = reply(photo, toy);
  return {
    ...toy,
    unseen: null,
    spoke: photo.id !== 1,
    says: said.says,
    mood: said.mood,
    pressed: { n: (toy.pressed?.n ?? 0) + 1, key: said.key },
    told: { ...toy.told, [said.kind]: (toy.told[said.kind] ?? 0) + 1 },
    noticed: said.topic ? [...toy.noticed, said.topic] : toy.noticed,
    sawCake:
      toy.sawCake ||
      (photo.look.cake === 0 &&
        sights(photo.crop, photo.look).some((s) => s.thing === "table")),
  };
}

const leave = (toy: Toy): Toy => ({
  ...toy,
  gone: true,
  pressed: null,
  // She sorts out everything she can reach.
  look: {
    ...toy.look,
    granHere: true,
    goose: 0,
    fire: 0,
    ice: 3,
    tentUp: true,
    ronUnder: false,
  },
  caption: `That’s ${ENOUGH} things to ask about, too many for the phone. Grandma has put her coat on. Look for her in the picture.`,
});

function step(toy: Toy): Toy {
  const flying = toy.parcels.find((p) => p.stage === "flying");
  if (flying)
    return {
      ...toy,
      parcels: swap(toy, flying.photo.id, { ...flying, stage: "held" }),
    };
  if (toy.unseen) return react(toy, toy.unseen);
  const pickup = nextPickup(toy);
  if (pickup) return collect(toy, pickup.parcel, pickup.who);
  if (toy.parcels.some((p) => p.stage === "done"))
    return { ...toy, parcels: toy.parcels.filter((p) => p.stage !== "done") };
  return leaving(toy) ? leave(toy) : toy;
}

/** Milliseconds until the next step. */
export function pace(toy: Toy): number {
  const queue = toy.parcels.filter((p) => p.stage !== "done").length;
  const rush = queue > 1 && nextPickup(toy) !== null ? 0.5 : 1;
  if (toy.parcels.some((p) => p.stage === "flying")) return 800 * rush;
  if (toy.unseen) return 750 * rush;
  if (nextPickup(toy)) return 750 * rush;
  if (toy.parcels.some((p) => p.stage === "done")) return 1500;
  return 2200;
}

export type Action =
  | { readonly type: "step" }
  | { readonly type: "reset" }
  | { readonly type: "shoot"; readonly crop: Crop; readonly now: boolean }
  | { readonly type: "poke"; readonly thing: Thing; readonly now: boolean }
  | { readonly type: "show"; readonly id: number; readonly now: boolean }
  | {
      readonly type: "hoover" | "ben" | "week" | "nudge";
      readonly now: boolean;
    };

/** The click has consequences at the campsite too. */
function startled(toy: Toy, crop: Crop): Look {
  const { look } = toy;
  const falls = look.tentUp && !toy.gone;
  const moves =
    crop.w <= place("gnome", look).near &&
    sights(crop, look).some((s) => s.thing === "gnome");
  // The same object means the big drawing doesn't have to render again.
  if (look.goose !== 3 && !falls && !moves) return look;
  return {
    ...look,
    goose: look.goose === 3 ? 0 : look.goose,
    tentUp: look.tentUp && !falls,
    gnome: moves ? cycle(look.gnome, 2) : look.gnome,
  };
}

function shoot(toy: Toy, crop: Crop): Toy {
  if (toy.parcels.filter((p) => p.stage !== "done").length >= ROOM)
    return {
      ...toy,
      caption: toy.parcels.some((p) => p.stage === "held" && !nextPickup(toy))
        ? "403. Too many files are waiting to be collected. Turn on whatever is off, or let two weeks go by."
        : "403. Too many files are waiting. Give them a second to be collected.",
    };
  const goose = toy.look.goose === 3;
  const photo: Photo = { id: toy.nextId, crop, look: toy.look, goose };
  const mb = (0.7 + crop.w / 200 + (goose ? 0.4 : 0)).toFixed(1);
  return {
    ...toy,
    nextId: toy.nextId + 1,
    parcels: [
      ...toy.parcels,
      { photo, mb, waiting: people, days: 0, stage: "flying", stuck: false },
    ],
    look: startled(toy, crop),
    caption: `Sealed on the phone, then sent. The hub sees ${mb} MB from you, for three devices. Not what’s in it.`,
  };
}

const cycle = <T extends number>(value: T, last: T) =>
  (value === last ? 0 : value + 1) as T;

/** Everyone at the campsite has an answer to being tapped. */
function poke(toy: Toy, thing: Thing): Toy {
  const n = toy.pokes[thing] ?? 0;
  const { look } = toy;
  const pick = (...lines: string[]) => lines[n % lines.length]!;
  const change = (caption: string, next: Partial<Look> = {}): Toy => ({
    ...toy,
    look: { ...look, ...next },
    pokes: { ...toy.pokes, [thing]: n + 1 },
    caption,
  });
  switch (thing) {
    case "gull":
      return change(
        pick(
          "The gull has a sausage and no regrets.",
          "Dad had six sausages. He is still counting five.",
        ),
      );
    case "monster":
      return look.monster
        ? change(
            pick(
              "She holds perfectly still for the camera. She’s done this before.",
              "She turns her good side to you.",
            ),
          )
        : change("The bubbles stop. Then the rest of her comes up.", {
            monster: true,
          });
    case "raft":
      return change(
        pick(
          "The twins: “It’s not a tablecloth, it’s a sail.”",
          "The twins: “Grandma said we could.” Grandma did not.",
          "The twins: “It has a gravy stain. That’s how we find north.”",
        ),
      );
    case "ron":
      return look.ronUnder
        ? change("Uncle Ron comes up for air. Still no trunks.", {
            ronUnder: false,
          })
        : change("Uncle Ron would rather be under water right now.", {
            ronUnder: true,
          });
    case "duck": {
      const near = look.duckFar;
      return change(
        near
          ? "The duck swims past Uncle Ron. Slowly."
          : "The duck swims off. Uncle Ron can’t really follow.",
        { duckFar: !near },
      );
    }
    case "car": {
      const car = cycle(look.car, 2);
      return change(
        [
          "Dad has pulled the car out. A bit. It’s rolling again.",
          "The car goes in a little further. Dad: “It’s fine. It’s parked.”",
          "Only the roof now. A frog has moved in.",
        ][car]!,
        { car },
      );
    }
    case "jumper":
      return change(
        pick(
          "Hand-knitted, size “you’ll grow”. It kept a bear away last night.",
          "Ben says it’s only drying. It has been drying since Easter.",
        ),
      );
    case "caravan":
      return change(
        pick(
          "The curtain moves. Somebody in there is having the last biscuits.",
          "“Occupied!” says the caravan.",
        ),
      );
    case "arthur": {
      if (look.ice === 3)
        return change(
          "Grandpa Arthur is having a salad. He looks at it. It looks at him.",
        );
      const ice = cycle(look.ice, 2 as Look["ice"]);
      return change(
        [
          "Grandpa Arthur has found a new cone. “My first one today.”",
          "Grandpa Arthur: “Two more, please. For balance.”",
          "It was not for balance.",
        ][ice]!,
        { ice },
      );
    }
    case "dad": {
      if (toy.gone)
        return change("Dad is allowed to hold the tongs. Only the tongs.");
      const fire = cycle(look.fire, 3);
      return change(
        [
          "Dad has put it out. With the lemonade.",
          "Dad: “It’s meant to smoke.”",
          "Dad: “That’s flavour.”",
          "Dad had eyebrows a moment ago.",
        ][fire]!,
        { fire },
      );
    }
    case "tent":
      return look.tentUp
        ? change(
            toy.gone
              ? "The tent stands. Grandma used one peg and a look."
              : "Aunt Jo: “Nobody move. Nobody take a picture.”",
          )
        : change("Aunt Jo has the tent up! It won’t survive a loud noise.", {
            tentUp: true,
          });
    case "table": {
      const cake = cycle(look.cake, 3);
      return change(
        [
          "Somebody brought a second cake. The dog can’t believe its luck.",
          "The dog has tasted the cake. Only to check.",
          "The dog has checked again.",
          "The cake is fine, says the dog. The cake is gone.",
        ][cake]!,
        { cake },
      );
    }
    case "ben":
      return ben(change(""));
    case "goose": {
      if (look.goose === 3)
        return change(
          "It’s in front of your camera now. Take the picture and it will leave.",
        );
      const goose = (look.goose + 1) as Look["goose"];
      return change(
        [
          "",
          "The goose has seen you.",
          "The goose is walking towards you.",
          "The goose is now in front of your camera.",
        ][goose]!,
        { goose },
      );
    }
    case "gran":
      return change(
        pick(
          "Grandma: “Stand up straight, all of you. And go again.”",
          "Grandma: “I like this goose. We understand each other.”",
          "Grandma: “Is the frame still on? Then keep sending. I’ll look when I’m home.”",
        ),
      );
    case "gnome":
      return change(
        pick(
          "He doesn’t move. He’s a gnome. Obviously.",
          "Still a gnome. Nothing to see here.",
        ),
      );
  }
}

/** Turning something on: what waited comes now, what ran out never will. */
function back(toy: Toy, who: "frame" | "ben", hello: string): Toy {
  const n = toy.missed[who];
  const waits = toy.parcels.filter((p) => p.waiting.includes(who)).length;
  const lost =
    n === 0
      ? ""
      : ` ${n === 1 ? "One file is" : `${n} files are`} gone for good: 410. Somebody has to send ${n === 1 ? "it" : "them"} again.`;
  return {
    ...toy,
    missed: { ...toy.missed, [who]: 0 },
    caption: `${hello}${waits > 0 ? ` ${waits === 1 ? "One file was" : `${waits} files were`} waiting, and it goes to get ${waits === 1 ? "it" : "them"}.` : n === 0 ? " Nothing was waiting." : ""}${lost}`,
  };
}

function ben(toy: Toy): Toy {
  const benOn = !toy.look.benOn;
  const next = { ...toy, look: { ...toy.look, benOn } };
  return benOn
    ? back(next, "ben", "Ben’s phone is on again.")
    : {
        ...next,
        caption:
          "Ben’s phone is off, and so is Ben. New files will wait for him at the hub.",
      };
}

function hoover(toy: Toy): Toy {
  const frameOn = !toy.frameOn;
  if (frameOn)
    return back({ ...toy, frameOn }, "frame", "The frame is plugged in again.");
  return {
    ...toy,
    frameOn,
    crooked: true,
    spoke: !toy.gone,
    says: toy.gone ? toy.says : "One moment, dear. Crumbs.",
    mood: toy.gone ? toy.mood : "smug",
    caption:
      "One socket, and the hoover needs it. The frame is dark and hangs crooked. New files will wait for it at the hub.",
  };
}

function week(before: Toy): Toy {
  // Whoever is on collects long before a week is over.
  const toy = settle(before);
  const parcels = toy.parcels.map((p) =>
    p.stage === "held" ? { ...p, days: p.days + 7 } : p,
  );
  const late = parcels.filter(
    (p) => p.stage === "held" && p.days >= LIMIT_DAYS,
  );
  const left = parcels.filter((p) => !late.includes(p));
  const missed = { ...toy.missed };
  for (const p of late) for (const who of p.waiting) missed[who] += 1;
  const waiting = left.filter((p) => p.stage === "held").length;
  const losers = people.filter((who) =>
    late.some((p) => p.waiting.includes(who)),
  );
  return {
    ...toy,
    day: toy.day + 7,
    parcels: left,
    missed,
    caption:
      late.length > 0
        ? `Two weeks are up. The hub deleted ${late.length === 1 ? "the file" : `${late.length} files`}, collected or not. ${list(losers)} missed ${late.length === 1 ? "it" : "them"}.`
        : waiting > 0
          ? `A week goes by. ${waiting === 1 ? "One file is" : `${waiting} files are`} still waiting. One more week and the hub deletes ${waiting === 1 ? "it" : "them"}.`
          : toy.gone
            ? "A week goes by. Grandma is still at the lake. She has a chair there now."
            : "A week goes by. The hub has nothing left to delete. The pictures are still on the frame, and the jumper got longer.",
  };
}

function nudge(toy: Toy): Toy {
  const crooked = !toy.crooked;
  const straightened = toy.straightened + (crooked ? 0 : 1);
  if (toy.gone)
    return {
      ...toy,
      crooked,
      straightened,
      caption: crooked
        ? "Crooked. Grandma, a hundred miles away, puts her cup down."
        : "Straight again. She’ll never know.",
    };
  return {
    ...toy,
    crooked,
    straightened,
    spoke: true,
    mood: crooked ? "suspicious" : "smug",
    says: crooked
      ? "Who did that?"
      : straightened === 1
        ? "Thank you. That was driving me mad."
        : "A little to the left. There.",
    caption: crooked
      ? "You tipped the frame. She noticed."
      : "The frame hangs straight again.",
  };
}

function show(toy: Toy, id: number): Toy {
  if (!toy.saved.some((p) => p.id === id)) return toy;
  if (!toy.frameOn)
    return {
      ...toy,
      caption:
        "The frame has it saved, but it’s unplugged. The hoover is winning.",
    };
  const waits = toy.parcels.some((p) => p.photo.id === id);
  return {
    ...toy,
    showing: id,
    caption: waits
      ? "This is the frame’s own copy. The sealed file is still at the hub, for whoever is missing."
      : "This is the frame’s own copy. The hub deleted the file, so nobody can get it there again.",
  };
}

function act(
  toy: Toy,
  action: Exclude<Action, { type: "step" | "reset" }>,
): Toy {
  switch (action.type) {
    case "shoot":
      return shoot(toy, action.crop);
    case "poke":
      return poke(toy, action.thing);
    case "show":
      return show(toy, action.id);
    case "hoover":
      return hoover(toy);
    case "ben":
      return ben(toy);
    case "week":
      return week(toy);
    case "nudge":
      return nudge(toy);
  }
}

/** Reduced motion and pause: no steps will come, so finish the job here. */
export function settle(toy: Toy): Toy {
  let next = toy;
  for (let i = 0; i < 60 && busy(next); i++) next = step(next);
  return next;
}

export function play(toy: Toy, action: Action): Toy {
  if (action.type === "step") return step(toy);
  if (action.type === "reset")
    return {
      ...start,
      parcels: [],
      caption:
        "First day of the holiday again. The goose has forgotten everything.",
    };
  const next = act({ ...toy, spoke: false }, action);
  return action.now ? settle(next) : next;
}
