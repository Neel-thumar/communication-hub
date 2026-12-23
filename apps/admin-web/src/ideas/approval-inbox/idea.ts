import type { Idea } from "../types";

export default {
  id: "approval-inbox",
  order: 4,
  tier: "weekend",
  title: "The Ministry of Maybe",
  pitch: "Your agents do the work. The scary parts stop on your desk first.",
  uses: ["json channel", "senderDeviceId", "long-poll", "two devices"],
  encrypt: true,
  task: `Build a small library that lets an AI agent ask me before it does something it can't take back, and a page where I answer. Everything goes through one json channel called "desk". The message format is ours: Linkwell has no approvals of its own, it only carries the messages.
1. The library: ask(question, {options = ["yes", "no"], timeoutSeconds = 600}) makes a random id, posts {kind:"ask", id, question, options, expiresAt} and waits. It returns {choice, by, reason}, where reason is "answered", "timeout" or "error". The question says exactly what will happen, with names and amounts, never just "continue?".
2. Waiting: remember the cursor of my own question. Hold GET /devices/me/changes?wait=25 open and, when it reports the channel, read it with after=<cursor>&peek=true until no full page comes back.
3. An answer {kind:"answer", id, choice} counts only if the id is this question's, the choice is one of its options, and senderDeviceId is in ALLOWED_DEVICES in the config. Take the sender from the message the hub returns, never from the payload. The agent's own device must not be on that list: refuse to start if it is.
4. The first valid answer wins. No answer before expiresAt, checked with the agent's own clock, is a "no". So is every error: 401, no network, a message it can't read. On 429 wait for Retry-After, but never past expiresAt.
5. After a yes the agent does exactly what the question said, once, then posts {kind:"result", id, status, text}. After a no it does nothing and posts that too. If it wants to try again, it asks again with a new id.
6. My page: a small server of my own with a login in front, because browsers on other sites can't call Linkwell. It has its own device and token and keeps the token on the server. It shows the open questions with the time left, one button per option, and the results below. A question that is answered or expired loses its buttons.
7. A wrapper for the command line: "ask-first <command>" shows me the full command, runs it only after a yes, and passes its exit code through. Print the question as text and never run anything that comes from a message.
The channel keeps only its newest messages (30 unless I change it), so write every question and answer to a local log file as well.
Write tests for: an answer with another id, an answer from a device that isn't on the list, the agent answering itself, two answers, an answer after the time is up, and the hub being away.`,
  colors: { bg: "#b9bfa9", ink: "#23271c", accent: "#a63a32" },
} satisfies Idea;
