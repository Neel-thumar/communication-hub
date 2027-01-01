import { may, need, type CallGroup } from "./types";

const message = `{
  "id": "6c45c345-2040-41bd-8aa7-dbc68e58b8b8",
  "channelId": "201beb18-744b-480f-b0fb-b6dd3b4c3500",
  "senderDeviceId": "2bec6e21-68f3-4edd-8cf9-43043260d14a",
  "type": "chat.message",
  "payload": { "text": "About to delete 40 old backups. OK?" },
  "createdAt": "2026-12-23T04:26:07.136Z",
  "cursor": "2060",
  "replyTo": null
}`;

export const device = `{
  "id": "2bec6e21-68f3-4edd-8cf9-43043260d14a",
  "name": "backup-agent",
  "status": "active",
  "createdAt": "2026-12-23T04:26:06.898Z"
}`;

export const credential = `{
  "id": "a573cb68-a971-404a-9bf6-6b4309caf645",
  "deviceId": "2bec6e21-68f3-4edd-8cf9-43043260d14a",
  "scopes": ["channel:read", "channel:publish"],
  "allowedChannelIds": [],
  "label": null,
  "createdAt": "2026-12-23T04:26:07.380Z",
  "expiresAt": "2027-03-23T04:26:07.380Z",
  "revokedAt": null,
  "lastUsedAt": null
}`;

export const indent = (json: string, by = 2) =>
  json.replaceAll("\n", `\n${" ".repeat(by)}`);

const session = `{
  "device": ${indent(device)},
  "scopes": ["channel:read", "channel:publish"],
  "expiresAt": "2027-01-22T04:26:07.051Z",
  "channels": [
    {
      "id": "201beb18-744b-480f-b0fb-b6dd3b4c3500",
      "type": "chat",
      "name": "backups",
      "status": "active",
      "retentionCount": 30,
      "maxPayloadBytes": 65536,
      "encrypted": false,
      "keyId": null,
      "createdAt": "2026-12-23T04:26:06.940Z",
      "readOnly": false
    }
  ]
}`;

const readQuery = [
  may("limit", "1 to 100, default 30"),
  may(
    "after",
    "a cursor",
    "Only newer messages. With more than limit new ones you get the oldest of them; nextCursor is always null.",
  ),
  may(
    "before",
    "a cursor",
    "Only older messages. Not together with after. Never marks anything as read.",
  ),
  may("peek", "true or false", "true: read without marking as read."),
];

export const messages: CallGroup = {
  slug: "messages",
  title: "Messages",
  about: "Send into a channel and read from it.",
  words: "publish send read history chat json replyTo",
  calls: [
    {
      id: "send",
      method: "POST",
      path: "/channels/{id}/messages",
      does: "Send a message",
      who: "channel:publish",
      body: [
        need(
          "payload",
          "JSON",
          'Chat channel: exactly {"text": "..."}, 1 to 2000 characters. JSON channel: any value except null, up to the channel’s maxPayloadBytes and 32 levels deep.',
        ),
        may("replyTo", "message id", "A message in the same channel."),
        may(
          "notify",
          "true or false",
          "Push to phones whose app is closed? Without it: yes in a chat channel, no in a JSON channel.",
        ),
      ],
      answer: "201, the stored message",
      json: message,
      notes: [
        "Spaces at both ends of a chat text are removed.",
        "type is chat.message or json.message.",
        "In an encrypted channel the payload is an envelope: see Encryption.",
      ],
      errors: [
        [400, 'A chat message must be exactly {"text": "..."}.'],
        [
          400,
          "Chat text must contain 1 to 2000 characters without control characters.",
        ],
        [400, "replyTo must be a message in this channel."],
        [403, "You have read-only access to this channel."],
        [404, "Channel not found."],
      ],
    },
    {
      id: "read",
      method: "GET",
      path: "/channels/{id}/messages",
      does: "Read messages, newest first",
      who: "read-or-account",
      query: readQuery,
      answer: "200, a list with the newest message first",
      json: `{
  "messages": [
    ${indent(message, 4)}
  ],
  "nextCursor": null,
  "readers": [],
  "devices": [
    { "id": "2bec6e21-68f3-4edd-8cf9-43043260d14a", "name": "backup-agent" }
  ]
}`,
      notes: [
        "The newest message is always first, also with after. Its cursor is your next after.",
        "nextCursor is for going back in time: pass it as before.",
        "readers (how far each device has read) and devices (names) come only with a device token.",
        "A read with a device token marks the messages as read, unless you peek.",
      ],
      errors: [
        [400, "Use either before or after, not both."],
        [400, "Limit must be a whole number from 1 to 100."],
        [404, "Channel not found."],
      ],
    },
  ],
};

export const me: CallGroup = {
  slug: "me",
  title: "This device",
  about:
    "What a script does with its own token: get it, look at itself, wait for news, renew.",
  words: "token pair poll long-poll presence whoami",
  calls: [
    {
      id: "pair",
      method: "POST",
      path: "/pair",
      does: "Swap a pairing code for a token",
      who: "anyone",
      body: [
        need("code", "text", "Like ABCD-EFGH. Works once, for 10 minutes."),
      ],
      answer: "200, the token. It is shown only here",
      json: `{
  "deviceName": "backup-agent",
  "token": "hubt_...",
  "scopes": ["channel:read", "channel:publish"],
  "expiresAt": "2027-01-22T04:26:07.051Z"
}`,
      errors: [
        [400, "That code isn't valid or has expired. Ask for a new one."],
        [
          403,
          "Pairing codes are switched off right now. Connect with a token instead.",
        ],
      ],
    },
    {
      id: "channels",
      method: "GET",
      path: "/devices/me/channels",
      does: "The channels this token can use",
      who: "channel:read",
      answer: "200, the device, its permissions and its channels",
      json: session,
    },
    {
      id: "changes",
      method: "GET",
      path: "/devices/me/changes",
      does: "Wait for new messages in any channel",
      who: "channel:read",
      query: [
        may("after", "a cursor", "The cursor from the last changes answer."),
        may(
          "wait",
          "0 to 25 seconds, default 0",
          "Holds the request until something is new. Two waiting requests per token; a third is answered at once.",
        ),
        may(
          "readsAfter",
          "a cursor, or empty",
          "Also tells how far other devices have read since then. Empty: only gives the current position.",
        ),
        may(
          "peersVersion",
          "text",
          "The version you know. The wait also ends when somebody comes online, leaves or changes name or photo.",
        ),
        may("calls", "1", "Also reports a ringing call."),
      ],
      answer: "200, which channels have news. Not the messages themselves",
      json: `{
  "cursor": "2064",
  "channels": [
    {
      "channelId": "201beb18-744b-480f-b0fb-b6dd3b4c3500",
      "latestCursor": "2064",
      "latestAt": "2026-12-23T04:26:07.252Z"
    }
  ],
  "channelIds": ["201beb18-744b-480f-b0fb-b6dd3b4c3500"],
  "peersVersion": "lkolww1no3jda"
}`,
      notes: [
        "This cursor counts over all channels. Keep it apart from your bookmark in one channel.",
        "Your own messages count as news too.",
        "channelIds is every channel you can read now. If it differs from before, you were added or removed somewhere.",
      ],
    },
    {
      id: "me",
      method: "GET",
      path: "/devices/me",
      does: "This device and its token",
      who: "device:read",
      answer: "200",
      json: `{
  "device": ${indent(device)},
  "credential": ${indent(credential)}
}`,
      notes: [
        "Here allowedChannelIds lists the channels the token reaches right now.",
        "“Script or bot” tokens have no device:read. They can use /devices/me/channels.",
      ],
    },
    {
      id: "peers",
      method: "GET",
      path: "/devices/me/peers",
      does: "Who else is in my channels, and who is online",
      who: "channel:read",
      answer: "200",
      json: `{
  "peers": [
    {
      "deviceId": "fa15f227-885b-4bdd-b1db-86d32f25600d",
      "name": "phone",
      "channelIds": ["201beb18-744b-480f-b0fb-b6dd3b4c3500"],
      "online": true,
      "lastSeenAt": "2026-12-23T04:26:07.329Z",
      "avatarVersion": null
    }
  ],
  "version": "1serexmz2d0xq"
}`,
    },
    {
      id: "refresh",
      method: "POST",
      path: "/devices/me/token/refresh",
      does: "Get a fresh token before this one ends",
      who: "device:write",
      answer: "201, a new token. It is shown only here",
      json: `{
  "credential": ${indent(credential)},
  "token": "hubt_..."
}`,
      notes: [
        "Same permissions, label and lifetime as before.",
        "The old token works for 10 more minutes, so a lost answer locks nobody out.",
      ],
    },
    {
      id: "rename",
      method: "PATCH",
      path: "/devices/me",
      does: "Rename this device",
      who: "device:write",
      body: [need("name", "1 to 100 characters")],
      answer: "200, the device",
      json: device,
    },
    {
      id: "sign-out",
      method: "POST",
      path: "/devices/me/sign-out",
      does: "Switch this device off",
      who: "device:write",
      answer: "204, empty",
      notes: [
        "Every token of the device stops working. Its owner can switch it on again.",
      ],
    },
    {
      id: "login",
      method: "POST",
      path: "/device/login",
      does: "Check a device name together with its token",
      who: "device",
      body: [need("deviceName", "text"), need("token", "text")],
      sample: { deviceName: "backup-agent", token: "hubt_..." },
      answer: "200, the same as /devices/me/channels",
      notes: [
        "Made for the chat page. The token goes in the body, not in a header.",
        "Without channel:read it still answers, with an empty channel list.",
      ],
    },
  ],
};

export const files: CallGroup = {
  slug: "files",
  title: "Files and photos",
  about:
    "A short-lived file relay and profile photos. Only on hubs with file storage: without it these addresses answer 404 “Route not found.”",
  words: "blob upload download attachment avatar image",
  calls: [
    {
      id: "upload",
      method: "POST",
      path: "/channels/{id}/blobs",
      does: "Announce a file and get an upload link",
      who: "channel:publish",
      body: [need("size", "whole number of bytes", "Up to 25 MiB by default.")],
      answer: "201, a link for exactly this many bytes",
      json: `{
  "blobId": "...",
  "size": 48213,
  "expiresAt": "...",
  "recipients": 2,
  "upload": { "url": "https://...", "method": "PUT", "headers": {}, "expiresAt": "..." }
}`,
      notes: [
        "PUT the bytes to upload.url with those headers, within 15 minutes. Then call complete.",
        "The hub does not encrypt or look into the file. Encrypt it yourself if it is private.",
        "Files are deleted after 14 days by default, or when everybody has them.",
      ],
      errors: [
        [403, "File sharing is switched off right now."],
        [
          403,
          "Too many files are waiting to be fetched. Try again when others have downloaded them.",
        ],
      ],
    },
    {
      id: "complete",
      method: "POST",
      path: "/blobs/{id}/complete",
      does: "Say that the upload is finished",
      who: "channel:publish",
      answer: "200: blobId, status, size, expiresAt",
      errors: [
        [409, "Nothing has been uploaded yet."],
        [410, "The upload window has closed; start again."],
      ],
    },
    {
      id: "download",
      method: "GET",
      path: "/blobs/{id}",
      does: "Get a download link",
      who: "channel:read",
      answer: "200: blobId, size, expiresAt, url, urlExpiresAt",
      notes: ["The link works for 10 minutes."],
      errors: [
        [404, "File not found."],
        [409, "The file hasn't finished uploading yet."],
      ],
    },
    {
      id: "ack",
      method: "POST",
      path: "/blobs/{id}/ack",
      does: "Say “I have it”",
      who: "channel:read",
      answer: "200: deleted (true when everybody has the file now)",
      errors: [
        [
          410,
          "This file has expired or everyone has fetched it; ask the sender to send it again.",
        ],
      ],
    },
    {
      id: "set-photo",
      method: "PUT",
      path: "/devices/me/avatar",
      does: "Set this device’s photo",
      upload: true,
      who: "device:write",
      answer: "200: avatarVersion, type, bytes",
      notes: [
        "The body is the image itself: JPEG, PNG or WebP, up to 512 KiB, with its Content-Type.",
      ],
      errors: [
        [
          400,
          "Send the photo as the body with Content-Type image/jpeg, image/png or image/webp.",
        ],
        [400, "A profile photo must be a JPEG, PNG or WebP image."],
      ],
    },
    {
      id: "remove-photo",
      method: "DELETE",
      path: "/devices/me/avatar",
      does: "Remove this device’s photo",
      who: "device:write",
      answer: "204, empty",
    },
    {
      id: "photo",
      method: "GET",
      path: "/devices/{id}/avatar",
      does: "The photo of a device in one of my channels",
      who: "device:read",
      query: [
        may(
          "v",
          "avatarVersion",
          "With it, the answer may be cached for good.",
        ),
      ],
      answer: "200, the image, or 304 when your copy is current",
      errors: [[404, "No profile photo."]],
    },
    {
      id: "push",
      method: "GET",
      path: "/devices/me/push",
      does: "Is this phone registered for notifications, and which chats are muted",
      who: "device:read",
      answer: "200: enabled, registered, mutes (channelId, until)",
      notes: [
        "Notifications are for the Linkwell Android app, on hubs whose /capabilities list push.",
      ],
    },
    {
      id: "register-push",
      method: "PUT",
      path: "/devices/me/push",
      does: "Register this phone for notifications",
      who: "device:write",
      body: [need("token", "text, 20 to 1024", "The token from Firebase.")],
      sample: { token: "..." },
      answer: "204, empty",
      errors: [[400, "The push token is not valid."]],
    },
    {
      id: "remove-push",
      method: "DELETE",
      path: "/devices/me/push",
      does: "Stop notifications on this phone",
      who: "device:write",
      answer: "204, empty",
    },
    {
      id: "test-push",
      method: "POST",
      path: "/devices/me/push/test",
      does: "Send a test notification to this phone",
      who: "device:write",
      answer: "200: result (sent, gone or failed)",
      errors: [
        [400, "This device has no push token yet."],
        [403, "Push notifications are turned off."],
      ],
    },
    {
      id: "mute",
      method: "PUT",
      path: "/devices/me/channels/{id}/mute",
      does: "Mute a chat’s notifications on this device",
      who: "device:write",
      body: [may("until", "a time", "Without it: until you unmute.")],
      sample: { until: "2027-01-01T08:00:00Z" },
      answer: "204, empty",
      notes: ["Calls still ring."],
      errors: [[400, "until must be a time in the future."]],
    },
    {
      id: "unmute",
      method: "DELETE",
      path: "/devices/me/channels/{id}/mute",
      does: "Unmute a chat on this device",
      who: "device:write",
      answer: "204, empty",
    },
  ],
};

export const calls: CallGroup = {
  slug: "calls",
  title: "Voice and video calls",
  about:
    "Two phones find each other through the hub, then talk directly (WebRTC). Sound and picture never pass the hub. The Linkwell app uses these; most scripts never need them.",
  words: "webrtc phone voice video ring signal ice offer",
  calls: [
    {
      id: "start-call",
      method: "POST",
      path: "/channels/{id}/calls",
      does: "Ring the other person",
      who: "channel:publish",
      body: [
        may("media", "audio or video, default audio"),
        may("deviceId", "the device to ring, if not the other person's"),
      ],
      answer: "201, the call",
      notes: [
        "Needs a chat with exactly two people, and the other phone online with calls=1 on its changes request.",
        "Alone in the chat, you ring another device of your own, such as your computer.",
        "It rings for 30 seconds. Setting up may take 90 seconds.",
      ],
      errors: [
        [403, "Calls are turned off."],
        [404, "That device is not in this chat."],
        [409, "Calls need a chat with exactly two people."],
        [409, "offline", "The other phone isn’t waiting for calls."],
        [409, "busy", "One of you is in a call already."],
      ],
    },
    {
      id: "call",
      method: "GET",
      path: "/calls/{callId}",
      does: "The state of a call",
      who: "channel:read",
      answer: "200, the call",
      errors: [[404, "Call not found."]],
    },
    {
      id: "call-action",
      method: "POST",
      path: [
        "/calls/{callId}/accept",
        "/calls/{callId}/connected",
        "/calls/{callId}/end",
      ],
      does: "Answer, report as connected, or hang up",
      who: "channel:publish",
      answer: "200, the call",
      errors: [
        [403, "Only the called phone can answer."],
        [409, "Call is not ringing."],
      ],
    },
    {
      id: "send-signal",
      method: "POST",
      path: "/calls/{callId}/signals",
      does: "Pass a WebRTC message to the other phone",
      who: "channel:publish",
      body: [
        need("type", "offer, answer or ice"),
        need("data", "text up to 32 KiB"),
      ],
      sample: { type: "ice", data: "..." },
      answer: "204, empty",
      errors: [
        [409, "Answer the call first."],
        [409, "Call has ended."],
        [409, "Too many signals."],
      ],
    },
    {
      id: "read-signals",
      method: "GET",
      path: "/calls/{callId}/signals",
      does: "Wait for messages from the other phone",
      who: "channel:read",
      query: [
        may("after", "number", "The cursor you got."),
        may("wait", "0 to 25 seconds"),
      ],
      answer: "200: call, signals (seq, type, data), cursor",
    },
  ],
};

export const terminal: CallGroup = {
  slug: "terminal",
  title: "Computer terminal",
  about: "Pair a phone with a computer’s terminal",
  words: "shell ssh pty linkwell relay laptop",
  calls: [
    {
      id: "create-link",
      method: "POST",
      path: "/terminal/links",
      does: "Make a meeting point for a QR code",
      who: "anyone",
      answer: "201: id, secret, expiresInSeconds (600)",
      notes: [
        "For the program on the computer. Three WebSockets then carry the terminal: /terminal/host, /terminal/connect/{deviceId} and /terminal/stream/{id}. SSH runs inside, so the hub passes bytes it can’t read.",
        "GET /capabilities lists terminal when the hub offers it.",
      ],
      errors: [
        [403, "The terminal is switched off."],
        [503, "Too many open codes. Try later."],
      ],
    },
    {
      id: "answer-link",
      method: "PUT",
      path: "/terminal/links/{linkId}",
      does: "Answer the code, from the phone",
      who: "channel:publish",
      body: [need("payload", "base64url, up to 4096 characters", "Encrypted.")],
      sample: { payload: "..." },
      answer: "204, empty",
      errors: [
        [404, "This code has expired or was already used. Show a new one."],
      ],
    },
    {
      id: "read-link",
      method: "GET",
      path: "/terminal/links/{linkId}",
      does: "Wait for the phone’s answer",
      who: "computer",
      query: [may("wait", "0 to 25 seconds")],
      answer: "200: status (waiting or ready), payload when ready",
      notes: ["The code is gone once the answer was delivered."],
      errors: [
        [404, "This code has expired or was already used. Show a new one."],
      ],
    },
  ],
};
