import type { Act, Level } from "./ward-state";

/**
 * What Montague says. The worse he is, the less he admits: the script reads
 * the real numbers, he only plays them.
 */
export const moans: Record<Level, readonly string[]> = {
  proud: [
    "Never better. Nobody asks, of course.",
    "Observe. Perfectly healthy, and nobody watching.",
    "I served four million files. You may clap.",
  ],
  hint: [
    "Ahem.",
    "Is it warm in here, or is it me?",
    "I don’t want to make a fuss.",
  ],
  dying: [
    "This is the end. Tell the printer I forgive it.",
    "I see a light. It’s green. It blinks.",
    "Farewell, cruel rack.",
    "Remember me as I was. In 2009.",
  ],
  will: [
    "To the printer, I leave nothing.",
    "My good cable goes to the switch.",
    "Bury me with my manual. And the spare screws.",
  ],
  nothing: [
    "It’s nothing.",
    "You needn’t look at the chart.",
    "A little full. Who isn’t?",
  ],
  brave: ["I’m fine.", "Fine! Go home. Fine.", "Never felt so fine."],
};

/** Said during a short scene, by how often it has been played. */
export const scenes: Record<Exclude<Act, "tempted">, readonly string[]> = {
  eat: [
    "Mm. Access logs. Crisp.",
    "Debug level. You shouldn’t have.",
    "Is this the same line 40,000 times? Lovely.",
    "Just one more.",
  ],
  full: ["No space left on device. I couldn’t possibly."],
  run: ["Doctor said rest!", "I was built for storage!", "My slippers!"],
  tell: [
    "2009! A Tuesday. It rained packets.",
    "We had one user. She was polite.",
    "And then, version two came out…",
    "Wait, it gets longer.",
  ],
  forgot: ["Where was I? Who are you?"],
  turn: ["Don’t look.", "Ooh. That’s better."],
  away: ["Hmpf.", "…", "I wasn’t going to anyway."],
  back: ["I am speaking to the wall now."],
  read: [
    "She just reads it out. No feeling at all.",
    "Numbers! And my pain?",
    "She left out the sighing.",
  ],
  found: ["That’s not mine.", "That one isn’t mine either."],
  dropped: ["My clock! Who does that?", "Again with the clock?"],
  woken: [
    "5,934 days of uptime. Gone. For a nose.",
    "Twice. You did it twice.",
    "I used to have an uptime. I used to be somebody.",
  ],
};

/** He would love to answer. He isn't allowed to. */
const tempted: Record<string, string> = {
  sing: "Mi, mi, miii…",
  "are you ok?": "At last. Somebody ASKS.",
  "are you ok": "At last. Somebody ASKS.",
  sudo: "Ah. A person of rank.",
  "status please": "So polite. It’s two words, though.",
};
export const temptation = (text: string) =>
  tempted[text] ?? "Oh! I have so much to say about that.";
