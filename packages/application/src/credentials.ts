import {
  isCredentialScope,
  type Credential,
  type CredentialScope,
  type Device,
} from "@hub/domain";
import { InputError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

export interface NewCredential {
  readonly deviceId: string;
  readonly verifier: Uint8Array;
  readonly scopes: readonly CredentialScope[];
  readonly allowedChannelIds: readonly string[];
  readonly expiresAt: Date;
}

export interface AuthenticationRecord {
  readonly credential: Credential;
  readonly verifier: Uint8Array;
  readonly device: Device;
}

export interface CredentialRepository {
  /** Returns null unless the device exists and is active. */
  create(input: NewCredential): Promise<Credential | null>;
  findForAuthentication(id: string): Promise<AuthenticationRecord | null>;
  /** Returns false when the credential does not exist; repeats are no-ops. */
  revoke(id: string, at: Date): Promise<boolean>;
  /** May skip the write when the last recorded use is recent. */
  recordUse(id: string, at: Date): Promise<void>;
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

    const scopes = [...new Set(input.scopes)];
    if (scopes.length === 0 || !scopes.every(isCredentialScope)) {
      throw new CredentialInputError(
        "Scopes must be a non-empty list of known credential scopes.",
      );
    }

    const channelIds = new Set<string>();
    for (const value of input.allowedChannelIds ?? []) {
      const id = normalizeUuid(value);
      if (!id) {
        throw new CredentialInputError("Channel IDs must be UUIDs.");
      }
      channelIds.add(id);
    }
    if (channelIds.size > maxAllowedChannels) {
      throw new CredentialInputError(
        `At most ${maxAllowedChannels} channels may be allowed.`,
      );
    }

    const ttlDays = input.ttlDays ?? defaultCredentialTtlDays;
    if (
      !Number.isInteger(ttlDays) ||
      ttlDays < 1 ||
      ttlDays > maxCredentialTtlDays
    ) {
      throw new CredentialInputError(
        `Lifetime must be 1 to ${maxCredentialTtlDays} days.`,
      );
    }

    const secret = this.secrets.generateSecret();
    const credential = await this.credentials.create({
      deviceId,
      verifier: this.secrets.createVerifier(secret),
      scopes,
      allowedChannelIds: [...channelIds],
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
    return { device, credential };
  }
}
