import type { Idea } from "../types";

export default {
  id: "job-notifier",
  order: 11,
  tier: "quick",
  title: "Nobody watches bread",
  pitch:
    "Put one word in front of any slow command. When it ends, your phone has the exit code and the last five lines.",
  uses: ["chat channel", "one token", "Retry-After"],
  task: `Build a small command-line wrapper called "notify". I put it in front of any slow command, like "notify npm run build", and walk away.
1. It runs the command exactly as given, with its arguments untouched (no shell in between, unless I pass one). It shows the output live as usual and passes on stdin, Ctrl+C and signals.
2. When the command ends, good or bad, it posts one message to the chat channel in the CHANNEL_ID environment variable: the command, "done" or "failed", the exit code, how long it took, the computer's name, and the last 5 lines of output. If a signal ended it, say which. A chat message holds 1 to 2000 characters: cut the oldest lines first, and remove colour codes.
3. notify ends with the command's own exit code, so "notify make && deploy" still does the right thing. Trouble with the message must never change that code: say it on stderr and leave.
4. Sending: a timeout of 10 seconds. On 429 wait for Retry-After; on network errors and 5xx try again with growing pauses, for two minutes at most. On 401, 403 or 404 don't try again: explain in one line what to check. A timeout can mean the message did arrive, so a double is possible. Say so in the README.
5. An option --quiet-under 60 sends nothing for successful runs shorter than that many seconds. Failures are always sent.
6. Output and arguments can hold secrets, and the channel keeps its newest messages. An option --no-output sends only the result, and --name "nightly backup" replaces the command in the message.
One file, no dependencies if possible. Ask me first whether I want it as a shell script, in Python or in Node. Add a test with a command that succeeds, one that fails with code 3, one that prints 10,000 lines, and one I stop with Ctrl+C.`,
  colors: { bg: "#3a2a20", ink: "#f0dcc0", accent: "#d98a3d" },
} satisfies Idea;
