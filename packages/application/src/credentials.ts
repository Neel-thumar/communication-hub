import {
  isCredentialScope,
  type Credential,
  type CredentialScope,
  type Device,
} from "@hub/domain";
import { InputError, NotFoundError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

export interface NewCredential {
  readonly deviceId: string;
  readonly verifier: Uint8Array;
  readonly scopes: readonly CredentialScope[];
  readonly allowedChannelIds: readonly string[];
  readonly label: string | null;
  readonly expiresAt: Date;
}

export interface CredentialPatch {
  readonly scopes?: readonly CredentialScope[];
  readonly allowedChannelIds?: readonly string[];
  /** `null` clears the label. */
  readonly label?: string | null;
  readonly expiresAt?: Date;
}

export interface AuthenticationRecord {
  readonly credential: Credential;
  readonly verifier: Uint8Array;
  readonly device: Device;
  /** Channels the device is assigned (before any per-token narrowing). */
  readonly assignedChannelIds: readonly string[];
}

export interface CredentialRepository {
  /** Returns null unless the device exists and is active. */
  create(input: NewCredential): Promise<Credential | null>;
  findForAuthentication(id: string): Promise<AuthenticationRecord | null>;
  /** Returns false when the credential does not exist; repeats are no-ops. */
  revoke(id: string, at: Date): Promise<boolean>;
  /** May skip the write when the last recorded use is recent. */
  recordUse(id: string, at: Date): Promise<void>;
  /** Changes a token that isn't revoked; null when missing or revoked. */
  update(id: string, patch: CredentialPatch): Promise<Credential | null>;
  /** Newest first; never exposes verifiers. */
  list(filter: { deviceId?: string }, limit: number): Promise<Credential[]>;
}

export interface CredentialSecrets {
  generateSecret(): string;
  createVerifier(secret: string): Uint8Array;
  verify(secret: string, verifier: Uint8Array): boolean;
}

export interface IssueCredentialInput {
  readonly deviceId: string;
  readonly scopes: readonly string[];
  readonly allowedChannelIds?: readonly string[];
  readonly ttlDays?: number;
  readonly label?: string;
}

export interface UpdateCredentialInput {
  readonly scopes?: readonly string[];
  readonly allowedChannelIds?: readonly string[];
  /** Empty or `null` removes the label. */
  readonly label?: string | null;
  /** Restarts the lifetime: expires this many days from now. */
  readonly ttlDays?: number;
}

export interface AuthenticatedDevice {
  readonly device: Device;
  readonly credential: Credential;
}

export class CredentialInputError extends InputError {}

export const defaultCredentialTtlDays = 90;
export const maxCredentialTtlDays = 365;
export const defaultCredentialListLimit = 100;
export const maxCredentialListLimit = 200;
const maxAllowedChannels = 50;
const dayMs = 24 * 60 * 60 * 1000;

// Selector (credential ID) plus secret; only the secret is verified.
const tokenPattern = /^hubt_([0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/;

function formatUuid(hex: string): string {
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

export class CredentialService {
  constructor(
    private readonly credentials: CredentialRepository,
    private readonly secrets: CredentialSecrets,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** The returned token is the only time the secret is available. */
  async issue(
    input: IssueCredentialInput,
  ): Promise<{ credential: Credential; token: string }> {
    const deviceId = normalizeUuid(input.deviceId);
    if (!deviceId) {
      throw new CredentialInputError("Device ID must be a UUID.");
    }

    const scopes = this.validateScopes(input.scopes);
    const channelIds = this.validateChannelIds(input.allowedChannelIds ?? []);
    const ttlDays = this.validateTtl(input.ttlDays ?? defaultCredentialTtlDays);
    const label = this.validateLabel(input.label);

    const secret = this.secrets.generateSecret();
    const credential = await this.credentials.create({
      deviceId,
      verifier: this.secrets.createVerifier(secret),
      scopes,
      allowedChannelIds: channelIds,
      label,
      expiresAt: new Date(this.now().getTime() + ttlDays * dayMs),
    });
    if (!credential) {
      throw new CredentialInputError("Device not found or not active.");
    }
    return {
      credential,
      token: `hubt_${credential.id.replaceAll("-", "")}.${secret}`,
    };
  }

  async update(id: string, input: UpdateCredentialInput): Promise<Credential> {
    const credentialId = normalizeUuid(id);
    if (!credentialId) {
      throw new CredentialInputError("Credential ID must be a UUID.");
    }
    const patch: {
      -readonly [K in keyof CredentialPatch]: CredentialPatch[K];
    } = {};
    if (input.scopes !== undefined) {
      patch.scopes = this.validateScopes(input.scopes);
    }
    if (input.allowedChannelIds !== undefined) {
      patch.allowedChannelIds = this.validateChannelIds(
        input.allowedChannelIds,
      );
    }
    if (input.label !== undefined) {
      patch.label = this.validateLabel(input.label);
    }
    if (input.ttlDays !== undefined) {
      patch.expiresAt = new Date(
        this.now().getTime() + this.validateTtl(input.ttlDays) * dayMs,
      );
    }
    if (Object.keys(patch).length === 0) {
      throw new CredentialInputError("Nothing to change.");
    }
    const credential = await this.credentials.update(credentialId, patch);
    if (!credential) {
      throw new NotFoundError("Credential not found or already revoked.");
    }
    return credential;
  }

  private validateScopes(values: readonly string[]): CredentialScope[] {
    const scopes = [...new Set(values)];
    if (scopes.length === 0 || !scopes.every(isCredentialScope)) {
      throw new CredentialInputError(
        "Scopes must be a non-empty list of known credential scopes.",
      );
    }
    return scopes;
  }

  private validateChannelIds(values: readonly string[]): string[] {
    const channelIds = new Set<string>();
    for (const value of values) {
      const id = normalizeUuid(value);
      if (!id) throw new CredentialInputError("Channel IDs must be UUIDs.");
      channelIds.add(id);
    }
    if (channelIds.size > maxAllowedChannels) {
      throw new CredentialInputError(
        `At most ${maxAllowedChannels} channels may be allowed.`,
      );
    }
    return [...channelIds];
  }

  private validateTtl(ttlDays: number): number {
    if (
      !Number.isInteger(ttlDays) ||
      ttlDays < 1 ||
      ttlDays > maxCredentialTtlDays
    ) {
      throw new CredentialInputError(
        `Lifetime must be 1 to ${maxCredentialTtlDays} days.`,
      );
    }
    return ttlDays;
  }

  private validateLabel(value: string | null | undefined): string | null {
    const label = value?.trim() ?? "";
    if (label.length === 0) return null;
    if (Array.from(label).length > 60 || /\p{Cc}/u.test(label)) {
      throw new CredentialInputError(
        "Label must be 1 to 60 characters without control characters.",
      );
    }
    return label;
  }

  async list(
    options: { deviceId?: string; limit?: number } = {},
  ): Promise<Credential[]> {
    const limit = options.limit ?? defaultCredentialListLimit;
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > maxCredentialListLimit
    ) {
      throw new CredentialInputError(
        `Limit must be 1 to ${maxCredentialListLimit}.`,
      );
    }
    let deviceId: string | undefined;
    if (options.deviceId !== undefined) {
      const normalized = normalizeUuid(options.deviceId);
      if (!normalized) {
        throw new CredentialInputError("Device ID must be a UUID.");
      }
      deviceId = normalized;
    }
    return this.credentials.list(
      deviceId === undefined ? {} : { deviceId },
      limit,
    );
  }

  async revoke(id: string): Promise<boolean> {
    const credentialId = normalizeUuid(id);
    if (!credentialId) {
      throw new CredentialInputError("Credential ID must be a UUID.");
    }
    return this.credentials.revoke(credentialId, this.now());
  }

  /** Returns null for every kind of failure so callers cannot tell them apart. */
  async authenticate(token: string): Promise<AuthenticatedDevice | null> {
    const match = tokenPattern.exec(token);
    if (!match?.[1] || !match[2]) return null;

    const record = await this.credentials.findForAuthentication(
      formatUuid(match[1]),
    );
    if (!record || !this.secrets.verify(match[2], record.verifier)) {
      return null;
    }

    const now = this.now();
    const { credential, device } = record;
    if (
      credential.revokedAt !== null ||
      credential.expiresAt.getTime() <= now.getTime() ||
      device.status !== "active"
    ) {
      return null;
    }

    await this.credentials.recordUse(credential.id, now);
    // A device may use what it is assigned; a token's own list only narrows
    // that. The principal carries the result so every check downstream (REST,
    // WebSocket) sees the effective channels, and assignment changes apply on
    // the very next request.
    const assigned = record.assignedChannelIds;
    const effective =
      credential.allowedChannelIds.length === 0
        ? assigned
        : assigned.filter((id) => credential.allowedChannelIds.includes(id));
    return {
      device,
      credential: { ...credential, allowedChannelIds: effective },
    };
  }
}
