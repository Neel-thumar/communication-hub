/**
 * An evening in the house, as plain state. The rules copy the hub's:
 * - a normal read moves a device's read position to the newest message;
 * - `peek=true` reads without moving it;
 * - only the newest position is kept, so a late reader jumps over the rest;
 * - without a network nothing is sent, and what was sent before waits.
 * "Read" is about the device. Who gets up is up to the family.
 */
export type Who = "gran" | "mia" | "mum" | "dad" | "leo";
export const family: readonly Who[] = ["gran", "mia", "mum", "dad", "leo"];
export const names: Record<Who, string> = {
  gran: "Gran",
  mia: "Mia",
  mum: "Mum",
  dad: "Dad",
  leo: "Leo",
};

export type Spot = "room" | "landing" | "hall" | "seat";
export type DogSpot = "basket" | "landing" | "bath" | "table";
type Kind = "dinner" | "pizza" | "wifi" | "please" | "dog" | "other";

export interface Person {
  readonly at: Spot;
  /** Which chair, in order of arrival. */
  readonly seat: number;
  /** How long the walk to `at` takes, ms. */
  readonly leg: number;
  /** The read position the hub knows, and when it last moved (clock minute). */
  readonly read: number;
  readonly readAt: number;
  /** What the person really knows. Differs from `read` for whoever peeks. */
  readonly knows: number;
  /** Calls for dinner that got through tonight. */
  readonly calls: number;
  readonly says: string | null;
  readonly light: boolean;
}

interface Event {
  readonly at: number;
  readonly do: "read" | "leg" | "dog" | "phone" | "sum" | "serve" | "line";
  readonly who?: Who;
  readonly to?: Spot | DogSpot;
  readonly ms?: number;
  readonly text?: string;
}

export interface House {
  /** Milliseconds since the evening began. */
  readonly now: number;
  readonly night: number;
  readonly newest: number;
  readonly text: string;
  readonly kind: Kind;
  /** Rings of the pan, to replay its swing. */
  readonly rings: number;
  readonly people: Readonly<Record<Who, Person>>;
  readonly dog: { readonly at: DogSpot; readonly leg: number };
  readonly dogHasPhone: boolean;
  readonly dadHasPhone: boolean;
  readonly peek: boolean;
  /** You have caught Leo at it. */
  readonly caught: boolean;
  readonly wifi: boolean;
  readonly promised: boolean;
  /** You promised pizza once, and it was not pizza. */
  readonly lied: boolean;
  readonly served: boolean;
  readonly touched: boolean;
  readonly events: readonly Event[];
  readonly caption: string;
}

const MINUTE = 2500;
const FIRST = 1; // "Who fed the dog?", from half past five

const person = (read: number, readAt: number): Person => ({
  at: "room",
  seat: 0,
  leg: 0,
  read,
  readAt,
  knows: FIRST,
  calls: 0,
  says: null,
  light: true,
});

const evening = (night: number, lied: boolean): House => ({
  now: 0,
  night,
  newest: FIRST,
  text: "Who fed the dog?",
  kind: "dog",
  rings: 0,
  people: {
    gran: person(FIRST, -29),
    mia: person(FIRST, -27),
    mum: person(FIRST, -28),
    dad: person(FIRST, -12),
    leo: person(0, 0),
  },
  dog: { at: "basket", leg: 0 },
  dogHasPhone: false,
  dadHasPhone: false,
  peek: true,
  caught: false,
  wifi: true,
  promised: false,
  lied,
  served: false,
  touched: false,
  events: [],
  caption:
    night === 1
      ? "Dinner is ready. Five people, five rooms, five phones. Bang the pan."
      : dish(night) === "pizza" && lied
        ? "A new evening. Tonight it really is pizza. Good luck telling them."
        : "A new evening. Leo has put his peek back.",
});

export const start = evening(1, false);

export type Dish = "sprouts" | "pizza" | "soup";
export function dish(night: number): Dish {
  return (["sprouts", "pizza", "soup"] as const)[(night - 1) % 3]!;
}

/** Minutes since six o'clock. Stops at 18:59: nobody waits longer. */
export const minute = (h: House) => Math.min(59, Math.floor(h.now / MINUTE));
export const clock = (m: number) =>
  m < 0 ? `17:${60 + m}` : `18:${String(m).padStart(2, "0")}`;
export const seated = (h: House) =>
  family.filter((who) => h.people[who].at === "seat");
const inRoom = (h: House, who: Who) => h.people[who].at === "room";
export const hasRead = (h: House, who: Who) => h.people[who].read >= h.newest;

const set = (h: House, who: Who, change: Partial<Person>): House => ({
  ...h,
  people: { ...h.people, [who]: { ...h.people[who], ...change } },
});
const later = (h: House, ms: number, event: Omit<Event, "at">): House => ({
  ...h,
  events: [...h.events, { ...event, at: h.now + ms }].sort(
    (a, b) => a.at - b.at,
  ),
});
const list = (who: readonly Who[]) => {
  const all = who.map((w) => (w === "gran" ? "Gran’s lamp" : names[w]));
  return all.length < 2
    ? (all[0] ?? "nobody")
    : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
};

/* ---- Getting up ---- */

/** Milliseconds for each part of the way down, by person. */
const ways: Record<Who, readonly [Spot, number][]> = {
  leo: [
    ["landing", 2700],
    ["hall", 1000],
    ["seat", 1500],
  ],
  mia: [
    ["landing", 1200],
    ["hall", 650],
    ["seat", 900],
  ],
  dad: [
    ["landing", 1000],
    ["hall", 1000],
    ["seat", 1500],
  ],
  mum: [
    ["hall", 1000],
    ["seat", 1300],
  ],
  gran: [
    ["hall", 3200],
    ["seat", 2600],
  ],
};

function come(h: House, who: Who, says: string): House {
  if (!inRoom(h, who) || h.served) return h;
  let next = set(h, who, { says });
  let wait = 1100;
  for (const [to, ms] of ways[who]) {
    next = later(next, wait, { do: "leg", who, to, ms });
    wait += ms;
  }
  return later(next, wait, { do: "sum" });
}

/** Already told to get up, still waiting to leave the room. */
const leaving = (h: House, who: Who) =>
  h.events.some((e) => e.do === "leg" && e.who === who);

/* ---- Reading ---- */

const delay: Record<Who, number> = {
  gran: 250,
  mum: 700,
  mia: 1200,
  leo: 1600,
  dad: 1900,
};

function kindOf(text: string): Kind {
  const t = text.toLowerCase();
  if (/pizza/.test(t)) return "pizza";
  if (/wi-?fi|router|internet/.test(t)) return "wifi";
  if (/please/.test(t)) return "please";
  if (/\bdog\b/.test(t)) return "dog";
  return /dinner|food|eat|table|ready|come/.test(t) ? "dinner" : "other";
}

function read(h: House, who: Who): House {
  if (!h.wifi || (who === "dad" && !h.dadHasPhone)) return h;
  const p = h.people[who];
  const fresh = h.newest - p.knows;
  const peeks = who === "leo" && h.peek;
  const next = set(h, who, {
    knows: h.newest,
    calls: p.calls + fresh,
    ...(!peeks && p.read < h.newest && { read: h.newest, readAt: minute(h) }),
  });
  if (fresh <= 0 || p.at !== "room" || leaving(h, who)) return next;
  const { calls } = next.people[who];
  const say = (says: string | null) => set(next, who, { says });

  // The lamp reads for Gran. Gran is asleep.
  if (who === "gran")
    return calls >= 3 ? come(next, who, "I was resting my eyes.") : next;
  if (h.kind === "dog") return peeks ? next : say("I fed him.");
  if (h.kind === "pizza" && h.lied)
    return who === "leo" && peeks
      ? next
      : say(
          {
            mia: "Is it, though?",
            mum: "Is it sprouts?",
            dad: "Hm.",
            leo: "Sure it is.",
          }[who],
        );
  if (h.kind === "pizza")
    return come(
      next,
      who,
      {
        mia: "PIZZA!",
        mum: "I have a hard stop.",
        dad: "Towel! Towel!",
        leo: "Pizza?",
      }[who],
    );
  switch (who) {
    case "mia":
      if (h.kind === "please") return come(next, who, "You said please.");
      return calls >= 2 ? come(next, who, "I’m coming!") : say("Five minutes!");
    case "mum":
      return calls >= 2
        ? come(next, who, "I have to jump.")
        : say("On a call!");
    case "dad":
      return come(next, who, fresh > 1 ? `${fresh} messages?!` : "Coming!");
    case "leo":
      if (h.kind === "wifi") return come(next, who, "NO. I’m coming.");
      return peeks ? next : come(next, who, "Fine. I read it.");
  }
}

function send(h: House, text: string, ring: boolean): House {
  const rings = h.rings + (ring ? 1 : 0);
  if (!h.wifi)
    return {
      ...h,
      rings,
      caption:
        "The pan uses the same Wi-Fi. Nothing left the kitchen, and nobody will ever know.",
    };
  let next: House = {
    ...h,
    rings,
    newest: h.newest + 1,
    text,
    kind: kindOf(text),
    promised: h.promised || kindOf(text) === "pizza",
    caption: h.served
      ? "Sent. They are sitting right in front of you."
      : "Sent once, to one channel. Every phone in the house lights up.",
  };
  // One open request per phone: ringing ten times doesn't make ten readers.
  for (const who of family)
    if (!next.events.some((e) => e.do === "read" && e.who === who))
      next = later(next, delay[who], { do: "read", who });
  next = {
    ...next,
    events: next.events.filter((e) => e.do !== "sum" || e.at > h.now + 4000),
  };
  if (ring && h.dog.at === "basket" && !h.dogHasPhone)
    next = walkDog(next, "table", 100);
  return later(next, 2600, { do: "sum" });
}

/** What the visitor should notice now. */
function sum(h: House): string {
  if (h.served) return h.caption;
  const here = seated(h);
  const said = family.filter((who) => hasRead(h, who));
  const leo = h.people.leo;
  if (here.length === 5) return "Everybody is here. That almost never happens.";
  if (h.newest === FIRST)
    return `${here.length} of 5 at the table. Not one message needed.`;
  if (h.peek && leo.at !== "room" && leo.knows > leo.read)
    return "Leo came down for a message he never read, says the list. Funny.";
  const board =
    said.length === 5 ? "Read by everybody." : `Read by ${list(said)}.`;
  const table = `${here.length} of 5 at the table.`;
  if (inRoom(h, "gran") && hasRead(h, "gran") && !inRoom(h, "mia"))
    return `${board} The lamp read it. Gran is still asleep.`;
  if (h.peek && inRoom(h, "leo") && here.length >= 2)
    return `${table} Leo: not read. But his phone did light up.`;
  if (!h.dadHasPhone && here.length >= 1)
    return `${table} Dad’s phone is out of reach, so his list entry stands still.`;
  return `${board} ${here.length ? table : "Read is not the same as coming."}`;
}

/* ---- The dog ---- */

const dogWay: readonly DogSpot[] = ["bath", "landing", "basket", "table"];
function walkDog(h: House, to: DogSpot, wait = 0): House {
  let next: House = { ...h, events: h.events.filter((e) => e.do !== "dog") };
  let i = dogWay.indexOf(h.dog.at);
  const end = dogWay.indexOf(to);
  let ms = wait;
  while (i !== end) {
    i += Math.sign(end - i);
    next = later(next, ms, { do: "dog", to: dogWay[i]!, ms: 600 });
    ms += 600;
  }
  return next;
}

/* ---- At the table ---- */

function serve(h: House): House {
  const here = seated(h);
  const what = dish(h.night);
  const fooled = h.promised && what !== "pizza";
  const doubted = h.promised && what === "pizza" && h.lied;
  const dark = family.every((who) => !h.people[who].light);
  const lines: Partial<Record<Who, string>> = dark
    ? { dad: "You turned off. Every. Light." }
    : fooled
      ? {
          mia: "This pizza is green.",
          leo: "I got up for this.",
          gran: "Ooh, sprouts!",
        }
      : doubted
        ? {
            leo: "It was REALLY pizza?",
            mia: "I believed you. A bit.",
            gran: "What’s pizza?",
          }
        : what === "pizza"
          ? {
              mia: "You could have said!",
              leo: "OK. Worth it.",
              dad: "Is there a slice for the bath?",
            }
          : { gran: "Ooh, lovely.", mia: "Is there ketchup?", leo: "Mm." };
  let next: House = {
    ...h,
    served: true,
    lied: h.promised ? fooled : h.lied,
    caption: dark
      ? "Every light upstairs is off. Nobody has ever seen Dad this happy."
      : here.length < 5
        ? `You started with ${here.length} of 5. The dog ate the other ${5 - here.length === 1 ? "plate" : "plates"}.`
        : fooled
          ? "It’s sprouts. They will remember this next time you say pizza."
          : doubted
            ? "It really was pizza. You are forgiven."
            : "Five people, one table, no phones. That was the whole idea.",
  };
  for (const who of family) next = set(next, who, { says: null });
  let ms = 700;
  for (const who of here) {
    const text = lines[who];
    if (!text) continue;
    next = later(next, ms, { do: "line", who, text });
    ms += 2400;
  }
  return next;
}

/* ---- One thing after another ---- */

function run(h: House, e: Event): House {
  switch (e.do) {
    case "read":
      return read(h, e.who!);
    case "leg": {
      const to = e.to as Spot;
      return set(h, e.who!, {
        at: to,
        ...(to === "seat" && { seat: seated(h).length }),
        leg: e.ms ?? 0,
        // The last words stay in the room until the hall is reached.
        ...((to === "seat" || (to === "hall" && ways[e.who!].length > 2)) && {
          says: null,
        }),
      });
    }
    case "dog": {
      const to = e.to as DogSpot;
      return { ...h, dog: { at: to, leg: e.ms ?? 0 } };
    }
    case "phone":
      return read(
        walkDog({ ...h, dogHasPhone: false, dadHasPhone: true }, "table", 900),
        "dad",
      );
    case "sum": {
      const next = { ...h, caption: sum(h) };
      if (h.served || seated(h).length < 5) return next;
      for (const who of family)
        if (h.people[who].says) return run(set(next, who, { says: null }), e);
      return h.events.some((x) => x.do === "serve")
        ? next
        : later(next, 1100, { do: "serve" });
    }
    case "serve":
      return h.served ? h : serve(h);
    case "line": {
      let next = h;
      for (const who of family) next = set(next, who, { says: null });
      return set(next, e.who!, { says: e.text ?? null });
    }
  }
}

/** What they mumble while nobody calls. */
const idle: Record<Who, string> = {
  mum: "You’re on mute, Karl.",
  dad: "O sole mioooo",
  mia: "This tower needs a tower.",
  gran: "Zzz",
  leo: "Ha.",
};
function mumble(h: House): House {
  const m = minute(h);
  let next = h;
  // Every line stays up for two minutes of the house's time.
  if (m % 2 === 0)
    for (const who of family)
      if (h.people[who].says === idle[who])
        next = set(next, who, { says: null });
  const who = (["dad", "mia", "gran", "mum", "leo"] as const)[
    Math.floor(m / 2) % 5
  ]!;
  if (
    m % 2 ||
    // Everybody has had a line: quiet until somebody does something.
    m >= 10 ||
    h.served ||
    h.newest !== FIRST ||
    !inRoom(h, who) ||
    h.people[who].says
  )
    return next;
  return set(next, who, { says: idle[who] });
}

const nextMinute = (h: House) => (Math.floor(h.now / MINUTE) + 1) * MINUTE;
/** Milliseconds until the next thing happens. */
export const pace = (h: House) =>
  Math.max(0, Math.min(h.events[0]?.at ?? Infinity, nextMinute(h)) - h.now);

function step(h: House): House {
  const [event, ...events] = h.events;
  if (event && event.at <= nextMinute(h))
    return run({ ...h, now: Math.max(h.now, event.at), events }, event);
  return mumble({ ...h, now: nextMinute(h) });
}

/* ---- What you can do ---- */

export type Action =
  | { type: "step" }
  | { type: "next" }
  | { type: "again" }
  | ({ now: boolean } & (
      | { type: "ring" }
      | { type: "say"; text: string }
      | { type: "wifi" }
      | { type: "eat" }
      | { type: "dog" }
      | { type: "room"; who: Who }
    ));

/** What pressing a room does now, for its label. */
export function deed(h: House, who: Who): string {
  const p = h.people[who];
  if (!inRoom(h, who))
    return p.light ? "Turn off the light" : "Turn it on again";
  switch (who) {
    case "mia":
      return "Knock at Mia’s";
    case "gran":
      return "Wake Gran";
    case "mum":
      return "Wave at Mum";
    case "dad":
      return h.dadHasPhone || h.dogHasPhone
        ? "Splash Dad"
        : "Bring Dad’s phone";
    case "leo":
      return !h.caught
        ? "Ask Leo"
        : h.peek
          ? "Take out his peek"
          : "Ask Leo again";
  }
}

/** What stays awake in the dark. */
const night: Record<Who, string> = {
  gran: "Light off. A mouse has waited all day for this chair.",
  mia: "Light off. The stars on Mia’s wall are on.",
  mum: "Light off. Karl is still on the call.",
  dad: "Light off. The duck sees everything.",
  leo: "Light off. Leo’s game is still running.",
};

function visit(h: House, who: Who): House {
  const p = h.people[who];
  if (!inRoom(h, who)) {
    const next = set(h, who, { light: !p.light });
    const off = family.filter((w) => !next.people[w].light).length;
    if (p.light && off === 5)
      return {
        ...(h.people.dad.at === "seat"
          ? set(next, "dad", { says: "All five. I’m so proud." })
          : next),
        caption: "All five lights off. Dad has waited years for this.",
      };
    return {
      ...next,
      caption: p.light ? night[who] : "Light on. An empty room says thank you.",
    };
  }
  if (h.served)
    return {
      ...set(h, who, { says: "Is there any left?" }),
      caption: `${names[who]} missed dinner. The dog did not.`,
    };
  if (leaving(h, who))
    return { ...h, caption: `${names[who]} is already getting up.` };
  switch (who) {
    case "mia":
      return p.calls > 0
        ? {
            ...come(h, who, "OK, OK!"),
            caption: "One message and one knock. Mia gives in.",
          }
        : {
            ...set(h, who, { says: "Look! A castle!" }),
            caption:
              "Mia hasn’t heard anything about dinner. Nice castle, though.",
          };
    case "gran":
      return {
        ...come(h, who, "I was listening."),
        caption:
          hasRead(h, "gran") && h.newest > FIRST
            ? "Her lamp had read the message long ago. Read is about the device, not about Gran."
            : "Gran is awake. She was never asleep, she says.",
      };
    case "mum":
      return p.calls > 0
        ? {
            ...come(h, who, "Got to go!"),
            caption:
              "Mum leaves her call. Nobody there has seen her trousers before.",
          }
        : {
            ...set(h, who, { says: "Sorry, my family." }),
            caption: "Mum waves back. The whole meeting waves too.",
          };
    case "dad":
      if (h.dadHasPhone || h.dogHasPhone)
        return {
          ...set(h, who, {
            says: h.dadHasPhone ? "Hey! My phone!" : "Good dog!",
          }),
          caption:
            "Dad has his phone and his bubbles. He needs a reason to move.",
        };
      return {
        ...later(
          walkDog({ ...h, dogHasPhone: true }, "bath"),
          h.dog.at === "table" ? 2500 : 1900,
          { do: "phone" },
        ),
        caption:
          h.newest > FIRST
            ? "The dog takes Dad his phone. It reads everything it missed in one go."
            : "The dog takes Dad his phone. Now he can be called.",
      };
    case "leo": {
      if (!h.caught)
        return {
          ...set(h, who, {
            says: h.newest > FIRST ? "Nothing came." : "What?",
          }),
          caught: true,
          caption:
            "Leo reads with peek=true. He sees everything, and the list never knows.",
        };
      if (h.peek) {
        const next: House = {
          ...set(h, who, { says: "That’s private!" }),
          peek: false,
          caption:
            "No more peeking. From now on Leo’s reads count like everybody’s.",
        };
        // He already knows what it says, so now the list may know it too.
        return p.calls > 0
          ? come(
              set(next, who, {
                read: h.newest,
                readAt: minute(h),
                knows: h.newest,
              }),
              who,
              "Fine. I read it.",
            )
          : next;
      }
      return {
        ...set(h, who, { says: "I’m reading, OK?" }),
        caption: "Leo can’t hide any more. Send him something.",
      };
    }
  }
}

function toggleWifi(h: House): House {
  if (h.wifi) {
    let next: House = {
      ...h,
      wifi: false,
      caption: h.served
        ? "Wi-Fi off. Nobody at the table notices. Beautiful."
        : inRoom(h, "leo") || inRoom(h, "mum")
          ? "Wi-Fi off. It works better than any message. But now the pan is off too."
          : "Wi-Fi off. No phone gets anything now, and the pan can’t send.",
    };
    next = come(next, "leo", "The internet is broken!");
    return come(next, "mum", "Hello? Hello?");
  }
  let next: House = {
    ...h,
    wifi: true,
    caption:
      "Wi-Fi on. Every phone asks what it missed since its last message.",
  };
  for (const who of family)
    if (h.people[who].knows < h.newest)
      next = later(next, delay[who], { do: "read", who });
  return next;
}

function act(h: House, action: Action): House {
  switch (action.type) {
    case "ring":
      return send(h, "Dinner!", true);
    case "say":
      return send(h, action.text, false);
    case "wifi":
      return toggleWifi(h);
    case "room":
      return visit(h, action.who);
    case "eat":
      if (h.served)
        return { ...h, caption: "Everything is eaten. Try the next evening." };
      if (!seated(h).length)
        return { ...h, caption: "Eat alone? The dog says you are not alone." };
      // Whoever is on the stairs is too late.
      return serve({
        ...h,
        events: h.events.filter((e) => e.do !== "sum" && e.do !== "serve"),
      });
    case "dog":
      return {
        ...(h.dog.at === "basket" && !h.dogHasPhone ? walkDog(h, "table") : h),
        caption:
          "The dog has no phone and has read nothing. He is always first. And yes, everybody fed him.",
      };
    default:
      return h;
  }
}

export function play(h: House, action: Action): House {
  if (action.type === "step") return step(h);
  if (action.type === "again") return start;
  if (action.type === "next") return evening(h.night + 1, h.lied);
  let next: House = { ...act(h, action), touched: true };
  // Paused or reduced motion: no steps will come, so finish everything here.
  if (action.now)
    for (let i = 0; i < 200 && next.events.length; i++) {
      const [event, ...events] = next.events;
      next = run(
        { ...next, now: Math.max(next.now, event!.at), events },
        event!,
      );
    }
  return next;
}
