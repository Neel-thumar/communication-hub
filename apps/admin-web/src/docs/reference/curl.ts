import { inShell, question } from "../examples";
import { pathsOf, type Call } from "./types";

/** What stands in a path for an {id}, by the word before it. */
const variables: Record<string, string> = {
  "channels/{id}": "CHANNEL",
  "devices/{id}": "DEVICE",
  "blobs/{id}": "FILE",
  "credentials/{id}": "CREDENTIAL",
  "app-sessions/{id}": "SESSION",
  "accounts/{id}": "ACCOUNT_ID",
  "signup-links/{id}": "LINK",
  "reports/{id}": "REPORT",
  "channels/{channelId}": "CHANNEL",
  "members/{accountId}": "ACCOUNT_ID",
  "blocks/{accountId}": "ACCOUNT_ID",
  "invites/{id}": "INVITE",
  "invites/{inviteId}": "INVITE",
  "requests/{requestId}": "REQUEST",
  "guests/{guestId}": "GUEST",
  "calls/{callId}": "CALL",
  "links/{secret}": "LINK",
  "links/{linkId}": "LINK",
};

/** Values for the fields a call needs, by name. */
const samples: Record<string, unknown> = {
  payload: { text: question },
  code: "ABCD-EFGH",
  name: "backup-agent",
  deviceName: "backup-agent",
  token: "...",
  size: 48213,
  type: "chat",
  keyId: "630dcd29",
  deviceId: "...",
  scopes: ["channel:read", "channel:publish"],
  username: "your-name",
  password: "your-password",
  invite: "...",
  role: "readonly",
  displayName: "Sam",
  requestToken: "hubr_...",
  accountId: "...",
  reason: "Spam",
  text: question,
  slot: "b",
  changes: { "signup.enabled": false },
  action: "dismiss",
};

const secrets: Partial<Record<Call["who"], string>> = {
  account: "ACCOUNT",
  "account-any": "ACCOUNT",
  manager: "ACCOUNT",
  admin: "ACCOUNT",
  room: "ROOM",
  watcher: "WATCH",
  computer: "SECRET",
  // These two carry their proof in the body, or need none.
  anyone: "",
  device: "",
};

/** The shortest command that works, made from the call's data. */
export function curlFor(call: Call): string {
  const path = pathsOf(call)[0]!.replace(
    /([\w-]+\/)(\{\w+\})/g,
    (all, before: string) => `${before}$${variables[all] ?? "ID"}`,
  );
  const lines = [
    call.method === "GET"
      ? `curl -sS "$HUB/api/v1${path}"`
      : `curl -sS -X ${call.method} "$HUB/api/v1${path}"`,
  ];
  const secret = secrets[call.who] ?? "TOKEN";
  if (secret) lines.push(`-H "Authorization: Bearer $${secret}"`);
  if (call.upload) {
    lines.push(`-H "Content-Type: image/jpeg"`, `--data-binary @photo.jpg`);
  }
  const sample =
    call.sample ??
    Object.fromEntries(
      (call.body ?? [])
        .filter((field) => field.required)
        .map((field) => [field.name, samples[field.name] ?? "..."]),
    );
  if (call.body && Object.keys(sample).length > 0) {
    lines.push(
      `-H "Content-Type: application/json"`,
      `-d '${inShell(JSON.stringify(sample))}'`,
    );
  }
  return lines.join(" \\\n  ");
}
