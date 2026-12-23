import type { Idea } from "../types";

export default {
  id: "server-pager",
  order: 6,
  tier: "quick",
  title: "How are we feeling today?",
  pitch:
    "Your server calls you once when it’s ill, not every minute. And when you write “status”, it answers.",
  uses: ["json channel", "chat channel", "long-poll", "replyTo"],
  colors: { bg: "#d7e5dc", ink: "#17332c", accent: "#c9564a" },
  task: `Build a small pager that runs on a Linux server as a systemd service. It writes the server's health down every minute, calls me once when something is wrong, and answers one word.

What I made in the console: a json channel "vitals", a chat channel "ward", and one device for this server, assigned to both. Its token has channel:read and channel:publish. My phone is another device in "ward" and uses the Linkwell chat page or app, so don't build one. If a channel is missing, tell me which: a token can't create channels.

1. Every minute, measure and publish one snapshot to "vitals":
{"type":"vitals","host":..,"disk":{"/":71},"memory":44,"load":0.4,"cores":4,"failed":[],"uptime":..,"at":"<ISO time>"}
- disk: percent used, for each mount point in the configuration. Count it as df does.
- memory: percent of the total that is not available (MemAvailable in /proc/meminfo).
- load: the 5-minute average. failed: the names from systemctl --failed.
Run systemctl with an argument list and a time limit, never through a shell.

2. The marks are in a configuration file: disk 90, memory 90, load 100 percent of the cores, and any failed unit. When a value reaches its mark, post ONE message to "ward": which server, what, the value and the mark. Then keep quiet about that value until it has recovered: at least 5 points below the mark, or the unit works again. Several new problems in the same minute make one message. Every disk and every unit has its own memory of having called. Save that in a small file, so that a restart of the script or the server doesn't call twice. Only save it after the message was answered with 201.

3. Hold one request open: GET /devices/me/changes?after=<cursor>&wait=25. When "ward" is listed, read GET /channels/{id}/messages?after=<cursor>&peek=true, handling each page from its last entry to its first, until no more come. Skip messages whose senderDeviceId is this device.
- If the whole text, trimmed and in lower case, is exactly "status", measure now and post the numbers as text, with replyTo set to the question.
- Ignore everything else: no answer, no error message, and never pass text to a shell.
- Save the cursor in a file. After a restart, answer only the newest waiting "status", and only if it is less than 10 minutes old.

4. The minute timer and the open request run side by side; neither may block the other. A chat message holds 1 to 2000 characters, so shorten long lists of units.

On 429 wait for Retry-After. On 401 stop, say so in the log, and don't let systemd restart it in a loop. On 404 say in the log that the channel is missing or not assigned; the hub doesn't tell which. On network errors wait longer each time. Skip snapshots that could not be sent, but still send an alarm late, with its time.

The script must keep working when the disk is full: write files to a temporary name first and rename them, and if saving fails, carry on from memory. Run it as its own user without root rights.

Ask me first whether I want Python or Node; use no packages if possible. Tests with invented numbers: 91 for an hour makes one message; 91, 89, 91 makes one; 91, 84, 91 makes two; "Status " gets an answer; "status please", "sudo" and "status; reboot" get none; a restart in the middle of an illness doesn't call again. Add the unit file and a README. Say in it that a server without power can't call anybody, and that "vitals" keeps only its newest messages: 30 by default, 1000 at most.`,
} satisfies Idea;
