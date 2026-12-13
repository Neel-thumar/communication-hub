export interface Device {
  readonly id: string;
  readonly name: string;
  readonly status: "active" | "disabled";
  readonly createdAt: Date;
}

export const credentialScopes = [
  "device:read",
  "channel:read",
  "channel:publish",
  "device:write",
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

export interface AdminAccount {
  readonly id: string;
  readonly username: string;
  readonly status: "active" | "disabled";
  readonly createdAt: Date;
}

// The session token and its verifier stay outside the domain; csrfToken is
// deliberately readable by the page that owns the session.
export interface AdminSession {
  readonly id: string;
  readonly adminId: string;
  readonly csrfToken: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly lastSeenAt: Date;
  readonly revokedAt: Date | null;
}

export const channelTypes = ["chat", "json"] as const;
export type ChannelType = (typeof channelTypes)[number];

export function isChannelType(value: string): value is ChannelType {
  return (channelTypes as readonly string[]).includes(value);
}

export interface Channel {
  readonly id: string;
  readonly type: ChannelType;
  readonly name: string;
  readonly status: "active" | "disabled";
  /** Only this many of the newest messages are kept. */
  readonly retentionCount: number;
  readonly maxPayloadBytes: number;
  readonly createdAt: Date;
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
}

export const auditActions = [
  "admin.login.succeeded",
  "admin.login.failed",
  "admin.logout",
  "admin.created",
  "admin.password_changed",
  "device.registered",
  "device.disabled",
  "device.enabled",
  "device.renamed",
  "device.channel_assigned",
  "device.channel_unassigned",
  "credential.issued",
  "credential.updated",
  "credential.revoked",
  "channel.created",
  "channel.updated",
  "channel.disabled",
  "channel.enabled",
] as const;

export type AuditAction = (typeof auditActions)[number];

export type AuditActorType = "admin" | "device" | "operator" | "anonymous";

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
