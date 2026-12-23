import type { Idea } from "../types";

export default {
  id: "support-widget",
  order: 8,
  tier: "weekend",
  title: "Back in five minutes",
  pitch:
    "A chat bubble on your website. Visitors ask at the counter, you answer from the bath, and the key never leaves your side.",
  uses: [
    "one chat channel per visitor",
    "cursors",
    "long-poll",
    "a server of your own",
  ],
  task: `Build a support chat for my website. It has two parts: a small chat bubble for the page, and a small server of mine between that page and Linkwell. A web page cannot call Linkwell directly, and the token must never reach a browser. I answer from the Linkwell chat page or app on my phone, so build no screen for me.
1. Lines: I made three chat channels in the console, support-1 to support-3, and assigned them to this server's device and to my phone's device. A device token cannot create channels, so use every channel from GET /devices/me/channels whose name starts with "support-" as the pool.
2. Lending: a new visitor gets a random session id in an HttpOnly, Secure, SameSite=Lax cookie. Lend them one free channel and remember the cursor of its newest message at that moment. Show them only messages with a higher cursor: the channel still holds what earlier visitors wrote. Never give one channel to two visitors. When all lines are busy, tell the visitor how many people are ahead and let them wait. A line is free again after "End chat" or 15 minutes of silence. Keep session, channel and starting cursor in a small local file, so a restart does not mix people up.
3. Passing on: visitor text (1 to 1,000 characters) goes to POST /channels/{id}/messages as {"payload":{"text":...}}. For answers hold one GET /devices/me/changes request open for all lines together (wait=25, pass the returned cursor back as after), then read the channels it lists with after=<last cursor>. Messages from this server's own device are the visitor's, all others are my answers. Send answers to the right browser with server-sent events. Show all text as text, never as HTML.
4. Limits: per visitor one message every 2 seconds and 20 in 10 minutes, and a limit on new sessions per address. All lines share the token's limit in Linkwell, so stop a fast visitor on my server. On 429 wait for Retry-After; on 401 stop, show visitors "We're closed right now" and log that the token no longer works, but never the token.
5. The key: before sending anything to a browser, check that it does not contain the token. Accept requests only from my own site's origin.
The bubble: one script and one stylesheet without a framework, usable with the keyboard and a screen reader, and fine on a phone. Write three tests: two visitors never see each other's messages, a new visitor on a used line starts with an empty chat, and a fourth visitor waits.
Say in the README that a channel keeps only its newest messages (30 unless I change it) and that I can read all of them, so visitors should not send passwords.`,
  colors: { bg: "#f2cfc0", ink: "#33202a", accent: "#b23a5c" },
} satisfies Idea;
