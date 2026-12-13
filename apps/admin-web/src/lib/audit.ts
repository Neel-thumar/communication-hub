import type { AuditEventDto } from "../api/client";

export type AuditTone = "green" | "slate" | "red" | "amber" | "indigo" | "sky";

interface Description {
  title: string;
  tone: AuditTone;
}

const known: Record<string, Description> = {
  "admin.login.succeeded": { title: "Signed in", tone: "green" },
  "admin.login.failed": { title: "Sign-in failed", tone: "red" },
  "admin.logout": { title: "Signed out", tone: "slate" },
  "admin.created": { title: "Admin account created", tone: "indigo" },
  "admin.password_changed": { title: "Admin password changed", tone: "amber" },
  "device.registered": { title: "Device registered", tone: "indigo" },
  "device.disabled": { title: "Device disabled", tone: "amber" },
  "device.enabled": { title: "Device enabled", tone: "green" },
  "device.renamed": { title: "Device renamed", tone: "sky" },
  "device.channel_assigned": { title: "Channel assigned", tone: "indigo" },
  "device.channel_unassigned": { title: "Channel unassigned", tone: "amber" },
  "credential.issued": { title: "Credential issued", tone: "indigo" },
  "credential.updated": { title: "Credential edited", tone: "sky" },
  "credential.revoked": { title: "Credential revoked", tone: "amber" },
  "channel.created": { title: "Channel created", tone: "indigo" },
  "channel.updated": { title: "Channel edited", tone: "sky" },
  "channel.disabled": { title: "Channel disabled", tone: "amber" },
  "channel.enabled": { title: "Channel enabled", tone: "green" },
};

const failureReasons: Record<string, string> = {
  unknown_user: "no such account",
  bad_password: "wrong password",
  account_locked: "account temporarily locked",
  account_disabled: "account disabled",
};

export function describeAuditEvent(event: AuditEventDto): Description {
  return known[event.action] ?? { title: event.action, tone: "slate" };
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
    query: { action: "admin.login.failed" },
  },
  { value: "signins", label: "Sign-ins", query: { prefix: "admin." } },
  { value: "devices", label: "Devices", query: { prefix: "device." } },
  {
    value: "credentials",
    label: "Credentials",
    query: { prefix: "credential." },
  },
  { value: "channels", label: "Channels", query: { prefix: "channel." } },
] as const;
