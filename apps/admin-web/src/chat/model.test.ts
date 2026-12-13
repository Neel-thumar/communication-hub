import type { MessageDto, ReaderDto } from "@hub/contracts";
import { describe, expect, it } from "vitest";
import {
  buildRows,
  cmpCursor,
  countUnread,
  mergeMessages,
  parseChannelId,
  readersOf,
} from "./model";

const me = "dev-me";
const them = "dev-them";
const msg = (
  cursor: string,
  sender: string,
  createdAt = "2026-12-13T10:00:00Z",
): MessageDto => ({
  id: `id-${cursor}`,
  channelId: "c",
  senderDeviceId: sender,
  type: "chat.message",
  payload: { text: cursor },
  createdAt,
  cursor,
  replyTo: null,
});

describe("cursors", () => {
  it("compare as numbers without parsing", () => {
    expect(cmpCursor("9", "10")).toBe(-1);
    expect(cmpCursor("10", "9")).toBe(1);
    expect(cmpCursor("12345678901234567", "12345678901234568")).toBe(-1);
    expect(cmpCursor("5", "5")).toBe(0);
  });

  it("merge sorts oldest first and dedupes", () => {
    const merged = mergeMessages(
      [msg("2", me), msg("10", me)],
      [msg("9", them), msg("2", me)],
    );
    expect(merged.map((m) => m.cursor)).toEqual(["2", "9", "10"]);
  });
});

describe("read receipts", () => {
  const reader = (deviceId: string, lastReadCursor: string): ReaderDto => ({
    deviceId,
    lastReadCursor,
    lastReadAt: "2026-12-13T10:05:00Z",
  });

  it("counts other devices that reached the message, never the sender or me", () => {
    const m = msg("7", me);
    const got = readersOf(
      m,
      [reader(them, "7"), reader(me, "9"), reader("c", "6")],
      me,
    );
    expect(got.map((r) => r.deviceId)).toEqual([them]);
  });
});

describe("unread", () => {
  it("counts only newer messages from others", () => {
    const list = [msg("1", them), msg("2", them), msg("3", me), msg("4", them)];
    expect(countUnread(list, "1", me)).toBe(2);
    expect(countUnread(list, null, me)).toBe(0);
  });
});

describe("rows", () => {
  it("adds day separators and groups runs by sender within five minutes", () => {
    const rows = buildRows(
      [
        msg("1", them, "2026-12-12T10:00:00Z"),
        msg("2", them, "2026-12-13T10:00:00Z"),
        msg("3", them, "2026-12-13T10:01:00Z"),
        msg("4", me, "2026-12-13T10:02:00Z"),
        msg("5", them, "2026-12-13T10:30:00Z"),
      ],
      me,
      new Date("2026-12-13T12:00:00Z"),
    );
    expect(rows.filter((r) => r.kind === "day")).toHaveLength(2);
    const flags = rows
      .filter((r) => r.kind === "message")
      .map((r) => [r.first, r.last, r.mine]);
    expect(flags).toEqual([
      [true, true, false],
      [true, false, false],
      [false, true, false],
      [true, true, true],
      [true, true, false],
    ]);
  });
});

describe("parseChannelId", () => {
  it("finds a UUID in pasted text", () => {
    const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    expect(parseChannelId(` ${id.toUpperCase()} `)).toBe(id);
    expect(parseChannelId(`https://x/channels/${id}/messages`)).toBe(id);
    expect(parseChannelId("nope")).toBeNull();
  });
});
