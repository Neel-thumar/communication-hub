/**
 * The rules, without any picture. A boat posts its position to a channel; a
 * channel keeps its newest messages and drops the rest; calls wait in the
 * channel until the boat reads on from its cursor. The hub reports nothing
 * about a quiet boat. "Quiet" is worked out here, on the chart's side, from
 * the time of the last message. Nothing in this file talks to the API.
 */
import { berths, lairs, latOf, lonOf, route, W, type Point } from "./chart";
import { boats, courses, fleet, gossip, type BoatId } from "./fleet";

export const KEEPS = 30; // the hub's own default
/** One step is ten seconds at sea and one second here. */
export const SECONDS = 10;
/** A round fog, so that it covers the same boats on a turned chart. */
export const FOG = 104;

/** East of here the wind breathes in, west of it he blows. */
export const TURN = 700;

export type Order = "home" | "out";
export interface Message {
  readonly seq: number;
  /** The boat it comes from or, for a call, the one it is meant for. */
  readonly boat: BoatId | "all";
  readonly order?: Order;
  readonly x: number;
  readonly y: number;
  /** When it happened, by the boat's clock. */
  readonly at: number;
  /** Written down in the fog and posted afterwards. */
  readonly late: boolean;
}

export interface Ship {
  readonly id: BoatId;
  /** Where it really is. The chart only knows `last`. */
  readonly at: Point;
  readonly west: boolean;
  /** On a turned chart, south is to the left. */
  readonly south: boolean;
  readonly mode: "course" | "home" | "moored" | "back";
  /** Place in its round. */
  readonly s: number;
  readonly way: readonly Point[];
  /** Steps into its secret; null when there is nothing to hide. */
  readonly secret: number | null;
  readonly last: Point;
  readonly lastAt: number;
  readonly book: readonly { readonly p: Point; readonly at: number }[];
  /** It has read everything up to here. */
  readonly cursor: number;
  readonly fogs: number;
  /** Heard the call, isn't ready yet. */
  readonly dawdles: number;
  readonly by: "you" | "admiral";
}

export interface Bubble {
  readonly id: number;
  readonly boat: BoatId;
  readonly text: string;
  readonly at: Point;
  readonly until: number;
}

export interface Sea {
  readonly t: number;
  readonly seq: number;
  readonly ships: Readonly<Record<BoatId, Ship>>;
  readonly own: Readonly<Record<BoatId, readonly Message[]>>;
  readonly shared: readonly Message[];
  readonly oneForAll: boolean;
  readonly sharedSince: number;
  readonly logBooks: boolean;
  /** Steps of silence before the chart gets worried. */
  readonly worry: number;
  readonly fog: Point;
  readonly wind: { readonly dx: number; readonly left: number } | null;
  readonly blows: number;
  readonly picked: BoatId;
  readonly bubbles: readonly Bubble[];
  readonly said: number;
  readonly lair: number;
  readonly hidden: number;
  readonly caption: string;
  /** Things you did that still have to show their result, once each. */
  readonly owes: {
    readonly quiet: boolean;
    /** How many returning boats are still worth a sentence. */
    readonly back: number;
    readonly all: boolean;
    readonly heard: readonly BoatId[];
  };
}

const ids = fleet.map((b) => b.id);
const each = <T>(make: (id: BoatId) => T) =>
  Object.fromEntries(ids.map((id) => [id, make(id)])) as Record<BoatId, T>;

export const inFog = (fog: Point, p: Point) =>
  Math.hypot(p.x - fog.x, p.y - fog.y) < FOG;
/** The submarine needs no fog. It goes under now and then. */
export const dives = (sea: Sea, id: BoatId) =>
  id === "nobody" && sea.ships.nobody.mode === "course" && sea.t % 40 > 29;
export const cutOff = (sea: Sea, id: BoatId) =>
  inFog(sea.fog, sea.ships[id].at) || dives(sea, id);

export const quietFor = (sea: Sea, id: BoatId) => sea.t - sea.ships[id].lastAt;
/** The chart's own decision. The hub never says this. */
export const isLost = (sea: Sea, id: BoatId) => quietFor(sea, id) >= sea.worry;

export const clock = (t: number) => {
  const s = 14 * 3600 + t * SECONDS;
  return [s / 3600, (s / 60) % 60, s % 60]
    .map((n) => String(Math.floor(n)).padStart(2, "0"))
    .join(":");
};
export const span = (steps: number) => {
  const s = steps * SECONDS;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const channel = (sea: Sea, id: BoatId) =>
  sea.oneForAll ? sea.shared : sea.own[id];
/** What the channel still has from this boat, oldest first. */
export const dots = (sea: Sea, id: BoatId) =>
  channel(sea, id).filter((m) => m.boat === id && !m.order);
/** A call that is in the channel and not read yet. */
export const waiting = (sea: Sea, id: BoatId) =>
  channel(sea, id).findLast(
    (m) =>
      m.order &&
      (m.boat === id || m.boat === "all") &&
      m.seq > sea.ships[id].cursor,
  )?.order ?? null;
/** The last thing it was told, heard or not. */
export const told = (sea: Sea, id: BoatId): Order =>
  waiting(sea, id) ??
  (["home", "moored"].includes(sea.ships[id].mode) ? "home" : "out");

/** What the newest dot really is: one small message. */
export const payload = (sea: Sea, id: BoatId) => {
  const { last, lastAt } = sea.ships[id];
  return {
    lat: Number(latOf(last)),
    lon: Number(lonOf(last)),
    battery: 60 + ((id.length * 7 + id.charCodeAt(1)) % 38),
    at: clock(lastAt),
  };
};

const list = (names: readonly BoatId[]) => {
  const all = names.map((id) => `*${boats[id].name}*`);
  if (all.length > 3) return `${all.length} boats`;
  return all.length > 1
    ? `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`
    : (all[0] ?? "no boat");
};
const the = (id: BoatId) => `*${boats[id].name}*`;
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

const set = (sea: Sea, id: BoatId, change: Partial<Ship>): Sea => ({
  ...sea,
  ships: { ...sea.ships, [id]: { ...sea.ships[id], ...change } },
});

function say(sea: Sea, id: BoatId, text: string, steps = 5): Sea {
  const said = sea.said + 1;
  const bubble = {
    id: said,
    boat: id,
    text,
    at: sea.ships[id].at,
    until: sea.t + steps,
  };
  return {
    ...sea,
    said,
    bubbles: [...sea.bubbles.filter((b) => b.boat !== id), bubble].slice(-2),
  };
}

/** Puts a message in the channel; the oldest may fall out at the other end. */
function publish(
  sea: Sea,
  to: BoatId | "all",
  what: Omit<Message, "seq" | "boat">,
): Sea {
  const seq = sea.seq + 1;
  const message = { ...what, seq, boat: to };
  const next = { ...sea, seq };
  if (!sea.oneForAll) {
    if (to === "all") return next;
    const own = [...sea.own[to], message].slice(-KEEPS);
    return { ...next, own: { ...sea.own, [to]: own } };
  }
  const all = [...sea.shared, message];
  const missed = all
    .slice(0, -KEEPS)
    .filter((m) => m.order)
    .flatMap((m) =>
      ids.filter(
        (id) =>
          (m.boat === id || m.boat === "all") && sea.ships[id].cursor < m.seq,
      ),
    );
  return {
    ...next,
    shared: all.slice(-KEEPS),
    ...(missed.length && {
      caption: `Your call to ${list(missed)} is gone. The other boats filled the channel, and it keeps only ${KEEPS} messages. In its own channel it would still wait.`,
      owes: {
        ...sea.owes,
        heard: sea.owes.heard.filter((id) => !missed.includes(id)),
      },
    }),
  };
}

function obey(sea: Sea, id: BoatId, order: Order, by: Ship["by"]): Sea {
  const ship = sea.ships[id];
  const homeward = ship.mode === "home" || ship.mode === "moored";
  if ((order === "home") === homeward) return sea;
  if (order === "home")
    return set(sea, id, {
      mode: "home",
      by,
      secret: null,
      dawdles: id === "song" ? 5 : 0,
      way: route(ship.at, berths[ids.indexOf(id)]!),
    });
  return set(sea, id, {
    mode: "back",
    dawdles: 0,
    way: route(ship.at, courses[id][ship.s]!),
  });
}

/** Reads on from its cursor: every call it hasn't seen, oldest first. */
function listen(sea: Sea, id: BoatId): Sea {
  const { cursor } = sea.ships[id];
  const calls = channel(sea, id).filter(
    (m) => m.order && m.seq > cursor && (m.boat === id || m.boat === "all"),
  );
  let next = set(sea, id, { cursor: sea.seq });
  const last = calls.at(-1)?.order;
  if (!last) return next;
  next = obey(next, id, last, "you");
  return say(
    next,
    id,
    calls.length > 2
      ? "Home, out, home, out. Pick one."
      : last === "home"
        ? boats[id].yes
        : boats[id].out,
  );
}

/** One step of the real boat, whether anybody can see it or not. */
function sail(sea: Sea, ship: Ship, foggy: boolean): Partial<Ship> {
  const boat = boats[ship.id];
  if (ship.mode === "moored" || dives(sea, ship.id)) return {};
  if (ship.dawdles > 0) return { dawdles: ship.dawdles - 1 };
  if (ship.mode === "home" || ship.mode === "back") {
    // Everybody is faster with somewhere to be.
    let left = Math.max(26, boat.speed * 2);
    let at = ship.at;
    const way = [...ship.way];
    while (way.length && left > 0) {
      const to = way[0]!;
      const long = Math.hypot(to.x - at.x, to.y - at.y);
      if (long > left) {
        at = {
          x: at.x + ((to.x - at.x) * left) / long,
          y: at.y + ((to.y - at.y) * left) / long,
        };
        break;
      }
      left -= long;
      at = way.shift()!;
    }
    const there = ship.mode === "home" ? "moored" : "course";
    return { at, way, mode: way.length ? ship.mode : there };
  }
  const course = courses[ship.id];
  const here = course[ship.s]!;
  // Two steps into the fog it is sure that nobody is looking.
  let { secret } = ship;
  if (secret === null && foggy && sea.t - ship.lastAt === 2) secret = 0;
  const off = secret === null ? undefined : boat.secret[secret];
  if (off)
    return {
      secret: secret! + 1,
      at: { x: here.x + off[0], y: here.y + off[1] },
    };
  const s = (ship.s + 1) % course.length;
  return { s, secret, at: course[s]! };
}

/** Its signal is back. What did we miss? */
function comeBack(sea: Sea, id: BoatId, gone: number): Sea {
  const boat = boats[id];
  const ship = sea.ships[id];
  const caught =
    ship.secret !== null && ship.secret < boat.secret.length && id !== "nobody";
  const wrote = ship.book.length;
  const line = wrote
    ? boat.truth
    : caught
      ? "Oh. It’s light. Hello."
      : boat.story[ship.fogs % boat.story.length]!;
  let next = set(sea, id, {
    fogs: ship.fogs + 1,
    secret: caught ? ship.secret : null,
  });
  const heard = sea.owes.heard.includes(id) && waiting(sea, id);
  if (!heard) next = say(next, id, line, 6);
  let { caption } = sea;
  if (heard)
    caption = `${cap(the(id))} is back after ${span(gone)} and reads your call. It waited in the channel the whole time.`;
  else if (sea.owes.back)
    caption = wrote
      ? `${cap(the(id))} is back and posts ${wrote} late dot${wrote > 1 ? "s" : ""} from its log book, drawn as rings. So that’s what it did in there.`
      : `${cap(the(id))} is back after ${span(gone)}. There is a gap in its dots, so you have to believe what it says.`;
  return {
    ...next,
    caption,
    owes: {
      ...next.owes,
      back: Math.max(0, next.owes.back - (heard ? 0 : 1)),
      heard: next.owes.heard.filter((h) => h !== id),
    },
  };
}

function report(sea: Sea, id: BoatId, before: Point): Sea {
  const ship = sea.ships[id];
  const dx = ship.at.x - before.x;
  const dy = ship.at.y - before.y;
  let next = set(sea, id, {
    west: Math.abs(dx) > 1.5 ? dx < 0 : ship.west,
    south: Math.abs(dy) > 1.5 ? dy > 0 : ship.south,
  });
  if (cutOff(sea, id)) {
    if (sea.logBooks)
      next = set(next, id, {
        book: [...ship.book, { p: ship.at, at: sea.t }].slice(-KEEPS),
      });
    if (sea.owes.quiet && quietFor(sea, id) === sea.worry && !dives(sea, id))
      next = {
        ...next,
        owes: { ...next.owes, quiet: false },
        caption: `No word from ${the(id)} for ${span(sea.worry)}, so your chart draws it hollow. The hub didn’t say that. Your chart looked at the time of the last dot.`,
      };
    return next;
  }
  const gone = quietFor(sea, id);
  if (gone > 3 && ship.mode !== "moored")
    next =
      id === "nobody" && sea.t % 40 === 0
        ? say(next, id, "What? I was listening to a whale.")
        : comeBack(next, id, gone);
  for (const { p, at } of ship.book)
    next = publish(next, id, { ...p, at, late: true });
  next = publish(next, id, { ...ship.at, at: sea.t, late: false });
  next = set(next, id, { last: ship.at, lastAt: sea.t, book: [] });
  return listen(next, id);
}

/** Small talk. In a shared channel everybody hears it, and somebody answers. */
function chat(sea: Sea): Sea {
  const able = (id: BoatId) =>
    !cutOff(sea, id) && sea.ships[id].mode === "course";
  if (sea.oneForAll) {
    const since = sea.t - sea.sharedSince;
    const [who, line, other, reply] =
      gossip[Math.floor(since / 6) % gossip.length]!;
    if (since % 6 === 1 && able(who)) return say(sea, who, line);
    if (since % 6 !== 3 || !able(who) || !able(other)) return sea;
    const next = say(sea, other, reply);
    // It does what anybody says. The others look at the sender first.
    return reply === "Yes, Admiral."
      ? obey(next, other, "home", "admiral")
      : next;
  }
  if (sea.t % 5) return sea;
  const n = Math.floor(sea.t / 5);
  const id = ids[(n * 3 + 1) % ids.length]!;
  const { chat: lines } = boats[id];
  return able(id)
    ? say(sea, id, lines[Math.floor(n / ids.length) % lines.length]!)
    : sea;
}

function step(before: Sea, held?: Point): Sea {
  const t = before.t + 1;
  let sea: Sea = {
    ...before,
    t,
    fog: held ?? before.fog,
    bubbles: before.bubbles.filter((b) => b.until > t),
  };
  if (sea.wind && !held) {
    const { dx, left } = sea.wind;
    sea = {
      ...sea,
      fog: { x: sea.fog.x + dx, y: sea.fog.y + (380 - sea.fog.y) * 0.05 },
      wind: left > 1 ? { dx, left: left - 1 } : null,
    };
  }
  for (const id of ids) {
    const ship = sea.ships[id];
    sea = report(
      set(sea, id, sail(sea, ship, inFog(sea.fog, ship.at))),
      id,
      ship.at,
    );
  }
  sea = chat(sea);
  if (sea.owes.all && ids.every((id) => sea.ships[id].mode === "moored"))
    sea = {
      ...sea,
      owes: { ...sea.owes, all: false },
      caption:
        "All ten are home, and it smells of cheese. They still send a dot every ten seconds, just from the same place.",
    };
  // The monster only moves when nobody can see it.
  if (inFog(sea.fog, lairs[sea.lair % lairs.length]!))
    return { ...sea, hidden: sea.hidden + 1 };
  if (sea.hidden < 3) return { ...sea, hidden: 0 };
  let lair = sea.lair + 1;
  if (inFog(sea.fog, lairs[lair % lairs.length]!)) lair++;
  return {
    ...sea,
    hidden: 0,
    lair,
    caption:
      lair < 3
        ? "Wait. The sea monster was printed over there. Ask the printer: he says he only made one."
        : "The monster has moved again. Somebody on this chart is missing a lifebelt, and now a cheese.",
  };
}

const settled = (sea: Sea) =>
  ids.every((id) => ["course", "moored"].includes(sea.ships[id].mode));

export type Action =
  | { type: "step"; fog?: Point | undefined }
  | { type: "minute" }
  | { type: "pick"; boat: BoatId }
  | { type: "reset" }
  | ({ now: boolean } & (
      | { type: "fog"; at: Point }
      | { type: "cover" }
      | { type: "blow" }
      | { type: "call"; order: Order }
      | { type: "callAll"; order: Order }
      | { type: "channels" }
      | { type: "books" }
      | { type: "worry"; steps: number }
    ));

function call(sea: Sea, to: readonly BoatId[], order: Order): Sea {
  const everybody = to.length > 1;
  const what = { x: 0, y: 0, at: sea.t, late: false, order };
  let next = sea;
  if (everybody && sea.oneForAll) next = publish(next, "all", what);
  else for (const id of to) next = publish(next, id, what);
  const foggy = to.filter((id) => cutOff(sea, id));
  for (const id of to) if (!foggy.includes(id)) next = listen(next, id);
  const verb = order === "home" ? "turn for home" : "go out again";
  const turns = order === "home" ? "turns for home" : "goes out again";
  let caption: string;
  if (!everybody)
    caption = foggy.length
      ? `The hub has your call, and it waits in the channel. ${cap(the(to[0]!))} can’t hear it ${dives(sea, to[0]!) ? "under water" : "in the fog"}.`
      : `${cap(the(to[0]!))} hears you and ${turns}: “${order === "home" ? boats[to[0]!].yes : boats[to[0]!].out}”`;
  else
    caption = `${sea.oneForAll ? "One call in one channel, and all who can hear it" : "Ten calls, one in each channel. All who can hear them"} ${verb}.${foggy.length ? ` ${cap(list(foggy))} can’t, not yet.` : ""}`;
  return {
    ...next,
    caption,
    owes: {
      ...next.owes,
      // Older news would only talk over this.
      ...(everybody && { quiet: false, back: 0 }),
      all: everybody ? order === "home" : next.owes.all,
      heard: [...new Set([...next.owes.heard, ...foggy])],
    },
  };
}

function moveFog(sea: Sea, at: Point): Sea {
  const under = ids.filter((id) => inFog(at, sea.ships[id].at));
  const port = under.filter((id) => sea.ships[id].mode === "moored");
  return {
    ...sea,
    fog: at,
    wind: null,
    owes: { ...sea.owes, quiet: true, back: 2 },
    caption: !under.length
      ? "The fog lies on empty sea. No boat minds. Push it onto one."
      : port.length > 3
        ? "Now the harbour is gone. They are all at home, and you can’t prove it."
        : `${cap(list(under))} ${under.length > 1 ? "are" : "is"} in the fog. ${sea.logBooks ? "No signal, so the dots go into a book for later." : "No signal, so no more dots."}`,
  };
}

function act(sea: Sea, action: Exclude<Action, { type: "step" }>): Sea {
  switch (action.type) {
    case "minute":
      return {
        ...sea,
        caption: "A minute later. Everybody has moved, or says so.",
      };
    case "reset":
      return {
        ...start,
        caption: "A clean chart. The coffee ring stays, it’s printed by now.",
      };
    case "pick": {
      const id = action.boat;
      const next = { ...sea, picked: id };
      // Ask it anything, as long as there is a signal.
      const { chat: lines } = boats[id];
      return cutOff(sea, id)
        ? next
        : say(next, id, lines[sea.said % lines.length]!);
    }
    case "fog":
      return moveFog(sea, action.at);
    case "cover":
      return moveFog(sea, sea.ships[sea.picked].at);
    case "blow": {
      const east = sea.fog.x < TURN;
      const far = (east ? W - 90 : 200) - sea.fog.x;
      return {
        ...sea,
        blows: sea.blows + 1,
        wind: { dx: far / 14, left: 14 },
        owes: { ...sea.owes, quiet: false, back: 0 },
        caption: east
          ? "The wind blows the fog over the whole chart. Watch the dots stop, one boat after another."
          : "The wind breathes in, and the fog comes all the way back.",
      };
    }
    case "call":
      return call(sea, [sea.picked], action.order);
    case "callAll":
      return call(sea, ids, action.order);
    case "channels": {
      const oneForAll = !sea.oneForAll;
      return {
        ...sea,
        oneForAll,
        sharedSince: sea.t,
        // As if they had shared it from the start.
        shared: oneForAll
          ? ids
              .flatMap((id) => sea.own[id])
              .sort((a, b) => a.seq - b.seq)
              .slice(-KEEPS)
          : [],
        caption: oneForAll
          ? `All ten in one channel. It keeps ${KEEPS} messages, so each boat has about three dots left. And now they hear each other.`
          : `One channel for each boat. Each one keeps ${KEEPS} dots, and nobody hears the others any more.`,
      };
    }
    case "books":
      return {
        ...sea,
        logBooks: !sea.logBooks,
        ships: each((id) => ({ ...sea.ships[id], book: [] })),
        caption: sea.logBooks
          ? "No log books. What happens in the fog stays in the fog."
          : "Every boat gets a log book. In the fog it writes its dots down and posts them later. Some boats look nervous.",
      };
    case "worry": {
      const next = { ...sea, worry: action.steps };
      const lost = ids.filter((id) => isLost(next, id));
      return {
        ...next,
        caption: `Your chart now worries after ${span(action.steps)}. ${lost.length ? `Right now that makes ${list(lost)} hollow.` : "Right now it is happy with everybody."} The boats didn’t notice anything.`,
      };
    }
  }
}

/** Without a running clock: goes on until there is something to see. */
function skip(sea: Sea, action: Action): Sea {
  let next = sea;
  if (action.type === "call" || action.type === "callAll") {
    // One call into the fog has nothing to wait for but the other boats.
    const steps = action.type === "call" && cutOff(sea, sea.picked) ? 4 : 90;
    for (let i = 0; i < steps && (i < 4 || !settled(next)); i++)
      next = step(next);
    return next;
  }
  const covers = action.type === "fog" || action.type === "cover";
  const steps = covers ? sea.worry + 2 : action.type === "blow" ? 14 : 4;
  for (let i = 0; i < steps; i++) {
    next = step(next);
    if (covers && !next.owes.quiet) break;
  }
  return next;
}

export function play(sea: Sea, action: Action): Sea {
  if (action.type === "step") return step(sea, action.fog);
  let next = act(sea, action);
  if (action.type === "minute") {
    for (let i = 0; i < 6; i++) next = step(next);
    return next;
  }
  return "now" in action && action.now ? skip(next, action) : next;
}

function launch(fog: Point, steps: number): Sea {
  let sea: Sea = {
    t: 0,
    seq: 0,
    ships: each((id) => {
      const s = (ids.indexOf(id) * 17) % courses[id].length;
      const at = courses[id][s]!;
      return {
        id,
        at,
        west: false,
        south: false,
        mode: "course",
        s,
        way: [],
        secret: null,
        last: at,
        lastAt: 0,
        book: [],
        cursor: 0,
        fogs: 0,
        dawdles: 0,
        by: "you",
      };
    }),
    own: each(() => []),
    shared: [],
    oneForAll: false,
    sharedSince: 0,
    logBooks: false,
    worry: 6,
    fog,
    wind: null,
    blows: 0,
    picked: "unsinkable",
    bubbles: [],
    said: 0,
    lair: 0,
    hidden: 0,
    caption: "",
    owes: { quiet: false, back: 0, all: false, heard: [] },
  };
  for (let i = 0; i < steps; i++) sea = step(sea);
  return {
    ...sea,
    bubbles: [],
    caption:
      "Every boat sends a dot when it has a signal. In the fog there is none. Push the fog onto somebody.",
  };
}

/** The boats have been out for a while when you arrive. */
export const start: Sea = launch({ x: 640, y: 330 }, 45);
