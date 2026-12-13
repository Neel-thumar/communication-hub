import type { AssignmentDto, CredentialDto } from "../api/client";

export const pairKey = (deviceId: string, channelId: string) =>
  `${deviceId}:${channelId}`;

export function channelIdsOf(
  assignments: readonly AssignmentDto[],
  deviceId: string,
): string[] {
  return assignments
    .filter((a) => a.deviceId === deviceId)
    .map((a) => a.channelId);
}

export function deviceIdsOf(
  assignments: readonly AssignmentDto[],
  channelId: string,
): string[] {
  return assignments
    .filter((a) => a.channelId === channelId)
    .map((a) => a.deviceId);
}

/**
 * What a token can really reach: the device's assigned channels, narrowed by
 * the token's own list when it has one (an empty list means no narrowing).
 */
export function effectiveChannelIds(
  credential: Pick<CredentialDto, "allowedChannelIds">,
  assignedIds: readonly string[],
): string[] {
  if (credential.allowedChannelIds.length === 0) return [...assignedIds];
  return assignedIds.filter((id) => credential.allowedChannelIds.includes(id));
}
