import type { CredentialSecrets, PasswordHasher } from "@hub/application";
import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const minPepperLength = 32;

const scryptBlockSize = 8;
const scryptParallelism = 1;
const keyLength = 32;
const maxCost = 2 ** 17;

function deriveKey(
  password: string,
  salt: Buffer,
  cost: number,
  blockSize: number,
  parallelization: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize("NFKC"),
      salt,
      keyLength,
      {
        N: cost,
        r: blockSize,
        p: parallelization,
        maxmem: 256 * cost * blockSize,
      },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });
}

// Stored as scrypt$N$r$p$salt$key (base64) so parameters can change later.
export class ScryptPasswordHasher implements PasswordHasher {
  constructor(private readonly cost = 2 ** 15) {}

  async hash(password: string): Promise<string> {
    const salt = randomBytes(16);
    const key = await deriveKey(
      password,
      salt,
      this.cost,
      scryptBlockSize,
      scryptParallelism,
    );
    return [
      "scrypt",
      this.cost,
      scryptBlockSize,
      scryptParallelism,
      salt.toString("base64"),
      key.toString("base64"),
    ].join("$");
  }

  async verify(password: string, stored: string): Promise<boolean> {
    const [scheme, n, r, p, salt, key, ...extra] = stored.split("$");
    const cost = Number(n);
    const blockSize = Number(r);
    const parallelization = Number(p);
    if (
      scheme !== "scrypt" ||
      !salt ||
      !key ||
      extra.length !== 0 ||
      !Number.isInteger(cost) ||
      cost < 2 ** 10 ||
      cost > maxCost ||
      (cost & (cost - 1)) !== 0 ||
      !Number.isInteger(blockSize) ||
      blockSize < 1 ||
      blockSize > 16 ||
      !Number.isInteger(parallelization) ||
      parallelization < 1 ||
      parallelization > 4
    ) {
      return false;
    }
    const expected = Buffer.from(key, "base64");
    if (expected.length !== keyLength) return false;
    const actual = await deriveKey(
      password,
      Buffer.from(salt, "base64"),
      cost,
      blockSize,
      parallelization,
    );
    return timingSafeEqual(actual, expected);
  }
}

// Secrets are 256 random bits, so a keyed fast hash is sufficient (no password KDF).
export class HmacCredentialSecrets implements CredentialSecrets {
  constructor(private readonly pepper: string) {
    if (pepper.length < minPepperLength) {
      throw new Error(
        `Credential pepper must be at least ${minPepperLength} characters.`,
      );
    }
  }

  generateSecret(): string {
    return randomBytes(32).toString("base64url");
  }

  createVerifier(secret: string): Uint8Array {
    return createHmac("sha256", this.pepper).update(secret).digest();
  }

  verify(secret: string, verifier: Uint8Array): boolean {
    const expected = this.createVerifier(secret);
    return (
      expected.length === verifier.length && timingSafeEqual(expected, verifier)
    );
  }
}
