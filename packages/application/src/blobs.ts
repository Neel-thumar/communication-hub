import type { AuthenticatedDevice } from "./credentials.js";
import type { CredentialScope } from "@hub/domain";
import {
  ConflictError,
  ForbiddenError,
  GoneError,
  InputError,
  NotFoundError,
} from "./errors.js";
import { normalizeUuid } from "./uuid.js";

/**
 * Object storage (Cloudflare R2, MinIO or any S3-compatible store). Uploads
 * and downloads of relayed files go straight between the app and the store
 * through short-lived signed links, so big files never pass through the hub.
 */
export interface ObjectStore {
  /** A signed PUT for exactly `size` bytes; send the returned headers too. */
  presignPut(
    key: string,
    size: number,
    expiresSeconds: number,
  ): Promise<{ url: string; headers: Record<string, string> }>;
  presignGet(key: string, expiresSeconds: number): Promise<string>;
  /** The stored object's size, or null when there is none. */
  head(key: string): Promise<number | null>;
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<{ bytes: Uint8Array; contentType: string } | null>;
  /** No error when it is already gone. */
  delete(key: string): Promise<void>;
}

export interface BlobConfig {
  readonly enabled: boolean;
  readonly maxBytes: number;
  readonly ttlDays: number;
  /** Bytes of not-yet-deleted files one account may have at once. */
  readonly accountQuotaBytes: number;
}

export const blobLimits = {
  /** An upload link works this long; an unfinished upload is then removed. */
  uploadSeconds: 15 * 60,
  /** A download link works this long. */
  downloadSeconds: 10 * 60,
  /** A deleted file answers 410 (not 404) for this long. */
  tombstoneDays: 30,
} as const;

export type BlobStatus = "pending" | "ready";

export interface BlobRecord {
  readonly id: string;
  readonly channelId: string;
  readonly uploaderDeviceId: string;
  readonly ownerId: string;
  readonly objectKey: string;
  readonly size: number;
  readonly status: BlobStatus;
  readonly createdAt: Date;
  readonly uploadExpiresAt: Date;
  readonly expiresAt: Date;
  readonly deletedAt: Date | null;
}

export interface BlobRepository {
  /**
   * Stores a pending file and, in the same statement, its recipients: every
   * active device that can read the channel now, except the uploader.
   * "quota" when the owner's live files would exceed `quotaBytes`.
   */
  create(input: {
    channelId: string;
    uploaderDeviceId: string;
    ownerId: string;
    objectKey: string;
    size: number;
    at: Date;
    uploadExpiresAt: Date;
    expiresAt: Date;
    quotaBytes: number;
  }): Promise<{ blob: BlobRecord; recipients: number } | "quota">;
  find(id: string): Promise<BlobRecord | null>;
  markReady(id: string): Promise<boolean>;
  /**
   * Marks this device done. `allDone` is true when the device is a
   * recipient and every recipient has now acknowledged.
   */
  ack(id: string, deviceId: string, at: Date): Promise<{ allDone: boolean }>;
  markDeleted(id: string, at: Date): Promise<boolean>;
  /** Live files past their end, and pending ones whose upload window closed. */
  expired(at: Date, limit: number): Promise<BlobRecord[]>;
  /** Drops deleted rows older than `before`. */
  purgeDeleted(before: Date, limit: number): Promise<number>;
}

/** Channel checks, from `MessageService`. */
export interface ChannelGate {
  authorizeChannel(
    auth: AuthenticatedDevice,
    channelId: string,
    scope: CredentialScope,
  ): Promise<{ id: string }>;
}

export class BlobService {
  constructor(
    private readonly repo: BlobRepository,
    private readonly store: ObjectStore,
    private readonly gate: ChannelGate,
    private readonly config: () => Promise<BlobConfig>,
    private readonly randomKey: () => string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  settings(): Promise<BlobConfig> {
    return this.config();
  }

  /** A pending file and a signed upload link for exactly `size` bytes. */
  async create(
    auth: AuthenticatedDevice,
    channelId: string,
    size: unknown,
  ): Promise<{
    blob: BlobRecord;
    recipients: number;
    upload: { url: string; method: "PUT"; headers: Record<string, string> };
  }> {
    const config = await this.config();
    if (!config.enabled) {
      throw new ForbiddenError("File sharing is switched off right now.");
    }
    const channel = await this.gate.authorizeChannel(
      auth,
      channelId,
      "channel:publish",
    );
    if ((auth.readOnlyChannelIds ?? []).includes(channel.id)) {
      throw new ForbiddenError("You have read-only access to this channel.");
    }
    if (
      typeof size !== "number" ||
      !Number.isInteger(size) ||
      size < 1 ||
      size > config.maxBytes
    ) {
      throw new InputError(
        `size must be a whole number of bytes from 1 to ${config.maxBytes}.`,
      );
    }
    const at = this.now();
    const made = await this.repo.create({
      channelId: channel.id,
      uploaderDeviceId: auth.device.id,
      ownerId: auth.device.ownerId,
      objectKey: `blobs/${channel.id}/${this.randomKey()}`,
      size,
      at,
      uploadExpiresAt: new Date(at.getTime() + blobLimits.uploadSeconds * 1000),
      expiresAt: new Date(at.getTime() + config.ttlDays * 86_400_000),
      quotaBytes: config.accountQuotaBytes,
    });
    if (made === "quota") {
      throw new ForbiddenError(
        "Too many files are waiting to be fetched. Try again when others have downloaded them.",
      );
    }
    const signed = await this.store.presignPut(
      made.blob.objectKey,
      size,
      blobLimits.uploadSeconds,
    );
    return { ...made, upload: { ...signed, method: "PUT" } };
  }

  /** The uploader says the bytes are in; the store must hold exactly `size`. */
  async complete(auth: AuthenticatedDevice, id: string): Promise<BlobRecord> {
    const blob = await this.find(id);
    if (blob.uploaderDeviceId !== auth.device.id) {
      throw new NotFoundError("File not found.");
    }
    if (blob.status === "ready") return blob;
    if (blob.uploadExpiresAt <= this.now()) {
      throw new GoneError("The upload window has closed; start again.");
    }
    const stored = await this.store.head(blob.objectKey);
    if (stored === null) {
      throw new ConflictError("Nothing has been uploaded yet.");
    }
    if (stored !== blob.size) {
      throw new ConflictError(
        `The upload has ${stored} bytes, not the ${blob.size} announced.`,
      );
    }
    await this.repo.markReady(blob.id);
    return { ...blob, status: "ready" };
  }

  /** A signed download link for a device that can read the file's chat. */
  async download(
    auth: AuthenticatedDevice,
    id: string,
  ): Promise<{ blob: BlobRecord; url: string; expiresAt: Date }> {
    const blob = await this.readable(auth, id);
    if (blob.status !== "ready") {
      throw new ConflictError("The file hasn't finished uploading yet.");
    }
    const url = await this.store.presignGet(
      blob.objectKey,
      blobLimits.downloadSeconds,
    );
    return {
      blob,
      url,
      expiresAt: new Date(
        this.now().getTime() + blobLimits.downloadSeconds * 1000,
      ),
    };
  }

  /**
   * This device has the file. When every recipient has said so, the file is
   * deleted at once.
   */
  async ack(
    auth: AuthenticatedDevice,
    id: string,
  ): Promise<{ deleted: boolean }> {
    const blob = await this.readable(auth, id);
    const { allDone } = await this.repo.ack(
      blob.id,
      auth.device.id,
      this.now(),
    );
    if (!allDone) return { deleted: false };
    await this.remove(blob);
    return { deleted: true };
  }

  /** Removes expired files and unfinished uploads, then old tombstones. */
  async sweep(batch = 200): Promise<{ deleted: number; purged: number }> {
    const at = this.now();
    let deleted = 0;
    for (const blob of await this.repo.expired(at, batch)) {
      try {
        await this.remove(blob);
        deleted += 1;
      } catch {
        // Try again next sweep (the store may be briefly unreachable).
      }
    }
    const purged = await this.repo.purgeDeleted(
      new Date(at.getTime() - blobLimits.tombstoneDays * 86_400_000),
      batch,
    );
    return { deleted, purged };
  }

  private async remove(blob: BlobRecord) {
    await this.store.delete(blob.objectKey);
    await this.repo.markDeleted(blob.id, this.now());
  }

  private async find(id: string): Promise<BlobRecord> {
    const blobId = normalizeUuid(id);
    const blob = blobId ? await this.repo.find(blobId) : null;
    if (!blob) throw new NotFoundError("File not found.");
    if (blob.deletedAt || blob.expiresAt <= this.now()) {
      throw new GoneError(
        "This file has expired or everyone has fetched it; ask the sender to send it again.",
      );
    }
    return blob;
  }

  /** The file, if this device may read its chat now (else "not found"). */
  private async readable(
    auth: AuthenticatedDevice,
    id: string,
  ): Promise<BlobRecord> {
    const blobId = normalizeUuid(id);
    const blob = blobId ? await this.repo.find(blobId) : null;
    if (!blob) throw new NotFoundError("File not found.");
    try {
      await this.gate.authorizeChannel(auth, blob.channelId, "channel:read");
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw new NotFoundError("File not found.");
      }
      throw error;
    }
    return this.find(blob.id);
  }
}
