import assert from "node:assert/strict";
import { test } from "node:test";
import { ScryptPasswordHasher } from "../dist/index.js";

// Low cost keeps the test fast; production uses the default.
const hasher = new ScryptPasswordHasher(2 ** 10);

test("hashes are salted, self-describing, and verify only the right password", async () => {
  const first = await hasher.hash("correct horse battery");
  const second = await hasher.hash("correct horse battery");
  assert.notEqual(first, second);
  assert.match(first, /^scrypt\$1024\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  assert.equal(first.includes("correct horse"), false);

  assert.equal(await hasher.verify("correct horse battery", first), true);
  assert.equal(await hasher.verify("correct horse batterz", first), false);
  assert.equal(await hasher.verify("", first), false);
});

test("equivalent Unicode forms of a password verify the same", async () => {
  const stored = await hasher.hash("caf\u00e9 au lait 123");
  assert.equal(await hasher.verify("cafe\u0301 au lait 123", stored), true);
});

test("a stored hash records its own cost, so parameters can change later", async () => {
  const stored = await new ScryptPasswordHasher(2 ** 11).hash(
    "another password",
  );
  assert.equal(await hasher.verify("another password", stored), true);
});

test("malformed or unsafe stored hashes are rejected instead of throwing", async () => {
  const good = await hasher.hash("pw-for-malformed-test");
  const [, , r, p, salt, key] = good.split("$");
  const bad = [
    "",
    "plain-text",
    "bcrypt$1024$8$1$salt$key",
    `scrypt$1024$8$1$${salt}`,
    `scrypt$1024$8$1$${salt}$${key}$extra`,
    `scrypt$1000$${r}$${p}$${salt}$${key}`,
    `scrypt$512$${r}$${p}$${salt}$${key}`,
    `scrypt$${2 ** 30}$${r}$${p}$${salt}$${key}`,
    `scrypt$1024$0$${p}$${salt}$${key}`,
    `scrypt$1024$${r}$99$${salt}$${key}`,
    `scrypt$1024$${r}$${p}$${salt}$AAAA`,
  ];
  for (const stored of bad) {
    assert.equal(
      await hasher.verify("pw-for-malformed-test", stored),
      false,
      stored,
    );
  }
});
