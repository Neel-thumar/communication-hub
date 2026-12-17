import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import {
  accountIdleTimeoutMs,
  accountSessionTtlMs,
  appIdleTimeoutMs,
  appSessionTtlMs,
  AccountService,
  AccountInputError,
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
    async createAccount(username, passwordHash, role) {
      if (state.account) return null;
      state.account = {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        username,
        role,
        status: "active",
        createdAt: state.now,
      };
      state.passwordHash = passwordHash;
      return state.account;
    },
    async findByUsername(username) {
      return state.account?.username === username ? state.account : null;
    },
    async list() {
      return state.account ? [state.account] : [];
    },
    async setRole(username, role) {
      if (state.account?.username !== username) return null;
      state.account = { ...state.account, role };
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
        accountId: input.accountId,
        csrfToken: input.csrfToken,
        createdAt: input.createdAt,
        expiresAt: input.expiresAt,
        lastSeenAt: input.createdAt,
        revokedAt: null,
        kind: input.kind,
        label: input.label,
      };
      return state.session;
    },
    async listSessions(accountId, kind, at, limit) {
      state.listCalls = [accountId, kind, at, limit];
      const s = state.session;
      return s &&
        s.accountId === accountId &&
        s.kind === kind &&
        !s.revokedAt &&
        s.expiresAt > at
        ? [s]
        : [];
    },
    async revokeOwnedSession(accountId, id, kind, at) {
      const s = state.session;
      if (!s || s.id !== id || s.accountId !== accountId || s.kind !== kind) {
        return false;
      }
      state.session = { ...s, revokedAt: s.revokedAt ?? at };
      return true;
    },
    async findSession(id) {
      if (state.session?.id !== id) return null;
      return {
        session: state.session,
        verifier: state.verifier,
        account: state.account,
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
    async createSignupLink(input) {
      state.linkVerifier = input.verifier;
      state.link = {
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        label: input.label,
        createdBy: input.createdBy,
        maxUses: input.maxUses,
        useCount: 0,
        createdAt: state.now,
        expiresAt: input.expiresAt,
        revokedAt: null,
      };
      return state.link;
    },
    async listSignupLinks() {
      return state.link ? [state.link] : [];
    },
    async findSignupLink(id) {
      if (state.link?.id !== id) return null;
      return { link: state.link, verifier: state.linkVerifier };
    },
    async revokeSignupLink(id, at) {
      if (state.link?.id !== id) return false;
      state.link = { ...state.link, revokedAt: at };
      return true;
    },
    async signUp({ linkId, username, passwordHash, at }) {
      const link = state.link;
      if (
        !link ||
        link.id !== linkId ||
        link.revokedAt ||
        link.expiresAt <= at ||
        link.useCount >= link.maxUses
      ) {
        return { status: "link_invalid" };
      }
      if (state.account?.username === username) {
        return { status: "username_taken" };
      }
      state.link = { ...link, useCount: link.useCount + 1 };
      state.passwordHash = passwordHash;
      state.account = {
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        username,
        role: "user",
        status: "active",
        createdAt: at,
      };
      return { status: "ok", account: state.account };
    },
  };
  state.audit = [];
  const audit = { record: async (event) => state.audit.push(event) };
  const service = new AccountService(
    repo,
    hasher,
    secrets,
    () => state.now,
    audit,
  );
  return { service, state };
}

test("createAccount normalizes the username and validates input before hashing", async () => {
  const { service, state } = setup();
  for (const [username, pw] of [
    ["ab", password],
    ["Bad Name", password],
    ["-leading", password],
    ["root", "short"],
    ["root", "x".repeat(129)],
  ]) {
    await assert.rejects(
      service.createAccount(username, pw),
      AccountInputError,
    );
  }
  assert.equal(state.hashes.length, 0);

  const admin = await service.createAccount("  Root.Admin ", password);
  assert.equal(admin.username, "root.admin");
  assert.equal(state.passwordHash, `hash:${password}`);
  await assert.rejects(service.createAccount("root.admin", password), /taken/);
});

test("login returns a session token and records nothing sensitive in it", async () => {
  const { service, state } = setup();
  await service.createAccount("root", password);
  const login = await service.login(" ROOT ", password);
  assert.equal(
    login.token,
    `hubs_${"b".repeat(8)}${"b".repeat(4)}4bbb8bbb${"b".repeat(12)}.${secretText}`,
  );
  assert.equal(login.account.username, "root");
  assert.equal(login.session.csrfToken, secretText);
  assert.equal(
    login.session.expiresAt.getTime() - start.getTime(),
    accountSessionTtlMs,
  );
  assert.equal(JSON.stringify(login.session).includes("v:"), false);
  assert.ok(state.verifier);
});

test("every login failure is null and still spends a hash verification", async () => {
  const { service, state } = setup();
  await service.createAccount("root", password);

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
  await service.createAccount("root", password);

  for (let i = 0; i < lockoutPolicy.maxAttempts; i += 1) {
    assert.equal(await service.login("root", "wrong password!!"), null);
  }
  assert.ok(state.lockedUntil);
  assert.equal(await service.login("root", password), null, "locked");

  state.now = new Date(state.lockedUntil.getTime() + 1);
  assert.notEqual(await service.login("root", password), null, "lock expired");
  assert.equal(state.lockedUntil, null);
});

test("a disabled account cannot log in", async () => {
  const { service, state } = setup();
  await service.createAccount("root", password);
  state.account = { ...state.account, status: "disabled" };
  assert.equal(await service.login("root", password), null);
});

test("authenticate enforces secret, revocation, expiry, idle timeout, and account status", async () => {
  const { service, state } = setup();
  await service.createAccount("root", password);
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

  state.now = new Date(start.getTime() + accountIdleTimeoutMs + 1);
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
    lastSeenAt: new Date(start.getTime() + accountSessionTtlMs - 60_000),
  };
  state.now = new Date(start.getTime() + accountSessionTtlMs);
  assert.equal(await service.authenticate(token), null, "absolute expiry");

  state.now = start;
  state.session = { ...state.session, lastSeenAt: start };
  state.account = { ...state.account, status: "disabled" };
  assert.equal(await service.authenticate(token), null, "disabled account");
  state.account = { ...state.account, status: "active" };
  await service.logout(state.session.id);
  assert.equal(await service.authenticate(token), null, "logged out");
});

test("setPassword replaces the password, clears the lock, and ends sessions", async () => {
  const { service, state } = setup();
  await service.createAccount("root", password);
  const { token } = await service.login("root", password);
  state.lockedUntil = new Date(start.getTime() + 1e6);

  await assert.rejects(service.setPassword("root", "short"), AccountInputError);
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
  await service.createAccount("root", password);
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
      action: "account.login.failed",
      actorType: "anonymous",
      actorId: null,
      actorLabel: null,
      ip,
      details: { reason: "unknown_user" },
    },
    {
      action: "account.login.failed",
      actorType: "account",
      actorId: state.account.id,
      actorLabel: "root",
      ip,
      details: { reason: "bad_password" },
    },
    {
      action: "account.login.succeeded",
      actorType: "account",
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
  await service.createAccount("root", password);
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
  const service = new AccountService(
    {
      createAccount: async (username) => ({
        id: "x",
        username,
        role: "user",
        status: "active",
        createdAt: start,
      }),
      findForLogin: async () => ({
        account: {
          id: "x",
          username: "root",
          role: "user",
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

test("accounts are users unless the operator says admin; only setRole changes it", async () => {
  const { service, state } = setup();
  const user = await service.createAccount("someone", password);
  assert.equal(user.role, "user");
  assert.equal((await service.setRole("someone", "admin")).role, "admin");
  assert.equal(state.account.role, "admin");
  assert.equal((await service.setRole("someone", "user")).role, "user");
  assert.equal(await service.setRole("ghost", "admin"), null);
  await assert.rejects(service.setRole("someone", "owner"), AccountInputError);
  await assert.rejects(service.setRole("!!", "admin"), AccountInputError);
  await assert.rejects(
    service.createAccount("other", password, "root"),
    AccountInputError,
  );
  assert.equal((await service.findByUsername(" SOMEONE ")).username, "someone");
  assert.equal(await service.findByUsername("ghost"), null);
});

test("account listing bounds its limit", async () => {
  const { service } = setup();
  await service.createAccount("someone", password);
  assert.equal((await service.list()).length, 1);
  for (const limit of [0, 501, 1.5]) {
    await assert.rejects(service.list(limit), AccountInputError);
  }
});

const adminId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

test("signup links validate input and return the invitation secret only once", async () => {
  const { service, state } = setup();
  for (const input of [
    { maxUses: 0 },
    { maxUses: 1001 },
    { maxUses: 1.5 },
    { ttlDays: 0 },
    { ttlDays: 91 },
    { label: "x".repeat(61) },
    { label: "bad\nlabel" },
  ]) {
    await assert.rejects(
      service.createSignupLink(adminId, input),
      AccountInputError,
    );
  }
  await assert.rejects(
    service.createSignupLink("not-a-uuid"),
    AccountInputError,
  );
  assert.equal(state.link, undefined);

  const { link, token } = await service.createSignupLink(adminId, {
    label: "  For Sam ",
    maxUses: 3,
    ttlDays: 2,
  });
  assert.equal(
    token,
    `hubi_${"c".repeat(8)}${"c".repeat(4)}4ccc8ccc${"c".repeat(12)}.${secretText}`,
  );
  assert.equal(link.label, "For Sam");
  assert.equal(link.maxUses, 3);
  assert.equal(link.expiresAt.getTime() - start.getTime(), 2 * 86_400_000);
  assert.equal(JSON.stringify(link).includes(secretText), false);
  assert.equal(
    JSON.stringify(await service.listSignupLinks()).includes(secretText),
    false,
  );
  assert.equal((await service.createSignupLink(adminId)).link.label, null);
});

test("signing up with a valid invitation makes a signed-in user and uses one signup", async () => {
  const { service, state } = setup();
  const { token } = await service.createSignupLink(adminId, { maxUses: 2 });

  const login = await service.signUp(token, " New.Person ", password, {
    ip: "203.0.113.9",
  });
  assert.equal(login.account.username, "new.person");
  assert.equal(login.account.role, "user");
  assert.equal(login.session.accountId, state.account.id);
  assert.match(login.token, /^hubs_/);
  assert.equal(state.passwordHash, `hash:${password}`);
  assert.equal(state.link.useCount, 1);
  assert.deepEqual(state.audit.at(-1), {
    action: "account.signed_up",
    actorType: "account",
    actorId: state.account.id,
    actorLabel: "new.person",
    targetType: "signup_link",
    targetId: state.link.id,
    ip: "203.0.113.9",
  });
  assert.equal(JSON.stringify(state.audit).includes(secretText), false);
});

test("a bad username or password is an input error that never uses the invitation", async () => {
  const { service, state } = setup();
  const { token } = await service.createSignupLink(adminId);
  for (const [name, pw] of [
    ["ab", password],
    ["Bad Name", password],
    ["fine.name", "short"],
  ]) {
    await assert.rejects(service.signUp(token, name, pw), AccountInputError);
  }
  assert.equal(state.link.useCount, 0);
  assert.equal(state.hashes.length, 0);

  // A taken username is also refused without burning the invitation.
  await service.createAccount("taken.name", password);
  state.hashes.length = 0;
  await assert.rejects(service.signUp(token, "taken.name", password), /taken/);
  assert.equal(state.link.useCount, 0);
});

test("every bad invitation is null: malformed, wrong secret, unknown, expired, revoked, used up", async () => {
  const { service, state } = setup();
  const { link, token } = await service.createSignupLink(adminId, {
    maxUses: 1,
    ttlDays: 1,
  });
  const attempt = (t) => service.signUp(t, "someone.new", password);

  for (const bad of [
    "",
    "hubi_x.y",
    token.slice(0, -1) + "x",
    token.replace("hubi_", "hubs_"),
    token.replace("cccccccc", "ffffffff"),
  ]) {
    assert.equal(await attempt(bad), null, bad);
  }
  assert.equal(state.account, null, "nothing was created");

  state.now = new Date(start.getTime() + 2 * 86_400_000);
  assert.equal(await attempt(token), null, "expired");
  state.now = start;

  assert.equal(await service.revokeSignupLink(link.id), true);
  assert.equal(await attempt(token), null, "revoked");
  assert.equal(
    await service.revokeSignupLink("ffffffff-ffff-4fff-8fff-ffffffffffff"),
    false,
  );
  assert.equal(await service.revokeSignupLink("nope"), false);

  const fresh = await service.createSignupLink(adminId, { maxUses: 1 });
  assert.ok(await service.signUp(fresh.token, "first.one", password));
  state.account = null;
  assert.equal(
    await service.signUp(fresh.token, "second.one", password),
    null,
    "used up",
  );
});

test("browser logins make short 'browser' sessions", async () => {
  const { service } = setup();
  await service.createAccount("root", password);
  const login = await service.login("root", password);
  assert.equal(login.session.kind, "browser");
  assert.equal(login.session.label, null);
});

test("app logins make long 'app' sessions with their own idle rule", async () => {
  const { service, state } = setup();
  await service.createAccount("root", password);
  const login = await service.login("root", password, {
    ip: "203.0.113.9",
    app: { label: "  Pixel 8  " },
  });
  assert.equal(login.session.kind, "app");
  assert.equal(login.session.label, "Pixel 8");
  assert.match(login.token, /^hubs_/);
  assert.equal(
    login.session.expiresAt.getTime() - start.getTime(),
    appSessionTtlMs,
  );
  const ok = state.audit.at(-1);
  assert.equal(ok.action, "account.login.succeeded");
  assert.deepEqual(ok.details, { client: "app" });
  assert.equal(JSON.stringify(state.audit).includes(secretText), false);

  // Well past the browser idle limit, still inside the app's.
  state.now = new Date(start.getTime() + accountIdleTimeoutMs * 10);
  assert.notEqual(await service.authenticate(login.token), null);
  state.now = new Date(state.now.getTime() + appIdleTimeoutMs + 1);
  assert.equal(await service.authenticate(login.token), null, "idle app");
});

test("an app label is optional but must be sensible", async () => {
  const { service, state } = setup();
  await service.createAccount("root", password);
  for (const label of ["", "   ", "x".repeat(61), "bad\nlabel"]) {
    await assert.rejects(
      service.login("root", password, { app: { label } }),
      AccountInputError,
      JSON.stringify(label),
    );
  }
  assert.equal(state.session, null, "no session for a bad label");
  const login = await service.login("root", password, { app: {} });
  assert.equal(login.session.label, null);
  assert.equal(login.session.kind, "app");
});

test("app sessions are listed and revoked only for their own account", async () => {
  const { service, state } = setup();
  await service.createAccount("root", password);
  const login = await service.login("root", password, { app: {} });
  const accountId = login.account.id;

  const listed = await service.listAppSessions(accountId);
  assert.deepEqual(
    listed.map((s) => s.id),
    [login.session.id],
  );
  assert.equal(state.listCalls[1], "app");
  assert.deepEqual(await service.listAppSessions("not-a-uuid"), []);

  // Idle-expired sessions are not listed.
  state.now = new Date(start.getTime() + appIdleTimeoutMs + 1);
  assert.deepEqual(await service.listAppSessions(accountId), []);
  state.now = start;

  const stranger = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  assert.equal(
    await service.revokeAppSession(stranger, login.session.id),
    false,
  );
  assert.equal(await service.revokeAppSession(accountId, "nope"), false);
  assert.equal(
    await service.revokeAppSession(accountId, login.session.id),
    true,
  );
  assert.equal(await service.authenticate(login.token), null);
});

test("a browser session cannot be revoked as an app session", async () => {
  const { service } = setup();
  await service.createAccount("root", password);
  const login = await service.login("root", password);
  assert.equal(
    await service.revokeAppSession(login.account.id, login.session.id),
    false,
  );
  assert.notEqual(await service.authenticate(login.token), null);
});
