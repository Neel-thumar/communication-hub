import type { Device } from "@hub/domain";
import { InputError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

export * from "./access.js";
export * from "./agent-connect.js";
export * from "./accounts.js";
export * from "./audit.js";
export * from "./avatars.js";
export * from "./blobs.js";
export * from "./calls.js";
export * from "./channels.js";
export * from "./credentials.js";
export * from "./invites.js";
export * from "./members.js";
export * from "./pairing.js";
export * from "./platform.js";
export * from "./presence.js";
export * from "./push.js";
export * from "./rate-limit.js";
export * from "./settings.js";
export { normalizeUuid } from "./uuid.js";
export {
  ConflictError,
  ForbiddenError,
  GoneError,
  InputError,
  NotFoundError,
} from "./errors.js";

/** Every method is scoped to one owner; another account's device is "not found". */
export interface DeviceRepository {
  create(ownerId: string, name: string): Promise<Device>;
  findOwned(ownerId: string, id: string): Promise<Device | null>;
  /** Newest first. */
  list(ownerId: string, limit: number): Promise<Device[]>;
  disable(ownerId: string, id: string): Promise<Device | null>;
  update(
    ownerId: string,
    id: string,
    patch: { name?: string; status?: Device["status"] },
  ): Promise<Device | null>;
}

export const defaultDeviceListLimit = 50;
export const maxDeviceListLimit = 100;

export class DeviceInputError extends InputError {}

export class DeviceRegistry {
  constructor(
    private readonly devices: DeviceRepository,
    /** Refuses when the owner is at their device limit. */
    private readonly quota?: {
      assertRoom(ownerId: string, kind: "devices"): Promise<void>;
    },
  ) {}

  async register(ownerId: string, name: string): Promise<Device> {
    const owner = this.validateOwner(ownerId);
    const validName = this.validateName(name);
    await this.quota?.assertRoom(owner, "devices");
    return this.devices.create(owner, validName);
  }

  private validateOwner(ownerId: string): string {
    const owner = normalizeUuid(ownerId);
    if (!owner) throw new DeviceInputError("Owner ID must be a UUID.");
    return owner;
  }

  private validateName(name: string): string {
    const normalized = name.trim();
    if (
      normalized.length === 0 ||
      Array.from(normalized).length > 100 ||
      /\p{Cc}/u.test(normalized)
    ) {
      throw new DeviceInputError(
        "Device name must contain 1 to 100 characters without control characters.",
      );
    }
    return normalized;
  }

  async list(
    ownerId: string,
    limit = defaultDeviceListLimit,
  ): Promise<Device[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > maxDeviceListLimit) {
      throw new DeviceInputError(`Limit must be 1 to ${maxDeviceListLimit}.`);
    }
    return this.devices.list(this.validateOwner(ownerId), limit);
  }

  async get(ownerId: string, id: string): Promise<Device | null> {
    return this.devices.findOwned(
      this.validateOwner(ownerId),
      this.validateId(id),
    );
  }

  async disable(ownerId: string, id: string): Promise<Device | null> {
    return this.devices.disable(
      this.validateOwner(ownerId),
      this.validateId(id),
    );
  }

  /** Rename and/or enable or disable; null when the device doesn't exist. */
  async update(
    ownerId: string,
    id: string,
    patch: { name?: string; status?: Device["status"] },
  ): Promise<Device | null> {
    const change: { name?: string; status?: Device["status"] } = {};
    if (patch.name !== undefined) change.name = this.validateName(patch.name);
    if (patch.status !== undefined) {
      if (patch.status !== "active" && patch.status !== "disabled") {
        throw new DeviceInputError("Status must be active or disabled.");
      }
      change.status = patch.status;
    }
    if (Object.keys(change).length === 0) {
      throw new DeviceInputError("Nothing to change.");
    }
    const owner = this.validateOwner(ownerId);
    const deviceId = this.validateId(id);
    // Disabled devices don't count toward the limit, so turning one back on
    // must fit under it.
    if (change.status === "active" && this.quota) {
      const current = await this.devices.findOwned(owner, deviceId);
      if (current?.status === "disabled") {
        await this.quota.assertRoom(owner, "devices");
      }
    }
    return this.devices.update(owner, deviceId, change);
  }

  private validateId(id: string): string {
    const normalized = normalizeUuid(id);
    if (!normalized) {
      throw new DeviceInputError("Device ID must be a UUID.");
    }
    return normalized;
  }
}
