import type { Idea } from "../types";

export default {
  id: "private-messenger",
  order: 13,
  tier: "weekend",
  title: "No grown-ups",
  pitch:
    "A messenger for exactly the people you want. You decide who gets in and what they see; Linkwell carries the words.",
  uses: ["invite links", "chat channels", "replies", "long-poll"],
  encrypt: true,
  colors: { bg: "#39506b", ink: "#f4ead2", accent: "#eab765" },
  task: `Build a small private messenger for me and a few friends: a web page that works well on a phone, and the little server behind it. Linkwell carries and stores the messages; the look and the contact list are ours.

Why a server: a page on another website can't call Linkwell from the browser (there are no CORS headers, and the WebSocket refuses requests with an Origin). So the browser only talks to our server, and our server talks to Linkwell.

What I do by hand in the console, because a device token can't: I create one chat channel per conversation, assign them to my device, and make the invitation links (Channels, Manage, Sharing and members). Put a short checklist for this in the README, with the settings I should think about: who can use the link, member or read-only, days, number of uses, older messages, approval.

People and tokens:
- Me: HUB_TOKEN. Each friend is their own device with their own token, so senderDeviceId tells who wrote what. Never send everybody's messages with my token.
- Joining: a friend opens our page, pastes the invitation link I sent them (https://<hub>/join#<token>) and picks a name. Our server calls POST /invites/preview and shows what the link gives: the conversation, read-only or not, older messages or not, approval or not. Then POST /invites/guest with token and displayName. "joined" returns a guest token, once: store it at once. "pending" returns a requestToken: keep it and ask POST /invites/guest/status every 5 seconds until it is joined, denied or gone. Any bad link is the same 400, so say "This link doesn't work. Ask for a new one." and don't guess why.
- A link made for people with an account can't be used this way. Say so, and link to the hub's own page.
- A guest token reaches one channel, so keep a list of tokens per friend, and use the matching one for each conversation. A guest token ends after 30 days; after a 401, stop asking and tell the friend to get a new link.
- Store tokens on our server only, encrypted at rest with a key from the environment. The browser gets a random session id in an HttpOnly, Secure, SameSite=Strict cookie. No token in a URL, in the page, in localStorage or in a log.

The messenger:
- A contact list with names and colours I choose, kept in our own small database (SQLite), not in Linkwell.
- Conversations with unread counts, sending, and replying. A reply carries replyTo; if the original isn't there any more, show "original removed". A channel keeps only its newest messages (30 unless I set more, at most 1,000), so say at the top of a conversation that older ones may be gone.
- Read-only friends get no text field. If a send still returns 403, show "You can read here, but not write."
- 1 to 2,000 characters per message. Count them while typing.
- Show message text as text, never as HTML.

Live updates: per token, our server holds GET /devices/me/changes?after=<cursor>&wait=25, then reads GET /channels/{id}/messages?after=<cursor>&peek=true for the channels it lists. Only do this while that friend has the page open, and share one request between their tabs. Pass new messages to the browser with server-sent events. When the page is opened and visible, read once without peek, so that Linkwell knows it was read. On 429 wait Retry-After; on 5xx retry with growing pauses.

Limit how often one visitor may try a link or send, and check the Origin of every request that changes something.

Tests with a fake Linkwell: a link that is used up, a request that waits and is then denied, a friend who can't see messages from before they joined, a read-only friend who tries to send, a reply to a removed message, a dead token, and two tabs of the same friend. Finish with a README: how to start it, how to put it behind HTTPS, and how I show somebody out (remove the guest in the console; the token stops working at once).`,
} satisfies Idea;
