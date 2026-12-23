import type {
  LiveClientFrame,
  LiveErrorCode,
  LiveWatchEvent,
} from "@hub/contracts";
import { liveProtocolVersion, liveWatchEvents } from "@hub/contracts";

export type ParsedFrame =
  | { ok: true; frame: LiveClientFrame }
  | {
      ok: false;
      code: LiveErrorCode;
      message: string;
      requestId?: string;
    };

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const requestIdPattern = /^[A-Za-z0-9._:-]{1,64}$/;
// A Map, not an object: "constructor" or "__proto__" as a type must not match.
const allowedKeys = new Map<string, readonly string[]>([
  ["subscribe", ["version", "type", "requestId", "channelId", "after"]],
  ["unsubscribe", ["version", "type", "requestId", "channelId"]],
  [
    "publish",
    [
      "version",
      "type",
      "requestId",
      "channelId",
      "payload",
      "replyTo",
      "notify",
    ],
  ],
  ["ping", ["version", "type", "requestId"]],
  ["watch", ["version", "type", "requestId", "events"]],
  ["read", ["version", "type", "requestId", "channelId", "cursor"]],
  ["typing", ["version", "type", "requestId", "channelId", "active"]],
]);

function fail(
  code: LiveErrorCode,
  message: string,
  requestId?: string,
): ParsedFrame {
  return {
    ok: false,
    code,
    message,
    ...(requestId !== undefined && { requestId }),
  };
}

/**
 * Validates one text frame from a client. Strict on purpose: unknown fields
 * and wrong types are rejected, matching the REST API. Framework-free so it
 * can be tested and reused without a WebSocket server.
 */
export function parseClientFrame(text: string): ParsedFrame {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return fail("bad_frame", "Frames must be valid JSON.");
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return fail("bad_frame", "A frame must be a JSON object.");
  }
  const frame = value as Record<string, unknown>;

  // Echo a usable request ID back so the client can correlate the error.
  const rawId = frame.requestId;
  const requestId =
    typeof rawId === "string" && requestIdPattern.test(rawId)
      ? rawId
      : undefined;

  if (frame.version !== liveProtocolVersion) {
    return fail(
      "unsupported_version",
      `Only protocol version ${liveProtocolVersion} is supported.`,
      requestId,
    );
  }
  const type = frame.type;
  const keys = typeof type === "string" ? allowedKeys.get(type) : undefined;
  if (!keys) return fail("unknown_type", "Unknown frame type.", requestId);

  if (requestId === undefined) {
    return fail(
      "bad_frame",
      "requestId must be 1-64 characters of letters, digits, '.', '_', ':' or '-'.",
    );
  }
  for (const key of Object.keys(frame)) {
    if (!keys.includes(key)) {
      return fail(
        "bad_frame",
        `Unexpected field "${key.slice(0, 40)}".`,
        requestId,
      );
    }
  }

  if (type === "ping") {
    return { ok: true, frame: { version: 1, type: "ping", requestId } };
  }

  if (type === "watch") {
    const events = frame.events;
    if (
      !Array.isArray(events) ||
      events.length > liveWatchEvents.length ||
      !events.every((e) => liveWatchEvents.includes(e as LiveWatchEvent))
    ) {
      return fail(
        "bad_frame",
        `events must be a list of: ${liveWatchEvents.join(", ")}.`,
        requestId,
      );
    }
    return {
      ok: true,
      frame: {
        version: 1,
        type,
        requestId,
        events: [...new Set(events as LiveWatchEvent[])],
      },
    };
  }

  const channelId = frame.channelId;
  if (
    typeof channelId !== "string" ||
    channelId.length === 0 ||
    channelId.length > 36
  ) {
    return fail("bad_frame", "channelId must be a string.", requestId);
  }

  if (type === "unsubscribe") {
    return { ok: true, frame: { version: 1, type, requestId, channelId } };
  }

  if (type === "read") {
    const cursor = frame.cursor;
    if (typeof cursor !== "string" || !/^[0-9]{1,18}$/.test(cursor)) {
      return fail("bad_frame", "cursor must be a message cursor.", requestId);
    }
    return {
      ok: true,
      frame: { version: 1, type, requestId, channelId, cursor },
    };
  }

  if (type === "typing") {
    const active = frame.active;
    if (typeof active !== "boolean") {
      return fail("bad_frame", "active must be true or false.", requestId);
    }
    return {
      ok: true,
      frame: { version: 1, type, requestId, channelId, active },
    };
  }

  if (type === "subscribe") {
    const after = frame.after;
    if (
      after !== undefined &&
      (typeof after !== "string" || after.length > 19)
    ) {
      return fail(
        "bad_frame",
        "after must be a message cursor string.",
        requestId,
      );
    }
    return {
      ok: true,
      frame: {
        version: 1,
        type,
        requestId,
        channelId,
        ...(after !== undefined && { after }),
      },
    };
  }

  // publish
  if (!("payload" in frame) || frame.payload === undefined) {
    return fail("bad_frame", "publish needs a payload.", requestId);
  }
  const replyTo = frame.replyTo;
  if (
    replyTo !== undefined &&
    !(typeof replyTo === "string" && uuidPattern.test(replyTo))
  ) {
    return fail("bad_frame", "replyTo must be a message id.", requestId);
  }
  const notify = frame.notify;
  if (notify !== undefined && typeof notify !== "boolean") {
    return fail("bad_frame", "notify must be true or false.", requestId);
  }
  return {
    ok: true,
    frame: {
      version: 1,
      type: "publish",
      requestId,
      channelId,
      payload: frame.payload,
      ...(replyTo !== undefined && { replyTo }),
      ...(notify !== undefined && { notify }),
    },
  };
}
