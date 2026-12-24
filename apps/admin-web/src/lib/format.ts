import type { CredentialDto } from "../api/client";

const dateTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
const dateOnly = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

export function formatDate(iso: string): string {
  return dateOnly.format(new Date(iso));
}

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

/** "in 3 days", "2 hours ago", "now". */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const diff = new Date(iso).getTime() - now.getTime();
  for (const [unit, size] of units) {
    if (Math.abs(diff) >= size) {
      return relative.format(Math.trunc(diff / size), unit);
    }
  }
  return "just now";
}

export function shortId(id: string): string {
  return id.slice(0, 8);
}

export type CredentialStatus = "active" | "expired" | "revoked";

export function credentialStatus(
  credential: Pick<CredentialDto, "expiresAt" | "revokedAt">,
  now: Date = new Date(),
): CredentialStatus {
  if (credential.revokedAt !== null) return "revoked";
  return new Date(credential.expiresAt).getTime() <= now.getTime()
    ? "expired"
    : "active";
}

export const expiringSoonDays = 14;

export function expiresSoon(
  credential: Pick<CredentialDto, "expiresAt" | "revokedAt">,
  now: Date = new Date(),
): boolean {
  if (credentialStatus(credential, now) !== "active") return false;
  return (
    new Date(credential.expiresAt).getTime() - now.getTime() <=
    expiringSoonDays * 86_400_000
  );
}

export const scopeInfo = [
  {
    value: "device:read",
    label: "Read own device",
    short: "Device info",
    help: "Lets the device check who it is.",
  },
  {
    value: "channel:read",
    label: "Read messages",
    short: "Read",
    help: "Read messages on the allowed channels.",
  },
  {
    value: "channel:publish",
    label: "Publish messages",
    short: "Publish",
    help: "Send messages to the allowed channels.",
  },
  {
    value: "device:write",
    label: "Rename own device",
    short: "Rename self",
    help: "Lets the device change its own display name.",
  },
  {
    value: "channel:manage",
    label: "Manage chats",
    short: "Manage",
    help: "Lets the device leave chats, remove people, change roles and delete chats as you. Only for your own phone app.",
  },
  {
    value: "terminal:host",
    label: "Offer a terminal",
    short: "Terminal",
    help: "Lets a computer wait for your own phone to open its terminal. Nothing else.",
  },
] as const;

export function scopeLabel(scope: string): string {
  return scopeInfo.find((s) => s.value === scope)?.label ?? scope;
}

/** A compact name for tables. */
export function scopeShortLabel(scope: string): string {
  return scopeInfo.find((s) => s.value === scope)?.short ?? scope;
}

export function formatBytes(bytes: number): string {
  return bytes >= 1024 ? `${Math.round(bytes / 1024)} KiB` : `${bytes} B`;
}
