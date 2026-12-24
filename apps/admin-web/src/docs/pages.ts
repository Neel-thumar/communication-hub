import { errorGroups } from "./errors";
import { callGroups } from "./reference";

/**
 * The map of the docs: menu, Find and page titles all read it. A test checks
 * that each page renders exactly these sections.
 */
export interface DocPage {
  path: string;
  /** In the menu: the words people look for. */
  menu: string;
  /** The h1. */
  title: string;
  /** One line under the page in Find. */
  about: string;
  /** Other words Find should answer to. */
  words: string;
  sections: readonly (readonly [id: string, title: string, words?: string])[];
}

/** Pages that open from "All endpoints" and stay out of the menu. */
export const callPages: readonly DocPage[] = callGroups.map((group) => ({
  path: `/docs/api/${group.slug}`,
  menu: group.title,
  title: group.title,
  about: group.about,
  words: group.words,
  sections: group.calls.map((call) => [call.id, call.does] as const),
}));

export interface DocGroup {
  name: string;
  pages: readonly DocPage[];
}

export const groups: readonly DocGroup[] = [
  {
    name: "Start",
    pages: [
      {
        path: "/docs",
        menu: "Your first message",
        title: "Your first message",
        about: "A message from your script to your phone, in five steps",
        words: "quick start getting started send publish post curl",
        sections: [
          ["steps", "Now for real. What do you have?", "account token code"],
          [
            "step-1",
            "1. Set up a device",
            "channel pairing code website start",
          ],
          ["step-2", "2. Swap the code for a token", "pair hubt_ expired"],
          ["step-3", "3. Find your channel", "channel id list hub token"],
          ["step-4", "4. Send the message", "publish 401 403 404 400 payload"],
          ["step-5", "5. See it arrive on your phone", "second device qr"],
          [
            "no-account",
            "Without an account",
            "agent connect room phone try lwa_",
          ],
        ],
      },
      {
        path: "/docs/read",
        menu: "Read and reply",
        title: "Read and reply",
        about: "Fetch the answer, and a bot that replies by itself",
        words: "receive poll polling get messages",
        sections: [
          ["bookmark", "Ask only for what is new", "cursor after bookmark"],
          [
            "order",
            "Four things that surprise people",
            "newest first order twice own messages limit nextCursor",
          ],
          ["wait", "Wait for the next message", "long-poll changes wait 25"],
          ["loop", "A bot that answers by itself", "reply loop python node"],
          [
            "more",
            "Quotes, read marks and old messages",
            "replyTo peek receipts before retention history delete message remove archive",
          ],
        ],
      },
      {
        path: "/docs/access",
        menu: "Access and tokens",
        title: "Access and tokens",
        about: "What a token may do, how long it lasts, how to renew it",
        words:
          "security authentication authentification authorization auth login permission bearer",
        sections: [
          ["scopes", "What a token may do", "scope permission channel:read"],
          [
            "tokens",
            "The life of a token",
            "expired renew refresh revoke leaked lost",
          ],
          ["privacy", "Who can see what", "admin operator private"],
          [
            "sign-in",
            "As a device, or as you",
            "login app-login cookie csrf hubs_ password",
          ],
          ["words", "Words used in these docs", "glossary concepts credential"],
        ],
      },
    ],
  },
  {
    name: "Go further",
    pages: [
      {
        path: "/docs/live",
        menu: "Live (WebSocket)",
        title: "Live (WebSocket)",
        about: "Messages at the moment they arrive",
        words: "socket push realtime stream ws wss",
        sections: [
          [
            "when",
            "Do you need it?",
            "capabilities liveWebSocket webhook callback",
          ],
          ["connect", "A client that stays connected", "reconnect node ws"],
          [
            "frames",
            "What goes over the line",
            "hello subscribe publish message subscribed replay truncated",
          ],
          [
            "problems",
            "When it doesn’t connect, or stops",
            "close code 4401 1008 1013 bad_frame",
          ],
          ["limits", "Limits", "connections subscriptions frames"],
        ],
      },
      {
        path: "/docs/encryption",
        menu: "Encryption",
        title: "Encryption",
        about: "So that the hub can’t read your messages",
        words: "end-to-end e2e key enc1 aes secret",
        sections: [
          ["protects", "What it hides, and what not", "privacy metadata"],
          ["turn-on", "Turn it on", "key copy website"],
          ["code", "From your own code", "javascript web crypto"],
          [
            "format",
            "The format, for other languages",
            "envelope keyId iv base64url test vector",
          ],
        ],
      },
      {
        path: "/docs/agents",
        menu: "AI agents",
        title: "AI agents",
        about: "Let an agent talk to you, your team or another agent",
        words: "claude chatgpt llm bot assistant",
        sections: [
          ["phone", "An agent and your phone", "qr extend"],
          [
            "connect",
            "Two agents, without an account",
            "agent connect room invite link watch",
          ],
          [
            "prompt",
            "An agent with its own token",
            "system prompt instructions",
          ],
          ["creds", "What can it do with what it has?", "credentials password"],
          ["rules", "Rules for a good agent", "prompt injection safety"],
          ["llms", "These docs, for a machine", "llms.txt markdown"],
        ],
      },
      {
        path: "/docs/guide",
        menu: "Using the website",
        title: "Using the website",
        about: "Accounts, devices, channels and the Android app, without code",
        words: "console dashboard ui",
        sections: [
          [
            "account",
            "Get an account",
            "google sign up signup register login invitation password",
          ],
          ["tasks", "I want to…", "how to add connect disable retention"],
          [
            "invite",
            "Invite people to a channel",
            "share invitation link guest member approve block",
          ],
          ["chat", "The chat page", "linkwell-chat sign in"],
          [
            "app",
            "The Android app",
            "mobile phone call video notification push notify apk silent",
          ],
          ["console", "What is where", "overview credentials access messages"],
          ["admin", "For admins", "users settings audit operator"],
        ],
      },
    ],
  },
  {
    name: "Look up",
    pages: [
      {
        path: "/docs/api",
        menu: "All endpoints",
        title: "All endpoints",
        about: "Every address, on one page",
        words: "api reference rest http calls",
        sections: callGroups.map((g) => [g.slug, g.title] as const),
      },
      {
        path: "/docs/errors",
        menu: "Errors and limits",
        title: "Errors and limits",
        about: "What each error means and what to check",
        words: "status code troubleshooting problem",
        sections: [
          ...errorGroups.map(
            (g) => [`s${g.status}`, `${g.status}: ${g.title}`, g.code] as const,
          ),
          ["shape", "What an error looks like", "requestId code message json"],
          [
            "limits",
            "How much, and how long",
            "size length max maximum quota expire",
          ],
          ["rates", "How fast", "rate limit retry-after throttle"],
        ],
      },
    ],
  },
];

export const pages: readonly DocPage[] = [
  ...groups.flatMap((g) => g.pages),
  ...callPages,
];
