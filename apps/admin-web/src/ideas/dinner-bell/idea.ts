import type { Idea } from "../types";

export default {
  id: "dinner-bell",
  order: 1,
  tier: "quick",
  title: "Dinner!",
  pitch:
    "One button in the kitchen. Every phone in the house says dinner. And a list by the stairs shows who read it.",
  uses: ["chat channel", "read receipts", "peek=true", "long-poll"],
  task: `Build a dinner bell for my home. It has two parts, and both run on one small server on my own network, because a web page cannot call Linkwell directly and the token must never reach a browser.
1. The bell: a web page with one very big button that posts "Dinner!" to the chat channel called "house", and a text field for anything else (1 to 2000 characters). Wait three seconds between two rings. On 429, wait for Retry-After and try once more.
2. The list: a second page for an old tablet by the stairs. It shows the newest message and, for each device in the channel, "read at 18:02" or "not read yet". Use "readers" and "devices" from GET /channels/{id}/messages: a device has read a message when its lastReadCursor is not lower than the message's cursor. Always read with peek=true, so the list never marks anything as read itself.
Stay up to date with one GET /devices/me/changes request held open with wait=25 and readsAfter, not by asking every second. Leave my own device out of the list. The family reads in the Linkwell chat page or app, each on their own device. Say on the page that "read" means a device fetched the message; it does not mean that somebody is coming.
Optional, only if I ask: an ESP32 with a push button that calls the small server instead of the page.`,
  colors: { bg: "#a9543f", ink: "#fbeeda", accent: "#f0c26a" },
} satisfies Idea;
