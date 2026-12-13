import type { MessageDto, ReaderDto } from "@hub/contracts";

export const accents = [
  { id: "indigo", label: "Indigo", color: "#4f46e5" },
  { id: "emerald", label: "Emerald", color: "#047857" },
  { id: "rose", label: "Rose", color: "#be123c" },
  { id: "amber", label: "Amber", color: "#b45309" },
  { id: "sky", label: "Sky", color: "#0369a1" },
  { id: "violet", label: "Violet", color: "#6d28d9" },
  { id: "teal", label: "Teal", color: "#0f766e" },
  { id: "slate", label: "Slate", color: "#475569" },
] as const;

export const wallpapers = [
  { id: "none", label: "Plain" },
  { id: "dots", label: "Dots" },
  { id: "grid", label: "Grid" },
  { id: "aurora", label: "Aurora" },
  { id: "dusk", label: "Dusk" },
] as const;

export const avatarEmojis = [
  "💬",
  "🚀",
  "🛰️",
  "🤖",
  "🔥",
  "🌿",
  "🎧",
  "🧪",
  "🏠",
  "⚡",
  "🐙",
  "🌙",
];

export type ThemeChoice = "system" | "light" | "dark";
export type BubbleShape = "round" | "soft" | "sharp";
export type TextSize = "sm" | "md" | "lg";
export type TimeFormat = "auto" | "12" | "24";

export interface ChatSettings {
  theme: ThemeChoice;
  accent: string;
  bubbleShape: BubbleShape;
  textSize: TextSize;
  timeFormat: TimeFormat;
  enterToSend: boolean;
  showReceipts: boolean;
  compact: boolean;
}

export const defaultSettings: ChatSettings = {
  theme: "system",
  accent: "indigo",
  bubbleShape: "round",
  textSize: "md",
  timeFormat: "auto",
  enterToSend: true,
  showReceipts: true,
  compact: false,
};

/** One saved conversation. Everything except the ids is a local preference. */
export interface Chat {
  id: string;
  channelId: string;
  token: string;
  /** Local display name; the real channel name is never changed. */
  name: string;
  emoji: string;
  /** Empty string follows the global accent. */
  accent: string;
  wallpaper: string;
  /** Local nicknames for devices, by device id. */
  aliases: Record<string, string>;
  pinned: boolean;
  /** Hidden from the list until "Show hidden" is on. */
  archived: boolean;
  /** Muted chats show a quiet unread badge. */
  muted: boolean;
  /** The channel's real name (device sign-in only), kept so a rename can be undone. */
  serverName: string | null;
  myDeviceId: string | null;
  myDeviceName: string | null;
  /** False once the server said this token can't publish. */
  canSend: boolean;
  /** Messages are client-side encrypted (server flag, or an envelope was seen). */
  encrypted: boolean;
  /** Newest message cursor the user has actually seen. */
  lastSeen: string | null;
  preview: { text: string; at: string; mine: boolean } | null;
  createdAt: string;
}

/** Cursors are bigint strings; compare without losing precision. */
export function cmpCursor(a: string, b: string): number {
  if (a.length !== b.length) return a.length < b.length ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Oldest first, one entry per cursor (newer data wins). */
export function mergeMessages(
  existing: readonly MessageDto[],
  incoming: readonly MessageDto[],
): MessageDto[] {
  const byCursor = new Map<string, MessageDto>();
  for (const m of existing) byCursor.set(m.cursor, m);
  for (const m of incoming) byCursor.set(m.cursor, m);
  return [...byCursor.values()].sort((a, b) => cmpCursor(a.cursor, b.cursor));
}

export function messageText(message: MessageDto): string {
  const payload = message.payload as { text?: unknown } | null;
  return typeof payload?.text === "string"
    ? payload.text
    : JSON.stringify(message.payload);
}

/** Devices (other than `me`) whose read position has reached the message. */
export function readersOf(
  message: MessageDto,
  readers: readonly ReaderDto[],
  me: string | null,
): ReaderDto[] {
  return readers.filter(
    (r) =>
      r.deviceId !== message.senderDeviceId &&
      r.deviceId !== me &&
      cmpCursor(r.lastReadCursor, message.cursor) >= 0,
  );
}

export function countUnread(
  messages: readonly MessageDto[],
  lastSeen: string | null,
  me: string | null,
): number {
  if (lastSeen === null) return 0;
  return messages.filter(
    (m) => m.senderDeviceId !== me && cmpCursor(m.cursor, lastSeen) > 0,
  ).length;
}

export function deviceLabel(
  id: string,
  chat: Pick<Chat, "aliases">,
  names: Record<string, string>,
): string {
  return chat.aliases[id] || names[id] || `Device ${id.slice(0, 4)}`;
}

export type Row =
  | { kind: "day"; key: string; label: string }
  | {
      kind: "message";
      key: string;
      message: MessageDto;
      mine: boolean;
      /** First of a run from one sender: shows the name and a tail. */
      first: boolean;
      last: boolean;
    };

const groupGapMs = 5 * 60_000;

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function dayLabel(date: Date, now: Date = new Date()): string {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(date) === dayKey(now)) return "Today";
  if (dayKey(date) === dayKey(yesterday)) return "Yesterday";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  }).format(date);
}

/** Day separators plus first/last flags so runs render as stacked bubbles. */
export function buildRows(
  messages: readonly MessageDto[],
  me: string | null,
  now: Date = new Date(),
): Row[] {
  const rows: Row[] = [];
  messages.forEach((message, i) => {
    const at = new Date(message.createdAt);
    const prev = messages[i - 1];
    const next = messages[i + 1];
    const day = dayKey(at);
    if (!prev || dayKey(new Date(prev.createdAt)) !== day) {
      rows.push({ kind: "day", key: `d-${day}`, label: dayLabel(at, now) });
    }
    const joins = (other: MessageDto | undefined, later: boolean) => {
      if (!other || other.senderDeviceId !== message.senderDeviceId) {
        return false;
      }
      const gap = later
        ? new Date(other.createdAt).getTime() - at.getTime()
        : at.getTime() - new Date(other.createdAt).getTime();
      return gap < groupGapMs && dayKey(new Date(other.createdAt)) === day;
    };
    rows.push({
      kind: "message",
      key: message.id,
      message,
      mine: me !== null && message.senderDeviceId === me,
      first: !joins(prev, false),
      last: !joins(next, true),
    });
  });
  return rows;
}

export function formatClock(iso: string, format: TimeFormat): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    ...(format !== "auto" && { hour12: format === "12" }),
  }).format(new Date(iso));
}

export function formatFull(iso: string, format: TimeFormat): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
    ...(format !== "auto" && { hour12: format === "12" }),
  }).format(new Date(iso));
}

/** Sidebar time: clock today, "Yesterday", else a short date. */
export function formatListTime(
  iso: string,
  format: TimeFormat,
  now: Date = new Date(),
): string {
  const at = new Date(iso);
  const label = dayLabel(at, now);
  if (label === "Today") return formatClock(iso, format);
  if (label === "Yesterday") return label;
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
  }).format(at);
}

/** Pulls a UUID out of whatever the user pasted (a bare id or a URL). */
export function parseChannelId(input: string): string | null {
  const match = input
    .trim()
    .match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  return match ? match[0].toLowerCase() : null;
}

/** The signed-in device of the `/linkwell-chat` flow. */
export interface DeviceSession {
  deviceId: string;
  deviceName: string;
  token: string;
  scopes: string[];
  expiresAt: string;
}

/** Fills fields older saved chats don't have yet. */
export function normalizeChat(chat: Chat): Chat {
  return {
    ...chat,
    archived: chat.archived ?? false,
    muted: chat.muted ?? false,
    serverName: chat.serverName ?? null,
    encrypted: chat.encrypted ?? false,
  };
}

export function defaultChatName(channelId: string): string {
  return `Chat ${channelId.slice(0, 8)}`;
}
