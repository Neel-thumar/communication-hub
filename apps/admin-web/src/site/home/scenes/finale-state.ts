/**
 * The last conversation. Only "keep" ends the story; the other replies get an
 * answer and leave everything hanging. A page story: it sends nothing and
 * deletes nothing.
 */
export type Reply = "keep" | "all" | "wait";
/** asking > sent (the answer flies over) > falling > done */
export type Phase = "asking" | "sent" | "falling" | "done";

export const replies: Record<Reply, string> = {
  keep: "Keep the newest 5.",
  all: "Delete all 40.",
  wait: "Not tonight.",
};

const before: Record<Exclude<Reply, "keep">, readonly string[]> = {
  all: [
    "All 40? Number 38 is from this week.",
    "I’ll ask once more. All of them?",
    "Number 38 is looking at me.",
  ],
  wait: [
    "OK. I’ll hold them.",
    "Still holding.",
    "I named one Kevin. It’s been a long night.",
  ],
};
const after: Record<Reply, readonly string[]> = {
  keep: ["Already did. They’re right here."],
  all: ["Too late. I like these five."],
  wait: ["Bit late for that. 35 times late."],
};

export interface Story {
  readonly phase: Phase;
  readonly answer: string | null;
  /** What backup-agent says back. */
  readonly says: string | null;
  readonly note: string;
  /** Counts replies: restarts the flight and picks the line. */
  readonly n: number;
  /** Started again by hand, so nobody answers for you a second time. */
  readonly again: boolean;
}

const hanging = "Nothing drops until somebody answers.";
export const start: Story = {
  phase: "asking",
  answer: null,
  says: null,
  note: hanging,
  n: 0,
  again: false,
};

export type Action =
  | { type: "reply"; reply: Reply; auto?: boolean; now: boolean }
  | { type: "next" }
  | { type: "again" }
  /** The page has looped: another night, a full rope. */
  | { type: "night" };

const ending = {
  phase: "done",
  says: "Done. 35 deleted.",
} as const;

export function tell(story: Story, action: Action): Story {
  if (action.type === "night") return { ...start, n: story.n };
  if (action.type === "again") return { ...start, n: story.n, again: true };
  if (action.type === "next") {
    if (story.phase === "sent") return { ...story, phase: "falling" };
    if (story.phase === "falling")
      return {
        ...story,
        ...ending,
        note: "35 gone, five safe. backup-agent can feel its arms again.",
      };
    return story;
  }
  const { reply } = action;
  // Mid-flight: the first answer stands, extra clicks change nothing.
  if (story.phase === "sent" || story.phase === "falling") return story;
  const n = story.n + 1;
  const pick = (lines: readonly string[]) => lines[(n - 1) % lines.length]!;
  if (story.phase === "done")
    return {
      ...story,
      n,
      answer: replies[reply],
      says: pick(after[reply]),
    };
  if (reply !== "keep")
    return {
      ...story,
      n,
      answer: replies[reply],
      says: pick(before[reply]),
      note:
        reply === "all"
          ? "A careful agent asks twice. All 40 are still hanging."
          : "Nothing drops. All 40 are still hanging.",
    };
  const sent: Story = {
    ...story,
    n,
    phase: "sent",
    answer: replies.keep,
    says: null,
    note: action.auto
      ? "You already answered, back on your phone. Here it comes."
      : "Your answer is on its way.",
  };
  return action.now
    ? tell(tell(sent, { type: "next" }), { type: "next" })
    : sent;
}
