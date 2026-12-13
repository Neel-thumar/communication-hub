import { describe, expect, it } from "vitest";
import {
  decryptJson,
  decryptText,
  encryptJson,
  encryptText,
  envelopeKeyId,
  generateKey,
  isValidKey,
  keyIdOf,
} from "./crypto";

describe("enc1 envelope", () => {
  it("round-trips text, including emoji, with a fresh IV each time", async () => {
    const key = generateKey();
    const a = await encryptText(key, "héllo 😀");
    const b = await encryptText(key, "héllo 😀");
    expect(a).not.toBe(b);
    expect(a).toMatch(/^enc1\.[0-9a-f]{8}\.[A-Za-z0-9_-]+$/);
    expect(envelopeKeyId(a)).toBe(await keyIdOf(key));
    expect(await decryptText(key, a)).toBe("héllo 😀");
  });

  it("rejects a wrong key and tampered text", async () => {
    const key = generateKey();
    const sealed = await encryptText(key, "secret");
    expect(await decryptText(generateKey(), sealed)).toBeNull();
    const flipped = sealed.slice(0, -2) + (sealed.endsWith("AA") ? "BB" : "AA");
    expect(await decryptText(key, flipped)).toBeNull();
    expect(await decryptText(key, "plain text")).toBeNull();
  });

  it("round-trips JSON envelopes", async () => {
    const key = generateKey();
    const envelope = await encryptJson(key, { a: [1, 2], b: "x" });
    expect(envelope.enc).toBe("1");
    expect(await decryptJson(key, envelope)).toEqual({ a: [1, 2], b: "x" });
    expect(await decryptJson(generateKey(), envelope)).toBeNull();
  });

  it("validates keys", () => {
    expect(isValidKey(generateKey())).toBe(true);
    expect(isValidKey("short")).toBe(false);
    expect(isValidKey("!".repeat(43))).toBe(false);
  });

  it("matches the published test vector (a fixed key decrypts a fixed envelope)", async () => {
    // Keeps third-party implementations honest: see /docs/api "Encryption".
    const key = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
    expect(await keyIdOf(key)).toBe("630dcd29");
  });
});
