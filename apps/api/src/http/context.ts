import {
  type AccountService,
  type AgentConnectService,
  type AvatarService,
  type BlobService,
  type PeerService,
  type PresenceTracker,
  type PushService,
  type AuditService,
  type NewAuditEvent,
  type AuthenticatedAccount,
  type AuthenticatedDevice,
  type ChannelService,
  type ChannelSignal,
  type CredentialService,
  type DeviceRegistry,
  type AccessService,
  type InviteService,
  type CallService,
  type MemberService,
  type MessageService,
  type PairingService,
  type PlatformService,
  type SettingsService,
  type TokenBucketLimiter,
} from "@hub/application";
import type { ErrorResponse, OperationsResponse } from "@hub/contracts";
import { hasScope, type CredentialScope } from "@hub/domain";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { Buffer } from "node:buffer";
import { timingSafeEqual } from "node:crypto";
import type { GoogleSignIn } from "../google.js";
import type { TerminalRelay } from "../terminal.js";
import { clientAddress } from "./client-address.js";

/** Public STUN servers; no TURN on purpose (calls are peer to peer only). */
export const defaultCallStunServers = [
  "stun:stun.l.google.com:19302",
  "stun:stun1.l.google.com:19302",
];

export interface ServerOptions {
  checkReadiness: () => Promise<void>;
  credentials: Pick<
    CredentialService,
    "authenticate" | "issue" | "revoke" | "list" | "update" | "refresh"
  >;
  devices: Pick<
    DeviceRegistry,
    "register" | "list" | "disable" | "update" | "get"
  >;
  access: Pick<
    AccessService,
    "assign" | "unassign" | "list" | "channelsFor" | "viewAsDevice"
  >;
  members: Pick<
    MemberService,
    "list" | "listForChannel" | "setRole" | "remove" | "leave"
  >;
  invites: Pick<
    InviteService,
    | "create"
    | "list"
    | "revoke"
    | "preview"
    | "accept"
    | "joinAsGuest"
    | "guestStatus"
    | "listRequests"
    | "decide"
    | "listGuests"
    | "removeGuest"
    | "block"
    | "unblock"
    | "listBlocks"
  >;
  channels: Pick<
    ChannelService,
    "create" | "list" | "disable" | "update" | "setKeyId"
  >;
  messages: Pick<
    MessageService,
    | "publish"
    | "readAsDevice"
    | "readAsMember"
    | "authorizeChannel"
    | "changesAsDevice"
  >;
  /** Wakes waiting `GET /devices/me/changes`; without it no request waits. */
  changeSignal?: ChannelSignal;
  /** Whether `/api/v1/live` accepts upgrades (reported by /capabilities). */
  liveEnabled?: boolean;
  accounts: Pick<
    AccountService,
    | "login"
    | "authenticate"
    | "logout"
    | "signUp"
    | "signInWithGoogle"
    | "readGoogleTicket"
    | "signUpWithGoogle"
    | "list"
    | "createSignupLink"
    | "listSignupLinks"
    | "revokeSignupLink"
    | "createResetLink"
    | "resetPassword"
    | "listAppSessions"
    | "revokeAppSession"
    | "linkAppSessionDevice"
    | "createPersonalInvite"
    | "listPersonalInvites"
    | "revokePersonalInvite"
  >;
  pairing: Pick<PairingService, "create" | "redeem">;
  /** Agent connect rooms; without it the /agent-connect routes are absent. */
  agentConnect?: Pick<
    AgentConnectService,
    | "settings"
    | "create"
    | "start"
    | "startTicket"
    | "checkStartTicket"
    | "controller"
    | "extend"
    | "inspectLink"
    | "claim"
    | "authenticate"
    | "watch"
    | "renewLink"
    | "send"
    | "read"
    | "message"
    | "close"
  >;
  platform: Pick<
    PlatformService,
    | "list"
    | "defaults"
    | "setStatus"
    | "setQuotas"
    | "deleteAccount"
    | "stats"
    | "report"
    | "listReports"
    | "resolveReport"
  >;
  /**
   * Platform flags. Without it every flag has its default (used by most unit
   * tests).
   */
  settings?: Pick<SettingsService, "get" | "publicConfig" | "list" | "update">;
  /** Adds the Secure attribute to the session cookie; required behind TLS. */
  cookieSecure: boolean;
  /** Without it nothing is audited and the audit list is empty. */
  audit?: Pick<AuditService, "record" | "list">;
  /** Google sign-in; without it the /auth/google routes are absent. */
  google?: GoogleSignIn;
  /** Told about changes that must cut live connections immediately. */
  live?: LiveNotifier;
  /** Without limiters nothing is rate limited (used by most unit tests). */
  limits?: RateLimits;
  trustedProxyHops?: number;
  /** Who is online (in memory); devices are "seen" on every device request. */
  presence?: PresenceTracker;
  peers?: Pick<PeerService, "list" | "version" | "invalidate">;
  /** Voice-call signalling (in memory); without it no call routes exist. */
  calls?: CallService;
  /** Push notifications (FCM); without it the push routes are absent. */
  push?: PushService;
  /** STUN urls the app should use (no TURN: calls are peer to peer only). */
  callStunServers?: string[];
  /** Shared files (R2); without it the /blobs routes are absent. */
  blobs?: Pick<
    BlobService,
    "settings" | "create" | "complete" | "download" | "ack"
  >;
  /** Profile photos (R2); without it the avatar routes are absent. */
  avatars?: Pick<AvatarService, "set" | "remove" | "get">;
  /**
   * Signing-certificate fingerprints of the LinkWell Android app. When set,
   * `/.well-known/assetlinks.json` lets the app open phone links directly.
   */
  androidAppFingerprints?: readonly string[];
  /** Terminals of people's own computers on their phones; needs WebSockets. */
  terminal?: TerminalRelay;
  consoleRoot?: string;
  readOperations?: () => Promise<OperationsResponse>;
  logger?: boolean;
}

export interface LiveNotifier {
  credentialRevoked(credentialId: string): void;
  deviceDisabled(deviceId: string): void;
  channelDisabled(channelId: string): void;
  /** Something about who may read what changed: re-check open connections. */
  accessChanged?(): void;
  /** The device is connected and wants to hear about calls. */
  takesCalls?(deviceId: string): boolean;
}

export interface RateLimits {
  /** Login and signup attempts, per client address. */
  login: TokenBucketLimiter;
  /** Failed authentications, per client address; blocks while exhausted. */
  authFailures: TokenBucketLimiter;
  /** Publishing, per credential; shared with the WebSocket transport. */
  publish: TokenBucketLimiter;
  /** Agent connect room creation, per client address. */
  agentRooms?: TokenBucketLimiter;
  /** Agent connect reads, per room side (and per watcher). */
  agentReads?: TokenBucketLimiter;
  /** New terminal pairing links, per client address. */
  terminalLinks?: TokenBucketLimiter;
  /**
   * Bad agent-connect secrets, per address. Separate from `authFailures` so
   * agents sharing a provider's addresses can't lock out sign-ins.
   */
  agentFailures?: TokenBucketLimiter;
}

export const sessionCookieName = "hub_session";
export const sessionCookiePath = "/api/v1";
export const sessionCookieMaxAgeSeconds = 8 * 60 * 60;
export const bearerPattern = /^Bearer ([^\s]+)$/i;

/**
 * An app session token sent as a bearer (`hubs_...`). Routes that accept both
 * a device token and an account use this to pick the account path.
 */
export function accountBearer(request: FastifyRequest): string | undefined {
  const token = bearerPattern.exec(request.headers.authorization ?? "")?.[1];
  return token?.startsWith("hubs_") ? token : undefined;
}

export const idParams = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "string", maxLength: 36 } },
} as const;

// Query values are strings; the application layer enforces the numeric range.
export const limitQuerySchema = {
  type: "object",
  additionalProperties: false,
  properties: { limit: { type: "string", pattern: "^[0-9]{1,3}$" } },
} as const;

export function readCookie(
  header: string | undefined,
  name: string,
): string | null {
  for (const part of (header ?? "").split(";")) {
    const separator = part.indexOf("=");
    if (separator > 0 && part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export type ErrorStatus =
  400 | 401 | 403 | 404 | 409 | 410 | 413 | 429 | 500 | 503;

/** Everything a route module needs; built once in `buildServer`. */
export interface HttpContext {
  server: FastifyInstance;
  checkReadiness: ServerOptions["checkReadiness"];
  credentials: ServerOptions["credentials"];
  devices: ServerOptions["devices"];
  access: ServerOptions["access"];
  members: ServerOptions["members"];
  invites: ServerOptions["invites"];
  channels: ServerOptions["channels"];
  messages: ServerOptions["messages"];
  accounts: ServerOptions["accounts"];
  platform: ServerOptions["platform"];
  settings: ServerOptions["settings"];
  pairing: ServerOptions["pairing"];
  agentConnect: ServerOptions["agentConnect"];
  presence: ServerOptions["presence"];
  peers: ServerOptions["peers"];
  calls: ServerOptions["calls"];
  terminal: ServerOptions["terminal"];
  push: ServerOptions["push"];
  callStunServers: string[];
  blobs: ServerOptions["blobs"];
  avatars: ServerOptions["avatars"];
  google: ServerOptions["google"];
  cookieSecure: boolean;
  auditLog: ServerOptions["audit"];
  changeSignal: ServerOptions["changeSignal"];
  liveEnabled: boolean;
  clientIp(request: FastifyRequest): string;
  /** Records an event with this request's client address. Never throws. */
  audit(
    request: FastifyRequest,
    event: Omit<NewAuditEvent, "ip">,
  ): Promise<void>;
  live: LiveNotifier | undefined;
  limits: RateLimits | undefined;
  rateLimited(
    request: FastifyRequest,
    reply: FastifyReply,
    retryAfterMs: number,
  ): FastifyReply;
  sendError(
    request: FastifyRequest,
    reply: FastifyReply,
    status: ErrorStatus,
    message: string,
  ): FastifyReply;
  /**
   * Returns the principal, or null after sending the error response. With
   * several scopes, any one of them is enough.
   */
  requireDevice(
    request: FastifyRequest,
    reply: FastifyReply,
    scope: CredentialScope | readonly CredentialScope[],
  ): Promise<AuthenticatedDevice | null>;
  /**
   * Device login: the token comes in the body, and the failure is the same
   * (and counted the same) as any other bad token.
   */
  requireDeviceLogin(
    request: FastifyRequest,
    reply: FastifyReply,
    token: string,
    deviceName: string,
  ): Promise<AuthenticatedDevice | null>;
  /**
   * A signed-in account of any role. State-changing requests must also echo
   * the session's CSRF token. Everything an account touches is scoped to
   * `auth.account.id`.
   */
  requireAccount(
    request: FastifyRequest,
    reply: FastifyReply,
    options: { csrf: boolean; allowAdmin?: boolean },
  ): Promise<AuthenticatedAccount | null>;
  /**
   * Chat management for an account session OR a device token with
   * `channel:manage` (acts as the device's owner account; the token must also
   * reach `channelId`). Returns who acts and the audit actor, or null after
   * sending the error.
   */
  requireManager(
    request: FastifyRequest,
    reply: FastifyReply,
    channelId: string,
  ): Promise<{
    ownerId: string;
    actor: ReturnType<typeof accountActor> | ReturnType<typeof deviceActor>;
    byDevice: boolean;
  } | null>;
  /** Like `requireAccount`, but 403 unless the account's role is admin. */
  requireAdmin(
    request: FastifyRequest,
    reply: FastifyReply,
    options: { csrf: boolean },
  ): Promise<AuthenticatedAccount | null>;
  sessionCookie(value: string, maxAgeSeconds: number): string;
}

const statusCodes = {
  400: "bad_request",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  410: "gone",
  413: "too_large",
  429: "rate_limited",
  500: "internal_error",
  503: "unavailable",
} as const;

export function createHttpContext(
  server: FastifyInstance,
  options: ServerOptions,
): HttpContext {
  const { credentials, accounts, cookieSecure, limits } = options;
  const clientIp = (request: FastifyRequest) =>
    clientAddress(request.raw, options.trustedProxyHops);

  function sendError(
    request: FastifyRequest,
    reply: FastifyReply,
    status: ErrorStatus,
    message: string,
  ) {
    const body: ErrorResponse = {
      error: { code: statusCodes[status], message, requestId: request.id },
    };
    reply.header("Cache-Control", "no-store");
    if (status === 401) reply.header("WWW-Authenticate", "Bearer");
    return reply.code(status).send(body);
  }

  async function audit(
    request: FastifyRequest,
    event: Omit<NewAuditEvent, "ip">,
  ): Promise<void> {
    await options.audit?.record({ ...event, ip: clientIp(request) });
  }

  function rateLimited(
    request: FastifyRequest,
    reply: FastifyReply,
    retryAfterMs: number,
  ) {
    reply.header(
      "Retry-After",
      String(Math.max(1, Math.ceil(retryAfterMs / 1000))),
    );
    return sendError(
      request,
      reply,
      429,
      "Too many requests. Try again later.",
    );
  }

  // Too many recent failures from one address: refuse before any lookup.
  function authBlocked(request: FastifyRequest, reply: FastifyReply): boolean {
    const decision = limits?.authFailures.peek(clientIp(request));
    if (!decision || decision.allowed) return false;
    rateLimited(request, reply, decision.retryAfterMs);
    return true;
  }

  function authFailed(request: FastifyRequest, reply: FastifyReply) {
    limits?.authFailures.take(clientIp(request));
    sendError(request, reply, 401, "Authentication required.");
  }

  async function requireDevice(
    request: FastifyRequest,
    reply: FastifyReply,
    scope: CredentialScope | readonly CredentialScope[],
  ): Promise<AuthenticatedDevice | null> {
    if (authBlocked(request, reply)) return null;
    const token = bearerPattern.exec(request.headers.authorization ?? "")?.[1];
    const auth = token ? await credentials.authenticate(token) : null;
    if (!auth) {
      authFailed(request, reply);
      return null;
    }
    const scopes = typeof scope === "string" ? [scope] : scope;
    if (!scopes.some((one) => hasScope(auth.credential, one))) {
      sendError(
        request,
        reply,
        403,
        "The credential lacks the required scope.",
      );
      return null;
    }
    // Any device request counts as being online.
    options.presence?.seen(auth.device.id, auth.credential.allowedChannelIds);
    return auth;
  }

  async function requireDeviceLogin(
    request: FastifyRequest,
    reply: FastifyReply,
    token: string,
    deviceName: string,
  ): Promise<AuthenticatedDevice | null> {
    if (authBlocked(request, reply)) return null;
    const auth = await credentials.authenticate(token);
    // A wrong name looks exactly like a wrong token, and so does the token of
    // a computer that only offers its terminal: the chat is not for it.
    if (
      !auth ||
      auth.credential.scopes.every((scope) => scope === "terminal:host") ||
      auth.device.name.trim().toLowerCase() !== deviceName.trim().toLowerCase()
    ) {
      authFailed(request, reply);
      return null;
    }
    return auth;
  }

  async function requireAccount(
    request: FastifyRequest,
    reply: FastifyReply,
    { csrf, allowAdmin = false }: { csrf: boolean; allowAdmin?: boolean },
  ): Promise<AuthenticatedAccount | null> {
    if (authBlocked(request, reply)) return null;
    // An app sends its session as a bearer; browsers send the cookie. Each
    // kind is only accepted its own way.
    const fromHeader = accountBearer(request);
    const token =
      fromHeader ?? readCookie(request.headers.cookie, sessionCookieName);
    const found = token ? await accounts.authenticate(token) : null;
    const auth =
      found && (found.session.kind === "app") === (fromHeader !== undefined)
        ? found
        : null;
    if (!auth) {
      authFailed(request, reply);
      return null;
    }
    const sent = request.headers["x-csrf-token"];
    // CSRF guards the cookie only: a browser never attaches a bearer header
    // on its own, so an app session needs no CSRF token.
    if (
      csrf &&
      fromHeader === undefined &&
      !(
        typeof sent === "string" &&
        constantTimeEqual(sent, auth.session.csrfToken)
      )
    ) {
      sendError(request, reply, 403, "CSRF token missing or invalid.");
      return null;
    }
    if (auth.account.role === "admin" && !allowAdmin) {
      // Admins run the platform; they do not own devices, chats or messages.
      sendError(
        request,
        reply,
        403,
        "Administrators manage the platform and cannot use devices or chats. Sign in with a member account for that.",
      );
      return null;
    }
    // Read-only mode: members may look but not change anything. Admins and
    // the auth routes (sign-out) are exempt.
    if (
      csrf &&
      !allowAdmin &&
      options.settings &&
      (await options.settings.get<boolean>("maintenance.read_only"))
    ) {
      const notice = await options.settings.get<string>("maintenance.message");
      sendError(
        request,
        reply,
        503,
        notice || "The hub is read-only right now. Try again later.",
      );
      return null;
    }
    return auth;
  }

  async function requireManager(
    request: FastifyRequest,
    reply: FastifyReply,
    channelId: string,
  ) {
    const header = request.headers.authorization;
    if (header === undefined || accountBearer(request) !== undefined) {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return null;
      return {
        ownerId: auth.account.id,
        actor: accountActor(auth),
        byDevice: false,
      };
    }
    const device = await requireDevice(request, reply, "channel:manage");
    if (!device) return null;
    if (
      options.settings &&
      (await options.settings.get<boolean>("maintenance.read_only"))
    ) {
      const notice = await options.settings.get<string>("maintenance.message");
      sendError(
        request,
        reply,
        503,
        notice || "The hub is read-only right now. Try again later.",
      );
      return null;
    }
    // The token must also reach this channel (narrowing applies to managing).
    await options.messages.authorizeChannel(device, channelId, "channel:read");
    return {
      ownerId: device.device.ownerId,
      actor: deviceActor(device),
      byDevice: true,
    };
  }

  async function requireAdmin(
    request: FastifyRequest,
    reply: FastifyReply,
    options: { csrf: boolean },
  ): Promise<AuthenticatedAccount | null> {
    const auth = await requireAccount(request, reply, {
      ...options,
      allowAdmin: true,
    });
    if (!auth) return null;
    if (auth.account.role !== "admin") {
      sendError(request, reply, 403, "Administrator access required.");
      return null;
    }
    return auth;
  }

  function sessionCookie(value: string, maxAgeSeconds: number): string {
    return [
      `${sessionCookieName}=${value}`,
      `Path=${sessionCookiePath}`,
      `Max-Age=${maxAgeSeconds}`,
      "HttpOnly",
      "SameSite=Strict",
      ...(cookieSecure ? ["Secure"] : []),
    ].join("; ");
  }

  return {
    server,
    checkReadiness: options.checkReadiness,
    credentials,
    devices: options.devices,
    access: options.access,
    members: options.members,
    invites: options.invites,
    channels: options.channels,
    messages: options.messages,
    accounts,
    platform: options.platform,
    settings: options.settings,
    pairing: options.pairing,
    agentConnect: options.agentConnect,
    presence: options.presence,
    peers: options.peers,
    calls: options.calls,
    terminal: options.terminal,
    push: options.push,
    callStunServers: options.callStunServers ?? defaultCallStunServers,
    blobs: options.blobs,
    avatars: options.avatars,
    google: options.google,
    cookieSecure,
    auditLog: options.audit,
    changeSignal: options.changeSignal,
    liveEnabled: options.liveEnabled ?? false,
    clientIp,
    audit,
    live: options.live,
    limits,
    rateLimited,
    sendError,
    requireDevice,
    requireDeviceLogin,
    requireAccount,
    requireManager,
    requireAdmin,
    sessionCookie,
  };
}

/** The audit actor for a signed-in account (user or admin). */
export function accountActor(auth: AuthenticatedAccount) {
  return {
    actorType: "account",
    actorId: auth.account.id,
    actorLabel: auth.account.username,
  } as const;
}

/** The audit actor for an authenticated device. */
export function deviceActor(auth: AuthenticatedDevice) {
  return {
    actorType: "device",
    actorId: auth.device.id,
    actorLabel: auth.device.name,
  } as const;
}

export const twoIdParams = {
  type: "object",
  required: ["id", "channelId"],
  properties: {
    id: { type: "string", maxLength: 36 },
    channelId: { type: "string", maxLength: 36 },
  },
} as const;
