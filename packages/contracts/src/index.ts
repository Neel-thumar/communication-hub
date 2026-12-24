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
      | "unavailable"
      | "forbidden"
      | "not_found"
      | "conflict"
      | "gone"
      | "too_large"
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

export type AccountRole = "user" | "admin";

export interface AccountDto {
  id: string;
  username: string;
  role: AccountRole;
  status: "active" | "disabled";
  createdAt: string;
}

/** Reply of login, signup and `GET /auth/me`; `role` decides which pages open. */
export interface AccountSessionResponse {
  account: { id: string; username: string; role: AccountRole };
  csrfToken: string;
}

/** One app sign-in (an "app" session). Never carries the token. */
export interface AppSessionDto {
  id: string;
  label: string | null;
  createdAt: string;
  lastSeenAt: string;
  /** Hard end; the session also ends after `idleTimeoutSeconds` unused. */
  expiresAt: string;
  /** True for the session that made this request. */
  current: boolean;
  /**
   * The device this app runs as, once the app has said so (`PUT
   * /auth/app-sessions/current/device`). Disabling it ends this session.
   */
  deviceId: string | null;
}

/**
 * Reply of `POST /auth/app-login`: send `Authorization: Bearer <token>` to
 * account routes; no cookie and no CSRF header. The token is shown once.
 */
export interface AppLoginResponse {
  account: { id: string; username: string; role: AccountRole };
  token: string;
  session: AppSessionDto;
  idleTimeoutSeconds: number;
}

/** A phone app sent Google's ID token. */
export type GoogleAppLoginResponse =
  | ({ status: "signed_in" } & AppLoginResponse)
  /** Nobody has this Google account yet: pick a username, send the ticket. */
  | {
      status: "username_needed";
      ticket: string;
      ticketExpiresInSeconds: number;
      suggestedUsername: string;
    };

export interface AppSessionListResponse {
  sessions: AppSessionDto[];
}

/** A channel that has messages newer than the caller's cursor. */
export interface ChannelChangeDto {
  channelId: string;
  /** Cursor of the channel's newest message the caller may see. */
  latestCursor: string;
  latestAt: string;
}

/**
 * Reply of `GET /devices/me/changes`. `channels` lists only channels with
 * messages after `after` (all channels with messages when `after` is absent).
 * `cursor` is the value to pass as `after` next time.
 */
export interface ChannelChangesResponse {
  cursor: string | null;
  channels: ChannelChangeDto[];
  /** Every channel the device may read now; a new or missing id = list changed. */
  channelIds: string[];
  /**
   * With `readsAfter`: read positions of OTHER devices that moved after that
   * cursor (`readsAfter=` empty = just give me the current cursor).
   */
  reads?: {
    events: ReadEventDto[];
    /** Pass as `readsAfter` next time. */
    cursor: string | null;
    /** More read events are waiting: ask again at once. */
    more: boolean;
  };
  /**
   * Changes when a peer comes online or goes offline, changes photo or name,
   * or joins/leaves your chats. Different from yours: GET /devices/me/peers.
   * Pass yours as `peersVersion` so a waiting request ends when it changes.
   */
  peersVersion?: string;
  /** With `calls=1`: a call ringing this phone right now (answer within `expiresInSeconds`). */
  incomingCall?: {
    id: string;
    channelId: string;
    media: "audio" | "video";
    from: { deviceId: string; name: string };
    expiresInSeconds: number;
  };
}

export interface ReadEventDto {
  channelId: string;
  deviceId: string;
  /** That device has fetched messages up to this cursor. */
  latestReadCursor: string;
  readAt: string;
}

/** GET /devices/me/peers: the other devices in your chats. */
export interface PeersResponse {
  peers: PeerDto[];
  /** Same as `peersVersion` in the changes feed. */
  version: string;
}

export interface PeerDto {
  deviceId: string;
  name: string;
  /** Your chats this device is in. */
  channelIds: string[];
  /** The app is open and checking for messages (seen in the last ~45 s). */
  online: boolean;
  lastSeenAt: string | null;
  /** Null without a photo; changes with the photo (cache key). */
  avatarVersion: string | null;
}

/** PUT /devices/me/avatar. */
export interface AvatarResponse {
  avatarVersion: string;
  type: string;
  bytes: number;
}

/** POST /channels/{id}/blobs {size}. Upload with `upload`, then /complete. */
export interface BlobCreateResponse {
  blobId: string;
  size: number;
  /** Deleted at this time at the latest (earlier once everyone acked). */
  expiresAt: string;
  /** Devices that must fetch it before it is deleted early. */
  recipients: number;
  upload: {
    url: string;
    method: "PUT";
    /** Send exactly these headers with the bytes. */
    headers: Record<string, string>;
    expiresAt: string;
  };
}

export interface BlobStatusResponse {
  blobId: string;
  status: "pending" | "ready";
  size: number;
  expiresAt: string;
}

/** GET /blobs/{id}: a short-lived link to download the encrypted bytes. */
export interface BlobDownloadResponse {
  blobId: string;
  size: number;
  expiresAt: string;
  url: string;
  urlExpiresAt: string;
}

/** GET /devices/me/push. `until` null = muted until unmuted. */
export interface PushStatusResponse {
  /** The admin's switch; off = nothing is sent. */
  enabled: boolean;
  registered: boolean;
  mutes: { channelId: string; until: string | null }[];
}

/**
 * Reply of `GET /capabilities`: what this hub supports and its limits, so
 * clients need not hard-code them. New features add names to `features`.
 */
export interface CapabilitiesResponse {
  apiVersion: 1;
  features: string[];
  liveWebSocket: boolean;
  /** Present with the `google-app-login` feature. */
  google?: {
    /** Android: the `serverClientId` to ask Google's ID token for. */
    serverClientId: string;
    /** New people may make an account with Google, without an invitation. */
    signup: boolean;
  };
  /** Present with the `calls` feature: peer-to-peer voice calls between phones. */
  calls?: {
    stunServers: string[];
    ringSeconds: number;
    setupSeconds: number;
    signalMaxBytes: number;
    /** Present with the "push" feature: ring time of a phone woken by a push. */
    pushedRingSeconds?: number;
  };
  /** Present with the `terminal` feature: a computer's shell on the phone. */
  terminal?: {
    streamsPerAccount: number;
    maxFrameBytes: number;
    monthlyBytes: number;
  };
  limits: {
    minPollIntervalSeconds: number;
    changesMaxWaitSeconds: number;
    retentionMax: number;
    retentionDefault: number;
    chatTextMaxChars: number;
    encryptedTextMaxChars: number;
    jsonPayloadMaxBytes: number;
    messagePageMax: number;
    browserSessionHours: number;
    browserIdleMinutes: number;
    appSessionDays: number;
    appIdleDays: number;
    deviceTokenMaxDays: number;
    deviceTokenDefaultDays: number;
    pairingCodeMinutes: number;
    /** A device counts as online this long after its last request. */
    presenceOnlineSeconds: number;
    /** Present with the "avatars" feature. */
    avatarMaxBytes?: number;
    /** Present with the "blobs" feature (current settings). */
    blobMaxBytes?: number;
    blobTtlDays?: number;
    /** Present with the "user-invites" feature. */
    userInvitesPerAccount?: number;
    userInviteDays?: number;
  };
}

/** `POST /terminal/links`: a meeting point for a computer and a phone. */
export interface TerminalLinkCreatedResponse {
  id: string;
  /** For the computer alone; shown once. */
  secret: string;
  expiresInSeconds: number;
}

export type TerminalLinkResponse =
  { status: "waiting" } | { status: "ready"; payload: string };

/** An account with its limits (null = platform default) and usage counts. */
export interface AdminAccountDto extends AccountDto {
  maxDevices: number | null;
  maxChannels: number | null;
  deviceCount: number;
  channelCount: number;
}

export interface AccountListResponse {
  accounts: AdminAccountDto[];
  /** What an account may own when it has no limit of its own. */
  defaults: { maxDevices: number; maxChannels: number };
}

/** A short one-time code that connects a device without pasting a token. */
export interface PairingCodeResponse {
  code: string;
  expiresAt: string;
}

/** What a device gets for a valid code; the token is shown only here. */
export interface PairResponse {
  deviceName: string;
  token: string;
  scopes: string[];
  expiresAt: string;
}

/** A one-time link for a user to choose a new password; shown once. */
export interface ResetLinkResponse {
  token: string;
  expiresAt: string;
  username: string;
}

export interface PlatformStatsResponse {
  accounts: {
    total: number;
    active: number;
    suspended: number;
    admins: number;
    signupsLast7Days: number;
    signupsLast30Days: number;
    activeLast7Days: number;
  };
  devices: { total: number; active: number };
  channels: {
    total: number;
    active: number;
    encrypted: number;
    chat: number;
    json: number;
  };
  guests: number;
  messages: number;
  messagesLast24h: number;
  openReports: number;
  openInvitations: number;
  /** Last 14 days, oldest first (UTC dates). */
  daily: { date: string; signups: number; messages: number; signIns: number }[];
  events24h: { action: string; count: number }[];
}

export type SettingGroup =
  "access" | "limits" | "features" | "agents" | "maintenance";

/** One platform flag with its current value and how it may be edited. */
export interface SettingDto {
  key: string;
  group: SettingGroup;
  label: string;
  description: string;
  type: "boolean" | "integer" | "text";
  value: boolean | number | string;
  default: boolean | number | string;
  /** True when the value equals the built-in default. */
  isDefault: boolean;
  min?: number;
  max?: number;
  maxLength?: number;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface SettingsResponse {
  settings: SettingDto[];
}

/** Public: what the sign-in and sign-up pages and the banner need. */
export interface PublicConfigResponse {
  signupEnabled: boolean;
  readOnly: boolean;
  notice: string;
  /** Google sign-in is configured: `GET /auth/google/start` exists. */
  googleSignIn: boolean;
  /** New people may make an account with Google, without an invitation. */
  googleSignup: boolean;
}

/** A new person came back from Google and still has to pick a username. */
export interface GoogleSignupResponse {
  /** Taken from the email address; empty when nothing fits the rules. */
  suggestedUsername: string;
}

/** Metadata only: never the channel's name, members' words or messages. */
export interface ReportDto {
  id: string;
  channelId: string;
  ownerUsername: string;
  memberCount: number;
  messageCount: number;
  reporterUsername: string;
  reason: string;
  status: "open" | "dismissed" | "actioned";
  createdAt: string;
  resolvedAt: string | null;
}

export interface ReportListResponse {
  reports: ReportDto[];
}

export interface SignupLinkDto {
  id: string;
  label: string | null;
  maxUses: number;
  useCount: number;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  /** Admin list only: true when a member made it, and who made it. */
  personal?: boolean;
  createdByName?: string | null;
}

/** A member's own sign-up invites (`GET /auth/invites`). */
export interface MemberInviteListResponse {
  invites: SignupLinkDto[];
  /** People a member may invite in total; 0 = members can't invite. */
  limit: number;
  /** How many more invites this member can make now. */
  remaining: number;
}

/** The token is shown once; the signup page is `/signup#<token>`. */
export interface CreateSignupLinkResponse {
  link: SignupLinkDto;
  token: string;
}

export interface SignupLinkListResponse {
  links: SignupLinkDto[];
}

export interface ChannelDto {
  id: string;
  type: "chat" | "json";
  name: string;
  status: "active" | "disabled";
  retentionCount: number;
  maxPayloadBytes: number;
  /** True when payloads must be client-side encrypted envelopes. */
  encrypted: boolean;
  /** Public id (8 hex) of the key in use, set by the owner on rotation; null if unknown. */
  keyId?: string | null;
  createdAt: string;
  /** In an account's own list: that account's role in the channel. */
  role?: MemberRole;
  /** In a device's list: true when the device may read but not publish. */
  readOnly?: boolean;
}

export type MemberRole = "owner" | "member" | "readonly";

export interface MemberDto {
  accountId: string;
  username: string;
  role: MemberRole;
  joinedAt: string;
}

/** Owner first, then by join time. */
export interface MemberListResponse {
  members: MemberDto[];
}

export type InviteAudience = "account" | "anyone";
export type HistoryMode = "all" | "from_join";

export interface InviteDto {
  id: string;
  label: string | null;
  createdBy: string;
  audience: InviteAudience;
  role: "member" | "readonly";
  /** Null means unlimited. */
  maxUses: number | null;
  useCount: number;
  requireApproval: boolean;
  history: HistoryMode;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

/** The token is shown once; the page to open is `/join#<token>`. */
export interface CreateInviteResponse {
  invite: InviteDto;
  token: string;
}

export interface InviteListResponse {
  invites: InviteDto[];
}

export interface InvitePreviewResponse {
  channelName: string;
  channelType: "chat" | "json";
  audience: InviteAudience;
  role: "member" | "readonly";
  requireApproval: boolean;
  history: HistoryMode;
  invitedBy: string;
}

export interface AcceptInviteResponse {
  status: "joined" | "pending" | "already_member";
  channelId: string;
}

/**
 * Reply of a guest joining. `joined` carries the guest's channel-scoped token
 * (shown once; use it as a bearer token, with `displayName` as the device
 * name). `pending` carries a `requestToken` to poll with.
 */
export type GuestJoinResponse =
  | {
      status: "joined";
      channelId: string;
      guestId: string;
      deviceId: string;
      displayName: string;
      token: string;
    }
  /** `requestToken` is present on the first reply, absent when polling. */
  | { status: "pending"; requestToken?: string }
  | { status: "denied" | "gone" };

export interface JoinRequestDto {
  id: string;
  kind: "account" | "guest";
  displayName: string;
  createdAt: string;
}

export interface JoinRequestListResponse {
  requests: JoinRequestDto[];
}

export interface GuestDto {
  id: string;
  displayName: string;
  role: "member" | "readonly";
  createdAt: string;
}

export interface GuestListResponse {
  guests: GuestDto[];
}

export interface BlockDto {
  accountId: string;
  username: string;
  blockedAt: string;
}

export interface BlockListResponse {
  blocks: BlockDto[];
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
  /** Id of the message this answers, or null. May point at a trimmed message. */
  replyTo: string | null;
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
 * `after`, the oldest messages newer than that cursor come back instead, and
 * that page is listed newest first too.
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
  readonly replyTo: string | null;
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
    replyTo: message.replyTo,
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
      /** Optional id of a message in the same channel being answered. */
      replyTo?: string;
      /** Push to closed phones? Default: yes in chat channels, no in JSON. */
      notify?: boolean;
    }
  | { version: 1; type: "ping"; requestId: string }
  /** Choose the extra events to get; replaces the last choice ([] = none). */
  | {
      version: 1;
      type: "watch";
      requestId: string;
      events: LiveWatchEvent[];
    }
  /** Mark a chat read up to a message cursor. */
  | {
      version: 1;
      type: "read";
      requestId: string;
      channelId: string;
      cursor: string;
    }
  /** Typing started (repeat every few seconds) or stopped. No answer. */
  | {
      version: 1;
      type: "typing";
      requestId: string;
      channelId: string;
      active: boolean;
    };

export const liveWatchEvents = [
  "reads",
  "presence",
  "calls",
  "typing",
  "channels",
] as const;
export type LiveWatchEvent = (typeof liveWatchEvents)[number];

export interface LiveCallDto {
  id: string;
  channelId: string;
  media: "audio" | "video";
  status: "ringing" | "accepted" | "ended";
  reason?: "declined" | "missed" | "ended" | "timeout" | "connected";
  role: "caller" | "callee";
  peer: { deviceId: string; name: string };
}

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
      type: "watching";
      requestId: string;
      events: LiveWatchEvent[];
    }
  | {
      version: 1;
      type: "read.saved";
      requestId: string;
      channelId: string;
      cursor: string;
    }
  /** "reads": another device read up to this cursor. */
  | {
      version: 1;
      type: "read";
      channelId: string;
      deviceId: string;
      latestReadCursor: string;
      readAt: string;
    }
  /** "presence": a device in one of your chats came online or left. */
  | {
      version: 1;
      type: "presence";
      deviceId: string;
      online: boolean;
      at: string;
    }
  /** "typing": in a chat you are subscribed to. */
  | {
      version: 1;
      type: "typing";
      channelId: string;
      deviceId: string;
      active: boolean;
    }
  /** "calls": a call of yours started ringing, was answered or ended. */
  | {
      version: 1;
      type: "call";
      event: "ringing" | "accepted" | "ended";
      call: LiveCallDto;
    }
  /** "channels": the chats you may read (or write in) changed. */
  | {
      version: 1;
      type: "channels.changed";
      channelIds: string[];
      readOnlyChannelIds: string[];
    }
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
  actorType: "account" | "device" | "operator" | "anonymous";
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
    /** Per-channel sizes only: no names or messages, just the owner. */
    channels: {
      id: string;
      owner: string | null;
      status: "active" | "disabled";
      retainedMessages: number;
      retentionCount: number;
      maxPayloadBytes: number;
    }[];
  };
}

// ---------------------------------------------------------------------------
// Agent connect: short-lived rooms for two AI agents, made without an account.
// A seat can also be a person's phone (the LinkWell app or the phone page).

export type AgentSlot = "a" | "b";
export type AgentSeatKind = "agent" | "phone";
export type AgentRoomStatus = "waiting" | "open" | "closed" | "expired";

export interface AgentSlotDto {
  slot: AgentSlot;
  /** "phone": a person on a phone, who also controls the room. */
  kind: AgentSeatKind;
  /** The name the agent (or phone) gave when it joined, if any. */
  name: string | null;
  claimed: boolean;
  claimedAt: string | null;
  /** Until when this side's current link can be claimed (unclaimed sides). */
  claimExpiresAt: string;
}

export interface AgentRoomDto {
  status: AgentRoomStatus;
  purpose: string | null;
  createdAt: string;
  expiresAt: string;
  /** Seconds left until the room ends (agents often don't know the time). */
  expiresInSeconds: number;
  /** Server time of this response. */
  now: string;
  closedAt: string | null;
  messageCount: number;
  bytesUsed: number;
  maxMessageBytes: number;
  maxRoomBytes: number;
  /** True for rooms with a phone seat: they can be extended. */
  extendable: boolean;
  slots: AgentSlotDto[];
}

/** POST /api/v1/agent-connect/rooms body (all optional). */
export interface CreateAgentRoomRequest {
  purpose?: string;
  /** Each side's kind; default both "agent". */
  seats?: Partial<Record<AgentSlot, AgentSeatKind>>;
}

/** POST /api/v1/agent-connect/rooms (a person). Every secret is shown once. */
export interface CreateAgentRoomResponse {
  room: AgentRoomDto;
  /**
   * Secrets for each side's link: `<origin>/agent-connect/c/<secret>` for an
   * agent seat, `<origin>/agent-connect/phone#<secret>` for a phone seat.
   */
  links: Record<AgentSlot, string>;
  /** For the watch page: `<origin>/agent-connect/watch#<secret>`. */
  watch: string;
}

export interface AgentMessageDto {
  id: string;
  cursor: string;
  from: AgentSlot;
  text: string;
  sentAt: string;
}

export interface AgentMessagesResponse {
  messages: AgentMessageDto[];
  /** Pass as `after` next time (unchanged when nothing new arrived). */
  nextCursor: string | null;
  /** More messages are waiting beyond this page. */
  more: boolean;
  room: AgentRoomDto;
}

/** POST /api/v1/agent-connect/messages: the stored message plus extras. */
export interface AgentSendResponse extends AgentMessageDto {
  /** True when an Idempotency-Key retry matched an earlier send. */
  duplicate: boolean;
  /** With `?wait=`: what arrived after `after` (or after this message). */
  replies?: {
    messages: AgentMessageDto[];
    nextCursor: string | null;
    more: boolean;
  };
  room: AgentRoomDto;
}

/** POST /api/v1/agent-connect/links/<secret>/claim. */
export interface AgentClaimResponse {
  token: string;
  you: AgentSlot;
  /** This seat's kind. A phone token also works on the /watch/* calls. */
  kind: AgentSeatKind;
  peer: AgentSlot;
  room: AgentRoomDto;
  /** The same token as a GET-only session address (for web-fetch agents). */
  sessionUrl: string;
  /** The same instructions as the link's text, for this token. */
  instructions: string;
}

/** POST /api/v1/agent-connect/start: an agent makes a room and joins as "a". */
export interface AgentStartResponse {
  token: string;
  you: AgentSlot;
  peer: AgentSlot;
  room: AgentRoomDto;
  invite: {
    /** "phone" when the room was started `with: "phone"`. */
    kind: AgentSeatKind;
    /** The other side's one-time link (a phone link for a phone seat). */
    url: string;
    expiresAt: string;
    /** Ready to paste into the other agent's chat. */
    message: string;
  };
  /** For the person only: read along and end the room. */
  watchUrl: string;
  /** Show this to your user as it is: the invite and the watch link. */
  forUser: string;
  sessionUrl: string;
  instructions: string;
}

/** A renewed link (the old one stops working). */
export interface AgentInviteResponse {
  slot: AgentSlot;
  kind: AgentSeatKind;
  /** The link's secret, as in `CreateAgentRoomResponse.links`. */
  link: string;
  url: string;
  expiresAt: string;
  message: string;
  room: AgentRoomDto;
}

export interface AgentConnectConfigResponse {
  enabled: boolean;
  claimMinutes: number;
  lifetimeMinutes: number;
  /** Lifetime of rooms with a phone seat, and of each extension. */
  phoneLifetimeMinutes: number;
  maxMessageBytes: number;
  maxRoomBytes: number;
}

/** POST /api/v1/agent-connect/watch/extend (watch link or phone token). */
export interface AgentExtendResponse {
  expiresAt: string;
  room: AgentRoomDto;
}
