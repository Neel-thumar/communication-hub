import type { InviteDto } from "../api/client";

export type InviteStatus = "active" | "used up" | "expired" | "revoked";

/** Revoked beats expired beats used up; only the rest still works. */
export function inviteLinkStatus(invite: InviteDto, now: Date): InviteStatus {
  if (invite.revokedAt) return "revoked";
  if (new Date(invite.expiresAt).getTime() <= now.getTime()) return "expired";
  if (invite.maxUses !== null && invite.useCount >= invite.maxUses) {
    return "used up";
  }
  return "active";
}

export const roleLabel = {
  owner: "Owner",
  member: "Member",
  readonly: "Read-only",
} as const;

/** What a person with this role may do, in plain words. */
export const roleHelp = {
  member: "Member: can read and send messages.",
  readonly: "Read-only: can read but not send.",
} as const;
