/**
 * The toy's rules, as plain state. They copy the hub's: a sender without
 * access gets 404, a disabled device 401, both from the next request on; a
 * channel keeps its newest N; a reader continues after its own cursor.
 * Nothing here talks to the API.
 */
export const KEEPS = 5; // the hub's default is 30
const RINGS = 9;

export type Sender = "bell" | "plant" | "toast";
export type Thing = Sender | "phone";

export const names: Record<Thing, string> = {
  bell: "doorbell",
  plant: "plant",
  toast: "toast-agent",
  phone: "your phone",
};

const lines: Record<Sender, readonly string[]> = {
  bell: [
    "Ding dong.",
    "It’s a parcel.",
    "It’s next door’s parcel.",
    "They ran away.",
  ],
  plant: [
    "I’m a bit dry.",
    "Still dry.",
    "The cat sat on me.",
    "I can see the tap from here.",
  ],
  toast: [
    "Toast is ready.",
    "I made more toast.",
    "Nobody asked. More toast.",
    "We are out of bread.",
  ],
};
const refused: Record<Sender, readonly string[]> = {
  bell: ["404. I am ringing, honest.", "404. Is this thing on?"],
  plant: ["404. I’ll just wilt, then.", "404. Goodbye, cruel shelf."],
  toast: ["404. More toast for me.", "404. It’s still warm, though."],
};
const order: readonly Sender[] = ["bell", "plant", "toast"];

export interface Message {
  readonly id: number;
  readonly from: Sender;
  readonly text: string;
}

export interface Toy {
  readonly plugged: Readonly<Record<Thing, boolean>>;
  readonly fired: boolean;
  readonly away: boolean;
  /** Oldest first, never more than KEEPS. */
  readonly shelf: readonly Message[];
  /** Just knocked off; kept only so they can be seen falling. */
  readonly fallen: readonly Message[];
  /** The phone has read everything up to this id. */
  readonly cursor: number;
  readonly history: readonly Message[];
  /** The phone has just come back, so its next read is worth a sentence. */
  readonly returning: boolean;
  /** What a refused thing says about it. */
  readonly says: Readonly<Partial<Record<Thing, string | undefined>>>;
  /** Attempts per sender: picks its line and restarts its animation. */
  readonly tries: Readonly<Record<Sender, number>>;
  readonly turn: number;
  /** Who goes first at the next step, after something was done to it. */
  readonly next: Sender | null;
  readonly rings: number;
  readonly touched: boolean;
  readonly caption: string;
}

const first: readonly Message[] = [
  { id: 1, from: "bell", text: "It’s a parcel." },
  { id: 2, from: "plant", text: "I’m a bit dry." },
  { id: 3, from: "toast", text: "Toast is ready." },
  { id: 4, from: "bell", text: "It’s next door’s parcel." },
  { id: 5, from: "plant", text: "Still dry." },
];

export const start: Toy = {
  plugged: { bell: true, plant: true, toast: true, phone: true },
  fired: false,
  away: false,
  shelf: first,
  fallen: [],
  cursor: 5,
  history: first.slice(-3),
  returning: false,
  says: {},
  tries: { bell: 3, plant: 2, toast: 1 },
  turn: 2,
  next: null,
  rings: 0,
  touched: false,
  caption:
    "All of these talk in one channel, the shelf. You decide who stays plugged in.",
};

const reads = (toy: Toy) => toy.plugged.phone && !toy.away;
const newest = (toy: Toy) => toy.shelf.at(-1)?.id ?? 0;
export const canSend = (toy: Toy, who: Sender) =>
  toy.plugged[who] && !(who === "toast" && toy.fired);

/** The phone asks for everything after its cursor. */
function read(toy: Toy): Toy {
  if (!reads(toy)) return toy;
  const fresh = toy.shelf.filter((m) => m.id > toy.cursor);
  const lost = Math.max(0, (toy.shelf[0]?.id ?? 1) - toy.cursor - 1);
  let caption = toy.caption;
  if (toy.returning)
    caption =
      lost > 0
        ? `Your phone carries on from its bookmark and reads ${fresh.length}. The cat got ${lost} before that.`
        : fresh.length > 0
          ? `Your phone carries on from its bookmark. ${fresh.length} new, none missed.`
          : "Your phone carries on from its bookmark. Nothing new, so nothing missed.";
  return {
    ...toy,
    caption,
    returning: false,
    cursor: Math.max(toy.cursor, newest(toy)),
    history: [...toy.history, ...fresh].slice(-3),
  };
}

function send(toy: Toy, who: Sender, text?: string): Toy {
  const n = toy.tries[who];
  const tries = { ...toy.tries, [who]: n + 1 };
  if (who === "toast" && toy.fired)
    return {
      ...toy,
      tries,
      says: { ...toy.says, toast: "401. I’ll clear my desk." },
    };
  if (!toy.plugged[who]) {
    const says = refused[who][n % refused[who].length];
    return { ...toy, tries, says: { ...toy.says, [who]: says } };
  }
  // A phone that is reading live has seen a message before it can be dropped.
  const seen = toy.shelf.length >= KEEPS ? read(toy) : toy;
  const message = {
    id: newest(toy) + 1,
    from: who,
    text: text ?? lines[who][n % lines[who].length] ?? "",
  };
  const all = [...seen.shelf, message];
  return {
    ...seen,
    tries,
    says: { ...seen.says, [who]: undefined },
    shelf: all.slice(-KEEPS),
    fallen: [...seen.fallen, ...all.slice(0, -KEEPS)].slice(-3),
  };
}

export const unread = (toy: Toy) => reads(toy) && newest(toy) > toy.cursor;
const busy = (toy: Toy) =>
  toy.rings > 0 || toy.next !== null || toy.returning || unread(toy);

function step(toy: Toy): Toy {
  if (toy.rings > 0) {
    const rung = send(toy, "bell", "Ding.");
    return { ...rung, rings: toy.plugged.bell ? toy.rings - 1 : 0 };
  }
  if (toy.returning || unread(toy)) return read(toy);
  if (toy.next) return { ...send(toy, toy.next), next: null };
  // A 401 means stop, so a fired agent leaves the queue. A 404 may be retried.
  const queue = order.filter((who) => !(who === "toast" && toy.fired));
  const who = queue[toy.turn % queue.length] ?? "bell";
  return { ...send(toy, who), turn: toy.turn + 1 };
}

/** Milliseconds until the next step. */
export function pace(toy: Toy) {
  if (toy.rings > 0) return 230;
  if (toy.returning || unread(toy)) return 800;
  return toy.next ? 650 : 1900;
}

export type Action =
  { type: "step" } | { type: "reset" } | { type: Deed; now: boolean };
export type Deed =
  | "plug-bell"
  | "plug-plant"
  | "plug-toast"
  | "plug-phone"
  | "ring"
  | "water"
  | "fire"
  | "drawer";

function plug(toy: Toy, who: Thing): Toy {
  const on = !toy.plugged[who];
  const plugged = { ...toy.plugged, [who]: on };
  if (who === "phone")
    return {
      ...toy,
      plugged,
      returning: on && !toy.away,
      says: { ...toy.says, phone: on ? undefined : "404. What shelf?" },
      caption: !on
        ? "Your phone is unplugged. It gets a 404 and reads nothing. Its bookmark stays where it was."
        : toy.away
          ? "Your phone has access again. It’s still in the drawer, though."
          : toy.caption,
    };
  const Name = `The ${names[who]}`;
  const fired = who === "toast" && toy.fired;
  return {
    ...toy,
    plugged,
    next: who,
    says: { ...toy.says, [who]: undefined },
    caption: !on
      ? fired
        ? `${Name} is unplugged as well as fired. Harsh.`
        : `${Name} is unplugged. Its next message gets a 404, as if the shelf didn’t exist.`
      : fired
        ? `${Name} is plugged in, but still fired. It needs both.`
        : `${Name} is back. Its next message goes straight through.`,
  };
}

function act(toy: Toy, deed: Deed): Toy {
  switch (deed) {
    case "plug-bell":
      return plug(toy, "bell");
    case "plug-plant":
      return plug(toy, "plant");
    case "plug-toast":
      return plug(toy, "toast");
    case "plug-phone":
      return plug(toy, "phone");
    case "ring":
      return {
        ...toy,
        rings: RINGS, // set, not added: hammering the button can't pile up
        caption: !toy.plugged.bell
          ? "You rang nine times. The doorbell is unplugged, so nobody will ever know."
          : reads(toy)
            ? "Nine rings, nine messages. Your phone reads them all. The shelf keeps the newest five."
            : "Nine rings, nine messages. The shelf keeps five, and your phone isn’t looking.",
      };
    case "water":
      return {
        ...send(toy, "plant", "Oh, that’s lovely."),
        caption: toy.plugged.plant
          ? "You watered the plant. It told the whole channel."
          : "You watered the plant. It tried to say thank you and got a 404.",
      };
    case "fire":
      return {
        ...toy,
        fired: !toy.fired,
        next: "toast",
        says: { ...toy.says, toast: undefined },
        caption: !toy.fired
          ? "You disabled the toast-agent’s device. Its token now gets a 401, here and in every other channel."
          : toy.plugged.toast
            ? "Hired back. The same token works again, and so does the toaster."
            : "Hired back, but still unplugged. It needs both.",
      };
    case "drawer": {
      const away = !toy.away;
      return {
        ...toy,
        away,
        returning: !away && toy.plugged.phone,
        caption: away
          ? "Your phone is in the drawer. Messages wait on the shelf, and its bookmark stays put."
          : toy.plugged.phone
            ? toy.caption
            : "Out of the drawer, but still unplugged. It can’t read a thing.",
      };
    }
  }
}

export function play(toy: Toy, action: Action): Toy {
  if (action.type === "step") return step(toy);
  if (action.type === "reset")
    return {
      ...start,
      caption: "Everything is back where it was. Even the cat.",
    };
  let after = { ...act(toy, action.type), touched: true };
  // Paused or reduced motion: no steps will come, so finish the job here.
  if (action.now)
    for (let i = 0; i < 30 && busy(after); i++) after = step(after);
  return after;
}
