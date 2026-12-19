import type { ObjectStore } from "./blobs.js";
import type { AuthenticatedDevice } from "./credentials.js";
import { ForbiddenError, InputError, NotFoundError } from "./errors.js";
import { avatarVersion } from "./presence.js";
import { normalizeUuid } from "./uuid.js";

/**
 * A permanent profile photo per device (the person on that phone). Unlike
 * relayed files it is not encrypted: every device that shares a chat with
 * it must be able to show it. Small, and only JPEG, PNG or WebP (checked by
 * the bytes, not the declared type).
 */
export const avatarLimits = {
  maxBytes: 512 * 1024,
  /**
   * Photos kept in memory (keys never change content, so no staleness).
   * Saves a storage read per view: free tiers count reads (B2: 2,500/day).
   */
  cacheBytes: 32 * 1024 * 1024,
} as const;

export type AvatarType = "image/jpeg" | "image/png" | "image/webp";

export interface AvatarRecord {
  readonly key: string;
  readonly type: AvatarType;
  readonly bytes: number;
  readonly updatedAt: Date;
}

export interface AvatarRepository {
  /** The photo of an active device, if it has one. */
  find(deviceId: string): Promise<AvatarRecord | null>;
  /** Sets (or with null clears) the photo; returns the one it replaced. */
  set(
    deviceId: string,
    avatar: AvatarRecord | null,
  ): Promise<AvatarRecord | null>;
  /** True when `deviceId` is active and can read one of `channelIds`. */
  reaches(deviceId: string, channelIds: readonly string[]): Promise<boolean>;
}

/** The image type from the first bytes, or null for anything else. */
export function sniffImage(bytes: Uint8Array): AvatarType | null {
  const at = (i: number) => bytes[i];
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image/jpeg";
  if (
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
      (b, i) => at(i) === b,
    )
  ) {
    return "image/png";
  }
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

export class AvatarService {
  /** Object key -> bytes, oldest first (Map keeps insertion order). */
  private readonly cache = new Map<string, Uint8Array>();
  private cachedBytes = 0;

  constructor(
    private readonly repo: AvatarRepository,
    private readonly store: ObjectStore,
    private readonly randomKey: () => string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async set(
    auth: AuthenticatedDevice,
    bytes: Uint8Array,
  ): Promise<{ version: string; type: AvatarType; bytes: number }> {
    if (bytes.length === 0) throw new InputError("Send the image bytes.");
    if (bytes.length > avatarLimits.maxBytes) {
      throw new InputError(
        `A profile photo can be up to ${avatarLimits.maxBytes / 1024} KiB; make it smaller.`,
      );
    }
    const type = sniffImage(bytes);
    if (!type) {
      throw new InputError(
        "A profile photo must be a JPEG, PNG or WebP image.",
      );
    }
    const record: AvatarRecord = {
      key: `avatars/${auth.device.id}/${this.randomKey()}`,
      type,
      bytes: bytes.length,
      updatedAt: this.now(),
    };
    await this.store.put(record.key, bytes, type);
    const previous = await this.repo.set(auth.device.id, record);
    if (previous) await this.store.delete(previous.key).catch(() => {});
    return {
      version: avatarVersion(record.updatedAt)!,
      type,
      bytes: bytes.length,
    };
  }

  async remove(auth: AuthenticatedDevice): Promise<void> {
    const previous = await this.repo.set(auth.device.id, null);
    if (previous) await this.store.delete(previous.key).catch(() => {});
  }

  /**
   * A device's photo, for itself or a device that shares a chat with it;
   * anyone else gets "not found", as for a device without a photo.
   */
  async get(
    auth: AuthenticatedDevice,
    deviceId: string,
  ): Promise<{ bytes: Uint8Array; type: string; version: string }> {
    const id = normalizeUuid(deviceId);
    if (!id) throw new NotFoundError("No profile photo.");
    if (id !== auth.device.id) {
      if (!auth.credential.scopes.includes("channel:read")) {
        throw new ForbiddenError("The credential lacks the required scope.");
      }
      const visible = await this.repo.reaches(
        id,
        auth.credential.allowedChannelIds,
      );
      if (!visible) throw new NotFoundError("No profile photo.");
    }
    const avatar = await this.repo.find(id);
    const bytes = avatar ? await this.read(avatar.key) : null;
    if (!avatar || !bytes) throw new NotFoundError("No profile photo.");
    return {
      bytes,
      type: avatar.type,
      version: avatarVersion(avatar.updatedAt)!,
    };
  }

  /** A photo's bytes, from memory when possible (each key is written once). */
  private async read(key: string): Promise<Uint8Array | null> {
    const hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    const stored = await this.store.get(key);
    if (!stored) return null;
    this.cache.set(key, stored.bytes);
    this.cachedBytes += stored.bytes.length;
    for (const [oldKey, old] of this.cache) {
      if (this.cachedBytes <= avatarLimits.cacheBytes) break;
      this.cache.delete(oldKey);
      this.cachedBytes -= old.length;
    }
    return stored.bytes;
  }
}
