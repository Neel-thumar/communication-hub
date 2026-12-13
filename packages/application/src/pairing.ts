import { isCredentialScope, type CredentialScope } from "@hub/domain";
import {
  maxCredentialTtlDays,
  type CredentialSecrets,
  type CredentialService,
} from "./credentials.js";
import { InputError, NotFoundError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

/** No look-alikes (0/O, 1/I/L), so a code read aloud or typed is forgiving. */
export const pairingAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const pairingCodeLength = 8;
export const pairingCodeTtlMs = 10 * 60 * 1000;
export const maxOpenPairingCodesPerDevice = 3;
const defaultPairingScopes: readonly CredentialScope[] = [
  "device:read",
  "channel:read",
  "channel:publish",
];
const defaultPairingTtlDays = 90;

export interface PairingRepository {
  /**
   * "device_missing" unless the device belongs to the owner and is active;
   * "too_many" when it already has the maximum number of open codes;
   * "duplicate" on the (very rare) chance the code hash already exists.
   */
  create(input: {
    codeHash: Uint8Array;
    ownerId: string;
    deviceId: string;
    scopes: readonly CredentialScope[];
    ttlDays: number;
    at: Date;
    expiresAt: Date;
  }): Promise<"ok" | "device_missing" | "too_many" | "duplicate">;
  /**
   * Spends a code in one statement (unused, unexpired, device and owner still
   * active). Null for anything else.
   */
  consume(
    codeHash: Uint8Array,
    at: Date,
  ): Promise<{
    ownerId: string;
    deviceId: string;
    deviceName: string;
    scopes: readonly CredentialScope[];
    ttlDays: number;
  } | null>;
}

/** The code the person types, without dashes or spaces, upper case. */
export function normalizePairingCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== pairingCodeLength) return null;
  for (const ch of code) if (!pairingAlphabet.includes(ch)) return null;
  return code;
}

export function formatPairingCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

function randomCode(): string {
  // Rejection sampling keeps every letter equally likely.
  const limit = 256 - (256 % pairingAlphabet.length);
  let out = "";
  while (out.length < pairingCodeLength) {
    for (const byte of globalThis.crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < limit && out.length < pairingCodeLength) {
        out += pairingAlphabet[byte % pairingAlphabet.length];
      }
    }
  }
  return out;
}

export class PairingService {
  constructor(
    private readonly repo: PairingRepository,
    private readonly credentials: Pick<CredentialService, "issue">,
    private readonly secrets: CredentialSecrets,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** The code is shown once; only a keyed hash is stored. */
  async create(
    ownerId: string,
    deviceId: string,
    options: { scopes?: readonly string[]; ttlDays?: number } = {},
  ): Promise<{ code: string; expiresAt: Date }> {
    const owner = normalizeUuid(ownerId);
    const device = normalizeUuid(deviceId);
    if (!owner || !device) throw new NotFoundError("Device not found.");
    const scopes = options.scopes ?? defaultPairingScopes;
    if (
      scopes.length === 0 ||
      scopes.length > 10 ||
      !scopes.every((s) => isCredentialScope(s))
    ) {
      throw new InputError("Pick at least one valid permission.");
    }
    const ttlDays = options.ttlDays ?? defaultPairingTtlDays;
    if (
      !Number.isInteger(ttlDays) ||
      ttlDays < 1 ||
      ttlDays > maxCredentialTtlDays
    ) {
      throw new InputError(
        `Lifetime must be 1 to ${maxCredentialTtlDays} days.`,
      );
    }
    const at = this.now();
    const expiresAt = new Date(at.getTime() + pairingCodeTtlMs);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const code = randomCode();
      const result = await this.repo.create({
        codeHash: this.secrets.createVerifier(code),
        ownerId: owner,
        deviceId: device,
        scopes: [...new Set(scopes)] as CredentialScope[],
        ttlDays,
        at,
        expiresAt,
      });
      if (result === "ok") return { code: formatPairingCode(code), expiresAt };
      if (result === "device_missing") {
        throw new NotFoundError("Device not found.");
      }
      if (result === "too_many") {
        throw new InputError(
          `This device already has ${maxOpenPairingCodesPerDevice} unused codes. Use one or wait for them to expire.`,
        );
      }
    }
    throw new Error("Could not make a unique pairing code");
  }

  /**
   * Trades a code for a fresh device token. Null for every bad, used or
   * expired code (they look alike).
   */
  async redeem(input: string): Promise<{
    deviceName: string;
    token: string;
    scopes: readonly CredentialScope[];
    expiresAt: Date;
  } | null> {
    const code = normalizePairingCode(input);
    if (!code) return null;
    const spent = await this.repo.consume(
      this.secrets.createVerifier(code),
      this.now(),
    );
    if (!spent) return null;
    const issued = await this.credentials.issue({
      ownerId: spent.ownerId,
      deviceId: spent.deviceId,
      scopes: spent.scopes,
      ttlDays: spent.ttlDays,
      label: "Paired with a code",
    });
    return {
      deviceName: spent.deviceName,
      token: issued.token,
      scopes: issued.credential.scopes,
      expiresAt: issued.credential.expiresAt,
    };
  }
}
