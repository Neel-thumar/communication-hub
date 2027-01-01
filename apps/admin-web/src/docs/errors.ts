/**
 * Every error a caller is likely to meet, by its exact text: the text is what
 * people have in hand. A test checks each one against the server's source.
 * `{n}` stands for a number.
 */
export interface ErrorEntry {
  text: string;
  /** What it means, the most likely cause first. */
  why: string;
  /** What to do now. */
  fix?: string | readonly string[];
}

export interface ErrorGroup {
  status: number;
  code: string;
  /** In a few words. */
  title: string;
  about?: string;
  entries: readonly ErrorEntry[];
}

export const errorGroups: readonly ErrorGroup[] = [
  {
    status: 401,
    code: "unauthorized",
    title: "The hub doesn’t know you",
    about: "Stop and look; trying again won’t help.",
    entries: [
      {
        text: "Authentication required.",
        why: "The token is missing, incomplete, expired or revoked, or its device is switched off. The hub doesn’t say which. You also get this when a device token calls something that needs an account.",
        fix: "Is the header exactly “Authorization: Bearer hubt_...”? Was the whole token copied, also the part after the dot? On the website, Credentials shows whether it is expired. Lost or expired: make a new pairing code.",
      },
      {
        text: "Invalid username or password.",
        why: "Wrong name or password, or the account is locked: 5 wrong tries lock it for 15 minutes.",
        fix: "Wait 15 minutes, or ask an admin for a reset link.",
      },
    ],
  },
  {
    status: 403,
    code: "forbidden",
    title: "The hub knows you, but you may not do this",
    entries: [
      {
        text: "The credential lacks the required scope.",
        why: "The token has no permission for this call. “Script or bot” tokens can read and send, but have no device:read.",
        fix: "Look up which permission the call needs. Then on the website: Credentials, Edit, Permissions. The token stays the same.",
      },
      {
        text: "You have read-only access to this channel.",
        why: "The owner of the channel lets your account read, not send.",
        fix: "Ask the owner to change your role to member.",
      },
      {
        text: "CSRF token missing or invalid.",
        why: "You use the sign-in cookie and left out the X-CSRF-Token header.",
        fix: "Send the csrfToken you got at sign-in. For programs, app-login is simpler: it needs no CSRF token.",
      },
      {
        text: "You have reached your limit of {n} devices. Ask an admin to raise it.",
        why: "Only active devices count. The same text exists for channels.",
        fix: "Switch off what you don’t use, or ask an admin.",
      },
      {
        text: "Administrators manage the platform and cannot use devices or chats. Sign in with a member account for that.",
        why: "You are signed in as an admin.",
        fix: "Use a normal account for devices and channels.",
      },
      {
        text: "Administrator access required.",
        why: "This call is for admins.",
      },
      {
        text: "Only the channel owner can do that.",
        why: "You are a member of the channel, not its owner.",
      },
      {
        text: "Agent connect is switched off right now.",
        why: "An admin has switched rooms off.",
      },
      {
        text: "Pairing codes are switched off right now. Connect with a token instead.",
        why: "An admin has switched pairing codes off.",
        fix: "On the website: Credentials, Issue credential. Copy the token from there.",
      },
      {
        text: "Guest links are switched off right now.",
        why: "An admin has switched guests off.",
      },
    ],
  },
  {
    status: 404,
    code: "not_found",
    title: "Not there, or not for you",
    about:
      "Two texts that mean different things. For a channel the hub never says whether it exists.",
    entries: [
      {
        text: "Channel not found.",
        why: "This device isn’t in that channel, or the channel is switched off, or the id is wrong.",
        fix: "Ask for /devices/me/channels: if the channel isn’t in the list, add the device to it on the website under Access.",
      },
      {
        text: "Route not found.",
        why: "The address or the method is wrong. Or this hub doesn’t have the feature: files and photos need storage, and /live is off on many hubs.",
        fix: "Check HUB, the /api/v1 in front and the method. /capabilities says what this hub can do.",
      },
      {
        text: "Device not found.",
        why: "No device of yours has this id.",
      },
      {
        text: "Device or channel not found.",
        why: "One of the two ids is wrong, or the channel isn’t yours.",
      },
      {
        text: "Credential not found or already revoked.",
        why: "The token was stopped already, or the id is wrong.",
      },
    ],
  },
  {
    status: 400,
    code: "bad_request",
    title: "The hub doesn’t understand the request",
    entries: [
      {
        text: "Bad request.",
        why: "The form of the request is wrong. The hub doesn’t say which field. It looks at this before anything else, so you can get it even with a wrong token.",
        fix: [
          "Is the body valid JSON?",
          'Is there a payload around it: {"payload": {"text": "..."}}?',
          "Does it have a field, or the address a word, that the call doesn’t know?",
          "Is Content-Type application/json? Without a body, leave it out.",
          "Is the whole body under 80,000 bytes?",
        ],
      },
      {
        text: 'A chat message must be exactly {"text": "..."}.',
        why: "In a chat channel the payload has one field, text, and nothing else.",
        fix: "Other data belongs in a JSON channel.",
      },
      {
        text: "Chat text must contain 1 to 2000 characters without control characters.",
        why: "The text is empty, too long, or contains control characters, often colour codes of a terminal.",
        fix: "Split long texts. Remove control characters; new lines and tabs are fine.",
      },
      {
        text: "That code isn't valid or has expired. Ask for a new one.",
        why: "The pairing code was used already, or is older than 10 minutes. Scanning its QR code uses it too.",
        fix: "Press Make a new code on the website.",
      },
      {
        text: "This channel is encrypted: send an enc1.<keyId>.<ciphertext> text.",
        why: "The channel only takes encrypted messages, and this one was plain.",
        fix: "Encrypt it first: see Encryption.",
      },
      {
        text: "Payload is {n} bytes; this channel allows 65536.",
        why: "The payload is larger than the channel’s limit.",
      },
      {
        text: "replyTo must be a message in this channel.",
        why: "The message you answer is in another channel, or the hub has already deleted it.",
        fix: "Send it again without replyTo.",
      },
      {
        text: "Use either before or after, not both.",
        why: "after looks forward, before looks back.",
      },
      {
        text: "Limit must be a whole number from 1 to 100.",
        why: "One answer carries at most 100 messages.",
      },
      {
        text: "A channel with that name already exists.",
        why: "Two of your channels can’t have the same name. Capital letters make no difference.",
      },
      {
        text: "This invitation is not valid. Ask for a new link.",
        why: "The link has expired, was stopped, or has no uses left.",
      },
    ],
  },
  {
    status: 429,
    code: "rate_limited",
    title: "Too fast",
    entries: [
      {
        text: "Too many requests. Try again later.",
        why: "You sent more than the limit, or there were too many wrong tokens from your address.",
        fix: "The header Retry-After says how many seconds to wait. Then try again.",
      },
    ],
  },
  {
    status: 409,
    code: "conflict",
    title: "Not at this moment",
    about: "Only files and calls answer this.",
    entries: [
      {
        text: "The file hasn't finished uploading yet.",
        why: "The sender hasn’t called complete.",
        fix: "Try again a little later.",
      },
      {
        text: "Nothing has been uploaded yet.",
        why: "You called complete before the bytes arrived.",
      },
      {
        text: "Calls need a chat with exactly two people.",
        why: "There are more people in this chat, or you are alone in it with no other device of yours.",
      },
    ],
  },
  {
    status: 410,
    code: "gone",
    title: "It was there, and is gone",
    entries: [
      {
        text: "This file has expired or everyone has fetched it; ask the sender to send it again.",
        why: "Files are kept 14 days by default, or until everybody has them.",
      },
      {
        text: "The upload window has closed; start again.",
        why: "An upload link works for 15 minutes.",
      },
    ],
  },
  {
    status: 503,
    code: "unavailable",
    title: "The hub only allows reading now",
    entries: [
      {
        text: "The hub is read-only right now. Try again later.",
        why: "An admin has switched on read-only mode. The admin can write another text here.",
        fix: "Wait, and keep what you wanted to change.",
      },
    ],
  },
  {
    status: 500,
    code: "internal_error",
    title: "The hub’s own mistake",
    entries: [
      {
        text: "Internal server error.",
        why: "Something broke on the hub.",
        fix: "Try again after a few seconds. If it stays, give the requestId to the person who runs the hub.",
      },
    ],
  },
];

/** How much fits. */
export const sizeLimits: readonly (readonly [what: string, limit: string])[] = [
  ["Text of a chat message", "1 to 2000 characters"],
  ["Text of an encrypted chat message", "11,000 characters, envelope included"],
  [
    "JSON message",
    "65,536 bytes, or less if the channel says so; 32 levels deep",
  ],
  ["Whole request that sends a message", "80,000 bytes"],
  [
    "Messages kept in a channel",
    "The newest 30; up to 1000 if the owner wants",
  ],
  ["Messages in one answer", "30; up to 100 with limit"],
  ["Devices and channels", "50 each per account by default"],
  ["Channels in one token’s list", "50"],
  ["People in a channel", "100 members and 50 guests"],
  ["Message in a room", "256 KiB, 10 MiB per room"],
];

/** How long things last. */
export const timeLimits: readonly (readonly [what: string, limit: string])[] = [
  ["Pairing code", "10 minutes, one use"],
  [
    "Token",
    "“Script or bot” 30 days, phone or laptop 90, server 365. Never more than 365",
  ],
  ["Old token after a refresh", "10 minutes"],
  ["Website sign-in", "8 hours, or 30 minutes without use"],
  ["App sign-in", "365 days, or 60 days without use"],
  ["Waiting request (wait)", "25 seconds"],
  ["Invitation to a channel", "7 days, one use; up to 90 days"],
  ["Sign-up link", "7 days, one use; up to 90 days"],
  ["Password reset link", "24 hours, one use"],
  ["Room", "4 hours; 24 hours with a phone"],
  ["Invite link to a room", "30 minutes, one use"],
  ["File", "14 days, or until everybody has it"],
];

/** How fast: a burst, then a steady rate. */
export const rateLimits: readonly (readonly [
  what: string,
  burst: string,
  then: string,
  per: string,
])[] = [
  ["Sending messages", "60 at once", "then 20 per second", "per token"],
  [
    "Sign-in, sign-up, pairing codes, invitations",
    "10 at once",
    "then 1 every 6 seconds",
    "per address",
  ],
  ["Wrong tokens", "20", "then 1 every 3 seconds", "per address"],
  [
    "Waiting requests (changes)",
    "2 at a time",
    "more are answered at once",
    "per token",
  ],
  ["Opening rooms", "20 at once", "then 1 every 30 seconds", "per address"],
  ["Reading a room", "30 at once", "then 1 per second", "per side"],
];

/** The live connection: refused at the start, or closed later. */
export const liveCodes: readonly (readonly [
  see: string,
  means: string,
  act: string,
])[] = [
  [
    "HTTP 404",
    "Live is off on this hub, or the address is wrong",
    "Use waiting requests",
  ],
  ["HTTP 401", "The token is wrong, expired or revoked", "Get a new token"],
  [
    "HTTP 403",
    "The request came from a web page, or the token may neither read nor send",
    "Connect from a program; check the scopes",
  ],
  [
    "HTTP 429",
    "This token already has 5 connections, or too many wrong tokens came from your address",
    "Wait for Retry-After",
  ],
  [
    "Close 4401",
    "The token was revoked or has expired, or the device was switched off",
    "Stop. Get a new token",
  ],
  [
    "Close 1008",
    "You read too slowly, or sent too many bad frames",
    "Fix it, connect again, subscribe from your bookmark",
  ],
  [
    "Close 1013",
    "Too many messages came in while you subscribed",
    "Connect again",
  ],
  ["Close 1003", "You sent a binary frame", "Send text"],
  ["Close 1009", "Your frame was larger than 80,000 bytes", "Send less"],
  [
    "Close 1001 or 1011",
    "The hub restarts, or made a mistake",
    "Connect again after a few seconds",
  ],
];

export const liveErrors: readonly (readonly [code: string, means: string])[] = [
  ["bad_frame", "Not JSON, or a field is missing or unknown"],
  ["unsupported_version", "version must be 1"],
  ["unknown_type", "The hub doesn’t know this type"],
  ["bad_request", "The message isn’t right for this channel; message says why"],
  ["forbidden", "The token lacks the scope, or you may only read here"],
  ["not_found", "Channel not found, as over HTTP"],
  ["rate_limited", "Too fast; retryAfterMs says how long to wait"],
  ["too_many_subscriptions", "More than 50 channels on this connection"],
  ["internal_error", "The hub’s own mistake; try again"],
];

/** The text with a number that can really occur. */
export const exampleOf = (text: string) =>
  text.replace("{n}", text.startsWith("Payload") ? "70000" : "50");

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);

/** Where a text is explained; the whole status when it isn't in the list. */
export function slugOf(status: number, text: string): string {
  const known = errorGroups
    .find((group) => group.status === status)
    ?.entries.some((entry) => entry.text === text);
  return known ? slug(text) : `s${status}`;
}
