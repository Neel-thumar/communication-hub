export interface HealthResponse {
  status: "ok";
}

export interface ReadyResponse {
  status: "ready";
}

export interface NotReadyResponse {
  status: "not_ready";
  requestId: string;
}

export interface ErrorResponse {
  error: {
    code:
      | "unauthorized"
      | "forbidden"
      | "not_found"
      | "rate_limited"
      | "bad_request"
      | "internal_error";
    message: string;
    requestId: string;
  };
}

export interface DeviceDto {
  id: string;
  name: string;
  status: "active" | "disabled";
  createdAt: string;
}

export interface CredentialDto {
  id: string;
  deviceId: string;
  scopes: string[];
  /** Narrows the token to these channels; empty means all the device's. */
  allowedChannelIds: string[];
  label: string | null;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

export interface DeviceMeResponse {
  device: DeviceDto;
  credential: CredentialDto;
}

/** One device may use one channel. */
export interface AssignmentDto {
  deviceId: string;
  channelId: string;
  assignedAt: string;
}

export interface AssignmentListResponse {
  assignments: AssignmentDto[];
}

/**
 * Reply of the device login and of `GET /devices/me/channels`: who the token
 * belongs to and the channels it may use right now (empty without
 * `channel:read`).
 */
export interface DeviceSessionResponse {
  device: DeviceDto;
  scopes: string[];
  expiresAt: string;
  channels: ChannelDto[];
}

export interface DeviceListResponse {
  devices: DeviceDto[];
}

/** The token is shown once and cannot be retrieved again. */
export interface IssueCredentialResponse {
  credential: CredentialDto;
  token: string;
}

export interface CredentialListResponse {
  credentials: CredentialDto[];
}

export interface AdminSessionResponse {
  admin: { id: string; username: string };
  csrfToken: string;
}

export interface ChannelDto {
  id: string;
  type: "chat" | "json";
  name: string;
  status: "active" | "disabled";
  retentionCount: number;
  maxPayloadBytes: number;
  createdAt: string;
}

export interface ChannelListResponse {
  channels: ChannelDto[];
}

export interface MessageDto {
  id: string;
  channelId: string;
  senderDeviceId: string;
  type: string;
  payload: unknown;
  createdAt: string;
  cursor: string;
}

/** How far a device has fetched a channel; the basis of read receipts. */
export interface ReaderDto {
  deviceId: string;
  /** Cursor of the newest message the device has fetched. */
  lastReadCursor: string;
  lastReadAt: string;
}

/**
 * Newest first. Pass `nextCursor` as `before` for older messages. With
 * `after`, the oldest messages newer than that cursor come back instead.
 * A bearer-token read also carries `readers` (a message from device A is read
 * once another device's `lastReadCursor` reaches its `cursor`) and the display
 * names of the devices involved.
 */
export interface MessageListResponse {
  messages: MessageDto[];
  nextCursor: string | null;
  readers?: ReaderDto[];
  devices?: { id: string; name: string }[];
}

/** Structurally matches the domain `Message`, so contracts need no domain import. */
export interface MessageSource {
  readonly id: string;
  readonly channelId: string;
  readonly senderDeviceId: string;
  readonly type: string;
  readonly payload: unknown;
  readonly createdAt: Date;
  readonly cursor: string;
}

/** The one place a stored message becomes its public shape (REST and live). */
export function toMessageDto(message: MessageSource): MessageDto {
  return {
    id: message.id,
    channelId: message.channelId,
    senderDeviceId: message.senderDeviceId,
    type: message.type,
    payload: message.payload,
    createdAt: message.createdAt.toISOString(),
    cursor: message.cursor,
  };
}

/**
 * Live WebSocket protocol, version 1. Connect to `/api/v1/live` with an
 * `Authorization: Bearer <token>` header. Every frame is one JSON object.
 */
export const liveProtocolVersion = 1;

export type LiveErrorCode =
  | "bad_frame"
  | "unsupported_version"
  | "unknown_type"
  | "bad_request"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "too_many_subscriptions"
  | "internal_error";

export type LiveClientFrame =
  | {
      version: 1;
      type: "subscribe";
      requestId: string;
      channelId: string;
      /** A message cursor; messages newer than it are sent first (replay). */
      after?: string;
    }
  | { version: 1; type: "unsubscribe"; requestId: string; channelId: string }
  | {
      version: 1;
      type: "publish";
      requestId: string;
      channelId: string;
      payload: unknown;
    }
  | { version: 1; type: "ping"; requestId: string };

export type LiveServerFrame =
  | {
      version: 1;
      type: "hello";
      deviceId: string;
      credentialId: string;
      heartbeatSeconds: number;
      maxFrameBytes: number;
    }
  | {
      version: 1;
      type: "subscribed";
      requestId: string;
      channelId: string;
      /** How many missed messages were sent before going live. */
      replayed: number;
      /** True if more were missed than could be replayed; use REST history. */
      truncated: boolean;
    }
  | { version: 1; type: "unsubscribed"; requestId: string; channelId: string }
  | {
      version: 1;
      type: "published";
      requestId: string;
      channelId: string;
      messageId: string;
      cursor: string;
    }
  | { version: 1; type: "message"; channelId: string; message: MessageDto }
  | {
      version: 1;
      type: "subscription.ended";
      channelId: string;
      reason: "channel_unavailable" | "access_revoked";
    }
  | { version: 1; type: "pong"; requestId: string }
  | {
      version: 1;
      type: "error";
      requestId?: string;
      code: LiveErrorCode;
      message: string;
      retryAfterMs?: number;
    };

/** Close codes the server uses (4xxx are application-defined). */
export const liveCloseCodes = {
  goingAway: 1001,
  policyViolation: 1008,
  credentialInvalid: 4401,
} as const;

export interface AuditEventDto {
  id: string;
  cursor: string;
  occurredAt: string;
  action: string;
  actorType: "admin" | "device" | "operator" | "anonymous";
  actorId: string | null;
  actorLabel: string | null;
  targetType: string | null;
  targetId: string | null;
  targetLabel: string | null;
  ip: string | null;
  details: Record<string, unknown>;
}

/** Newest first. Pass `nextCursor` as `before` for older events. */
export interface AuditEventListResponse {
  events: AuditEventDto[];
  nextCursor: string | null;
}

export interface OperationsResponse {
  liveEnabled: boolean;
  live: {
    connectionLimit: number;
    subscriptions: number;
    devices: {
      id: string;
      name: string;
      connections: number;
      subscriptions: number;
    }[];
  };
  storage: {
    messagesBytes: number;
    auditBytes: number;
    auditRetentionDays: number;
    moreChannels: boolean;
    channels: {
      id: string;
      name: string;
      status: "active" | "disabled";
      retainedMessages: number;
      retentionCount: number;
      maxPayloadBytes: number;
    }[];
  };
}
