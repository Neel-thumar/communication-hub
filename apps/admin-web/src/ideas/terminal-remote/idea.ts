import type { Idea } from "../types";

const idea: Idea = {
  id: "terminal-remote",
  order: 3,
  tier: "weekend",
  title: "Good computer",
  pitch:
    "Your computer stays at home. You send it tricks from the park, and it only knows the ones you taught it.",
  uses: ["chat channel", "senderDeviceId", "long-poll", "retention"],
  encrypt: true,
  colors: { bg: "#3f6c8f", ink: "#fffaf0", accent: "#b5493b" },
  task: `Build an agent that runs on my computer at home. I write to it from my phone in a chat channel, it does one of a few fixed jobs and answers in the same channel. The remote control already exists: I use the Linkwell chat page or app on my phone, so don't build one.

What I made in the console: one chat channel, and two devices assigned to it: "home" (this agent, token with channel:read and channel:publish) and "phone".

The loop:
1. Hold one request open: GET /devices/me/changes?after=<cursor>&wait=25. When the channel is listed, read GET /channels/{id}/messages?after=<cursor>&peek=true, handling each page from its last entry to its first, until no more come.
2. Look at senderDeviceId before anything else. Skip my own device id, and skip every id that is not in the ALLOWED_SENDERS environment variable. Never decide by a device's name, because names can be changed. If ALLOWED_SENDERS is empty, refuse to start.
3. Compare the whole text, trimmed and in lower case, with a fixed table of jobs. Text only picks a job. Never pass it, or any part of it, to a shell, a file path or an eval. No match: answer "Not on my list" and list the names of the jobs. Run nothing.
4. Do one job at a time, with a time limit for each, then post the answer with replyTo set to the message it answers.
5. Save the cursor in a small file before a job starts, so that a crash never runs the same command twice. At the very first start, begin at the newest message and don't run old ones. Skip commands older than 10 minutes and say so.

The jobs, as functions in one file that is easy to extend:
- status: uptime, disk space, memory, the number of waiting jobs
- fetch log: the last 200 lines of one log file, whose path is in the configuration and never in the message
- pause queue and resume queue
- back up: run my backup script, keep the newest three copies
- restart website: restart one named service
Start external programs with an argument list, never through a shell. Leave a job out if I haven't configured it.

Long answers: a chat message holds at most 2000 characters. Split at line ends into numbered parts ("Part 1 of 4"), post them in order, and stop after 10 parts with a note. The channel keeps only its newest messages (30 by default), so say in the README that I can raise that. Remove anything that looks like a password or token from logs before you post them.

On 429 wait for Retry-After. On 401 stop and tell me on the console. On 404 say that the channel is missing or that I have no access; the hub doesn't tell which. On network errors, wait and try again, with longer pauses each time.

Tests: a stranger who sends exactly the right words, "status; rm -rf /", an unknown word, an answer of 7204 characters, a restart in the middle of a job. Add a service file so that it starts with the computer, and a README.`,
};

export default idea;
