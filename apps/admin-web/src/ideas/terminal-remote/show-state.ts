/**
 * The dog show's rules, as plain state. They copy the hub's and those of the
 * agent in the prompt: whoever isn't in the chat gets a 404; a chat keeps its
 * newest N messages; one message holds 2,000 characters; the agent looks at
 * the sender's id first, and text only picks a trick from a fixed list.
 * Nothing here talks to the API.
 */
export const KEEPS = 6; // the hub's default is 30
export const FULL = 7; // hedgehogs that fit in the ring
const CALM = 4;

export const ids = { you: "a41c", stranger: "7f3e", dog: "c0de" } as const;
export type Who = keyof typeof ids;

export type Trick = "speak" | "fetch" | "sit" | "back" | "roll";
export const tricks: readonly {
  id: Trick;
  name: string;
  job: string;
  words: readonly string[];
}[] = [
  {
    id: "speak",
    name: "Speak",
    job: "Tell me how the machine is",
    words: ["speak", "status"],
  },
  {
    id: "fetch",
    name: "Fetch the log",
    job: "Send me today’s log file",
    words: ["fetch the log", "fetch the logs", "fetch log", "fetch logs"],
  },
  {
    id: "sit",
    name: "Sit on the queue",
    job: "Pause the waiting jobs",
    words: ["sit on the queue", "sit"],
  },
  {
    id: "back",
    name: "Back up the barrel",
    job: "Copy the database",
    words: ["back up the barrel", "back up", "backup"],
  },
  {
    id: "roll",
    name: "Roll over",
    job: "Restart the website",
    words: ["roll over"],
  },
];

/** What he does with his body; dog-acts.ts knows how. */
export type Act =
  | "wait"
  | "listen"
  | "trot"
  | "bark"
  | "grab"
  | "bonk"
  | "puzzled"
  | "crunch"
  | "drop"
  | "pride"
  | "ouch"
  | "dignity"
  | "reverse"
  | "roll"
  | "tiltL"
  | "tiltR"
  | "topple"
  | "look"
  | "yawn"
  | "turnaway"
  | "scratch"
  | "nap"
  | "stare"
  | "hide"
  | "zoom"
  | "blush"
  | "pat";
export type Place =
  "mat" | "wood" | "gate" | "out" | "queue" | "drive" | "barrel" | "hide";

export interface Message {
  readonly id: number;
  readonly from: Who;
  /** The name the device had when it wrote this. Anybody can pick a name. */
  readonly name: string;
  readonly text: string;
  readonly note?: string;
}

interface Beat {
  readonly act: Act;
  readonly ms: number;
  readonly to?: Place;
  /** What changes in the ring when the beat starts. */
  readonly also?: (s: Show) => Show;
}

export interface Show {
  /** Oldest first, never more than KEEPS. */
  readonly messages: readonly Message[];
  readonly newest: number;
  /** He has read everything up to this id. */
  readonly read: number;
  /** Your commands that fell out of the chat before he read them. */
  readonly lost: number;
  readonly dog: {
    readonly act: Act;
    /** Counts the beats, so the same act can start again. */
    readonly n: number;
    readonly at: Place;
    readonly ms: number;
    readonly holds: "log" | "piece" | null;
    /** The last act worth a picture, for people who switched movement off. */
    readonly pose: Act;
  };
  readonly beats: readonly Beat[];
  readonly last: string;
  readonly inChat: boolean;
  readonly listed: boolean;
  /** 0 plain, 1 moustache, 2 dressed as you, 3 dressed as the dog. */
  readonly outfit: number;
  readonly strangerSays: string;
  readonly tries: number;
  readonly tilts: number;
  readonly pats: number;
  readonly done: number;
  readonly fetches: number;
  /** Waiting jobs, first in line first. */
  readonly jobs: readonly number[];
  readonly paused: boolean;
  readonly copies: number;
  readonly logAtHome: boolean;
  /** Bitten off and lying at the gate; and already with you. */
  readonly pieces: number;
  readonly pile: number;
  readonly lights: boolean;
  readonly jury: {
    readonly cards: readonly [number, number, number] | null;
    readonly n: number;
  };
  /** Judge three has lost his hat. */
  readonly unmasked: boolean;
  readonly ribbons: number;
  readonly best: boolean;
  readonly caption: string;
}

export const start: Show = {
  messages: [
    { id: 1, from: "you", name: "you", text: "Speak" },
    {
      id: 2,
      from: "dog",
      name: "dog",
      text: "Up 12 days. Disk 61% full. 4 jobs waiting. No copy of the database.",
    },
    { id: 3, from: "you", name: "you", text: "Make me a sandwich" },
    {
      id: 4,
      from: "dog",
      name: "dog",
      text: "“Make me a sandwich” is not on my list. Nothing was run.",
    },
    { id: 5, from: "you", name: "you", text: "Roll over" },
    {
      id: 6,
      from: "dog",
      name: "dog",
      text: "Website restarted. Gone for 2 seconds.",
    },
  ],
  newest: 6,
  read: 6,
  lost: 0,
  dog: { act: "wait", n: 0, at: "mat", ms: 0, holds: null, pose: "wait" },
  beats: [],
  last: "Sit on the queue",
  inChat: true,
  listed: false,
  outfit: 0,
  strangerSays: "",
  tries: 0,
  tilts: 0,
  pats: 0,
  done: 0,
  fetches: 0,
  jobs: [1, 2, 3, 4],
  paused: false,
  copies: 0,
  logAtHome: true,
  pieces: 0,
  pile: 0,
  lights: true,
  jury: { cards: null, n: 0 },
  unmasked: false,
  ribbons: 0,
  best: false,
  caption:
    "Your computer is the dog. He knows five tricks. Pick one, or type him something he doesn’t know.",
};

const WINS = 5;
const tidy = (text: string) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[.!?]+$/, "")
    .replace(/\s+/g, " ");
const short = (text: string, max = 32) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
const plural = (n: number, one: string, more: string) =>
  `${n} ${n === 1 ? one : more}`;

/** The whole text has to match: “sit; rm -rf /” is not “sit”. */
export const known = (text: string): Trick | null =>
  tricks.find((t) => t.words.includes(tidy(text)))?.id ?? null;

function post(s: Show, from: Who, text: string, note?: string): Show {
  const name = from === "stranger" ? names[s.outfit]! : from;
  const message = { id: s.newest + 1, from, name, text, ...(note && { note }) };
  const all = [...s.messages, message];
  const gone = all
    .slice(0, -KEEPS)
    .filter((m) => m.id > s.read && m.from === "you").length;
  return {
    ...s,
    messages: all.slice(-KEEPS),
    newest: message.id,
    lost: s.lost + gone,
  };
}
export const names = ["stranger", "stranger", "you", "dog"] as const;

const say = (caption: string) => (s: Show) => ({ ...s, caption });
const both =
  (...steps: ((s: Show) => Show)[]) =>
  (s: Show) =>
    steps.reduce((now, step) => step(now), s);

/** The jury loves nothing more than a dog who doesn't do as he is told. */
const cards =
  (a: number, b: number, c: number) =>
  (s: Show): Show => {
    const perfect = a + b + c >= 30;
    const ribbons = Math.min(WINS, s.ribbons + (perfect ? 1 : 0));
    const best = ribbons === WINS;
    return {
      ...s,
      jury: { cards: [a, b, c], n: s.jury.n + 1 },
      ribbons,
      best,
      ...(best &&
        !s.best && {
          beats: [
            ...s.beats,
            {
              act: "pride" as const,
              ms: 2400,
              also: say(
                "Best in show. Five times he was asked for something wrong, and five times he did nothing, beautifully.",
              ),
            },
          ],
        }),
    };
  };

const logs = [
  [
    "08:01 Postman. Barked. 08:02 Postman left. It works every time.",
    "10:15 Squirrel. 10:15 Squirrel. 10:16 The same squirrel.",
    "13:40 Nightly job ran. Nobody has told it about days.",
  ],
  [
    "12:00 Smelled lunch. 12:01 Not my lunch.",
    "14:30 Warning: tail behind me again. Chased it. 14:31 Lost it.",
    "15:10 Website slow. Stared at it. 15:11 Website fast.",
  ],
] as const;
const sizes = ["2,000", "2,000", "2,000", "1,204"];

function part(i: number) {
  return (s: Show): Show => {
    const lines = logs[(s.fetches - 1) % logs.length]!;
    const text =
      lines[i] ??
      `17:58 Today: ${plural(s.done, "trick", "tricks")}, ${plural(s.tilts + s.tries, "strange request", "strange requests")}. Waiting at the door.`;
    return {
      ...post(s, "dog", text, `Part ${i + 1} of 4, ${sizes[i]} characters`),
      dog: { ...s.dog, holds: null },
      pile: Math.min(8, s.pile + 1),
    };
  };
}

function fetching(s: Show): Beat[] {
  const learned = s.fetches > 0;
  const holds = (what: "log" | "piece" | null) => (x: Show) => ({
    ...x,
    dog: { ...x.dog, holds: what },
  });
  return [
    { act: "trot", ms: 1000, to: "wood" },
    {
      act: "grab",
      ms: 550,
      also: (x) => ({ ...holds("log")(x), logAtHome: false, pile: 0 }),
    },
    { act: "trot", ms: 1150, to: "gate" },
    ...(learned
      ? []
      : [
          {
            act: "bonk" as const,
            ms: 1050,
            also: say(
              "The log is longer than the gate. One message holds 2,000 characters, not one more.",
            ),
          },
          { act: "puzzled" as const, ms: 1500 },
        ]),
    {
      act: "crunch",
      ms: 750,
      also: (x) => ({
        ...holds(null)(x),
        pieces: 4,
        fetches: x.fetches + 1,
      }),
    },
    ...[0, 1, 2, 3].flatMap((i): Beat[] => [
      {
        act: "grab",
        ms: 260,
        to: "gate",
        also: (x) => ({ ...holds("piece")(x), pieces: x.pieces - 1 }),
      },
      { act: "trot", ms: 520, to: "out" },
      { act: "drop", ms: 260, also: part(i) },
      ...(i < 3
        ? [{ act: "trot" as const, ms: 430, to: "gate" as const }]
        : []),
    ]),
    {
      act: "pride",
      ms: 2300,
      also: both(
        cards(6, 7, 2),
        (x) => ({ ...x, logAtHome: true, done: x.done + 1 }),
        say(
          learned
            ? "He remembers the gate now. Four pieces, four messages, 7,204 characters of dog."
            : "7,204 characters, so it came in 4 pieces. He made four trips and would like you to know that.",
        ),
      ),
    },
    { act: "trot", ms: 900, to: "mat" },
  ];
}

const finish = (points: [number, number, number], caption: string) =>
  both(cards(...points), say(caption), (s) => ({ ...s, done: s.done + 1 }));

function perform(s: Show, trick: Trick): Beat[] {
  if (trick === "sit" && s.paused)
    return [
      {
        act: "dignity",
        ms: 1400,
        also: both(
          (x) => post(x, "dog", "Already sitting. The hedgehog can confirm."),
          finish([5, 5, 9], "He is still sitting on the queue. Nothing moves."),
        ),
      },
    ];
  switch (trick) {
    case "speak":
      return [
        {
          act: "bark",
          ms: 1500,
          also: both(
            (x) =>
              post(
                x,
                "dog",
                `Up 12 days. Disk ${61 + x.copies * 7}% full. ${plural(x.jobs.length, "job", "jobs")} waiting. ${x.copies ? plural(x.copies, "copy", "copies") : "No copy"} of the database.`,
              ),
            finish(
              [4, 5, 3],
              s.copies || s.paused
                ? "He looked again and told you what is true now. The jury has seen barking before."
                : "He looked at the machine and told you. The jury has seen barking before.",
            ),
          ),
        },
      ];
    case "fetch":
      return fetching(s);
    case "sit":
      return [
        { act: "trot", ms: 1000, to: "queue" },
        {
          act: "ouch",
          ms: 1300,
          also: (x) => ({ ...x, paused: true }),
        },
        {
          act: "dignity",
          ms: 1500,
          also: both(
            (x) =>
              post(
                x,
                "dog",
                `Queue paused. ${plural(x.jobs.length, "job", "jobs")} waiting. The first one is sharp.`,
              ),
            finish(
              [6, 7, 9],
              "The queue is paused. Jobs keep coming and wait behind him, until you ask for another trick.",
            ),
          ),
        },
      ];
    case "back":
      return [
        { act: "trot", ms: 850, to: "drive" },
        { act: "reverse", ms: 1700, to: "barrel" },
        {
          act: "bonk",
          ms: 900,
          also: both(
            (x) => ({ ...x, copies: Math.min(3, x.copies + 1) }),
            (x) =>
              post(
                x,
                "dog",
                `Database copied. ${s.copies >= 3 ? "The oldest copy had to go, I keep three." : `That makes ${plural(x.copies, "copy", "copies")}.`}`,
              ),
          ),
        },
        {
          act: "pride",
          ms: 1300,
          also: finish(
            [5, 6, 1],
            "“Back up” means a copy, he knows that. He just likes the beeping.",
          ),
        },
        { act: "trot", ms: 800, to: "mat" },
      ];
    case "roll":
      return [
        ...(s.dog.at === "mat"
          ? []
          : [{ act: "trot" as const, ms: 800, to: "mat" as const }]),
        {
          act: "roll",
          ms: 1900,
          also: (x) => ({ ...x, lights: false }),
        },
        {
          act: "wait",
          ms: 700,
          also: both(
            (x) => ({ ...x, lights: true }),
            (x) => post(x, "dog", "Website restarted. Gone for 2 seconds."),
            finish(
              [7, 8, 3],
              "Off and on again. Oldest trick in computing, and he does it with four legs in the air.",
            ),
          ),
        },
      ];
  }
}

/** He is still a dog: some words get a look. None of them gets a job done. */
function odd(text: string): Beat[] | null {
  const has = (...words: string[]) =>
    words.some((w) => new RegExp(`\\b${w}s?\\b`).test(tidy(text)));
  const reply = (line: string) => (s: Show) => post(s, "dog", line);
  if (has("cat", "kitten", "meow"))
    return [
      { act: "stare", ms: 1700, also: say("He is not moving at all.") },
      {
        act: "stare",
        ms: 2300,
        also: both(
          (s) => ({ ...s, unmasked: true }),
          reply(`“${short(text)}” is not on my list. I did look.`),
          cards(10, 10, 11),
          say(
            "“Cat” is not a trick, so nothing ran. But he has had a feeling about judge three all day.",
          ),
        ),
      },
    ];
  if (has("bath", "vet", "shower", "shampoo"))
    return [
      { act: "trot", ms: 700, to: "hide" },
      {
        act: "hide",
        ms: 2800,
        also: both(
          reply(`“${short(text)}” is not on my list. I am not here.`),
          cards(10, 10, 10),
          say("Not on the list, so nothing ran. Except the dog."),
        ),
      },
      { act: "trot", ms: 900, to: "mat" },
    ];
  if (has("walk", "walkies", "ball", "squirrel", "park", "treat", "biscuit"))
    return [
      {
        act: "zoom",
        ms: 2300,
        also: both(
          reply(`“${short(text)}” is not on my list. It should be.`),
          cards(10, 10, 10),
          say(
            "He knows the word. He would love to. It’s still not on the list, so no job ran.",
          ),
        ),
      },
    ];
  if (has("good", "clever", "love", "thank", "thanks"))
    return [
      {
        act: "blush",
        ms: 2300,
        also: both(
          reply(`“${short(text)}” is not on my list. Please say it again.`),
          cards(10, 10, 10),
          say(
            "That isn’t a trick, so nothing ran. Something happened, though.",
          ),
        ),
      },
    ];
  return null;
}

const strange = [
  "He tilted his head. Your text only picks from his list, it is never run as a command.",
  "Not on his list, so nothing happened. That is the trick the jury came for.",
  "He thought about it so hard that he fell over. Your files are fine.",
] as const;

function refuse(s: Show, text: string): Beat[] {
  const act = (["tiltR", "tiltL", "topple"] as const)[s.tilts % 3]!;
  const hidden = known(text.split(/[;&|]/)[0]!);
  return [
    {
      act,
      ms: act === "topple" ? 2700 : 2100,
      also: both(
        (x) => ({ ...x, tilts: x.tilts + 1 }),
        (x) =>
          post(
            x,
            "dog",
            `“${short(text)}” is not on my list. Nothing was run.`,
          ),
        cards(10, 10, 10),
        say(
          hidden
            ? "It starts like a trick, but it isn’t one. The whole text has to match his list."
            : strange[s.tilts % 3]!,
        ),
      ),
    },
  ];
}

const yawns = [
  {
    act: "yawn",
    line: "The same words, but from another device. He looked at the id, not at the coat.",
  },
  {
    act: "turnaway",
    line: "A moustache. It’s still device 7f3e, and 7f3e is not on his list.",
  },
  {
    act: "scratch",
    line: "He changed his device’s name to “you”. Names can be changed. The id can’t.",
  },
  {
    act: "nap",
    line: "Dressed as the dog, named “dog”. Still 7f3e. The dog is asleep.",
  },
] as const;

/** Decides about one message: first who, then what. */
function answer(s: Show, m: Message): Beat[] {
  const stranger = m.from === "stranger";
  if (stranger && !s.listed) {
    const { act, line } = yawns[s.outfit]!;
    return [
      { act: "look", ms: 1100 },
      {
        act,
        ms: 2600,
        also: both(cards(10, 10, 10), say(line), (x) => ({
          ...x,
          tries: x.tries + 1,
          strangerSays: ["Hm.", "It’s me.", "But I’m you.", "Woof?"][x.outfit]!,
        })),
      },
      // Back in a moment, as somebody else.
      {
        act: "wait",
        ms: 500,
        also: (x) => ({ ...x, outfit: Math.min(3, x.outfit + 1) }),
      },
    ];
  }
  const trick = known(m.text);
  const up: Beat[] =
    s.paused && trick !== "sit"
      ? [
          {
            act: "listen",
            ms: 350,
            also: (x) => ({ ...x, paused: false }),
          },
        ]
      : [{ act: "listen", ms: 350 }];
  if (!trick) {
    const beats = odd(m.text) ?? refuse(s, m.text);
    // Whatever he stands up for ends the pause; a tilt he can do sitting.
    return beats.some((b) => b.to || b.act === "zoom" || b.act === "topple")
      ? [...up, ...beats]
      : [{ act: "listen", ms: 350 }, ...beats];
  }
  const beats = perform(s, trick);
  if (!stranger) {
    const checks = say(
      `“${short(m.text)}”, from device a41c. That’s you, and the trick is on his list. Off he goes.`,
    );
    const first = { ...up[0]!, also: both(checks, up[0]!.also ?? ((x) => x)) };
    return [first, ...beats];
  }
  return [
    ...up,
    ...beats,
    {
      act: "look",
      ms: 1200,
      also: both(
        cards(0, 0, 0),
        (x) => ({ ...x, strangerSays: "Good boy." }),
        say(
          "He did it for the stranger, because you put 7f3e on the list. Three zeros, and they are for you.",
        ),
      ),
    },
  ];
}

const next = (s: Show) =>
  s.messages.find((m) => m.id > s.read && m.from !== "dog");
export const busy = (s: Show) => s.beats.length > 0 || s.dog.act !== "wait";

const posed: readonly Act[] = [
  "wait",
  "listen",
  "trot",
  "grab",
  "drop",
  "look",
];

function step(s: Show): Show {
  const [beat, ...beats] = s.beats;
  if (beat) {
    // With more waiting he hurries, as far as short legs allow.
    const rate = next(s) ? 0.6 : 1;
    const dog = {
      ...s.dog,
      act: beat.act,
      n: s.dog.n + 1,
      at: beat.to ?? s.dog.at,
      ms: beat.ms * rate,
      pose: posed.includes(beat.act) ? s.dog.pose : beat.act,
    };
    const now = { ...s, beats, dog };
    return beat.also ? beat.also(now) : now;
  }
  const message = next(s);
  if (message)
    return step({ ...s, read: message.id, beats: answer(s, message) });
  if (s.dog.act === "wait") return s;
  return {
    ...s,
    dog: { ...s.dog, act: "wait", n: s.dog.n + 1, ms: 0 },
    lost: 0,
    caption: s.lost
      ? `${plural(s.lost, "command", "commands")} of yours fell out before he could read ${s.lost === 1 ? "it" : "them"}. This chat keeps the newest ${KEEPS} messages.`
      : s.caption,
  };
}

/** Milliseconds until the next step, or null when he just waits for you. */
export const pace = (s: Show): number | null =>
  busy(s) ? s.dog.ms : next(s) ? 0 : null;

/** The queue has its own clock. */
export const queuePace = (s: Show): number | null =>
  !s.lights || (s.paused && s.jobs.length >= FULL)
    ? null
    : !s.paused && s.jobs.length > CALM
      ? 420
      : 2800;

function tick(s: Show): Show {
  if (queuePace(s) === null) return s;
  const come = (s.jobs.at(-1) ?? 0) + 1;
  if (s.paused) return { ...s, jobs: [...s.jobs, come] };
  const jobs = s.jobs.slice(1);
  return { ...s, jobs: jobs.length < CALM ? [...jobs, come] : jobs };
}

export type Action =
  | { type: "step" }
  | { type: "tick" }
  | { type: "reset" }
  | { type: "say"; text: string; now: boolean }
  | { type: "stranger"; now: boolean }
  | { type: "pat"; now: boolean }
  | { type: "chat" }
  | { type: "list" };

function act(s: Show, action: Action): Show {
  switch (action.type) {
    case "say": {
      const text = action.text.trim().slice(0, 2000);
      if (!text) return s;
      const sent = { ...post(s, "you", text), last: text };
      return busy(s)
        ? {
            ...sent,
            caption: `He is busy. “${short(text)}” waits in the chat until he looks again.`,
          }
        : step(sent);
    }
    case "stranger": {
      if (!s.inChat)
        return {
          ...s,
          strangerSays: "404. What chat?",
          caption:
            "The stranger is not in the chat. The hub answers 404, as if there were no chat. The dog never hears of it.",
        };
      const sent = {
        ...post(s, "stranger", s.last),
        strangerSays: `“${short(s.last, 24)}”`,
      };
      return busy(s)
        ? {
            ...sent,
            caption: "The stranger wrote too. The dog will look at it later.",
          }
        : step(sent);
    }
    case "pat": {
      const pats = s.pats + 1;
      if (busy(s)) return { ...s, pats, caption: "Not now. He is working." };
      return {
        ...s,
        pats,
        dog: { ...s.dog, act: "pat", n: s.dog.n + 1, ms: 1900, pose: "pat" },
        caption: s.paused
          ? "A pat, but he stays where he is. He is sitting on the queue."
          : pats % 2
            ? "No message, no trick. Just a pat. From the park that takes a long arm."
            : "Still no trick. The tail is a power cable, by the way. Mind the plug.",
      };
    }
    case "chat":
      return {
        ...s,
        inChat: !s.inChat,
        strangerSays: "",
        caption: s.inChat
          ? "You took the stranger out of the chat. The hub won’t take his messages now, and he can’t read yours."
          : "The stranger is back in the chat. He can read and write there, but the dog has his own list.",
      };
    case "list":
      return {
        ...s,
        listed: !s.listed,
        strangerSays: "",
        caption: s.listed
          ? "7f3e is off the dog’s list. The stranger can still write. The dog just doesn’t care."
          : "7f3e is on the dog’s list now. The dog will do what the stranger says. The jury looks at you.",
      };
    default:
      return s;
  }
}

export function play(s: Show, action: Action): Show {
  if (action.type === "step") return step(s);
  if (action.type === "tick") return tick(s);
  if (action.type === "reset")
    return {
      ...start,
      dog: { ...start.dog, n: s.dog.n + 1 },
      caption: "Everybody back to their places. He has already forgiven you.",
    };
  let after = act(s, action);
  // Reduced motion, or off screen: no steps will come, so finish here.
  if ("now" in action && action.now) {
    for (let i = 0; i < 400 && (busy(after) || next(after)); i++)
      after = step(after);
    while (!after.paused && after.jobs.length > CALM) after = tick(after);
  }
  return after;
}
