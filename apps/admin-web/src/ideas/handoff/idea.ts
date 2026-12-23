import type { Idea } from "../types";

export default {
  id: "handoff",
  order: 2,
  tier: "quick",
  title: "The other end of the desk",
  pitch:
    "Push from one machine, pull on another. Links, snippets, the thing you just copied.",
  uses: ["chat channel", "senderDeviceId", "end-to-end encryption"],
  encrypt: true,
  task: `Build two small command-line tools, "push" and "pull", that move text between my own machines through one chat channel. Each machine has its own device and token.
1. push: sends the text given as an argument, from a pipe, or else from the clipboard. It prints how many bytes went out and to which channel. Longer than 2,000 characters: refuse and say so, never cut it silently.
2. pull: prints the newest message that this device did not send itself (compare senderDeviceId with my own id from GET /devices/me) and copies it to the clipboard. Read with peek=true, newest first, and go back page by page until there is one. "pull 3" gives the third newest.
3. pull --wait: waits for the next message with GET /devices/me/changes and wait=25, prints it and ends.
4. Print only the text on stdout and everything else on stderr, so that "pull | sh" is my mistake and not yours. Strip control characters before anything reaches a terminal.
5. Clipboard: pbcopy, wl-copy, xclip or clip.exe, whichever is there. Without one, just print.
6. Exit codes: 0 fine, 1 nothing there, 2 token refused, 3 no network. On 429 wait for Retry-After and try once more.
Messages stay in the channel until retention removes them, so remind me in the README not to push passwords without encryption, and to keep the retention short.`,
  colors: { bg: "#f1e6cf", ink: "#0f262b", accent: "#7a2e2e" },
} satisfies Idea;
