import type { AuditEventDto } from "../api/client";

export type AuditTone = "green" | "slate" | "red" | "amber" | "indigo" | "sky";

interface Description {
  title: string;
  tone: AuditTone;
}

const known: Record<string, Description> = {
  "account.login.succeeded": { title: "Signed in", tone: "green" },
  "account.login.failed": { title: "Sign-in failed", tone: "red" },
  "account.logout": { title: "Signed out", tone: "slate" },
  "account.app_session_linked": {
    title: "App sign-in linked to its device",
    tone: "slate",
  },
  "account.app_session_revoked": {
    title: "App sign-in revoked",
    tone: "amber",
  },
  "account.created": { title: "Account created", tone: "indigo" },
  "account.signed_up": {
    title: "Signed up",
    tone: "indigo",
  },
  "account.password_changed": { title: "Password changed", tone: "amber" },
  "account.role_changed": { title: "Role changed", tone: "amber" },
  "account.suspended": { title: "Account suspended", tone: "red" },
  "account.reactivated": { title: "Account reactivated", tone: "green" },
  "account.deleted": { title: "Account deleted", tone: "red" },
  "account.quota_changed": { title: "Limits changed", tone: "amber" },
  "account.reset_link_created": {
    title: "Password reset link created",
    tone: "amber",
  },
  "account.password_reset": { title: "Password reset", tone: "amber" },
  "channel.reported": { title: "Channel reported", tone: "amber" },
  "report.resolved": { title: "Report resolved", tone: "slate" },
  "settings.changed": { title: "Settings changed", tone: "amber" },
  "signup_link.created": { title: "Invitation created", tone: "indigo" },
  "signup_link.revoked": { title: "Invitation revoked", tone: "amber" },
  "device.registered": { title: "Device registered", tone: "indigo" },
  "device.pairing_code_created": {
    title: "Pairing code created",
    tone: "indigo",
  },
  "terminal.opened": { title: "Terminal opened", tone: "sky" },
  "terminal.closed": { title: "Terminal closed", tone: "slate" },
  "device.paired": { title: "Device paired with a code", tone: "green" },
  "device.disabled": { title: "Device disabled", tone: "amber" },
  "device.signed_out": { title: "Device signed itself out", tone: "slate" },
  "device.enabled": { title: "Device enabled", tone: "green" },
  "device.renamed": { title: "Device renamed", tone: "sky" },
  "device.channel_assigned": { title: "Channel assigned", tone: "indigo" },
  "device.channel_unassigned": { title: "Channel unassigned", tone: "amber" },
  "credential.issued": { title: "Credential issued", tone: "indigo" },
  "credential.refreshed": { title: "Credential refreshed", tone: "indigo" },
  "credential.updated": { title: "Credential edited", tone: "sky" },
  "credential.revoked": { title: "Credential revoked", tone: "amber" },
  "channel.created": { title: "Channel created", tone: "indigo" },
  "channel.updated": { title: "Channel edited", tone: "sky" },
  "channel.disabled": { title: "Channel disabled", tone: "amber" },
  "channel.enabled": { title: "Channel enabled", tone: "green" },
  "channel.member_role_changed": { title: "Member role changed", tone: "sky" },
  "channel.member_removed": { title: "Member removed", tone: "amber" },
  "channel.member_left": { title: "Member left", tone: "slate" },
  "channel.member_blocked": { title: "Member blocked", tone: "red" },
  "channel.member_unblocked": { title: "Member unblocked", tone: "green" },
  "channel.invite_created": { title: "Invitation created", tone: "indigo" },
  "channel.invite_revoked": { title: "Invitation revoked", tone: "amber" },
  "channel.joined": { title: "Joined a channel", tone: "green" },
  "channel.guest_joined": { title: "Guest joined", tone: "green" },
  "channel.join_requested": { title: "Join requested", tone: "sky" },
  "channel.join_decided": { title: "Join request decided", tone: "sky" },
  "channel.guest_removed": { title: "Guest removed", tone: "amber" },
  "agent_room.created": { title: "Agent room created", tone: "sky" },
  "agent_room.claimed": { title: "Agent link claimed", tone: "green" },
  "agent_room.closed": { title: "Agent room closed", tone: "amber" },
  "agent_room.link_renewed": { title: "Agent link renewed", tone: "sky" },
  "agent_room.extended": { title: "Agent room extended", tone: "sky" },
};

const failureReasons: Record<string, string> = {
  unknown_user: "no such account",
  bad_password: "wrong password",
  account_locked: "account temporarily locked",
  account_disabled: "account disabled",
};

export function describeAuditAction(action: string): Description {
  return known[action] ?? { title: action, tone: "slate" };
}

export function describeAuditEvent(event: AuditEventDto): Description {
  return describeAuditAction(event.action);
}

/** Who did it: a person, an operator at the server, or nobody known. */
export function auditActor(event: AuditEventDto): string {
  if (event.actorType === "operator") return "Operator (command line)";
  if (event.actorType === "anonymous") return "Unknown";
  return event.actorLabel ?? "Unknown";
}

/** What it was done to, plus the one detail worth showing inline. */
export function auditSubject(event: AuditEventDto): string {
  const parts: string[] = [];
  if (event.targetLabel) parts.push(event.targetLabel);
  else if (event.targetId) parts.push(event.targetId.slice(0, 8));

  const reason = event.details.reason;
  if (typeof reason === "string") {
    parts.push(failureReasons[reason] ?? reason);
  }
  const scopes = event.details.scopes;
  if (Array.isArray(scopes) && scopes.length > 0) {
    parts.push(scopes.filter((s) => typeof s === "string").join(", "));
  }
  return parts.join(" · ");
}

export const auditFilters = [
  { value: "all", label: "All activity", query: {} },
  {
    value: "failed",
    label: "Failed sign-ins",
    query: { action: "account.login.failed" },
  },
  { value: "signins", label: "Sign-ins", query: { prefix: "account." } },
  { value: "devices", label: "Devices", query: { prefix: "device." } },
  {
    value: "credentials",
    label: "Credentials",
    query: { prefix: "credential." },
  },
  {
    value: "invitations",
    label: "Invitations",
    query: { prefix: "signup_link." },
  },
  { value: "channels", label: "Channels", query: { prefix: "channel." } },
] as const;
