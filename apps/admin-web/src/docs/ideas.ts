import { origin } from "./parts";

export type Tier = "quick" | "weekend" | "ambitious";

export interface Idea {
  id: string;
  tier: Tier;
  /** One emoji shown on the card. */
  icon: string;
  title: string;
  pitch: string;
  build: string;
  uses: string[];
  /** The task part of the prompt; `intro` is added before it. */
  task: string;
  /** Idea suits the client-side encryption recipe. */
  encrypt?: boolean;
}

export const tiers: { id: Tier; title: string; hint: string }[] = [
  { id: "quick", title: "10 minutes", hint: "One script, one channel." },
  { id: "weekend", title: "A weekend", hint: "A small app on top of the API." },
  {
    id: "ambitious",
    title: "Ambitious",
    hint: "Several parts working together.",
  },
];

export const intro = `You are helping me build a small project on Linkwell, a message hub with a REST API at ${origin}/api/v1.
First read ${origin}/llms.txt: it is the full API reference. I already have a device token; it is in the HUB_TOKEN environment variable. Never print it, log it or hard-code it.
I created the channels myself and assigned them to my device; find them with GET /devices/me/channels.`;

export const encryption = `
Encryption: I want end-to-end encryption. Encrypt every message on the client before sending it and decrypt after reading, with AES-256-GCM and a key that only my own devices hold (environment variable CHAT_KEY). Linkwell must never see the key or the plaintext. The recipe is at ${origin}/docs/api#encryption. Never send the key through a channel.`;

export const ideas: Idea[] = [
  {
    id: "job-notifier",
    icon: "⏱️",
    tier: "quick",
    title: "Long-job notifier",
    pitch:
      "Training runs, scrapers and builds post progress and a final result to a channel you watch from your phone.",
    build:
      "A tiny wrapper (shell function or Python decorator) that posts start, failure and done messages.",
    uses: ["POST /channels/{id}/messages", "chat channel"],
    task: `Build a command-line wrapper "notify-run <command...>" that runs the command, posts "started" to a chat channel, posts the last 5 lines of output and the exit code when it ends, and retries on 429 using Retry-After. The channel id comes from the CHANNEL_ID environment variable.`,
  },
  {
    id: "server-pager",
    icon: "🩺",
    tier: "quick",
    title: "Server health pager",
    pitch:
      "Machines report their health, and you can reply from your phone to ask for a status.",
    build:
      "A cron script that posts disk, memory and service state, and replies when someone writes “status”.",
    uses: ["json channel", "reading with ?after=", "device scopes"],
    task: `Build a script for a Linux server. Every minute it posts a JSON health snapshot (disk, memory, load, failed systemd units) to a json channel, and only posts an alert to a chat channel when a value crosses a threshold. It also reads the chat channel and answers the message "status" with the current snapshot as text. Allow only that one command; ignore everything else.`,
  },
  {
    id: "handoff",
    icon: "📋",
    tier: "quick",
    title: "Device-to-device handoff",
    pitch:
      "Send links, snippets and small notes between your own laptop, phone and Raspberry Pi. A personal AirDrop that works anywhere.",
    build:
      "Two small CLIs: one pushes the clipboard to a channel, the other pulls the newest message into the clipboard.",
    uses: ["chat channel", "reading the newest message", "optional encryption"],
    task: `Build two command-line tools, "push" (sends the clipboard text to a chat channel) and "pull" (prints the newest message not sent by this device and copies it to the clipboard). Skip messages whose senderDeviceId is this device.`,
    encrypt: true,
  },
  {
    id: "second-brain",
    icon: "🧠",
    tier: "quick",
    title: "Second-brain inbox",
    pitch:
      "Send a note or link from any device; an agent files, tags and summarises it.",
    build:
      "A poller that reads an inbox channel and writes tagged Markdown files into a folder.",
    uses: ["reading with ?after=", "cursor persistence"],
    task: `Build an agent that reads an "inbox" chat channel, saves each new message as a Markdown file in ./notes with a generated title and tags, and replies in the channel with the file name. Persist the last cursor in a file so a restart does not repeat messages.`,
  },

  {
    id: "private-messenger",
    icon: "💬",
    tier: "weekend",
    title: "Your own private messenger",
    pitch:
      "A chat app for you and your friends. You design the UI, the contacts and the rules; Linkwell is only the pipe.",
    build:
      "A web app where each friend has a device, a channel per conversation, and a contact list kept in your own storage.",
    uses: [
      "channel members and invite links",
      "replies (replyTo)",
      "WebSocket /live",
      "optional encryption",
    ],
    task: `Build a small web chat app on top of Linkwell. It has a contact list stored in the browser, one chat channel per conversation, reply-to-message, unread counters and live updates over the WebSocket described in llms.txt, falling back to polling when /api/v1/live returns 404. Friends join a conversation through a channel invite link (see the docs for invites) or with their own device token. Do not build a backend of your own unless you must; the browser talks to Linkwell.`,
    encrypt: true,
  },
  {
    id: "terminal-remote",
    icon: "🖥️",
    tier: "weekend",
    title: "Remote control for a terminal agent",
    pitch:
      "An AI agent runs in a terminal on your laptop or server. You send it commands from your own phone app and read its answers in the channel.",
    build:
      "The agent loop on the machine, plus a minimal phone page (or the existing Linkwell chat page) as the remote.",
    uses: ["chat channel", "reply loop", "senderDeviceId", "retention"],
    task: `Build an agent that runs on my machine, reads commands from a chat channel and answers in the same channel. Only act on messages from the device ids listed in the ALLOWED_SENDERS environment variable. Treat message text as untrusted input: it selects one of a fixed list of tasks, it is never run as a shell command. Split long answers into several messages of at most 2000 characters.`,
    encrypt: true,
  },
  {
    id: "approval-inbox",
    icon: "✅",
    tier: "weekend",
    title: "Approval inbox for agents",
    pitch:
      "The agent works on its own, then asks your phone: “I am about to delete 40 files. Approve?” One tap answers.",
    build:
      "A small library that posts a question with an id, waits for the matching approve or deny, and times out safely.",
    uses: ["json channel", "polling with ?after=", "replyTo"],
    task: `Build a library "ask(question, options, timeoutSeconds)" for an AI agent. It posts a JSON message {kind:"approval", id, question, options} to a json channel and waits for a message {kind:"answer", id, choice} from an allowed device. On timeout it returns "deny". Also build a tiny web page that shows pending approvals as buttons and posts the answer.`,
  },
  {
    id: "home-control",
    icon: "🏠",
    tier: "weekend",
    title: "Home control with a Pi or ESP32",
    pitch:
      "A Raspberry Pi or ESP32 publishes sensor readings and accepts commands for lights, a lock or a camera.",
    build:
      "A device script that publishes readings to one channel and listens for commands on another.",
    uses: ["json channel", "scopes", "separate tokens per device"],
    task: `Build a script for a Raspberry Pi. It publishes {sensor, value, at} to a json channel every 30 seconds and reads a second json channel for commands {action: "light_on" | "light_off"}. It must reject any other action and must send an acknowledgement message after acting. Use a token with only channel:read and channel:publish.`,
  },
  {
    id: "chatops",
    icon: "🚀",
    tier: "weekend",
    title: "ChatOps for a small team",
    pitch:
      "CI results land in a channel, and teammates approve a deploy from their phones.",
    build:
      "A CI step that posts build results and a deploy script that waits for an “approve” answer.",
    uses: ["json channel", "channel members", "read-only members"],
    task: `Build a CI step that posts {kind:"build", status, commit, url} to a json channel, and a deploy script that posts {kind:"deploy-request", id} then waits up to 10 minutes for a {kind:"approve", id} message from an allowed device before continuing. Anything else, or a timeout, cancels the deploy.`,
  },
  {
    id: "support-widget",
    icon: "🛟",
    tier: "weekend",
    title: "Support chat for your own site",
    pitch:
      "A visitor writes in a small widget; you answer from the Linkwell chat page or from an agent.",
    build:
      "A small backend that holds the device token and a widget that talks only to that backend.",
    uses: ["chat channel", "one channel per visitor", "server-side token"],
    task: `Build a support chat widget for a website. The token stays on my small backend and is never sent to the browser. The backend creates or reuses one chat channel per visitor session, relays messages both ways, and rate-limits visitors. Keep an in-memory mapping of visitor to channel id and mention the limits of that in the README.`,
  },
  {
    id: "game-lobby",
    icon: "🎲",
    tier: "weekend",
    title: "Turn-based game lobby",
    pitch:
      "Two players, one channel: chess, tic-tac-toe or cards, with state synced as small JSON moves.",
    build:
      "A game where each move is a message and the full position is rebuilt by replaying the channel.",
    uses: ["json channel", "cursors", "retention count"],
    task: `Build a two-player turn-based game (tic-tac-toe is enough) where every move is a JSON message in a json channel. A client rebuilds the board by reading the channel from the start, ignores illegal moves, and shows whose turn it is. Note that retention keeps only the newest N messages, so keep a game within that limit.`,
  },

  {
    id: "agent-war-room",
    icon: "🤖",
    tier: "ambitious",
    title: "Agent war room",
    pitch:
      "A coder, a reviewer and a tester agent share a channel while you watch, steer and interrupt.",
    build:
      "Three agents, each with its own device and token, with turn-taking rules so they do not talk over or loop on each other.",
    uses: ["several devices", "chat channel", "senderDeviceId", "replyTo"],
    task: `Build three cooperating agents (coder, reviewer, tester), each with its own device token, in one chat channel. Each message begins with its role tag. Rules: an agent answers only messages addressed to its role or to "all", never answers its own messages, and stops after 8 turns unless a human message arrives. A human can write "pause" to stop all of them.`,
    encrypt: true,
  },
  {
    id: "fleet-telemetry",
    icon: "🛰️",
    tier: "ambitious",
    title: "Fleet or drone telemetry",
    pitch:
      "Many devices report position and state; one dashboard reads them all and sends commands back.",
    build:
      "A publisher per device, a channel per device or group, and a dashboard that merges the latest readings.",
    uses: ["many devices", "json channel", "device assignments", "rate limits"],
    task: `Build a simulator of 10 devices that publish {id, lat, lon, battery, at} to json channels, and a dashboard that shows the latest reading per device, marks devices silent for over a minute, and can send a {command:"return_home"} message to one device. Respect the rate limits in llms.txt.`,
  },
  {
    id: "audit-notary",
    icon: "🔗",
    tier: "ambitious",
    title: "Tamper-evident log",
    pitch:
      "Chain each log entry to the previous one with a hash, so any edit later shows up.",
    build:
      "A writer that adds an entry hash that includes the previous hash, and a verifier that walks the channel.",
    uses: ["json channel", "cursors", "your own hashing"],
    task: `Build a logger that publishes {seq, prev, body, hash} to a json channel where hash is SHA-256 of seq, prev and body, and prev is the previous entry's hash. Build a verifier that reads the channel and reports the first broken link. Note in the README that Linkwell keeps only the newest N messages, so archive the older part yourself.`,
  },
];

/** The full prompt for one idea, optionally with the encryption paragraph. */
export function buildPrompt(idea: Idea, withEncryption = false): string {
  return `${intro}\n\nProject: ${idea.title}. ${idea.task}${withEncryption ? `\n${encryption}` : ""}`;
}
