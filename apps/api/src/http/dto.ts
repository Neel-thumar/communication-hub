import type { MessagePage } from "@hub/application";
import {
  toMessageDto,
  type ChannelDto,
  type CredentialDto,
  type DeviceDto,
  type MessageListResponse,
} from "@hub/contracts";
import type { Channel, Credential, Device } from "@hub/domain";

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
    createdAt: credential.createdAt.toISOString(),
    expiresAt: credential.expiresAt.toISOString(),
    revokedAt: credential.revokedAt?.toISOString() ?? null,
    lastUsedAt: credential.lastUsedAt?.toISOString() ?? null,
  };
}

export function toChannelDto(channel: Channel): ChannelDto {
  return {
    id: channel.id,
    type: channel.type,
    name: channel.name,
    status: channel.status,
    retentionCount: channel.retentionCount,
    maxPayloadBytes: channel.maxPayloadBytes,
    createdAt: channel.createdAt.toISOString(),
  };
}

export function toMessageList(page: MessagePage): MessageListResponse {
  return {
    messages: page.messages.map(toMessageDto),
    nextCursor: page.nextCursor,
  };
}

export { toMessageDto };
