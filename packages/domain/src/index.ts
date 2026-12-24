export interface Device {
  readonly id: string;
  /** The account that owns (and alone may manage) this device. */
  readonly ownerId: string;
  readonly name: string;
  readonly status: "active" | "disabled";
  readonly createdAt: Date;
}

export const credentialScopes = [
  "device:read",
  "channel:read",
  "channel:publish",
  "device:write",
  // Manage chats as the owner account (leave, remove, roles, disable). App pairings only.
  "channel:manage",
  // A computer that offers its terminal: waits for the owner's phones, nothing else.
  "terminal:host",
] as const;

export type CredentialScope = (typeof credentialScopes)[number];

export function isCredentialScope(value: string): value is CredentialScope {
  return (credentialScopes as readonly string[]).includes(value);
}

// Never carries the verifier or token; those stay in the persistence boundary.
export interface Credential {
  readonly id: string;
  readonly deviceId: string;
  readonly scopes: readonly CredentialScope[];
  /** Optional label an admin gave the token, e.g. "Kitchen Pi". */
  readonly label: string | null;
  /**
   * Stored: channels this token is narrowed to (empty means no narrowing).
   * On an authenticated principal: the effective channels, i.e. the device's
   * assignments narrowed by that list.
   */
  readonly allowedChannelIds: readonly string[];
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
  readonly lastUsedAt: Date | null;
}

export function hasScope(
  credential: Pick<Credential, "scopes">,
  scope: CredentialScope,
): boolean {
  return credential.scopes.includes(scope);
}

export const accountRoles = ["user", "admin"] as const;
export type AccountRole = (typeof accountRoles)[number];

export function isAccountRole(value: string): value is AccountRole {
  return (accountRoles as readonly string[]).includes(value);
}

/** One login for everyone; `role` decides whether admin pages open. */
export interface Account {
  readonly id: string;
  readonly username: string;
  readonly role: AccountRole;
  readonly status: "active" | "disabled";
  readonly createdAt: Date;
}

// The session token and its verifier stay outside the domain; csrfToken is
// deliberately readable by the page that owns the session.
export interface AccountSession {
  readonly id: string;
  readonly accountId: string;
  readonly csrfToken: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly lastSeenAt: Date;
  readonly revokedAt: Date | null;
  /**
   * "browser": the cookie session of the web console (8 h, CSRF). "app": a
   * long-lived session a native app sends as a bearer token (no CSRF).
   */
  readonly kind: AccountSessionKind;
  /** The app's own name for itself ("Pixel 8"); null for browser sessions. */
  readonly label: string | null;
  /** The device this app runs as; disabling it ends the session. */
  readonly deviceId: string | null;
}

export type AccountSessionKind = "browser" | "app";

/** An invitation to sign up, from an admin or a member. Never carries the secret. */
export interface SignupLink {
  readonly id: string;
  readonly label: string | null;
  /** Null once the account that made it is deleted. */
  readonly createdBy: string | null;
  /** Made by a member (one use, counted against their limit), not an admin. */
  readonly personal: boolean;
  readonly maxUses: number;
  readonly useCount: number;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
}

export const channelTypes = ["chat", "json"] as const;
export type ChannelType = (typeof channelTypes)[number];

export function isChannelType(value: string): value is ChannelType {
  return (channelTypes as readonly string[]).includes(value);
}

export interface Channel {
  readonly id: string;
  /** The account that owns this channel. */
  readonly ownerId: string;
  readonly type: ChannelType;
  readonly name: string;
  readonly status: "active" | "disabled";
  /** Only this many of the newest messages are kept. */
  readonly retentionCount: number;
  readonly maxPayloadBytes: number;
  /** Clients encrypt; the server only checks that payloads look like the envelope. */
  readonly encrypted: boolean;
  /** Public label (8 lowercase hex) of the key clients currently use; never the key. */
  readonly keyId: string | null;
  readonly createdAt: Date;
}

export const memberRoles = ["owner", "member", "readonly"] as const;
export type MemberRole = (typeof memberRoles)[number];

export function isMemberRole(value: string): value is MemberRole {
  return (memberRoles as readonly string[]).includes(value);
}

/** An account that belongs to a channel. */
export interface ChannelMember {
  readonly channelId: string;
  readonly accountId: string;
  readonly username: string;
  readonly role: MemberRole;
  readonly joinedAt: Date;
}

export const inviteAudiences = ["account", "anyone"] as const;
export type InviteAudience = (typeof inviteAudiences)[number];

export const historyModes = ["all", "from_join"] as const;
export type HistoryMode = (typeof historyModes)[number];

/** A shareable link into a channel. Never carries the secret. */
export interface ChannelInvite {
  readonly id: string;
  readonly channelId: string;
  readonly label: string | null;
  readonly createdBy: string;
  readonly createdByName: string;
  /** `account`: signed-in people only; `anyone`: guests may join too. */
  readonly audience: InviteAudience;
  readonly role: "member" | "readonly";
  /** Null means unlimited. */
  readonly maxUses: number | null;
  readonly useCount: number;
  readonly requireApproval: boolean;
  readonly history: HistoryMode;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
}

/** Someone without an account who joined through an `anyone` link. */
export interface ChannelGuest {
  readonly id: string;
  readonly channelId: string;
  readonly deviceId: string;
  readonly displayName: string;
  readonly role: "member" | "readonly";
  readonly createdAt: Date;
}

export interface JoinRequest {
  readonly id: string;
  readonly channelId: string;
  readonly kind: "account" | "guest";
  readonly displayName: string;
  readonly createdAt: Date;
}

export interface ChannelBlock {
  readonly channelId: string;
  readonly accountId: string;
  readonly username: string;
  readonly blockedAt: Date;
}

export interface Message {
  readonly id: string;
  readonly channelId: string;
  readonly senderDeviceId: string;
  readonly type: string;
  readonly payload: unknown;
  readonly createdAt: Date;
  /** Opaque, strictly increasing position used for pagination. */
  readonly cursor: string;
  /** Id of the message this one answers, or null. The original may be trimmed. */
  readonly replyTo: string | null;
}

export const auditActions = [
  "account.login.succeeded",
  "account.login.failed",
  "account.logout",
  "account.app_session_revoked",
  "account.app_session_linked",
  "account.created",
  "account.signed_up",
  "account.password_changed",
  "account.role_changed",
  "account.suspended",
  "account.reactivated",
  "account.deleted",
  "account.quota_changed",
  "account.reset_link_created",
  "account.password_reset",
  "channel.reported",
  "report.resolved",
  "settings.changed",
  "signup_link.created",
  "signup_link.revoked",
  "device.registered",
  "device.pairing_code_created",
  "device.paired",
  "device.disabled",
  "device.signed_out",
  "device.enabled",
  "device.renamed",
  "device.channel_assigned",
  "device.channel_unassigned",
  "credential.issued",
  "credential.refreshed",
  "credential.updated",
  "credential.revoked",
  "channel.created",
  "channel.updated",
  "channel.disabled",
  "channel.enabled",
  "channel.member_role_changed",
  "channel.member_removed",
  "channel.member_left",
  "channel.member_blocked",
  "channel.member_unblocked",
  "channel.invite_created",
  "channel.invite_revoked",
  "channel.joined",
  "channel.guest_joined",
  "channel.join_requested",
  "channel.join_decided",
  "channel.guest_removed",
  "agent_room.created",
  "agent_room.claimed",
  "agent_room.closed",
  "agent_room.link_renewed",
  "agent_room.extended",
  "terminal.opened",
  "terminal.closed",
] as const;

export type AuditAction = (typeof auditActions)[number];

// "account" is any signed-in person (user or admin); the role is not recorded.
export type AuditActorType = "account" | "device" | "operator" | "anonymous";

/** One recorded security-relevant action. Never holds secrets. */
export interface AuditEvent {
  readonly id: string;
  /** Opaque, strictly increasing position used for pagination. */
  readonly cursor: string;
  readonly occurredAt: Date;
  readonly action: AuditAction;
  readonly actorType: AuditActorType;
  readonly actorId: string | null;
  /** A readable name kept even if the actor is later removed. */
  readonly actorLabel: string | null;
  readonly targetType: string | null;
  readonly targetId: string | null;
  readonly targetLabel: string | null;
  readonly ip: string | null;
  readonly details: Readonly<Record<string, unknown>>;
}
