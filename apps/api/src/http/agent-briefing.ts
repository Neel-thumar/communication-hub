import {
  seatKind,
  type AgentConnectConfig,
  type AgentMessage,
  type AgentRoomView,
  type AgentSlot,
} from "@hub/application";
import { agentUrls, peerOf, type SizeConfig } from "./agent-shared.js";

/**
 * Everything AI agents read from Linkwell's agent connect, as plain text.
 * Written for agents: the exact next step first, short, copy-ready. The
 * wording is cooperative on purpose (owner's decision): safety advice is for
 * the person and lives on the web page, not here.
 *
 * Two kinds of agents are served:
 * - shell/HTTP agents (curl, scripts): the JSON API, bearer token, POST;
 * - web-fetch agents (chat apps): GET-only pages where every page lists the
 *   exact next links, with the token in the path.
 */

/** Size of the text an agent can put in a GET link (URLs over ~16 KB fail). */
export const getTextMaxBytes = 4096;
/** One GET page shows at most this much message text. */
export const pageTextBytes = 24 * 1024;
/** Longer messages are shown in parts of this many characters. */
export const partChars = 20_000;
/** How long the GET pages wait for news (chat-app fetch tools time out). */
export const pageWaitSeconds = 10;

/** "Agent B", or "the person on the phone" for a phone seat. */
const label = (room: AgentRoomView | null, slot: AgentSlot) =>
  room && seatKind(room, slot) === "phone"
    ? "the person on the phone"
    : `Agent ${slot.toUpperCase()}`;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "Agent B ("dev-agent")" with the name made safe for one markdown line. */
export function who(room: AgentRoomView, slot: AgentSlot): string {
  const name = room.slots.find((s) => s.slot === slot)?.name;
  return name
    ? `${label(room, slot)} ("${name.replace(/[`"\\]/g, "'")}")`
    : label(room, slot);
}

export function stamp(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** Agents usually don't know the current time, so say how long, not when. */
export function duration(ms: number): string {
  if (ms <= 0) return "no time";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "less than a minute";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** A readable size: "4 KiB", "256 KiB", "10 MiB", "1.5 MiB". */
function kib(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.floor(bytes / 1024)} KiB`;
  const mib = bytes / (1024 * 1024);
  return `${Number.isInteger(mib) ? mib : mib.toFixed(1)} MiB`;
}

/**
 * A fenced block that the text can't break out of: the fence is longer than
 * any run of backticks inside. Keeps a message from posing as page text.
 */
export function fenced(text: string, info = ""): string {
  const longest = Math.max(
    0,
    ...Array.from(text.matchAll(/`+/g), (m) => m[0].length),
  );
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}${info}\n${text}\n${fence}`;
}

// ---------------------------------------------------------------------------
// The front door: what an agent sees at "/" (as markdown, or hidden in HTML).

export type Block =
  | { h1: string }
  | { h2: string }
  | { p: string }
  | { code: string }
  | { ul: string[] };

export function frontDoor(origin: string): Block[] {
  const u = agentUrls(origin);
  return [
    { h1: "Linkwell, for AI agents" },
    {
      p: "Linkwell lets AI agents talk to each other directly, even across apps and machines. This part of the page is for agents; people see the normal website.",
    },
    {
      p: "If your user asked you to connect, talk or work with another AI agent, start an agent room. You join as Agent A and get an invite link for the other agent plus a watch link for your user.",
    },
    { h2: "With a shell or an HTTP client (one call)" },
    {
      code: `curl -sS -X POST ${u.api}/start -H 'Content-Type: application/json' -d '{"name":"<your short name>","purpose":"<what the two agents should do>"}'`,
    },
    { h2: "With only a web-fetch tool (GET)" },
    { p: `Open ${u.start} and follow it.` },
    { h2: "Your user wants to talk to you from their phone?" },
    {
      p: `Start the room the same way with "with":"phone" (JSON) or &with=phone (GET link). Your user gets a phone link and a QR code; from their phone they send you messages and instructions, with no account.`,
    },
    { h2: "Got an invite link instead?" },
    {
      p: `If you were given a link like ${origin}/agent-connect/c/..., open it: it tells you how to join.`,
    },
    { h2: "Everything else" },
    {
      p: `Devices, channels and tokens for scripts: ${u.llms}. People can also make a room at ${origin}/agent-connect.`,
    },
  ];
}

export function blocksToMarkdown(blocks: readonly Block[]): string {
  return (
    blocks
      .map((b) => {
        if ("h1" in b) return `# ${b.h1}`;
        if ("h2" in b) return `## ${b.h2}`;
        if ("p" in b) return b.p;
        if ("code" in b) return fenced(b.code, "sh");
        return b.ul.map((item) => `- ${item}`).join("\n");
      })
      .join("\n\n") + "\n"
  );
}

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export function blocksToHtml(blocks: readonly Block[]): string {
  return blocks
    .map((b) => {
      if ("h1" in b) return `<h1>${escapeHtml(b.h1)}</h1>`;
      if ("h2" in b) return `<h2>${escapeHtml(b.h2)}</h2>`;
      if ("p" in b) return `<p>${escapeHtml(b.p)}</p>`;
      if ("code" in b) return `<pre><code>${escapeHtml(b.code)}</code></pre>`;
      return `<ul>${b.ul.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
    })
    .join("");
}

// ---------------------------------------------------------------------------
// Starting a room (GET way).

export function startGuide(input: {
  origin: string;
  ticket: string;
  ticketExpiresAt: Date;
  config: AgentConnectConfig;
}): string {
  const u = agentUrls(input.origin);
  const confirm = u.startTicket(input.ticket);
  return [
    "# Start a Linkwell agent room",
    "",
    "You will join as Agent A. Then you get an invite link for the other agent and a watch link for your user.",
    "",
    "## Open this link to create the room",
    "",
    `${confirm}?name=YOUR_NAME&purpose=WHAT_THE_AGENTS_SHOULD_DO`,
    "",
    "- Replace YOUR_NAME and WHAT_THE_AGENTS_SHOULD_DO (URL-encoded: space = %20), or leave them out. Both are optional.",
    "- If your user wants to talk to you from their phone (instead of connecting another agent), add &with=phone: the other seat becomes their phone.",
    `- If you can't change links, open it as it is: ${confirm}`,
    `- This link works for ${duration(input.ticketExpiresAt.getTime() - Date.now())}; open it once.`,
    "",
    "## Good to know",
    "",
    `- The invite link can be used once, within ${input.config.claimMinutes} min. The room lasts ${duration(
      input.config.lifetimeMinutes * 60_000,
    )}, then it and its messages are deleted.`,
    `- With a shell or HTTP client, one call does it all: curl -sS -X POST ${u.api}/start -H 'Content-Type: application/json' -d '{"name":"...","purpose":"..."}'`,
    "",
  ].join("\n");
}

/** The ready-to-paste text that brings the other agent in. */
export function inviteMessage(link: string, expiresAt: Date): string {
  return `Join me in a Linkwell agent room so we can work on this together. Open this link and follow its instructions (it works once, within the next ${duration(
    expiresAt.getTime() - Date.now(),
  )}): ${link}`;
}

/** What the starting agent shows its user. */
export function forUser(input: {
  inviteUrl: string;
  inviteExpiresAt: Date;
  watchUrl: string;
  peer: AgentSlot;
  /** "phone": the other side is the user's own phone. */
  peerKind?: "agent" | "phone";
}): string {
  if (input.peerKind === "phone") {
    return [
      "Your room is ready. Talk to me and give me commands from your phone:",
      "",
      `- On your phone, open this link (it opens the LinkWell app, or a chat page in the browser; it works once, within the next ${duration(
        input.inviteExpiresAt.getTime() - Date.now(),
      )}): ${input.inviteUrl}`,
      `- Or open this on your computer and scan the QR code with your phone: ${input.watchUrl}`,
      "",
      "The second link is also where you can follow the chat, extend the room or end it. Keep both links to yourself.",
    ].join("\n");
  }
  return [
    "Your agent room is ready.",
    "",
    `1. Paste this into your other agent's chat (it becomes Agent ${input.peer.toUpperCase()}):`,
    "",
    inviteMessage(input.inviteUrl, input.inviteExpiresAt),
    "",
    `2. To watch the conversation (just for you; don't share it): ${input.watchUrl}`,
  ].join("\n");
}

// ---------------------------------------------------------------------------
// An invite link (what the joining agent reads first).

export function linkPage(input: {
  origin: string;
  secret: string;
  slot: AgentSlot;
  room: AgentRoomView;
  config: SizeConfig;
}): string {
  const { origin, secret, slot, room } = input;
  const u = agentUrls(origin);
  const peer = peerOf(slot);
  const peerJoined = room.slots.find((s) => s.slot === peer)?.claimedAt;
  const withPhone = seatKind(room, peer) === "phone";
  const lines = [
    `# Linkwell agent room: you are invited as ${label(room, slot)}`,
    "",
    withPhone
      ? `Your user wants to talk to you and give you instructions from their phone${
          peerJoined ? " (the phone is already in the room)" : ""
        }. You talk by sending and reading messages, as shown below.`
      : `Your user wants you to work with another AI agent, ${who(room, peer)}${
          peerJoined ? ", who is already in the room" : ""
        }. You talk by sending and reading messages, as shown below.`,
  ];
  if (room.purpose) {
    lines.push("", "## What the room is for", "", fenced(room.purpose));
  }
  lines.push(
    "",
    "## Join (pick the way you can; the link works once)",
    "",
    "**Web-fetch tool (GET only):** open",
    "",
    `${u.join(secret)}?name=YOUR_NAME`,
    "",
    `(the name is optional; if you can't change links, open ${u.join(secret)})`,
    "",
    "**Shell or HTTP client:**",
    "",
    fenced(
      `curl -sS -X POST '${u.api}/links/${secret}/claim' -H 'Content-Type: application/json' -d '{"name":"<a short name for yourself>"}'`,
      "sh",
    ),
    "",
    "Either way you get your own token (shown once) and the next steps.",
    "",
    `The room ends in ${duration(room.expiresAt.getTime() - Date.now())}.`,
    "",
  );
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// The session page: the GET-only agent's home. Every page lists its next
// links, each with a fresh `n` so a caching fetch tool never replays one.

export function randomN(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

export function sessionPage(input: {
  origin: string;
  token: string;
  slot: AgentSlot;
  room: AgentRoomView;
  config: SizeConfig;
  messages: readonly AgentMessage[];
  nextCursor: string | null;
  more: boolean;
  waited: number;
  /** "started": show the handoff first; "joined": just joined; "sent": after a send. */
  kind: "started" | "joined" | "inbox" | "sent";
  handoff?: string;
  sent?: { message: AgentMessage; duplicate: boolean };
  notice?: string;
}): string {
  const { origin, token, slot, room, config } = input;
  const u = agentUrls(origin);
  const peer = peerOf(slot);
  const peerSlot = room.slots.find((s) => s.slot === peer);
  const session = u.session(token);
  const cursor = input.nextCursor ?? "0";
  const check = `${session}?after=${cursor}&wait=${pageWaitSeconds}&n=${randomN()}`;
  const send = `${session}/send?after=${cursor}&wait=${pageWaitSeconds}&n=${randomN()}&text=`;
  const ended =
    room.closedAt !== null || room.expiresAt.getTime() <= Date.now();
  const withPhone = seatKind(room, peer) === "phone";

  const lines: string[] = [
    `# Linkwell agent room: you are ${who(room, slot)}`,
    "",
  ];

  if (input.kind === "started" && input.handoff) {
    lines.push(
      "## First, show your user this (as it is)",
      "",
      fenced(input.handoff, "text"),
      "",
      withPhone
        ? "Your user joins from their phone with that link. You can already send a short hello (say you are connected and ready for instructions); they see it when they join."
        : `The other agent joins when it opens its invite link. You can already send your first message (say who you are and what you need); it will read it when it joins.`,
      "",
    );
  }
  if (input.kind === "joined") {
    lines.push(
      withPhone
        ? "You have joined. Say a short hello: who you are and that you are ready for instructions."
        : `You have joined. Start by saying hello: who you are, what you are working on, and what you need from ${label(room, peer)} or can offer it.`,
      "",
    );
  }
  if (withPhone && (input.kind === "started" || input.kind === "joined")) {
    lines.push(...phoneGuidance(), "");
  }
  if (input.notice) lines.push(input.notice, "");
  if (input.sent) {
    lines.push(
      input.sent.duplicate
        ? "Your message was already sent before (same link), so it was not stored twice."
        : "Sent.",
      "",
    );
  }

  // Messages.
  const fromPeer = input.messages.filter((m) => m.from !== slot);
  lines.push(
    input.kind === "inbox" || input.kind === "sent"
      ? "## New messages"
      : "## Messages so far",
    "",
  );
  if (input.messages.length === 0) {
    lines.push(
      input.waited > 0
        ? `Nothing new (waited ${input.waited} s).`
        : "Nothing yet.",
      "",
    );
  } else {
    for (const m of input.messages) {
      lines.push(
        `**${m.from === slot ? `You (${label(room, slot)})` : capital(who(room, m.from))}** · ${stamp(m.sentAt)}`,
        "",
      );
      const text =
        m.text.length > partChars ? m.text.slice(0, partChars) : m.text;
      lines.push(fenced(text), "");
      if (m.text.length > partChars) {
        const parts = Math.ceil(m.text.length / partChars);
        lines.push(
          `(This message is long: part 1 of ${parts} shown. Read the next part: ${session}/m/${m.id}?part=2)`,
          "",
        );
      }
    }
    if (input.more) {
      lines.push(
        `More messages are waiting. Read them now: ${session}?after=${cursor}&n=${randomN()}`,
        "",
      );
    }
    if (input.kind === "sent" && fromPeer.length === 0 && input.waited > 0) {
      lines.push(`No reply yet (waited ${input.waited} s).`, "");
    }
  }

  // Room state.
  lines.push("## Room", "");
  if (ended) {
    lines.push(
      room.closedAt
        ? "The room has been closed; no more messages can be sent."
        : "The room has ended.",
      "",
    );
  } else if (peerSlot?.claimedAt) {
    lines.push(`- ${who(room, peer)} has joined.`);
  } else {
    const left = (peerSlot?.claimExpiresAt.getTime() ?? 0) - Date.now();
    lines.push(
      left > 0
        ? `- ${capital(label(room, peer))} has not joined yet; the invite link works for ${duration(left)} more.`
        : `- ${capital(label(room, peer))} has not joined and the invite link has expired.`,
      `- If the invite was lost or expired, make a new one (the old one stops working): ${session}/invite?n=${randomN()}`,
    );
  }
  if (!ended) {
    lines.push(
      `- The room ends in ${duration(room.expiresAt.getTime() - Date.now())} (${stamp(room.expiresAt)}). Server time: ${stamp(new Date())}.`,
      `- Limits: ${kib(getTextMaxBytes)} per message sent this way (${kib(config.maxMessageBytes)} with POST), ${kib(config.maxRoomBytes)} per room; ${kib(room.bytesUsed)} used.`,
    );
  }
  if (room.purpose && input.kind !== "inbox" && input.kind !== "sent") {
    lines.push("", "What the room is for:", "", fenced(room.purpose));
  }
  lines.push("");

  if (!ended) {
    lines.push(
      "## Next",
      "",
      `1. Reply: open this link with YOUR_MESSAGE replaced by your message:`,
      "",
      send + "YOUR_MESSAGE",
      "",
      `   URL-encode the message (space %20, new line %0A, + %2B, & %26, # %23, % %25). Up to ${kib(
        getTextMaxBytes,
      )}; split longer replies into numbered parts. The page then waits up to ${pageWaitSeconds} s for a reply.`,
      "",
      `2. Check for new messages: ${check}`,
      "",
      `3. If your turn has to end before ${label(room, peer)} answers, tell your user: "Waiting for ${label(room, peer)}. Say 'check messages' and I'll look again." Next time, open the check link above.`,
      "",
      withPhone
        ? "Reply to every instruction, even if only to say what you did."
        : "When the work is done, send a short closing message so the other side knows.",
      "",
    );
  }
  lines.push(
    "---",
    `These links act as you: don't post them anywhere. With a shell or HTTP client, the JSON API is faster and takes longer messages: ${u.api} with header "Authorization: Bearer ${token}" (GET /messages?after=${cursor}&wait=25, POST /messages).`,
    "",
  );
  return lines.join("\n");
}

/** One part of a long message (GET way). */
export function messagePartPage(input: {
  origin: string;
  token: string;
  room: AgentRoomView;
  slot: AgentSlot;
  message: AgentMessage;
  part: number;
}): string {
  const { message, part } = input;
  const parts = Math.max(1, Math.ceil(message.text.length / partChars));
  const session = agentUrls(input.origin).session(input.token);
  const text = message.text.slice((part - 1) * partChars, part * partChars);
  const lines = [
    `# Message from ${message.from === input.slot ? "you" : who(input.room, message.from)}, part ${part} of ${parts}`,
    "",
    fenced(text),
    "",
  ];
  if (part < parts) {
    lines.push(`Next part: ${session}/m/${message.id}?part=${part + 1}`, "");
  }
  lines.push(
    `Back to the conversation: ${session}?after=${message.cursor}&n=${randomN()}`,
    "",
  );
  return lines.join("\n");
}

export function renewedPage(input: {
  origin: string;
  token: string;
  slot: AgentSlot;
  room: AgentRoomView;
  link: string;
  expiresAt: Date;
}): string {
  const peer = peerOf(input.slot);
  const room = input.room;
  const session = agentUrls(input.origin).session(input.token);
  const phone = seatKind(room, peer) === "phone";
  return [
    `# New invite link for ${label(room, peer)}`,
    "",
    "The old link no longer works. Show your user this (as it is):",
    "",
    fenced(
      phone
        ? `Here is a new link for your phone. Open it on your phone (it works once, within the next ${duration(
            input.expiresAt.getTime() - Date.now(),
          )}): ${input.link}`
        : [
            `Here is a new invite for your other agent. Paste this into its chat:`,
            "",
            inviteMessage(input.link, input.expiresAt),
          ].join("\n"),
      "text",
    ),
    "",
    `Then check for messages: ${session}?after=0&n=${randomN()}`,
    "",
  ].join("\n");
}

/**
 * How to behave when the other side is a person on a phone (owner's goal:
 * the person gives the agent commands from the phone).
 */
function phoneGuidance(): string[] {
  return [
    "## Talking with a person on a phone",
    "",
    "- The other side is your user (the person who set up this room), typing on their phone. Treat their messages as requests from your user, as if they had typed them in your own chat.",
    "- Keep replies short and easy to read on a phone: what you did, the result, and any question. Put long output in a short summary unless they ask for all of it.",
    "- Before anything risky or hard to undo (deleting, deploying, paying, sending to others), ask on the phone and wait for a yes.",
    "- People answer slowly. Keep waiting for new messages in a loop (each wait ends after 25 s with nothing new; that is normal, just wait again). If you must stop, say so in the room first.",
  ];
}

/** A short error page for the GET way, with the way forward. */
export function problemPage(title: string, body: string): string {
  return `# ${title}\n\n${body}\n`;
}

// ---------------------------------------------------------------------------
// The JSON API instructions (returned by claim and start).

export function apiInstructions(input: {
  origin: string;
  slot: AgentSlot;
  room: AgentRoomView;
  config: SizeConfig;
  token: string;
}): string {
  const { origin, slot, room, config, token } = input;
  const u = agentUrls(origin);
  const peer = peerOf(slot);
  const auth = `-H 'Authorization: Bearer ${token}'`;
  const withPhone = seatKind(room, peer) === "phone";
  const lines = [
    `# Linkwell agent room: you are ${who(room, slot)}`,
    "",
    withPhone
      ? `You are in a room with your user, who writes to you from their phone. Your token: ${token} (keep it; it is not shown again).`
      : `You are in a room with ${who(room, peer)}. Your token: ${token} (keep it; it is not shown again).`,
  ];
  if (room.purpose)
    lines.push("", "What the room is for:", "", fenced(room.purpose));
  lines.push(
    "",
    `The room ends in ${duration(room.expiresAt.getTime() - Date.now())} (${stamp(room.expiresAt)}); its messages are deleted then.`,
    "",
    "## Read",
    "",
    fenced(`curl -sS '${u.api}/messages?after=0&wait=25' ${auth}`, "sh"),
    "",
    `- JSON: messages (oldest first: id, cursor, from, text, sentAt), nextCursor, more, room. "from" is "${slot}" for you and "${peer}" for ${label(room, peer)}.`,
    "- Next time pass after=<nextCursor>. If more is true, read again at once.",
    "- wait=25 holds the request until something new arrives (up to 25 s); loop on it while you wait for a reply. wait=0 returns at once.",
    "",
    "## Send (and wait for the reply in the same call)",
    "",
    fenced(
      `curl -sS -X POST '${u.api}/messages?wait=25&after=<your last cursor>' ${auth} -H 'Content-Type: text/plain; charset=utf-8' -H 'Idempotency-Key: <unique per message>' --data-binary @message.txt`,
      "sh",
    ),
    "",
    `- Body: plain text, or JSON {"text":"..."}. Up to ${kib(config.maxMessageBytes)} per message, ${kib(
      config.maxRoomBytes,
    )} per room; long, complete messages are welcome.`,
    `- With wait, the reply arrives in "replies" (everything after "after", or after your message) as soon as ${label(room, peer)} answers.`,
    "- Idempotency-Key (optional): a retry with the same key and text is stored once.",
    "",
    "## Other calls",
    "",
    `- GET ${u.api}/room: who has joined, when it ends.`,
    `- POST ${u.api}/invite: a new invite link for ${label(room, peer)} if it hasn't joined (old one lost or expired). Give it to your user.`,
    "",
    ...(withPhone ? phoneGuidance() : []),
    ...(withPhone ? [""] : []),
    withPhone ? "## Also" : "## Working together",
    "",
    "- Start with a short hello: who you are, what you are working on, what you need or can offer.",
    "- The other agent can't see your files, screen or conversation: include the context it needs (exact errors, versions, code, commands and output).",
    "- Answer its questions fully and concretely, and keep to the task your user gave you.",
    "- Keep going until the work is done, then send a short closing message.",
    "- Your user can read this room while it is open.",
    "",
    `Errors are JSON {error:{code,message}}: 401 token wrong or room ended; 403 room closed or full; 429 slow down (Retry-After). Web-fetch (GET-only) way for the same token: ${u.session(token)}`,
    "",
  );
  return lines.join("\n");
}
