import type { Channel } from "@hub/domain";
import type { ChannelRepository } from "./channels.js";
import type { AuthenticatedDevice } from "./credentials.js";
import { NotFoundError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

export interface Assignment {
  readonly deviceId: string;
  readonly channelId: string;
  readonly assignedAt: Date;
}

/** Which device may use which channel. */
export interface AssignmentRepository {
  /** False when the device or channel doesn't exist; repeats are no-ops. */
  assign(deviceId: string, channelId: string): Promise<boolean>;
  /** False when there was no such assignment. */
  unassign(deviceId: string, channelId: string): Promise<boolean>;
  list(filter: {
    deviceId?: string;
    channelId?: string;
  }): Promise<Assignment[]>;
}

export class AccessService {
  constructor(
    private readonly assignments: AssignmentRepository,
    private readonly channels: ChannelRepository,
  ) {}

  async assign(deviceId: string, channelId: string): Promise<void> {
    const [device, channel] = this.ids(deviceId, channelId);
    if (!(await this.assignments.assign(device, channel))) {
      throw new NotFoundError("Device or channel not found.");
    }
  }

  async unassign(deviceId: string, channelId: string): Promise<void> {
    const [device, channel] = this.ids(deviceId, channelId);
    if (!(await this.assignments.unassign(device, channel))) {
      throw new NotFoundError("That channel isn't assigned to the device.");
    }
  }

  /** Every assignment, or those of one device or channel. */
  async list(
    filter: { deviceId?: string; channelId?: string } = {},
  ): Promise<Assignment[]> {
    const clean: { deviceId?: string; channelId?: string } = {};
    for (const key of ["deviceId", "channelId"] as const) {
      const value = filter[key];
      if (value === undefined) continue;
      const id = normalizeUuid(value);
      if (!id) throw new NotFoundError("Not found.");
      clean[key] = id;
    }
    return this.assignments.list(clean);
  }

  /** The active channels this authenticated device may use right now. */
  async channelsFor(auth: AuthenticatedDevice): Promise<Channel[]> {
    const rows = await this.channels.findByIds(
      auth.credential.allowedChannelIds,
    );
    return rows.filter((channel) => channel.status === "active");
  }

  private ids(deviceId: string, channelId: string): [string, string] {
    const device = normalizeUuid(deviceId);
    const channel = normalizeUuid(channelId);
    if (!device || !channel) throw new NotFoundError("Not found.");
    return [device, channel];
  }
}
