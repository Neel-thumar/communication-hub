import type { Idea } from "../types";

export default {
  id: "home-control",
  order: 7,
  tier: "weekend",
  title: "Good night, hens",
  pitch:
    "Shut the coop from your bed. A Raspberry Pi moves the door, and tells you who isn’t in yet.",
  uses: ["chat channel", "replies", "createdAt", "long-poll"],
  encrypt: true,
  colors: { bg: "#4c3a5a", ink: "#f3e6d0", accent: "#e3bd6a" },
  task: `Build the program for a Raspberry Pi that looks after a chicken coop. I write to it from the LinkWell app or the chat page, and it answers in the same chat.

What I made in the console: one chat channel called "coop", a device for my phone and a device for the Pi, both assigned to it. The Pi's token has channel:read, channel:publish and device:read. You cannot create any of this with a token.

Hardware, each behind a small interface with a fake version, so everything runs on a laptop first: a door motor with one switch at the top and one at the bottom, a light beam in the doorway, a relay for the lamp, and optionally an RFID reader for the rings on the hens' legs. Ask me for the GPIO pins and the parts I have. Don't guess them.

Commands: a message is a command only if senderDeviceId is in ALLOWED_DEVICES (a list in the config) and the whole text, trimmed and in lower case, is one of: open, close, light on, light off, who is in?. Answer anything else from an allowed device with "refused" and the list of commands. Never answer your own messages, never run text as code.

Answers: do the thing first, then publish what really happened, with replyTo set to the id of the command. Say "closed" only when the bottom switch says so. While the door goes down, watch the beam: if something is in the way, stop, go back up and answer "blocked". If no switch answers within 20 seconds, stop the motor and answer "I don't know where the door is". After "closed", add how many are in and, with the ring reader, who is not.

Old commands: ignore a command that is more than two minutes old and say so in the answer. Compare its createdAt with the Date header of the same HTTP response, not with the Pi's own clock, which can be wrong after a power cut.

Receiving: hold GET /devices/me/changes?after=<cursor>&wait=25 open and, when the channel is listed, read GET /channels/{id}/messages?after=<cursor>&peek=true. Save the cursor in a file before you act on a command, so a crash in the middle never moves the door twice. After a restart, look at the switches and report the state. On the very first start, begin at the newest message instead of obeying the old ones.

If the network goes away while an answer is waiting, keep it in a file and send it later. On 429 wait Retry-After, on 401 stop asking and write it to the log. The door must stay safe without any network.

By itself it does two things, also offline: it opens the door at sunrise (calculated from a latitude and longitude in the config), and 45 minutes after sunset, if the door is still open, it writes one message with who is missing. It never closes the door by itself.

Tests with the fake hardware: a blocked door, a motor that gets stuck, an unknown word, a stranger who writes "open", a command that is ten minutes old, a crash between saving the cursor and answering, and an answer that was written while the network was gone. Add a systemd service and a README with the wiring and how to try it without any hens.`,
} satisfies Idea;
