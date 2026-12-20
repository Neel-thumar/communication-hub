import type {
  AuthenticatedDevice,
  ChannelAccess,
  MessagePage,
  AccountOverview,
  ReportView,
  SettingView,
} from "@hub/application";
import {
  toMessageDto,
  type AccountDto,
  type AdminAccountDto,
  type ReportDto,
  type SettingDto,
  type BlockDto,
  type GuestDto,
  type InviteDto,
  type JoinRequestDto,
  type ChannelDto,
  type CredentialDto,
  type DeviceDto,
  type DeviceSessionResponse,
  type MemberDto,
  type MemberRole,
  type MessageListResponse,
  type SignupLinkDto,
} from "@hub/contracts";
import type {
  Account,
  Channel,
  ChannelBlock,
  ChannelGuest,
  ChannelInvite,
  ChannelMember,
  JoinRequest,
  Credential,
  Device,
  SignupLink,
} from "@hub/domain";

export function toAccountDto(account: Account): AccountDto {
  return {
    id: account.id,
    username: account.username,
    role: account.role,
    status: account.status,
    createdAt: account.createdAt.toISOString(),
  };
}

export function toAdminAccountDto(overview: AccountOverview): AdminAccountDto {
  return {
    ...toAccountDto(overview.account),
    maxDevices: overview.maxDevices,
    maxChannels: overview.maxChannels,
    deviceCount: overview.deviceCount,
    channelCount: overview.channelCount,
  };
}

export function toReportDto(report: ReportView): ReportDto {
  return {
    id: report.id,
    channelId: report.channelId,
    ownerUsername: report.ownerUsername,
    memberCount: report.memberCount,
    messageCount: report.messageCount,
    reporterUsername: report.reporterUsername,
    reason: report.reason,
    status: report.status,
    createdAt: report.createdAt.toISOString(),
    resolvedAt: report.resolvedAt?.toISOString() ?? null,
  };
}

export function toSignupLinkDto(link: SignupLink): SignupLinkDto {
  return {
    id: link.id,
    label: link.label,
    maxUses: link.maxUses,
    useCount: link.useCount,
    createdAt: link.createdAt.toISOString(),
    expiresAt: link.expiresAt.toISOString(),
    revokedAt: link.revokedAt?.toISOString() ?? null,
  };
}

export function toDeviceDto(device: Device): DeviceDto {
  return {
    id: device.id,
    name: device.name,
    status: device.status,
    createdAt: device.createdAt.toISOString(),
  };
}

export function toCredentialDto(credential: Credential): CredentialDto {
  return {
    id: credential.id,
    deviceId: credential.deviceId,
    scopes: [...credential.scopes],
    allowedChannelIds: [...credential.allowedChannelIds],
    label: credential.label,
    createdAt: credential.createdAt.toISOString(),
    expiresAt: credential.expiresAt.toISOString(),
    revokedAt: credential.revokedAt?.toISOString() ?? null,
    lastUsedAt: credential.lastUsedAt?.toISOString() ?? null,
  };
}

export function toChannelDto(
  channel: Channel,
  extra: { role?: MemberRole; readOnly?: boolean } = {},
): ChannelDto {
  return {
    id: channel.id,
    type: channel.type,
    name: channel.name,
    status: channel.status,
    retentionCount: channel.retentionCount,
    maxPayloadBytes: channel.maxPayloadBytes,
    encrypted: channel.encrypted,
    keyId: channel.keyId,
    createdAt: channel.createdAt.toISOString(),
    ...extra,
  };
}

/** An account's own channel list: each channel with that account's role. */
export function toChannelAccessDto({ channel, role }: ChannelAccess) {
  return toChannelDto(channel, { role });
}

export function toInviteDto(invite: ChannelInvite): InviteDto {
  return {
    id: invite.id,
    label: invite.label,
    createdBy: invite.createdByName,
    audience: invite.audience,
    role: invite.role,
    maxUses: invite.maxUses,
    useCount: invite.useCount,
    requireApproval: invite.requireApproval,
    history: invite.history,
    createdAt: invite.createdAt.toISOString(),
    expiresAt: invite.expiresAt.toISOString(),
    revokedAt: invite.revokedAt?.toISOString() ?? null,
  };
}

export function toJoinRequestDto(request: JoinRequest): JoinRequestDto {
  return {
    id: request.id,
    kind: request.kind,
    displayName: request.displayName,
    createdAt: request.createdAt.toISOString(),
  };
}

export function toGuestDto(guest: ChannelGuest): GuestDto {
  return {
    id: guest.id,
    displayName: guest.displayName,
    role: guest.role,
    createdAt: guest.createdAt.toISOString(),
  };
}

export function toBlockDto(block: ChannelBlock): BlockDto {
  return {
    accountId: block.accountId,
    username: block.username,
    blockedAt: block.blockedAt.toISOString(),
  };
}

export function toMemberDto(member: ChannelMember): MemberDto {
  return {
    accountId: member.accountId,
    username: member.username,
    role: member.role,
    joinedAt: member.joinedAt.toISOString(),
  };
}

/**
 * What a device (or a person viewing as one) may use right now. Listing
 * channels is reading, so it needs `channel:read`; read-only channels are
 * flagged so clients can disable the send box.
 */
export function toDeviceSession(
  auth: AuthenticatedDevice,
  channels: Channel[],
): DeviceSessionResponse {
  const readOnly = new Set(auth.readOnlyChannelIds ?? []);
  return {
    device: toDeviceDto(auth.device),
    scopes: [...auth.credential.scopes],
    expiresAt: auth.credential.expiresAt.toISOString(),
    channels: channels.map((channel) =>
      toChannelDto(channel, { readOnly: readOnly.has(channel.id) }),
    ),
  };
}

export function toMessageList(page: MessagePage): MessageListResponse {
  return {
    messages: page.messages.map(toMessageDto),
    nextCursor: page.nextCursor,
    ...(page.readers && {
      readers: page.readers.map((reader) => ({
        deviceId: reader.deviceId,
        lastReadCursor: reader.lastReadCursor,
        lastReadAt: reader.lastReadAt.toISOString(),
      })),
    }),
    ...(page.devices && { devices: page.devices }),
  };
}

export { toMessageDto };

export function toSettingDto(view: SettingView): SettingDto {
  const def = view.definition;
  return {
    key: def.key,
    group: def.group,
    label: def.label,
    description: def.description,
    type: def.type,
    value: view.value,
    default: def.default,
    isDefault: view.isDefault,
    ...(def.type === "integer" && { min: def.min, max: def.max }),
    ...(def.type === "text" && { maxLength: def.maxLength }),
    updatedAt: view.updatedAt?.toISOString() ?? null,
    updatedBy: view.updatedByName,
  };
}
