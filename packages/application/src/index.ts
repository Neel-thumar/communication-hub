import type { Device } from "@hub/domain";
import { InputError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

export * from "./access.js";
export * from "./admin.js";
export * from "./audit.js";
export * from "./channels.js";
export * from "./credentials.js";
export * from "./rate-limit.js";
export { ForbiddenError, InputError, NotFoundError } from "./errors.js";

export interface DeviceRepository {
  create(name: string): Promise<Device>;
  findById(id: string): Promise<Device | null>;
  /** Newest first. */
  list(limit: number): Promise<Device[]>;
  disable(id: string): Promise<Device | null>;
  update(
    id: string,
    patch: { name?: string; status?: Device["status"] },
  ): Promise<Device | null>;
}

export const defaultDeviceListLimit = 50;
export const maxDeviceListLimit = 100;

export class DeviceInputError extends InputError {}

export class DeviceRegistry {
  constructor(private readonly devices: DeviceRepository) {}

  async register(name: string): Promise<Device> {
    return this.devices.create(this.validateName(name));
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

  async list(limit = defaultDeviceListLimit): Promise<Device[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > maxDeviceListLimit) {
      throw new DeviceInputError(`Limit must be 1 to ${maxDeviceListLimit}.`);
    }
    return this.devices.list(limit);
  }

  async get(id: string): Promise<Device | null> {
    return this.devices.findById(this.validateId(id));
  }

  async disable(id: string): Promise<Device | null> {
    return this.devices.disable(this.validateId(id));
  }

  /** Rename and/or enable or disable; null when the device doesn't exist. */
  async update(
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
    return this.devices.update(this.validateId(id), change);
  }

  private validateId(id: string): string {
    const normalized = normalizeUuid(id);
    if (!normalized) {
      throw new DeviceInputError("Device ID must be a UUID.");
    }
    return normalized;
  }
}
