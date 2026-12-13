import type { Channel, Credential, Device } from "@hub/domain";
import type { ChannelRepository } from "./channels.js";
import type { AuthenticatedDevice } from "./credentials.js";
import type { DeviceRepository } from "./index.js";
import { NotFoundError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

export interface Assignment {
  readonly deviceId: string;
  readonly channelId: string;
  readonly assignedAt: Date;
}

/**
 * Which device may use which channel. A device belongs to one account and may
 * be attached to any channel that account is a member of; everything here is
 * scoped to that account.
 */
export interface AssignmentRepository {
  /** False unless the device is the owner's and the owner is a channel member. */
  assign(
    ownerId: string,
    deviceId: string,
    channelId: string,
  ): Promise<boolean>;
  /** False when there was no such assignment among the owner's. */
  unassign(
    ownerId: string,
    deviceId: string,
    channelId: string,
  ): Promise<boolean>;
  list(
    ownerId: string,
    filter: { deviceId?: string; channelId?: string },
  ): Promise<Assignment[]>;
  /**
   * What the owner's device may use right now: attached channels whose
   * membership still includes the owner. Null if the device isn't theirs.
   */
  forDevice(
    ownerId: string,
    deviceId: string,
  ): Promise<{
    assignedChannelIds: string[];
    readOnlyChannelIds: string[];
    historyFloors: Record<string, string>;
  } | null>;
}

// What a signed-in person may do while "viewing as" one of their devices.
const viewScopes = ["device:read", "channel:read", "channel:publish"] as const;

export class AccessService {
  constructor(
    private readonly assignments: AssignmentRepository,
    private readonly channels: ChannelRepository,
    private readonly devices?: Pick<DeviceRepository, "findOwned">,
  ) {}

  /**
   * "View as device": a principal for one of the account's own active
   * devices, built from the signed-in session instead of a token, so the
   * person sees and does exactly what that device could. Null when the device
   * isn't theirs or isn't active.
   */
  async viewAsDevice(
    accountId: string,
    deviceId: string,
    now: Date = new Date(),
  ): Promise<AuthenticatedDevice | null> {
    const owner = this.owner(accountId);
    const id = normalizeUuid(deviceId);
    if (!id || !this.devices) return null;
    const device: Device | null = await this.devices.findOwned(owner, id);
    if (!device || device.status !== "active") return null;
    const access = await this.assignments.forDevice(owner, id);
    if (!access) return null;
    const credential: Credential = {
      id: `session:${id}`,
      deviceId: id,
      scopes: [...viewScopes],
      label: null,
      allowedChannelIds: access.assignedChannelIds,
      createdAt: now,
      expiresAt: now,
      revokedAt: null,
      lastUsedAt: null,
    };
    return {
      device,
      credential,
      readOnlyChannelIds: access.readOnlyChannelIds,
      historyFloors: access.historyFloors,
    };
  }

  async assign(
    ownerId: string,
    deviceId: string,
    channelId: string,
  ): Promise<void> {
    const owner = this.owner(ownerId);
    const [device, channel] = this.ids(deviceId, channelId);
    if (!(await this.assignments.assign(owner, device, channel))) {
      throw new NotFoundError("Device or channel not found.");
    }
  }

  async unassign(
    ownerId: string,
    deviceId: string,
    channelId: string,
  ): Promise<void> {
    const owner = this.owner(ownerId);
    const [device, channel] = this.ids(deviceId, channelId);
    if (!(await this.assignments.unassign(owner, device, channel))) {
      throw new NotFoundError("That channel isn't assigned to the device.");
    }
  }

  /** The owner's assignments, or those of one device or channel. */
  async list(
    ownerId: string,
    filter: { deviceId?: string; channelId?: string } = {},
  ): Promise<Assignment[]> {
    const owner = this.owner(ownerId);
    const clean: { deviceId?: string; channelId?: string } = {};
    for (const key of ["deviceId", "channelId"] as const) {
      const value = filter[key];
      if (value === undefined) continue;
      const id = normalizeUuid(value);
      if (!id) throw new NotFoundError("Not found.");
      clean[key] = id;
    }
    return this.assignments.list(owner, clean);
  }

  /** The active channels this authenticated device may use right now. */
  async channelsFor(auth: AuthenticatedDevice): Promise<Channel[]> {
    const rows = await this.channels.findByIds(
      auth.credential.allowedChannelIds,
    );
    return rows.filter((channel) => channel.status === "active");
  }

  private owner(ownerId: string): string {
    const owner = normalizeUuid(ownerId);
    if (!owner) throw new NotFoundError("Not found.");
    return owner;
  }

  private ids(deviceId: string, channelId: string): [string, string] {
    const device = normalizeUuid(deviceId);
    const channel = normalizeUuid(channelId);
    if (!device || !channel) throw new NotFoundError("Not found.");
    return [device, channel];
  }
}
