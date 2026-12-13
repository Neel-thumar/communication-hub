import type { ChannelDto, CredentialDto } from "../api/client";
import { effectiveChannelIds } from "../lib/access";
import {
  credentialStatus,
  expiresSoon,
  formatRelative,
  scopeShortLabel,
  shortId,
} from "../lib/format";
import { Badge } from "./ui";

export function CredentialStatusBadges({
  credential,
  now,
}: {
  credential: CredentialDto;
  now: Date;
}) {
  const status = credentialStatus(credential, now);
  return (
    <div className="flex flex-wrap gap-1">
      <Badge
        tone={
          status === "active" ? "green" : status === "revoked" ? "red" : "slate"
        }
      >
        {status === "active"
          ? "Active"
          : status === "revoked"
            ? "Revoked"
            : "Expired"}
      </Badge>
      {expiresSoon(credential, now) && <Badge tone="amber">Expires soon</Badge>}
    </div>
  );
}

export function ScopeBadges({ credential }: { credential: CredentialDto }) {
  return (
    <div className="flex flex-wrap gap-1">
      {credential.scopes.map((scope) => (
        <Badge key={scope} tone="indigo">
          {scopeShortLabel(scope)}
        </Badge>
      ))}
    </div>
  );
}

/** Plain-language reach of a token: all of the device's channels, or named ones. */
export function AccessSummary({
  credential,
  assignedIds,
  channels,
}: {
  credential: CredentialDto;
  assignedIds: readonly string[];
  channels: readonly ChannelDto[];
}) {
  const name = (id: string) =>
    channels.find((c) => c.id === id)?.name ?? `${shortId(id)}…`;
  const reach = effectiveChannelIds(credential, assignedIds);
  if (credential.allowedChannelIds.length === 0) {
    return (
      <span title={reach.map(name).join(", ")}>
        All the device's channels ({reach.length})
      </span>
    );
  }
  return (
    <span>
      Only: {reach.length > 0 ? reach.map(name).join(", ") : "nothing assigned"}
    </span>
  );
}

export function usedText(credential: CredentialDto, now: Date): string {
  return credential.lastUsedAt
    ? `Used ${formatRelative(credential.lastUsedAt, now)}`
    : "Never used";
}
