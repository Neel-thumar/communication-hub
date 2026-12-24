import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import {
  createPostgresPool,
  PostgresAccountRepository,
  PostgresDeviceRepository,
  PostgresPlatformRepository,
} from "../dist/index.js";

const policy = { maxAttempts: 3, lockMs: 60_000 };

async function inRolledBackTransaction(run) {
  assert.ok(
    process.env.DATABASE_URL,
    "DATABASE_URL is required for integration tests",
  );
  const pool = createPostgresPool(process.env.DATABASE_URL);
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await run(client);
    } finally {
      try {
        await client.query("ROLLBACK");
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.end();
  }
}

test("accounts enforce unique usernames and lock out after repeated failures", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const name = `it-${randomUUID().slice(0, 8)}`;

    const account = await accounts.createAccount(name, "hash-1", "user");
    assert.equal(account.username, name);
    assert.equal(account.role, "user");
    assert.equal(account.status, "active");
    assert.equal(
      await accounts.createAccount(name, "hash-2", "user"),
      null,
      "duplicate",
    );

    const found = await accounts.findForLogin(name);
    assert.equal(found.passwordHash, "hash-1");
    assert.equal(found.lockedUntil, null);
    assert.equal(await accounts.findForLogin("missing-user"), null);

    const at = new Date("2026-12-12T10:00:00Z");
    await accounts.recordLoginFailure(account.id, at, policy);
    await accounts.recordLoginFailure(account.id, at, policy);
    assert.equal((await accounts.findForLogin(name)).lockedUntil, null);
    await accounts.recordLoginFailure(account.id, at, policy);
    const locked = (await accounts.findForLogin(name)).lockedUntil;
    assert.deepEqual(locked, new Date(at.getTime() + policy.lockMs));

    // Failures during a lock neither extend it nor count toward the next one.
    await accounts.recordLoginFailure(
      account.id,
      new Date(at.getTime() + 1000),
      policy,
    );
    assert.deepEqual((await accounts.findForLogin(name)).lockedUntil, locked);

    await accounts.recordLoginSuccess(account.id);
    assert.equal((await accounts.findForLogin(name)).lockedUntil, null);
    await accounts.recordLoginFailure(account.id, at, policy);
    await accounts.recordLoginFailure(account.id, at, policy);
    assert.equal(
      (await accounts.findForLogin(name)).lockedUntil,
      null,
      "counter was reset",
    );
  }));

test("account sessions are stored, throttled, revoked, and revoked in bulk by setPassword", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const name = `it-${randomUUID().slice(0, 8)}`;
    const account = await accounts.createAccount(name, "hash-1", "user");
    const verifier = Buffer.alloc(32, 9);
    const createdAt = new Date("2026-12-12T10:00:00Z");
    const expiresAt = new Date(createdAt.getTime() + 3_600_000);

    const session = await accounts.createSession({
      accountId: account.id,
      verifier,
      csrfToken: "csrf-value",
      createdAt,
      expiresAt,
    });
    assert.equal(session.csrfToken, "csrf-value");
    assert.deepEqual(session.lastSeenAt, createdAt);
    assert.equal(session.revokedAt, null);
    assert.equal("verifier" in session, false);

    const record = await accounts.findSession(session.id);
    assert.deepEqual(record.session, session);
    assert.ok(Buffer.from(record.verifier).equals(verifier));
    assert.deepEqual(record.account, account);
    assert.equal(await accounts.findSession(randomUUID()), null);

    await accounts.touchSession(
      session.id,
      new Date(createdAt.getTime() + 10_000),
    );
    assert.deepEqual(
      (await accounts.findSession(session.id)).session.lastSeenAt,
      createdAt,
      "throttled",
    );
    const later = new Date(createdAt.getTime() + 120_000);
    await accounts.touchSession(session.id, later);
    assert.deepEqual(
      (await accounts.findSession(session.id)).session.lastSeenAt,
      later,
    );

    const revokedAt = new Date(createdAt.getTime() + 200_000);
    assert.equal(await accounts.revokeSession(session.id, revokedAt), true);
    assert.equal(
      await accounts.revokeSession(
        session.id,
        new Date(revokedAt.getTime() + 1),
      ),
      true,
    );
    assert.deepEqual(
      (await accounts.findSession(session.id)).session.revokedAt,
      revokedAt,
      "first wins",
    );
    assert.equal(await accounts.revokeSession(randomUUID(), revokedAt), false);

    const second = await accounts.createSession({
      accountId: account.id,
      verifier,
      csrfToken: "c2",
      createdAt,
      expiresAt,
    });
    const reset = new Date(createdAt.getTime() + 300_000);
    assert.equal(await accounts.setPassword(name, "hash-new", reset), true);
    assert.equal((await accounts.findForLogin(name)).passwordHash, "hash-new");
    assert.deepEqual(
      (await accounts.findSession(second.id)).session.revokedAt,
      reset,
    );
    assert.deepEqual(
      (await accounts.findSession(session.id)).session.revokedAt,
      revokedAt,
      "earlier revocation kept",
    );
    assert.equal(await accounts.setPassword("missing-user", "x", reset), false);
  }));

test("roles are stored, can be changed, and an unknown stored role reads as user", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const name = `it-${randomUUID().slice(0, 8)}`;
    const admin = await accounts.createAccount(name, "h", "admin");
    assert.equal(admin.role, "admin");
    assert.equal((await accounts.findByUsername(name)).role, "admin");
    assert.equal((await accounts.findForLogin(name)).account.role, "admin");
    assert.equal((await accounts.setRole(name, "user")).role, "user");
    assert.equal(await accounts.setRole("missing-user", "admin"), null);
    assert.equal(await accounts.findByUsername("missing-user"), null);
    await assert.rejects(
      client.query("UPDATE public.accounts SET role = 'root' WHERE id = $1", [
        admin.id,
      ]),
      { code: "23514" },
    );
  }));

test("the account list is newest first and bounded", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const a = await accounts.createAccount(
      `it-${randomUUID().slice(0, 8)}`,
      "h",
      "user",
    );
    const b = await accounts.createAccount(
      `it-${randomUUID().slice(0, 8)}`,
      "h",
      "user",
    );
    const ids = (await accounts.list(500)).map((x) => x.id);
    assert.ok(ids.includes(a.id) && ids.includes(b.id));
    assert.equal((await accounts.list(1)).length, 1);
    assert.equal("passwordHash" in (await accounts.list(1))[0], false);
  }));

async function newLink(accounts, overrides = {}) {
  const creator = await accounts.createAccount(
    `it-${randomUUID().slice(0, 8)}`,
    "h",
    "admin",
  );
  const link = await accounts.createSignupLink({
    verifier: Buffer.alloc(32, 7),
    label: "For tests",
    createdBy: creator.id,
    maxUses: 2,
    expiresAt: new Date("2030-01-01T00:00:00Z"),
    ...overrides,
  });
  return { creator, link };
}

const now = new Date("2026-12-13T00:00:00Z");

test("signup links are stored with a verifier that is only returned by findSignupLink", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const { creator, link } = await newLink(accounts);
    assert.equal(link.label, "For tests");
    assert.equal(link.createdBy, creator.id);
    assert.equal(link.useCount, 0);
    assert.equal(link.revokedAt, null);
    assert.equal("verifier" in link, false);

    const found = await accounts.findSignupLink(link.id);
    assert.deepEqual(found.link, link);
    assert.ok(Buffer.from(found.verifier).equals(Buffer.alloc(32, 7)));
    assert.equal(await accounts.findSignupLink(randomUUID()), null);

    const listed = await accounts.listSignupLinks(50);
    assert.ok(listed.some((l) => l.id === link.id));
    assert.equal(
      listed.some((l) => "verifier" in l),
      false,
    );

    assert.equal(await accounts.revokeSignupLink(link.id, now), true);
    assert.equal(
      await accounts.revokeSignupLink(link.id, new Date(now.getTime() + 1)),
      true,
    );
    assert.deepEqual(
      (await accounts.findSignupLink(link.id)).link.revokedAt,
      now,
      "first wins",
    );
    assert.equal(await accounts.revokeSignupLink(randomUUID(), now), false);
  }));

test("signing up creates a user, uses one signup, and records the link", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const { link } = await newLink(accounts, { maxUses: 2 });
    const first = await accounts.signUp({
      linkId: link.id,
      username: `it-${randomUUID().slice(0, 8)}`,
      passwordHash: "ph",
      at: now,
    });
    assert.equal(first.status, "ok");
    assert.equal(first.account.role, "user");
    assert.equal((await accounts.findSignupLink(link.id)).link.useCount, 1);
    const { rows } = await client.query(
      "SELECT invited_via, password_hash FROM public.accounts WHERE id = $1",
      [first.account.id],
    );
    assert.equal(rows[0].invited_via, link.id);
    assert.equal(rows[0].password_hash, "ph");

    const second = await accounts.signUp({
      linkId: link.id,
      username: `it-${randomUUID().slice(0, 8)}`,
      passwordHash: "ph",
      at: now,
    });
    assert.equal(second.status, "ok");
    const third = await accounts.signUp({
      linkId: link.id,
      username: `it-${randomUUID().slice(0, 8)}`,
      passwordHash: "ph",
      at: now,
    });
    assert.deepEqual(third, { status: "link_invalid" }, "used up");
    assert.equal((await accounts.findSignupLink(link.id)).link.useCount, 2);
  }));

test("an expired, revoked or unknown link creates nothing", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const name = () => `it-${randomUUID().slice(0, 8)}`;
    const { link: expiring } = await newLink(accounts, {
      expiresAt: new Date(now.getTime() + 1000),
    });
    const late = new Date(now.getTime() + 1000);
    const attempt = (linkId, at = now) =>
      accounts.signUp({ linkId, username: name(), passwordHash: "ph", at });

    assert.equal((await attempt(expiring.id)).status, "ok");
    assert.deepEqual(
      await attempt(expiring.id, late),
      { status: "link_invalid" },
      "expired at the instant",
    );

    const { link: revoked } = await newLink(accounts);
    await accounts.revokeSignupLink(revoked.id, now);
    assert.deepEqual(await attempt(revoked.id), { status: "link_invalid" });
    assert.deepEqual(await attempt(randomUUID()), { status: "link_invalid" });
    assert.equal((await accounts.findSignupLink(revoked.id)).link.useCount, 0);
  }));

test("a taken username never uses up an invitation,", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const { link } = await newLink(accounts, { maxUses: 1 });
    const taken = `it-${randomUUID().slice(0, 8)}`;
    await accounts.createAccount(taken, "h", "user");

    assert.deepEqual(
      await accounts.signUp({
        linkId: link.id,
        username: taken,
        passwordHash: "ph",
        at: now,
      }),
      { status: "username_taken" },
    );
    assert.equal((await accounts.findSignupLink(link.id)).link.useCount, 0);

    // The one remaining use still works with a free name.
    const ok = await accounts.signUp({
      linkId: link.id,
      username: `it-${randomUUID().slice(0, 8)}`,
      passwordHash: "ph",
      at: now,
    });
    assert.equal(ok.status, "ok");
  }));

test("app sessions keep their kind and label, list per account and kind, and revoke only their own", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const alice = await accounts.createAccount(
      `it-${randomUUID().slice(0, 8)}`,
      "h",
      "user",
    );
    const bob = await accounts.createAccount(
      `it-${randomUUID().slice(0, 8)}`,
      "h",
      "user",
    );
    const at = new Date("2026-12-18T10:00:00Z");
    const make = (accountId, kind, label, offsetMs = 0, ttlMs = 86_400_000) =>
      accounts.createSession({
        accountId,
        verifier: Buffer.alloc(32, 7),
        csrfToken: "csrf",
        createdAt: new Date(at.getTime() + offsetMs),
        expiresAt: new Date(at.getTime() + offsetMs + ttlMs),
        kind,
        label,
      });

    const browser = await make(alice.id, "browser", null);
    const old = await make(alice.id, "app", "Old phone", 1000);
    const phone = await make(alice.id, "app", "Pixel 8", 2000);
    const expired = await make(alice.id, "app", null, 3000, 1);
    const bobs = await make(bob.id, "app", "Bob");
    assert.equal(browser.kind, "browser");
    assert.equal(phone.kind, "app");
    assert.equal(phone.label, "Pixel 8");
    assert.deepEqual((await accounts.findSession(phone.id)).session, phone);

    const now = new Date(at.getTime() + 60_000);
    const listed = await accounts.listSessions(alice.id, "app", now, 10);
    assert.deepEqual(
      listed.map((s) => s.id),
      [phone.id, old.id],
      "newest first, no expired, no browser",
    );
    assert.equal(
      listed.some((s) => s.id === expired.id),
      false,
    );
    assert.deepEqual(
      (await accounts.listSessions(alice.id, "app", now, 1)).map((s) => s.id),
      [phone.id],
    );

    // Bob cannot revoke Alice's, and a browser session is not an app one.
    assert.equal(
      await accounts.revokeOwnedSession(bob.id, phone.id, "app", now),
      false,
    );
    assert.equal(
      await accounts.revokeOwnedSession(alice.id, browser.id, "app", now),
      false,
    );
    assert.equal(
      (await accounts.findSession(browser.id)).session.revokedAt,
      null,
    );
    assert.equal(
      await accounts.revokeOwnedSession(alice.id, old.id, "app", now),
      true,
    );
    assert.deepEqual(
      (await accounts.listSessions(alice.id, "app", now, 10)).map((s) => s.id),
      [phone.id],
    );
    assert.deepEqual(
      (await accounts.listSessions(bob.id, "app", now, 10)).map((s) => s.id),
      [bobs.id],
    );

    // setPassword ends app sessions too.
    await accounts.setPassword(alice.username, "h2", now);
    assert.deepEqual(await accounts.listSessions(alice.id, "app", now, 10), []);

    await assert.rejects(make(alice.id, "robot", null), /check/i);
  }));

test("disabling a device ends only the app sessions linked to it", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const devices = new PostgresDeviceRepository(client);
    const make = () =>
      accounts.createAccount(`it-${randomUUID().slice(0, 8)}`, "h", "user");
    const [alice, bob] = [await make(), await make()];
    const at = new Date();
    const open = (accountId, kind = "app") =>
      accounts.createSession({
        accountId,
        verifier: Buffer.alloc(32, 1),
        csrfToken: "c".repeat(43),
        createdAt: at,
        expiresAt: new Date(at.getTime() + 86_400_000),
        kind,
        label: kind === "app" ? "Pixel" : null,
      });
    // Two phones with the same name, the case the app could not tell apart.
    const lost = await devices.create(alice.id, "Pixel");
    const kept = await devices.create(alice.id, "Pixel");
    const [lostS, keptS, freeS] = [
      await open(alice.id),
      await open(alice.id),
      await open(alice.id),
    ];
    const browser = await open(alice.id, "browser");
    const bobs = await open(bob.id);
    const link = (owner, s, d) => accounts.linkSessionDevice(owner, s.id, d.id);
    assert.equal(await link(alice.id, lostS, lost), true);
    assert.equal(await link(alice.id, keptS, kept), true);
    assert.equal(await link(alice.id, browser, lost), false, "browser");
    assert.equal(await link(bob.id, bobs, lost), false, "other's device");
    assert.equal(await link(bob.id, lostS, lost), false, "other's session");
    assert.equal(
      (await accounts.findSession(lostS.id)).session.deviceId,
      lost.id,
    );

    const ended = async (s) =>
      (await accounts.findSession(s.id)).session.revokedAt !== null;
    assert.equal(await devices.disable(bob.id, lost.id), null);
    assert.equal(await ended(lostS), false, "not by another account");
    await devices.update(alice.id, lost.id, { name: "Old" });
    assert.equal(await ended(lostS), false, "a rename ends nothing");

    assert.equal((await devices.disable(alice.id, lost.id)).status, "disabled");
    assert.equal(await ended(lostS), true);
    for (const s of [keptS, freeS, browser, bobs]) {
      assert.equal(await ended(s), false);
    }
    assert.equal(await link(alice.id, freeS, lost), false, "disabled device");
    await devices.update(alice.id, lost.id, { status: "active" });
    assert.equal(await ended(lostS), true, "enabling does not bring it back");
    await devices.update(alice.id, kept.id, { status: "disabled" });
    assert.equal(await ended(keptS), true);
  }));

test("member invites keep to the limit and stop with the member", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const platform = new PostgresPlatformRepository(client);
    const name = () => `it-${randomUUID().slice(0, 8)}`;
    const alice = await accounts.createAccount(name(), "h", "user");
    const bob = await accounts.createAccount(name(), "h", "user");
    const at = new Date();
    const later = (days) => new Date(at.getTime() + days * 86_400_000);
    const invite = (when = at, limit = 2) =>
      accounts.createPersonalInvite({
        accountId: alice.id,
        verifier: Buffer.alloc(32, 2),
        label: null,
        limit,
        at: when,
        expiresAt: new Date(when.getTime() + 7 * 86_400_000),
      });
    const join = (link) =>
      accounts.signUp({
        linkId: link.id,
        username: name(),
        passwordHash: "h",
        at,
      });

    assert.equal(await invite(at, 0), null);
    const first = await invite();
    const second = await invite();
    assert.equal(first.personal, true);
    assert.equal(first.maxUses, 1);
    assert.equal(await invite(), null, "limit");
    assert.equal(
      await accounts.revokePersonalInvite(bob.id, first.id, at),
      false,
    );
    assert.deepEqual(await accounts.listPersonalInvites(bob.id), []);

    // Used invites count for good; a revoked unused one frees its place.
    const joined = await join(first);
    assert.equal(joined.status, "ok");
    assert.equal((await join(first)).status, "link_invalid", "one use");
    assert.equal(
      await accounts.revokePersonalInvite(alice.id, second.id, at),
      true,
    );
    const third = await invite();
    assert.ok(third);
    assert.equal(await invite(), null);
    assert.ok(await invite(later(8)), "the expired one no longer counts");
    assert.equal((await accounts.listPersonalInvites(alice.id)).length, 2);

    const fresh = (await accounts.listPersonalInvites(alice.id)).find(
      (l) => l.useCount === 0,
    );
    const seen = (await accounts.listSignupLinks(200)).find(
      (l) => l.id === fresh.id,
    );
    assert.equal(seen.createdByName, alice.username);
    await client.query(
      "UPDATE public.accounts SET status = 'disabled' WHERE id = $1",
      [alice.id],
    );
    assert.equal((await join(fresh)).status, "link_invalid", "suspended");

    // Deleting the member works, keeps who joined, and closes open invites.
    assert.ok(await platform.deleteAccount(alice.id));
    assert.ok(await accounts.findById(joined.account.id));
    const orphan = (await accounts.listSignupLinks(200)).find(
      (l) => l.id === fresh.id,
    );
    assert.equal(orphan.createdBy, null);
    assert.equal(orphan.createdByName, null);
    assert.ok(orphan.revokedAt);
  }));

test("a Google identity makes one account, and goes when the account is deleted", () =>
  inRolledBackTransaction(async (client) => {
    const accounts = new PostgresAccountRepository(client);
    const subject = `it-${randomUUID()}`;
    const name = `it-${randomUUID().slice(0, 8)}`;
    const signUp = (sub, username) =>
      accounts.signUpWithIdentity({
        provider: "google",
        subject: sub,
        username,
        passwordHash: "hash",
      });

    assert.equal(await accounts.findByIdentity("google", subject), null);
    const made = await signUp(subject, name);
    assert.equal(made.status, "ok");
    assert.equal(made.account.role, "user");
    assert.deepEqual(
      await accounts.findByIdentity("google", subject),
      made.account,
    );
    assert.deepEqual(await signUp(subject, `${name}-2`), {
      status: "identity_taken",
    });
    assert.equal(await accounts.findByUsername(`${name}-2`), null);
    assert.deepEqual(await signUp(`${subject}-other`, name), {
      status: "username_taken",
    });
    assert.equal(
      await accounts.findByIdentity("google", `${subject}-other`),
      null,
    );

    const platform = new PostgresPlatformRepository(client);
    assert.ok(await platform.deleteAccount(made.account.id));
    assert.equal(await accounts.findByIdentity("google", subject), null);
    assert.equal((await signUp(subject, name)).status, "ok", "may come back");
  }));

test("two sign-ups racing for one Google identity make one account", async () => {
  const pool = createPostgresPool(process.env.DATABASE_URL);
  const subject = `it-${randomUUID()}`;
  const name = `it-${randomUUID().slice(0, 8)}`;
  try {
    const accounts = new PostgresAccountRepository(pool);
    const results = await Promise.all(
      ["a", "b", "c", "d"].map((end) =>
        accounts.signUpWithIdentity({
          provider: "google",
          subject,
          username: `${name}-${end}`,
          passwordHash: "hash",
        }),
      ),
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [
      "identity_taken",
      "identity_taken",
      "identity_taken",
      "ok",
    ]);
    const { rows } = await pool.query(
      "SELECT count(*)::int AS n FROM accounts WHERE username LIKE $1",
      [`${name}-%`],
    );
    assert.equal(rows[0].n, 1, "the losers left no account behind");
  } finally {
    await pool.query("DELETE FROM accounts WHERE username LIKE $1", [
      `${name}-%`,
    ]);
    await pool.end();
  }
});
