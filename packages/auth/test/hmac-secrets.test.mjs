import assert from "node:assert/strict";
import { test } from "node:test";
import { HmacCredentialSecrets } from "../dist/index.js";

const pepper = "p".repeat(32);

test("secrets are URL-safe, unique, and verified only against their own verifier", () => {
  const secrets = new HmacCredentialSecrets(pepper);
  const first = secrets.generateSecret();
  const second = secrets.generateSecret();
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);

  const verifier = secrets.createVerifier(first);
  assert.equal(verifier.length, 32);
  assert.equal(secrets.verify(first, verifier), true);
  assert.equal(secrets.verify(second, verifier), false);
  assert.equal(secrets.verify(first, verifier.subarray(0, 31)), false);
});

test("a different pepper cannot verify and short peppers are rejected", () => {
  const secrets = new HmacCredentialSecrets(pepper);
  const secret = secrets.generateSecret();
  const other = new HmacCredentialSecrets("q".repeat(32));
  assert.equal(other.verify(secret, secrets.createVerifier(secret)), false);
  assert.throws(() => new HmacCredentialSecrets("short"), /at least 32/);
});
