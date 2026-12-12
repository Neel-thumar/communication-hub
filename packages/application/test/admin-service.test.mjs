import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import {
  adminIdleTimeoutMs,
  adminSessionTtlMs,
  AdminAuthService,
  AdminInputError,
  lockoutPolicy,
} from "../dist/index.js";

const start = new Date("2026-12-12T00:00:00Z");
const secretText = "s".repeat(43);
const password = "correct horse battery";

function setup() {
  const state = {
    now: start,
    account: null,
    passwordHash: null,
    failures: 0,
    lockedUntil: null,
    session: null,
    verifier: null,
    verifyCalls: 0,
    hashes: [],
    touches: [],
  };
  const hasher = {
    hash: async (pw) => {
      state.hashes.push(pw);
      return `hash:${pw}`;
    },
    verify: async (pw, stored) => {
      state.verifyCalls += 1;
      return stored === `hash:${pw}`;
    },
  };
  const secrets = {
    generateSecret: () => secretText,
    createVerifier: (s) => Buffer.from(`v:${s}`),
    verify: (s, v) => Buffer.from(`v:${s}`).equals(Buffer.from(v)),
  };
  const repo = {
    async createAccount(username, passwordHash) {
      if (state.account) return null;
      state.account = {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        username,
        status: "active",
        createdAt: state.now,
      };
      state.passwordHash = passwordHash;
      return state.account;
    },
    async findForLogin(username) {
      if (state.account?.username !== username) return null;
      return {
        account: state.account,
        passwordHash: state.passwordHash,
        lockedUntil: state.lockedUntil,
      };
    },
    async recordLoginFailure(_id, at, policy) {
      state.failures += 1;
      if (state.failures >= policy.maxAttempts) {
        state.failures = 0;
        state.lockedUntil = new Date(at.getTime() + policy.lockMs);
      }
    },
    async recordLoginSuccess() {
      state.failures = 0;
      state.lockedUntil = null;
    },
    async setPassword(username, passwordHash, at) {
      if (state.account?.username !== username) return false;
      state.passwordHash = passwordHash;
      state.failures = 0;
      state.lockedUntil = null;
      state.session = state.session && { ...state.session, revokedAt: at };
      return true;
    },
    async createSession(input) {
      state.verifier = input.verifier;
      state.session = {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        adminId: input.adminId,
        csrfToken: input.csrfToken,
        createdAt: input.createdAt,
        expiresAt: input.expiresAt,
        lastSeenAt: input.createdAt,
        revokedAt: null,
      };
      return state.session;
    },
    async findSession(id) {
      if (state.session?.id !== id) return null;
      return {
        session: state.session,
        verifier: state.verifier,
        admin: state.account,
      };
    },
    async touchSession(id, at) {
      state.touches.push([id, at]);
      state.session = { ...state.session, lastSeenAt: at };
    },
    async revokeSession(id, at) {
      if (state.session?.id !== id) return false;
      state.session = { ...state.session, revokedAt: at };
      return true;
    },
  };
  state.audit = [];
  const audit = { record: async (event) => state.audit.push(event) };
  const service = new AdminAuthService(
    repo,
    hasher,
    secrets,
    () => state.now,
    audit,
  );
  return { service, state };
}

test("createAdmin normalizes the username and validates input before hashing", async () => {
  const { service, state } = setup();
  for (const [username, pw] of [
    ["ab", password],
    ["Bad Name", password],
    ["-leading", password],
    ["root", "short"],
    ["root", "x".repeat(129)],
  ]) {
    await assert.rejects(service.createAdmin(username, pw), AdminInputError);
  }
  assert.equal(state.hashes.length, 0);

  const admin = await service.createAdmin("  Root.Admin ", password);
  assert.equal(admin.username, "root.admin");
  assert.equal(state.passwordHash, `hash:${password}`);
  await assert.rejects(service.createAdmin("root.admin", password), /taken/);
});

test("login returns a session token and records nothing sensitive in it", async () => {
  const { service, state } = setup();
  await service.createAdmin("root", password);
  const login = await service.login(" ROOT ", password);
  assert.equal(
    login.token,
    `hubs_${"b".repeat(8)}${"b".repeat(4)}4bbb8bbb${"b".repeat(12)}.${secretText}`,
  );
  assert.equal(login.admin.username, "root");
  assert.equal(login.session.csrfToken, secretText);
  assert.equal(
    login.session.expiresAt.getTime() - start.getTime(),
    adminSessionTtlMs,
  );
  assert.equal(JSON.stringify(login.session).includes("v:"), false);
  assert.ok(state.verifier);
});

test("every login failure is null and still spends a hash verification", async () => {
  const { service, state } = setup();
  await service.createAdmin("root", password);

  for (const [username, pw] of [
    ["root", "wrong password!!"],
    ["nobody", password],
    ["!!", password],
    ["root", "x".repeat(200)],
  ]) {
    const before = state.verifyCalls;
    assert.equal(await service.login(username, pw), null, username);
    if (pw.length <= 128) {
      assert.equal(state.verifyCalls, before + 1, `verify for ${username}`);
    }
  }
  assert.equal(state.session, null);
});

test("repeated failures lock the account, hiding a correct password until it expires", async () => {
  const { service, state } = setup();
  await service.createAdmin("root", password);

  for (let i = 0; i < lockoutPolicy.maxAttempts; i += 1) {
    assert.equal(await service.login("root", "wrong password!!"), null);
  }
  assert.ok(state.lockedUntil);
  assert.equal(await service.login("root", password), null, "locked");

  state.now = new Date(state.lockedUntil.getTime() + 1);
  assert.notEqual(await service.login("root", password), null, "lock expired");
  assert.equal(state.lockedUntil, null);
});

test("a disabled admin cannot log in", async () => {
  const { service, state } = setup();
  await service.createAdmin("root", password);
  state.account = { ...state.account, status: "disabled" };
  assert.equal(await service.login("root", password), null);
});

test("authenticate enforces secret, revocation, expiry, idle timeout, and admin status", async () => {
  const { service, state } = setup();
  await service.createAdmin("root", password);
  const { token } = await service.login("root", password);

  for (const bad of [
    "",
    "hubs_x.y",
    token.slice(0, -1) + "x",
    token.replace("hubs_", "hubt_"),
  ]) {
    assert.equal(await service.authenticate(bad), null, bad);
  }
  assert.notEqual(await service.authenticate(token), null);

  state.now = new Date(start.getTime() + adminIdleTimeoutMs + 1);
  assert.equal(await service.authenticate(token), null, "idle");

  state.now = new Date(start.getTime() + 10 * 60_000);
  assert.notEqual(await service.authenticate(token), null);
  state.now = new Date(start.getTime() + 20 * 60_000);
  assert.notEqual(
    await service.authenticate(token),
    null,
    "activity extends idle",
  );

  state.session = {
    ...state.session,
    lastSeenAt: new Date(start.getTime() + adminSessionTtlMs - 60_000),
  };
  state.now = new Date(start.getTime() + adminSessionTtlMs);
  assert.equal(await service.authenticate(token), null, "absolute expiry");

  state.now = start;
  state.session = { ...state.session, lastSeenAt: start };
  state.account = { ...state.account, status: "disabled" };
  assert.equal(await service.authenticate(token), null, "disabled admin");
  state.account = { ...state.account, status: "active" };
  await service.logout(state.session.id);
  assert.equal(await service.authenticate(token), null, "logged out");
});

test("setPassword replaces the password, clears the lock, and ends sessions", async () => {
  const { service, state } = setup();
  await service.createAdmin("root", password);
  const { token } = await service.login("root", password);
  state.lockedUntil = new Date(start.getTime() + 1e6);

  await assert.rejects(service.setPassword("root", "short"), AdminInputError);
  assert.equal(
    await service.setPassword("ghost", "another long password"),
    false,
  );
  assert.equal(
    await service.setPassword("Root", "another long password"),
    true,
  );
  assert.equal(state.lockedUntil, null);
  assert.equal(await service.authenticate(token), null);
  assert.notEqual(await service.login("root", "another long password"), null);
  assert.equal(await service.login("root", password), null);
});

test("every login outcome is audited with its real reason, but the username only for real accounts", async () => {
  const { service, state } = setup();
  await service.createAdmin("root", password);
  const ip = "203.0.113.7";

  // A typo that is really a password must never be written to the log.
  assert.equal(
    await service.login("my-secret-passphrase", password, { ip }),
    null,
  );
  assert.equal(await service.login("root", "wrong password!!", { ip }), null);
  const ok = await service.login("root", password, { ip });
  assert.ok(ok);

  assert.deepEqual(state.audit, [
    {
      action: "admin.login.failed",
      actorType: "anonymous",
      actorId: null,
      actorLabel: null,
      ip,
      details: { reason: "unknown_user" },
    },
    {
      action: "admin.login.failed",
      actorType: "admin",
      actorId: state.account.id,
      actorLabel: "root",
      ip,
      details: { reason: "bad_password" },
    },
    {
      action: "admin.login.succeeded",
      actorType: "admin",
      actorId: state.account.id,
      actorLabel: "root",
      ip,
    },
  ]);
  assert.equal(
    JSON.stringify(state.audit).includes("my-secret-passphrase"),
    false,
  );
  assert.equal(JSON.stringify(state.audit).includes(password), false);
});

test("locked and disabled accounts are audited as such, even with the right password", async () => {
  const { service, state } = setup();
  await service.createAdmin("root", password);
  for (let i = 0; i < lockoutPolicy.maxAttempts; i += 1) {
    await service.login("root", "wrong password!!");
  }
  state.audit.length = 0;

  assert.equal(await service.login("root", password), null);
  assert.equal(await service.login("root", "wrong password!!"), null);
  assert.deepEqual(
    state.audit.map((e) => e.details.reason),
    ["account_locked", "account_locked"],
  );

  state.lockedUntil = null;
  state.account = { ...state.account, status: "disabled" };
  state.audit.length = 0;
  assert.equal(await service.login("root", password), null);
  assert.deepEqual(
    state.audit.map((e) => e.details.reason),
    ["account_disabled"],
  );
});

test("logging in works without an audit log configured", async () => {
  const state = { sessions: 0 };
  const service = new AdminAuthService(
    {
      createAccount: async (username) => ({
        id: "x",
        username,
        status: "active",
        createdAt: start,
      }),
      findForLogin: async () => ({
        account: {
          id: "x",
          username: "root",
          status: "active",
          createdAt: start,
        },
        passwordHash: `hash:${password}`,
        lockedUntil: null,
      }),
      recordLoginSuccess: async () => {},
      createSession: async (input) => ({
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        ...input,
        lastSeenAt: start,
        revokedAt: null,
      }),
    },
    {
      hash: async (p) => `hash:${p}`,
      verify: async (p, h) => h === `hash:${p}`,
    },
    {
      generateSecret: () => secretText,
      createVerifier: (x) => Buffer.from(x),
      verify: () => true,
    },
    () => start,
  );
  assert.ok(await service.login("root", password));
  void state;
});
