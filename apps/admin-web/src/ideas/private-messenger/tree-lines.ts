import type { Rules, Visitor, Who } from "./tree-state";

/** Every word of the toy. The hub's own sentences are copied from the product. */
export const names: Record<Who, string> = {
  you: "You",
  mo: "Mo",
  bea: "Bea",
  ollie: "Ollie",
  pim: "Pim",
  kevin: "Kevin",
};

/** What the API answers to every kind of bad link. */
export const badLink = "This invitation is not valid. Ask for a new link.";
/** What the join page says to a guest with a link for account holders. */
export const signIn = "Sign in to join this channel.";

/** Kevin joins as a guest, so he may call himself whatever he likes. */
export const aliases = [
  "Kevin, age 10",
  "Kevin’s friend, also 10",
  "A normal bush",
  "Another owl",
  "Ladder inspector, 9",
  "Kevin, 42",
] as const;

export const stories = [
  "I’m ten. I have a skateboard. And a mortgage.",
  "Kevin is a great guy. I’m not him.",
  "I’m a bush. Bushes are always allowed.",
  "Hoo. Hoo are you to say no?",
  "Ladder inspector. I inspect from the inside.",
] as const;
export const confession = "All right. I’m Kevin. I’m 42. I built this house.";
export const honestAgain = "Fair. I built it to keep grown-ups out.";

export const jokes = [
  {
    text: "Why did the owl get fired? He kept asking who.",
    explained: "Because owls say who. And so do managers.",
  },
  {
    text: "What’s brown and sticky? A stick.",
    explained: "A stick is stick-y. Very good, fellow child.",
  },
  {
    text: "How does a tree get online? It logs in.",
    explained: "Log as in wood. And as in password.",
  },
  {
    text: "Knock knock. Who’s there? The owl. The owl who? Yes.",
    explained: "I own two books about owls. This is accurate.",
  },
] as const;

export const spots = [
  "behind the paint tins",
  "in the drum",
  "under Mo’s hat box",
  "in the left boot",
] as const;

/** First words of somebody who can, or can't, read what was said before. */
export const hello: Record<
  Exclude<Visitor, "kevin">,
  { missed: string; caughtUp: string; answer: string }
> = {
  mo: {
    missed: "What did you say about me?",
    caughtUp: "I read what you said about me.",
    answer: "Nothing. Honest.",
  },
  bea: {
    missed: "What’s everybody laughing at?",
    caughtUp: "Oh. WHO. I get it.",
    answer: "You had to be there.",
  },
  ollie: {
    missed: "Did I miss something?",
    caughtUp: "I read all of it. Twice.",
    answer: "Only the best joke ever.",
  },
  pim: {
    missed: "WHY IS EVERYBODY LAUGHING",
    caughtUp: "I CAN READ. IT SAYS BISCUITS",
    answer: "You had to be there. And five.",
  },
};

export const refused: Record<Exclude<Visitor, "kevin">, readonly string[]> = {
  mo: ["I live here!", "I left my hat up there."],
  bea: ["Rude.", "I brought crisps, you know."],
  ollie: ["I’m only here till Sunday.", "I can see the biscuits."],
  pim: ["I AM FOUR AND A HALF", "I WILL TELL MUM"],
};

export const shownOut: Record<Exclude<Visitor, "kevin">, string> = {
  mo: "It was MY joke.",
  bea: "I was reading that.",
  ollie: "Again, please.",
  pim: "AGAIN",
};

export const owlSays = [
  "I check ladders. Not faces.",
  "Whoever holds a good ladder gets in.",
  "Who?",
] as const;

const count = (n: number, thing: string) =>
  `${n} ${thing}${n === 1 ? "" : "s"}`;
export const days = (n: number) => count(n, "day");

/** Field names and values, as the console words them. */
export const fields: {
  [K in keyof Rules]: { label: string; value: (of: Rules[K]) => string };
} = {
  audience: {
    label: "Who can use the link",
    value: (v) =>
      v === "account" ? "People with an account" : "Anyone (guests too)",
  },
  role: {
    label: "What they can do",
    value: (v) => (v === "member" ? "Member (read and send)" : "Read-only"),
  },
  ttlDays: { label: "Valid for", value: days },
  maxUses: {
    label: "Number of uses",
    value: (v) => (v === null ? "Unlimited" : String(v)),
  },
  history: {
    label: "Older messages",
    value: (v) =>
      v === "all" ? "New people can see them" : "Hidden from new people",
  },
  requireApproval: {
    label: "Owner must approve each person",
    value: (v) => (v ? "Yes" : "No"),
  },
};

/** What a choice means, said when you make it. */
export function meaning(rules: Rules, field: keyof Rules): string {
  switch (field) {
    case "audience":
      return rules.audience === "account"
        ? "Only for people with an account who are signed in. Mo and Bea have one."
        : "Guests join with just a name. Any name they like.";
    case "role":
      return rules.role === "member"
        ? "Whoever climbs up can read and send."
        : "Whoever climbs up gets a toffee. They can read, but not send.";
    case "ttlDays":
      return rules.ttlDays === 1
        ? "One leaf, one day. Tomorrow it’s gone."
        : rules.ttlDays === 90
          ? "90 days is the longest there is. A lot can climb in 90 days."
          : "Seven days, then it stops by itself.";
    case "maxUses":
      return rules.maxUses === 1
        ? "One peg, one person. Then it rolls itself up."
        : rules.maxUses === null
          ? "It never runs out of pegs. Only the days can end it."
          : "Three pegs. Every person who climbs takes one.";
    case "history":
      return rules.history === "all"
        ? "New people can read what was said before. Also where the biscuits are."
        : "New people only see new messages. They will ask what’s so funny.";
    case "requireApproval":
      return rules.requireApproval
        ? "Everybody waits under the floor until you nod. You’re the owner."
        : "Nobody asks you first. A good ladder is enough.";
  }
}
