/** Who comes to the kiosk, and what each of them can't be talked out of. */
export type Who = "plum" | "klink" | "benno" | "greta" | "tilo";
export type Mood = "calm" | "doubt" | "happy" | "smug";

export interface Reply {
  readonly text: string;
  /** The beat this leads to. Not used when you try to send the key. */
  readonly to: string;
  readonly key?: true;
}
export interface Beat {
  readonly says: string;
  readonly mood: Mood;
  readonly replies: readonly Reply[];
  /** Got what they came for: they leave with this many socks. */
  readonly buys?: number;
}
interface Script {
  readonly name: string;
  readonly they: "he" | "she";
  /** What you can type for them when you stand on their side. */
  readonly asks: readonly [string, string];
  /** What they answer to words of your own. */
  readonly chatter: readonly [string, string, string];
  /** After a goodbye that came too early. */
  readonly parting: string;
  /** "start" is the first visit, "again" every later one. */
  readonly beats: Readonly<Record<string, Beat>>;
}

const to = (text: string, beat: string): Reply => ({ text, to: beat });
const beat = (
  says: string,
  mood: Mood,
  replies: readonly Reply[],
  buys?: number,
): Beat => ({ says, mood, replies, ...(buys !== undefined && { buys }) });
const theKey: Reply = { text: "Here, catch the key.", to: "", key: true };

const fromBehind = to("From back here, it’s a right one.", "sold");
const onlyLeft = to("We only sell left ones.", "other");
const klinkStart = [
  to("It stays on its hook.", "describe"),
  to("What do you want to open?", "open"),
  theKey,
];
const pair = to("Sold. Twice.", "sold");
const one = to("Sold.", "sold");

export const scripts: Readonly<Record<Who, Script>> = {
  plum: {
    name: "Mr Plum",
    they: "he",
    asks: ["Hello? My foot is still cold.", "Is that splashing I hear?"],
    chatter: [
      "Is that a yes for the right one?",
      "My foot can’t read. I can.",
      "Noted. One right sock, please.",
    ],
    parting: "Then I’ll queue again. I’m good at queueing.",
    beats: {
      start: beat("One right sock, please.", "calm", [
        onlyLeft,
        to("Put a left one on it.", "foot"),
      ]),
      other: beat("Then the left one on the right, please.", "smug", [
        to("That’s still a left one.", "proof"),
        to("There is no right.", "cold"),
      ]),
      foot: beat("My right foot would know.", "doubt", [
        to("Feet can’t tell.", "proof"),
        to("Don’t tell it.", "cold"),
      ]),
      proof: beat("Have you asked the sock?", "doubt", [
        fromBehind,
        to("Yes. It said left.", "cold"),
      ]),
      cold: beat("I’ve got all day. And one cold foot.", "smug", [
        fromBehind,
        onlyLeft,
      ]),
      wrong: beat("Oh. Now that I see it: do you have it in left?", "doubt", [
        to("Yes. Only in left.", "listen"),
        to("Please go home.", "cold"),
      ]),
      sold: beat("From behind… so it is! I’ll take it.", "happy", [], 1),
      listen: beat("At last, a shop that listens.", "happy", [], 1),
      again: beat("It turned round in the wash. Now it’s left.", "doubt", [
        onlyLeft,
        fromBehind,
      ]),
    },
  },
  klink: {
    name: "Mrs Klink",
    they: "she",
    asks: ["I can hear it jingle.", "Does the key have a key?"],
    chatter: [
      "Yes, yes. And the key?",
      "You write beautifully. Do you also give away keys?",
      "I read “key”. I always read “key”.",
    ],
    parting: "You’ll dream of me. And of keys.",
    beats: {
      start: beat(
        "What a lovely key you must have. May I hold it?",
        "smug",
        klinkStart,
      ),
      describe: beat("Then describe it to me. Slowly.", "smug", [
        to("Long. That’s all I’ll say.", "long"),
        theKey,
      ]),
      open: beat("Open? I collect. I have 211 keys and no door.", "calm", [
        to("Take a sardine tin key.", "sardine"),
        to("It stays on its hook.", "describe"),
      ]),
      long: beat("Long! I have to sit down.", "happy", [
        to("Take a sardine tin key.", "sardine"),
        theKey,
      ]),
      sardine: beat("Number 212. And it’s curly!", "happy", [], 0),
      again: beat("I’ve counted again. One is missing. Yours.", "smug", [
        ...klinkStart,
      ]),
    },
  },
  benno: {
    name: "Benno",
    they: "he",
    asks: ["Are you under water too?", "Can I try one on in the sea?"],
    chatter: [
      "Sorry, there’s water in my ear.",
      "Is that the same under water?",
      "Interesting. And when it’s wet?",
    ],
    parting: "Blub.",
    beats: {
      start: beat("Are your socks waterproof?", "calm", [
        to("No. They get wet.", "wet"),
        to("Yes, completely.", "in"),
      ]),
      wet: beat("Good, so do I. Which one can dive?", "happy", [
        to("The left one.", "deep"),
        to("None of them.", "first"),
      ]),
      in: beat("Then how does my foot get in?", "doubt", [
        to("OK, they’re not.", "wet"),
        to("Very slowly.", "deep"),
      ]),
      deep: beat("How deep is it guaranteed?", "calm", [
        to("Up to the knee.", "sold"),
        to("No sock has come back.", "first"),
      ]),
      first: beat("Then mine will be the first sock down there!", "happy", [
        to("Good luck to you both.", "sold"),
        to("Please don’t.", "deep"),
      ]),
      sold: beat("Perfect. The other foot stays dry.", "happy", [], 1),
      again: beat("A fish moved into it. One more, for me.", "calm", [
        to("And the fish?", "fish"),
        to("Up to the knee.", "sold"),
      ]),
      fish: beat("He’s very happy. He doesn’t need a pair.", "happy", [one]),
    },
  },
  greta: {
    name: "Captain Greta",
    they: "she",
    asks: ["No hurry. I’ve waited 20 years.", "Is it warm, your bath?"],
    chatter: [
      "Aye. One left sock.",
      "That’s a long talk for a short sock.",
      "Aye, aye. And now the sock.",
    ],
    parting: "Aye. I’ll stand over there. On one leg.",
    beats: {
      start: beat("One left sock. Just the one.", "calm", [
        one,
        to("Not a pair?", "leg"),
      ]),
      leg: beat("I have one foot and one table leg.", "doubt", [
        one,
        to("And for the table leg?", "table"),
      ]),
      table: beat("It has a felt pad. It wants for nothing.", "smug", [one]),
      sold: beat("Twenty years I’ve looked for this shop!", "happy", [], 1),
      again: beat("One for the parrot. He hops.", "calm", [
        one,
        to("Which foot?", "parrot"),
      ]),
      parrot: beat("I asked him. He said “which foot”.", "smug", [one]),
    },
  },
  tilo: {
    name: "Tilo",
    they: "he",
    asks: ["Is there music back there?", "One, two, left, left."],
    chatter: [
      "I can’t answer now, I’m counting.",
      "Is that a slow one or a quick one?",
      "Two left ones. That’s why I say it twice.",
    ],
    parting: "Step, step, and off.",
    beats: {
      start: beat("A pair, please. Two left ones.", "calm", [
        pair,
        to("Are you sure?", "sure"),
      ]),
      sure: beat("My dancing teacher is.", "smug", [
        pair,
        to("Show me a step.", "step"),
      ]),
      step: beat("I just did. That was your flowerpot.", "smug", [pair]),
      sold: beat("At last, a pair that matches me!", "happy", [], 2),
      again: beat("They danced off without me. Two more.", "calm", [
        pair,
        to("Are you sure?", "sure"),
      ]),
    },
  },
};

export const nameOf = (who: Who) => scripts[who].name;

/** Klink, each time you nearly send it. */
export const nearly = [
  "Something moved. You nearly did it.",
  "Again! My hat is shaking.",
  "I’ll wait right here for the fourth time.",
] as const;
