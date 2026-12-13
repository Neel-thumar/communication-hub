/**
 * Optional client-side channel encryption ("enc1"; docs/adr/0010 section 7).
 * AES-256-GCM through Web Crypto, a fresh 12-byte IV per message. The server
 * never sees keys. Chat envelope: "enc1.<keyId>.<base64url(iv + ciphertext)>".
 * JSON envelope: {"enc":"1","kid":"<keyId>","ct":"<base64url(iv + ciphertext)>"}.
 * A key is 32 random bytes, written as base64url; its keyId is the first 8 hex
 * characters of SHA-256(key bytes), so a wrong key is detected, not guessed.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
const chatEnvelope = /^enc1\.([0-9a-f]{8})\.([A-Za-z0-9_-]+)$/;
const ivBytes = 12;

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  try {
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** A fresh random 256-bit key, base64url encoded. */
export function generateKey(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

/** Whether `key` is a base64url encoding of exactly 32 bytes. */
export function isValidKey(key: string): boolean {
  return fromBase64Url(key.trim())?.length === 32;
}

export async function keyIdOf(key: string): Promise<string> {
  const bytes = fromBase64Url(key.trim());
  if (!bytes) throw new Error("Not a valid key.");
  const hash = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(hash).slice(0, 4)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function importKey(key: string): Promise<CryptoKey> {
  const bytes = fromBase64Url(key.trim());
  if (bytes?.length !== 32) throw new Error("Not a valid key.");
  return crypto.subtle.importKey(
    "raw",
    bytes as BufferSource,
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
}

async function seal(key: string, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(ivBytes));
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await importKey(key),
      textEncoder.encode(plain),
    ),
  );
  const out = new Uint8Array(ivBytes + sealed.length);
  out.set(iv);
  out.set(sealed, ivBytes);
  return toBase64Url(out);
}

async function open(key: string, data: string): Promise<string | null> {
  const bytes = fromBase64Url(data);
  if (!bytes || bytes.length <= ivBytes) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.slice(0, ivBytes) as BufferSource },
      await importKey(key),
      bytes.slice(ivBytes) as BufferSource,
    );
    return textDecoder.decode(plain);
  } catch {
    return null;
  }
}

/** The key id inside a chat envelope, or null when the text is not one. */
export function envelopeKeyId(text: string): string | null {
  return chatEnvelope.exec(text)?.[1] ?? null;
}

export async function encryptText(key: string, plain: string): Promise<string> {
  return `enc1.${await keyIdOf(key)}.${await seal(key, plain)}`;
}

/** The plaintext, or null when the key is wrong or the envelope is damaged. */
export async function decryptText(
  key: string,
  text: string,
): Promise<string | null> {
  const match = chatEnvelope.exec(text);
  if (!match || match[1] !== (await keyIdOf(key))) return null;
  return open(key, match[2]!);
}

export async function encryptJson(
  key: string,
  value: unknown,
): Promise<{ enc: "1"; kid: string; ct: string }> {
  return {
    enc: "1",
    kid: await keyIdOf(key),
    ct: await seal(key, JSON.stringify(value)),
  };
}

export async function decryptJson(
  key: string,
  envelope: { kid: string; ct: string },
): Promise<unknown> {
  if (envelope.kid !== (await keyIdOf(key))) return null;
  const plain = await open(key, envelope.ct);
  return plain === null ? null : (JSON.parse(plain) as unknown);
}
