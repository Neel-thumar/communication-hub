import {
  about,
  age,
  bonks,
  discos,
  evenings,
  names,
  say,
  type Evening,
} from "./coop-lines";

/**
 * An evening at the coop, as plain facts. It copies how a real one behaves:
 * - 201 only means that the hub has your message;
 * - the Pi fetches it when it can, and only its own answer says what happened;
 * - without Wi-Fi the message waits, and an old command isn't obeyed any more;
 * - a word the Pi doesn't know is refused.
 * Hens follow the light, one of them has her own opinion (see `evenings`).
 */
export type HenId = "margaret" | "ines" | "agnes" | "pam" | "dot" | "brenda";
/** The order in which they go to bed. */
export const hens: readonly HenId[] = [
  "margaret",
  "ines",
  "agnes",
  "dot",
  "pam",
  "brenda",
];
export type Light = 0 | 1 | 2 | 3 | 4;
export type Spot = "door" | "roof" | "pi";
/** "wait" is outside a shut door. */
export type Place = "yard" | "wait" | "in" | Spot;
export type Command =
  "close" | "open" | "light_on" | "light_off" | "who" | "disco";

export interface Hen {
  /** Where she is, or, while `walks`, where she is going. */
  readonly at: Place;
  readonly walks: boolean;
  /** How long this walk takes and how long she hesitates first, ms. */
  readonly leg: number;
  readonly wait: number;
}

export interface Note {
  readonly id: number;
  readonly from: "you" | "pi";
  readonly text: string;
  /** Only your own: "hub" is the 201, "taken" means the Pi has read it. */
  readonly state: "flying" | "hub" | "taken" | "answered";
  readonly command?: Command;
  readonly re?: number | undefined;
  /** `minutes` when it was sent. */
  readonly sent: number;
}

interface Event {
  readonly at: number;
  readonly do:
    | "arrive"
    | "hub"
    | "take"
    | "act"
    | "reply"
    | "lift"
    | "eaten"
    | "minute"
    | "warn"
    | "fox"
    | "foxgoes";
  readonly who?: HenId | undefined;
  readonly id?: number | undefined;
  readonly text?: string | undefined;
  readonly caption?: string | undefined;
  /** Life going on, not the answer to a press. Not hurried when still. */
  readonly slow?: boolean;
}

export interface Coop {
  /** Milliseconds since the page opened; `minutes` is the time in the yard. */
  readonly now: number;
  readonly minutes: number;
  readonly light: Light;
  readonly evening: number;
  /** It has been dark, so the next full daylight is a new day. */
  readonly wasDark: boolean;
  readonly hens: Readonly<Record<HenId, Hen>>;
  readonly door: "open" | "closed" | "blocked";
  readonly lamp: boolean;
  readonly corn: boolean;
  /** Tonight's stubborn hen got the corn she was waiting for. */
  readonly fed: boolean;
  readonly wifi: boolean;
  readonly fox: "away" | "near" | "in";
  readonly foxDone: boolean;
  readonly notes: readonly Note[];
  readonly nextId: number;
  readonly flight: "phone-hub" | "hub-pi" | "pi-phone" | null;
  /** These count up, to replay a movement or to pick the next line. */
  readonly flights: number;
  readonly bonks: number;
  readonly throws: number;
  readonly discos: number;
  readonly pokes: Readonly<Record<HenId, number>>;
  /** Poked in her sleep: one eye is open. */
  readonly poked: HenId | null;
  readonly warned: boolean;
  readonly touched: boolean;
  readonly events: readonly Event[];
  /** Answers the Pi couldn't send, because the network was gone. */
  readonly owed: readonly Pick<Event, "id" | "text" | "caption">[];
  readonly caption: string;
}

/** When it's dark enough for her. */
const bedtime: Record<HenId, Light> = {
  margaret: 1,
  ines: 2,
  agnes: 2,
  dot: 3,
  pam: 3,
  brenda: 3,
};
const speed: Record<HenId, number> = {
  margaret: 1900,
  ines: 1700,
  agnes: 1700,
  dot: 1300,
  pam: 2100,
  brenda: 2000,
};
/** Older than this and the Pi leaves it, minutes. */
export const TOO_OLD = 2;
const KEPT_ON_SCREEN = 12;

const each = <T>(make: (who: HenId) => T) =>
  Object.fromEntries(hens.map((who) => [who, make(who)])) as Record<HenId, T>;

export const start: Coop = {
  now: 0,
  minutes: 0,
  light: 0,
  evening: 0,
  wasDark: false,
  hens: each(() => ({ at: "yard", walks: false, leg: 0, wait: 0 })),
  door: "open",
  lamp: false,
  corn: false,
  fed: false,
  wifi: true,
  fox: "away",
  foxDone: false,
  // Last night, to show how they talk.
  notes: [
    {
      id: 1,
      from: "you",
      text: "close",
      command: "close",
      state: "answered",
      sent: -1140,
    },
    {
      id: 2,
      from: "pi",
      text: "closed. 5 of 6 in. Not in: Brenda.",
      re: 1,
      state: "answered",
      sent: -1140,
    },
    {
      id: 3,
      from: "pi",
      text: "Sunrise. Door open.",
      state: "answered",
      sent: -660,
    },
  ],
  nextId: 4,
  flight: null,
  flights: 0,
  bonks: 0,
  throws: 0,
  discos: 0,
  pokes: each(() => 0),
  poked: null,
  warned: false,
  touched: false,
  events: [],
  owed: [],
  caption:
    "Six hens, one door, and you’re already in bed. Pull the sun down and see who goes in.",
};

export const tonight = (c: Coop): Evening =>
  evenings[c.evening % evenings.length]!;
export const isIn = (c: Coop, who: HenId) =>
  c.hens[who].at === "in" && !c.hens[who].walks;
const inside = (c: Coop) => hens.filter((who) => isIn(c, who));
const missing = (c: Coop) => hens.filter((who) => !isIn(c, who));
const inDoor = (c: Coop) =>
  hens.find((who) => c.hens[who].at === "door" && !c.hens[who].walks);
const satOn = (c: Coop) =>
  hens.some((who) => c.hens[who].at === "pi" && !c.hens[who].walks);
/** Can the Pi talk to the hub? */
export const online = (c: Coop) => c.wifi && !satOn(c);
export const goodNight = (c: Coop) =>
  c.door === "closed" && inside(c).length === 6 && c.fox !== "in";
export const asleep = (c: Coop, who: HenId) =>
  isIn(c, who) && c.light >= 3 && !c.lamp && !c.corn && c.fox !== "in";

type Extra = Omit<Event, "at" | "do">;
const plan = (c: Coop, ms: number, what: Event["do"], extra?: Extra): Coop => ({
  ...c,
  events: [...c.events, { at: c.now + ms, do: what, ...extra }].sort(
    (a, b) => a.at - b.at,
  ),
});
const drop = (c: Coop, ...what: Event["do"][]): Coop => ({
  ...c,
  events: c.events.filter((e) => !what.includes(e.do)),
});
const fly = (c: Coop, flight: Coop["flight"]): Coop => ({
  ...c,
  flight,
  flights: c.flights + 1,
});
const mark = (c: Coop, id: number, state: Note["state"]): Coop => ({
  ...c,
  notes: c.notes.map((n) => (n.id === id ? { ...n, state } : n)),
});
function write(c: Coop, note: Omit<Note, "id" | "sent">): Coop {
  const notes = [...c.notes, { ...note, id: c.nextId, sent: c.minutes }];
  // Only finished ones leave the screen; there are six commands at most.
  while (notes.length > KEPT_ON_SCREEN) {
    const done = notes.findIndex((n) => n.state === "answered");
    if (done < 0) break;
    notes.splice(done, 1);
  }
  return { ...c, nextId: c.nextId + 1, notes };
}

/** Where a hen wants to be, from the light, the lamp and the corn. */
function wants(c: Coop, who: HenId): Place {
  const { who: stubborn, spot, cure } = tonight(c);
  const mine = who === stubborn;
  if (c.corn && (!mine || cure === "corn")) return "in";
  // On the last evening Brenda is the early one.
  const from = who === "brenda" && !mine ? 1 : bedtime[who];
  if (c.light < (mine ? 3 : from)) return "yard";
  if (!mine) return "in";
  if (c.fed) return "in";
  if (cure === "light_on" && c.lamp) return "in";
  if (cure === "light_off" && !c.lamp) return "in";
  return spot;
}

/** Everybody who stands in the wrong place starts to walk. */
function settle(c: Coop): Coop {
  // While the door rests on somebody nobody moves; `lift` settles again.
  if (c.door === "blocked") return c;
  const stubborn = tonight(c).who;
  let queue = 0;
  for (const who of hens) {
    const hen = c.hens[who];
    if (hen.walks) continue;
    const open = c.door === "open";
    let to = wants(c, who);
    if (hen.at === "in" && !open) continue;
    if (to === "in" && hen.at !== "in" && !open) to = "wait";
    // The door is one hen wide, and a shut one can't be stood in.
    if (to === "door" && !open) to = "wait";
    if (to === hen.at) continue;
    // She waits for her moment: when the others are in and can watch.
    const late = hens.some(
      (other) =>
        other !== stubborn && wants(c, other) === "in" && !isIn(c, other),
    );
    if (who === stubborn && c.light >= 3 && open && late) continue;
    const short = hen.at === "door" && to === "in";
    const leg = short ? 500 : speed[who];
    const wait = short ? 250 : 380 * queue++;
    c = plan(
      { ...c, hens: { ...c.hens, [who]: { at: to, walks: true, leg, wait } } },
      leg + wait,
      "arrive",
      { who },
    );
  }
  return c;
}

function arrive(c: Coop, who: HenId): Coop {
  const shut = c.door !== "open";
  const { at } = c.hens[who];
  const turned = shut && (at === "in" || at === "door");
  c = {
    ...c,
    hens: {
      ...c.hens,
      [who]: { at: turned ? "wait" : at, walks: false, leg: 600, wait: 0 },
    },
  };
  const { who: stubborn, spot, stops } = tonight(c);
  if (who === stubborn && at === spot && !turned)
    c = { ...c, caption: stops, poked: null };
  else if (who === stubborn && at === "in" && !turned && c.light >= 3)
    if (c.caption !== tonight(c).cured)
      c = { ...c, caption: `Even ${names[who]} is in. Quick, the door.` };
  return settle(c);
}

/** What the Pi can count: bodies through the beam, rings on legs. */
function count(c: Coop) {
  const rings = inside(c).length;
  if (c.fox === "in") return `${rings + 1} in, but only ${rings} rings.`;
  const out = missing(c);
  const who =
    out.length && out.length < 4
      ? ` Not in: ${out.map((id) => names[id]).join(", ")}.`
      : "";
  return `${rings} of 6 in.${who}`;
}

function closedCaption(c: Coop): string {
  const rings = inside(c).length;
  if (c.fox === "in")
    return rings === 6
      ? "Seven in, six rings. One of your hens is wearing a rubber glove."
      : `${rings + 1} in, but only ${rings} rings. Have a closer look at them.`;
  if (goodNight(c)) {
    if (c.light < 3)
      return "Closed, six of six, and it isn’t even dark. They know what you did.";
    return c.lamp
      ? "“closed. 6 of 6 in.” That is the answer you wanted. Now the light, please."
      : "“closed. 6 of 6 in.” Good night, hens.";
  }
  const out = missing(c);
  const one = out.length === 1 ? names[out[0]!] : null;
  return one
    ? `The door is closed, that’s true. But ${one} is outside. Good that you asked for the number too.`
    : `The door is closed. ${out.length} hens are looking at it from outside.`;
}

/** The Pi carries out one command. The answer is what it saw just then. */
function act(c: Coop, note: Note): Coop {
  const answer = (y: Coop, ms: number, text: string, caption: string) =>
    plan(y, ms, "reply", { id: note.id, text, caption });
  const late = c.minutes - note.sent;
  if (late > TOO_OLD)
    return answer(
      c,
      200,
      `“${note.text}” is ${age(late)} old. Ignored.`,
      note.command === "open"
        ? `Your “open” was ${age(late)} old. The Pi doesn’t open doors for yesterday’s ideas. Send it again if you still mean it.`
        : `Your “${note.text}” was ${age(late)} old, so the Pi left it alone. Send it again if you still mean it.`,
    );
  switch (note.command) {
    case "close": {
      if (c.door === "closed")
        return answer(
          c,
          200,
          `already closed. ${count(c)}`,
          `Nothing to do: it was closed. ${closedCaption(c)}`,
        );
      const who = inDoor(c);
      if (who) {
        const n = c.bonks + 1;
        const line = bonks[Math.min(n, bonks.length) - 1]!.replace(
          "Brenda",
          names[who],
        );
        return plan(
          answer(
            { ...drop(c, "lift"), door: "blocked", bonks: n },
            750,
            "blocked. Something is in the door.",
            `${line} ${n === 2 ? "" : tonight(c).why}`.trim(),
          ),
          1500,
          "lift",
        );
      }
      const shut: Coop = { ...c, door: "closed" };
      return settle(
        answer(shut, 900, `closed. ${count(shut)}`, closedCaption(shut)),
      );
    }
    case "open": {
      const fox = c.fox === "in";
      const y: Coop = { ...drop(c, "lift"), door: "open" };
      return settle(
        answer(
          foxPlans(fox ? { ...y, fox: "near", foxDone: true } : y),
          700,
          c.door === "open" ? "already open." : `open. ${count(c)}`,
          fox
            ? "The door opens and the fox walks out. He says he had the wrong house."
            : c.door === "open"
              ? "It was open already. The Pi says so and saves the motor."
              : c.light >= 3
                ? "The door is open again. In the dark, that’s good news for a fox."
                : "The door is open. Off they go.",
        ),
      );
    }
    case "light_on":
    case "light_off": {
      const lamp = note.command === "light_on";
      if (lamp === c.lamp)
        return answer(
          c,
          200,
          `light is ${lamp ? "on" : "off"}.`,
          `The light was ${lamp ? "on" : "off"} already.`,
        );
      const y: Coop = { ...c, lamp };
      const { cure, cured, who, spot } = tonight(c);
      const helps =
        cure === note.command && c.light >= 3 && c.hens[who].at === spot;
      const back =
        c.door === "open" && c.light >= 3 && cure === "light_on" && !lamp;
      return settle(
        answer(
          y,
          300,
          `light ${lamp ? "on" : "off"}.`,
          helps
            ? cured
            : back && isIn(c, who)
              ? `The light is off, and ${names[who]} is on her way out again. Perhaps shut the door first.`
              : lamp
                ? c.light >= 3
                  ? "The light is on. Several hens had just closed their eyes."
                  : "The light is on. In daylight, but the Pi doesn’t judge."
                : goodNight(y) && c.light >= 3
                  ? "Light off, door closed, six of six. Good night, hens."
                  : "The light is off.",
        ),
      );
    }
    case "who": {
      const yes = inside(c).map((who) => names[who]);
      const no = missing(c).map((who) => names[who]);
      const text = [
        yes.length ? `In: ${yes.join(", ")}.` : "Nobody is in.",
        no.length && yes.length ? `Not in: ${no.join(", ")}.` : "",
        c.fox === "in" ? "And one without a ring." : "",
      ];
      return answer(
        c,
        250,
        text.filter(Boolean).join(" "),
        c.fox === "in"
          ? "One body more than rings. Hens don’t usually bring guests."
          : "The Pi reads the rings on their legs at the door, so it knows every hen by name.",
      );
    }
    default:
      return answer(
        { ...c, discos: c.discos + 1 },
        300,
        "refused. I don’t know “disco”.",
        discos[Math.min(c.discos, discos.length - 1)]!,
      );
  }
}

/** The fox tries once a night, and only in the dark. */
function foxPlans(c: Coop): Coop {
  c = drop(c, "fox", "foxgoes");
  if (c.fox !== "away" && (c.light < 4 || c.foxDone))
    return plan(c, 1800, "foxgoes", { slow: true });
  if (c.light < 4 || c.foxDone || c.fox === "in") return c;
  return plan(c, c.fox === "away" ? 11000 : 5000, "fox", { slow: true });
}

function fox(c: Coop): Coop {
  if (c.fox === "away") return foxPlans({ ...c, fox: "near" });
  const who = inDoor(c);
  if (who)
    return foxPlans({
      ...c,
      foxDone: true,
      caption: `A fox came by. He saw ${names[who]} in the doorway, and she saw him. He has just remembered something at home.`,
    });
  // In front of a shut door he sits down. Opening it starts his plan again.
  return c.door === "open" ? { ...c, fox: "in" } : c;
}

function sun(c: Coop, to: Light): Coop {
  if (to === c.light) return c;
  const down = to > c.light;
  c = {
    ...c,
    light: to,
    minutes: c.minutes + 45 * Math.abs(to - c.light),
    wasDark: c.wasDark || to >= 3,
    poked: null,
  };
  if (to === 0 && c.wasDark) {
    // The Pi opens at sunrise by itself, with or without Wi-Fi.
    const next: Coop = {
      ...drop(c, "lift", "eaten", "warn"),
      evening: c.evening + 1,
      wasDark: false,
      door: "open",
      corn: false,
      fed: false,
      bonks: 0,
      warned: false,
    };
    const y = foxPlans({
      ...next,
      lamp: tonight(next).lamp,
      fox: c.fox === "in" ? "near" : c.fox,
      foxDone: false,
      caption:
        c.fox === "in"
          ? "The Pi opened at sunrise by itself. The fox came out first. Nobody had let him sleep."
          : c.wifi
            ? "A new day. The Pi opened the door at sunrise by itself. It’s five in the afternoon now, and you’re still in bed."
            : "A new day. The Pi had no Wi-Fi, but it opened at sunrise all the same. That rule lives in the Pi.",
    });
    return settle(
      online(y)
        ? write(y, {
            from: "pi",
            text: "Sunrise. Door open.",
            state: "answered",
          })
        : y,
    );
  }
  const late = waiting(c).length > 0;
  c = {
    ...c,
    caption: late
      ? "Time goes by. Your message is still at the hub, and it’s getting old."
      : c.door === "closed"
        ? down
          ? "It gets darker. The door is shut, so everybody stays where they are."
          : "It gets lighter. Behind the door, they have noticed."
        : down
          ? [
              "",
              "Margaret looks at the sky. For her, that’s late enough.",
              "The twins go in together. They do everything together.",
              "Nearly dark. Dot runs, and Pam follows the noise.",
              "It’s dark. Time to shut the door.",
            ][to]!
          : "It’s getting lighter again. The hens have questions.",
  };
  if (to === 4 && !c.warned) c = plan(drop(c, "warn"), 6500, "warn");
  return settle(foxPlans(c));
}

const waiting = (c: Coop) =>
  c.notes.filter((n) => n.from === "you" && n.state === "hub");

function corn(c: Coop): Coop {
  c = { ...drop(c, "eaten"), throws: c.throws + 1, poked: null };
  const { who, spot, cure, cured } = tonight(c);
  const name = names[who];
  if (c.door !== "open")
    return {
      ...c,
      caption: "The corn hits the door. Open it first, or eat it yourself.",
    };
  const helps = cure === "corn" && c.light >= 3;
  const dark = c.light >= 3;
  c = plan({ ...c, corn: true, fed: c.fed || helps }, 5200, "eaten", {
    slow: true,
  });
  return settle({
    ...c,
    caption: helps
      ? c.hens[who].at === "in"
        ? "A midnight snack. Nobody complains."
        : cured
      : dark
        ? c.hens[who].at === spot
          ? `${name} eats the corn from the doorway and stays there. ${tonight(c).why}`
          : "Corn in bed. Nobody complains."
        : "Corn! They run in for it. When it’s gone, they’ll come out again.",
  });
}

function send(c: Coop, command: Command): Coop {
  const same = c.notes.find(
    (n) => n.command === command && n.state !== "answered",
  );
  if (same)
    return {
      ...c,
      caption:
        same.state === "hub"
          ? `The hub already has your “${say[command]}”. Pressing harder doesn’t make it louder.`
          : `“${say[command]}” is on its way.`,
    };
  const id = c.nextId;
  c = write(fly(c, "phone-hub"), {
    from: "you",
    text: say[command],
    command,
    state: "flying",
  });
  return plan({ ...c, poked: null }, 380, "hub", { id });
}

/** Back on the network: first what it owes you, then what it missed. */
function reconnect(c: Coop): Coop {
  waiting(c).forEach((n, i) => {
    c = plan(c, 700 + i * 500, "take", { id: n.id });
  });
  return c.owed.reduce<Coop>((y, e, i) => plan(y, 500 + i * 300, "reply", e), {
    ...c,
    owed: [],
  });
}

function happen(c: Coop, e: Event): Coop {
  const note = c.notes.find((n) => n.id === e.id);
  switch (e.do) {
    case "arrive":
      return arrive(c, e.who!);
    case "hub":
      c = mark(c, e.id!, "hub");
      if (online(c)) return plan(c, 420, "take", { id: e.id });
      return plan(
        {
          ...drop(c, "minute"),
          caption: `The hub has your “${note?.text}”: that’s the 201. ${satOn(c) ? "But Brenda is sitting on the Pi" : "But the Pi can’t hear it"}, so nothing happens.`,
        },
        2200,
        "minute",
        { slow: true },
      );
    case "take":
      if (!online(c) || note?.state !== "hub") return c;
      return plan(fly(mark(c, note.id, "taken"), "hub-pi"), 420, "act", {
        id: e.id,
      });
    case "act":
      return note ? act(c, note) : c;
    case "reply":
      if (!online(c))
        return {
          ...c,
          owed: [...c.owed, { id: e.id, text: e.text, caption: e.caption }],
          caption:
            "The Pi has an answer for you, but no Wi-Fi to send it. Your phone only knows: no answer yet.",
        };
      return {
        ...write(fly(mark(c, e.id!, "answered"), "pi-phone"), {
          from: "pi",
          text: e.text!,
          re: e.id,
          state: "answered",
        }),
        caption: e.caption!,
      };
    case "lift":
      return c.door === "blocked" ? settle({ ...c, door: "open" }) : c;
    case "eaten":
      return settle({ ...c, corn: false });
    case "minute":
      if (!waiting(c).length) return c;
      return plan({ ...c, minutes: c.minutes + 1 }, 2200, "minute", {
        slow: true,
      });
    case "warn":
      if (c.light < 4 || c.door === "closed" || !online(c)) return c;
      return {
        ...write(fly(c, "pi-phone"), {
          from: "pi",
          text: `It’s dark and the door is open. ${count(c)}`,
          state: "answered",
        }),
        warned: true,
      };
    case "fox":
      return fox(c);
    case "foxgoes":
      return { ...c, fox: "away" };
  }
}

export type Action =
  | { type: "step" }
  | { type: "again" }
  | ((
      | { type: "sun"; to: Light }
      | { type: "send"; command: Command }
      | { type: "corn" }
      | { type: "wifi" }
      | { type: "fox" }
      | { type: "hen"; who: HenId }
    ) & {
      /** Nothing may move: show the result at once. */
      now: boolean;
      /** Milliseconds since the last change. */
      after?: number;
    });

/** How long until the next thing happens by itself, or null. */
export const pace = (c: Coop) =>
  c.events[0] ? Math.max(0, c.events[0].at - c.now) : null;

/** The network comes back by hand, or because Brenda gets up. */
const heard = (was: Coop, c: Coop) =>
  !online(was) && online(c) ? reconnect(c) : c;

function next(c: Coop, pick?: (e: Event) => boolean): Coop {
  const e = pick ? c.events.find(pick) : c.events[0];
  if (!e) return c;
  const y = happen(
    {
      ...c,
      now: Math.max(c.now, e.at),
      events: c.events.filter((other) => other !== e),
    },
    e,
  );
  return heard(c, y);
}

function finish(c: Coop): Coop {
  const quick = (e: Event) => !e.slow;
  for (let i = 0; i < 200 && c.events.some(quick); i++) c = next(c, quick);
  return c;
}

function press(c: Coop, action: Exclude<Action, { type: "step" | "again" }>) {
  switch (action.type) {
    case "sun":
      return sun(c, action.to);
    case "send":
      return send(c, action.command);
    case "corn":
      return corn(c);
    case "wifi": {
      if (satOn(c))
        return {
          ...c,
          caption:
            "The cable is under Brenda. She isn’t going to move for a cable.",
        };
      if (c.wifi)
        return {
          ...c,
          wifi: false,
          caption:
            "No Wi-Fi at the coop. The Pi is awake, but it hears nothing, and nobody hears it.",
        };
      const some = waiting(c).length || c.owed.length;
      return {
        ...c,
        wifi: true,
        caption: some
          ? "The Wi-Fi is back. The Pi fetches what it missed, and checks how old it is."
          : "The Wi-Fi is back. Nothing was waiting.",
      };
    }
    case "fox":
      return {
        ...c,
        caption:
          c.fox === "in"
            ? "This hen has a tail like a brush and doesn’t look you in the eye."
            : "A fox. He is only here for the architecture, by the look of him.",
      };
    case "hen": {
      const { who } = action;
      const n = c.pokes[who];
      const lines = about[who];
      const { who: stubborn, spot, why } = tonight(c);
      const stuck =
        who === stubborn && c.hens[who].at === spot && !c.hens[who].walks;
      return {
        ...c,
        pokes: { ...c.pokes, [who]: n + 1 },
        poked: who,
        caption: asleep(c, who)
          ? `${names[who]} was asleep. Now she’s watching you with one eye.`
          : stuck && n % 2 === 0
            ? `${names[who]} doesn’t move. ${why}`
            : lines[n % lines.length]!,
      };
    }
  }
}

export function play(c: Coop, action: Action): Coop {
  if (action.type === "step") return next(c);
  if (action.type === "again") return { ...start, touched: true };
  const passed = Math.min(action.after ?? 0, pace(c) ?? Infinity);
  const before = c.events.filter((e) => e.slow);
  c = heard(c, press({ ...c, now: c.now + passed, touched: true }, action));
  if (!action.now) return c;
  c = finish(c);
  const { caption } = c;
  // What was going on before this press has had its time. The words stay
  // about the press.
  for (const e of before)
    if (c.events.includes(e)) c = finish(next(c, (other) => other === e));
  return { ...c, caption };
}
