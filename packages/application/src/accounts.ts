import type {
  Account,
  AccountRole,
  AccountSession,
  AccountSessionKind,
  SignupLink,
} from "@hub/domain";
import { isAccountRole } from "@hub/domain";
import { InputError } from "./errors.js";
import type { AuditService } from "./audit.js";
import type { CredentialSecrets } from "./credentials.js";
import { normalizeUuid } from "./uuid.js";

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, stored: string): Promise<boolean>;
}

export interface AccountLoginRecord {
  readonly account: Account;
  readonly passwordHash: string;
  readonly lockedUntil: Date | null;
}

export interface NewAccountSession {
  readonly accountId: string;
  readonly verifier: Uint8Array;
  readonly csrfToken: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly kind: AccountSessionKind;
  readonly label: string | null;
}

export interface AccountSessionRecord {
  readonly session: AccountSession;
  readonly verifier: Uint8Array;
  readonly account: Account;
}

export interface LockoutPolicy {
  readonly maxAttempts: number;
  readonly lockMs: number;
}

export interface NewSignupLink {
  readonly verifier: Uint8Array;
  readonly label: string | null;
  readonly createdBy: string;
  readonly maxUses: number;
  readonly expiresAt: Date;
}

export interface NewPersonalInvite {
  readonly accountId: string;
  readonly verifier: Uint8Array;
  readonly label: string | null;
  /** People the member may bring in: used invites plus open ones. */
  readonly limit: number;
  readonly at: Date;
  readonly expiresAt: Date;
}

/** A link as an admin sees it, with who made it. */
export interface SignupLinkView extends SignupLink {
  readonly createdByName: string | null;
}

export interface SignupLinkRecord {
  readonly link: SignupLink;
  readonly verifier: Uint8Array;
}

export type SignUpResult =
  | { readonly status: "ok"; readonly account: Account }
  | { readonly status: "link_invalid" }
  | { readonly status: "username_taken" };

/** Who Google says signed in; `subject` is its stable id for the person. */
export interface GoogleIdentityInput {
  readonly subject: string;
  readonly email: string | null;
}

export type IdentitySignUpResult =
  | { readonly status: "ok"; readonly account: Account }
  | { readonly status: "identity_taken" }
  | { readonly status: "username_taken" };

/** `app`: a native app signs in, so the session is an app session. */
export interface LoginContext {
  readonly ip?: string;
  readonly app?: { readonly label?: string | undefined };
}

export type GoogleSignInResult =
  | { readonly status: "ok"; readonly login: AccountLogin }
  /** Nobody has this Google account yet: sign up with the ticket. */
  | { readonly status: "new"; readonly ticket: string }
  /** The account is suspended. */
  | { readonly status: "refused" };

export interface AccountRepository {
  /** Returns null when the username is taken. */
  createAccount(
    username: string,
    passwordHash: string,
    role: AccountRole,
  ): Promise<Account | null>;
  findByUsername(username: string): Promise<Account | null>;
  /** Newest first. */
  list(limit: number): Promise<Account[]>;
  /** Null when no such account. */
  setRole(username: string, role: AccountRole): Promise<Account | null>;
  findForLogin(username: string): Promise<AccountLoginRecord | null>;
  /** Counts a failure unless the account is already locked; may start a lock. */
  recordLoginFailure(
    id: string,
    at: Date,
    policy: LockoutPolicy,
  ): Promise<void>;
  recordLoginSuccess(id: string): Promise<void>;
  /** Replaces the password, clears the lockout, and revokes every session. */
  setPassword(
    username: string,
    passwordHash: string,
    at: Date,
  ): Promise<boolean>;
  findById(id: string): Promise<Account | null>;
  createResetLink(input: {
    accountId: string;
    verifier: Uint8Array;
    createdBy: string;
    expiresAt: Date;
  }): Promise<{ id: string; expiresAt: Date }>;
  findResetLink(id: string): Promise<ResetLinkRecord | null>;
  /**
   * One statement: the link is spent only if the password really changes
   * (link unused and unexpired, account active). Also clears any lockout and
   * ends every session. Returns the account, or null when nothing changed.
   */
  useResetLink(input: {
    linkId: string;
    passwordHash: string;
    at: Date;
  }): Promise<Account | null>;
  createSession(input: NewAccountSession): Promise<AccountSession>;
  findSession(id: string): Promise<AccountSessionRecord | null>;
  /** May skip the write when the last recorded activity is recent. */
  touchSession(id: string, at: Date): Promise<void>;
  revokeSession(id: string, at: Date): Promise<boolean>;
  /** The account's unrevoked, unexpired sessions of one kind, newest first. */
  listSessions(
    accountId: string,
    kind: AccountSessionKind,
    at: Date,
    limit: number,
  ): Promise<AccountSession[]>;
  /** Revokes one of the account's sessions of that kind; false if none. */
  revokeOwnedSession(
    accountId: string,
    id: string,
    kind: AccountSessionKind,
    at: Date,
  ): Promise<boolean>;
  /**
   * Says which of the account's active devices an app session runs on. False
   * when the session or an active own device doesn't exist.
   */
  linkSessionDevice(
    accountId: string,
    sessionId: string,
    deviceId: string,
  ): Promise<boolean>;
  createSignupLink(input: NewSignupLink): Promise<SignupLink>;
  /** Null when the member's limit is reached. Drops their dead unused ones. */
  createPersonalInvite(input: NewPersonalInvite): Promise<SignupLink | null>;
  /** The member's own invites, newest first. */
  listPersonalInvites(accountId: string): Promise<SignupLink[]>;
  /** False when it isn't theirs; repeats are no-ops. */
  revokePersonalInvite(
    accountId: string,
    id: string,
    at: Date,
  ): Promise<boolean>;
  /** Newest first; never exposes verifiers. */
  listSignupLinks(limit: number): Promise<SignupLinkView[]>;
  findSignupLink(id: string): Promise<SignupLinkRecord | null>;
  /** False when the link doesn't exist; repeats are no-ops. */
  revokeSignupLink(id: string, at: Date): Promise<boolean>;
  /**
   * Creates a user account and uses up one signup, in one statement, so a
   * taken username never burns an invitation. The link must still be unused,
   * unexpired and unrevoked at `at`, and a member's own invitation also needs
   * that member to be active.
   */
  signUp(input: {
    linkId: string;
    username: string;
    passwordHash: string;
    at: Date;
  }): Promise<SignUpResult>;
  findByIdentity(provider: "google", subject: string): Promise<Account | null>;
  /** Creates a user account with its identity, both or neither. */
  signUpWithIdentity(input: {
    provider: "google";
    subject: string;
    username: string;
    passwordHash: string;
  }): Promise<IdentitySignUpResult>;
}

export interface ResetLinkRecord {
  readonly id: string;
  readonly accountId: string;
  readonly verifier: Uint8Array;
  readonly expiresAt: Date;
  readonly usedAt: Date | null;
}

export interface AccountLogin {
  readonly account: Account;
  readonly session: AccountSession;
  readonly token: string;
}

export interface AuthenticatedAccount {
  readonly account: Account;
  readonly session: AccountSession;
}

export class AccountInputError extends InputError {}

export const accountSessionTtlMs = 8 * 60 * 60 * 1000;
export const accountIdleTimeoutMs = 30 * 60 * 1000;
/** App sessions (bearer, no CSRF): long-lived, ended by disuse or revocation. */
export const appSessionTtlMs = 365 * 24 * 60 * 60 * 1000;
export const appIdleTimeoutMs = 60 * 24 * 60 * 60 * 1000;
export const maxAppSessionsListed = 100;
export const lockoutPolicy: LockoutPolicy = {
  maxAttempts: 5,
  lockMs: 15 * 60 * 1000,
};
export const minPasswordLength = 12;
export const maxPasswordLength = 128;

const usernamePattern = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const tokenPattern = /^hubs_([0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/;

export const maxAppLabelLength = 60;

/** An app's name for itself: optional, 1-60 characters, no control characters. */
/** Undefined for a browser sign-in. A bad label is an input error. */
function appOf(context: LoginContext): { label: string | null } | undefined {
  return context.app && { label: validateAppLabel(context.app.label) };
}

function validateAppLabel(label: string | undefined): string | null {
  if (label === undefined) return null;
  const clean = label.trim();
  if (
    clean.length === 0 ||
    Array.from(clean).length > maxAppLabelLength ||
    /\p{Cc}/u.test(clean)
  ) {
    throw new AccountInputError(
      `App label must be 1 to ${maxAppLabelLength} characters without control characters.`,
    );
  }
  return clean;
}

export function normalizeUsername(value: string): string | null {
  const username = value.trim().toLowerCase();
  return usernamePattern.test(username) ? username : null;
}

function validatePassword(password: string): void {
  const length = Array.from(password).length;
  if (length < minPasswordLength || length > maxPasswordLength) {
    throw new AccountInputError(
      `Password must be ${minPasswordLength} to ${maxPasswordLength} characters.`,
    );
  }
}

export const defaultSignupTtlDays = 7;
export const maxSignupTtlDays = 90;
export const maxSignupUses = 1000;
export const defaultAccountListLimit = 200;
export const maxAccountListLimit = 500;
const signupLinkListLimit = 200;

// Same selector-plus-secret shape as device and session tokens.
const inviteTokenPattern = /^hubi_([0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/;
const resetTokenPattern = /^hubr_([0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/;
export const resetLinkTtlHours = 24;
const dayMs = 24 * 60 * 60 * 1000;

function inviteToken(linkId: string, secret: string): string {
  return `hubi_${linkId.replaceAll("-", "")}.${secret}`;
}

function inviteLabel(value: string | undefined): string | null {
  const label = value?.trim() ?? "";
  if (Array.from(label).length > 60 || /\p{Cc}/u.test(label)) {
    throw new AccountInputError(
      "Label must be at most 60 characters without control characters.",
    );
  }
  return label === "" ? null : label;
}

export const googleTicketTtlMs = 15 * 60 * 1000;
const googleTicketPattern = /^([A-Za-z0-9_-]{1,1000})\.([A-Za-z0-9_-]{43})$/;

/** A username to start from: the email's name part, made to fit the rules. */
function suggestUsername(email: string | null): string {
  const name = (email?.split("@")[0] ?? "")
    .toLowerCase()
    .replace(/\+.*$/, "")
    .replace(/[^a-z0-9._-]/g, "")
    .replace(/^[._-]+/, "")
    .slice(0, 32);
  return normalizeUsername(name) ?? "";
}

function formatUuid(hex: string): string {
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

export class AccountService {
  private dummyHash: Promise<string> | undefined;

  /** Invite creation per member runs one at a time, so the limit holds. */
  private readonly inviting = new Map<string, Promise<unknown>>();

  constructor(
    private readonly accounts: AccountRepository,
    private readonly hasher: PasswordHasher,
    private readonly secrets: CredentialSecrets,
    private readonly now: () => Date = () => new Date(),
    private readonly audit?: Pick<AuditService, "record">,
  ) {}

  /** Operator path: any role. Self-service signup always makes a user. */
  async createAccount(
    username: string,
    password: string,
    role: AccountRole = "user",
  ): Promise<Account> {
    const name = this.validateUsername(username);
    validatePassword(password);
    if (!isAccountRole(role)) {
      throw new AccountInputError("Role must be user or admin.");
    }
    const account = await this.accounts.createAccount(
      name,
      await this.hasher.hash(password),
      role,
    );
    if (!account) throw new AccountInputError("Username is already taken.");
    return account;
  }

  /** Operator path: the only way to grant or remove admin. Null if unknown. */
  async setRole(username: string, role: string): Promise<Account | null> {
    const name = normalizeUsername(username);
    if (!name) throw new AccountInputError("Unknown or invalid username.");
    if (!isAccountRole(role)) {
      throw new AccountInputError("Role must be user or admin.");
    }
    return this.accounts.setRole(name, role);
  }

  /** Operator path: looks an account up by username. */
  async findByUsername(username: string): Promise<Account | null> {
    const name = normalizeUsername(username);
    return name ? this.accounts.findByUsername(name) : null;
  }

  async list(limit = defaultAccountListLimit): Promise<Account[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > maxAccountListLimit) {
      throw new AccountInputError(`Limit must be 1 to ${maxAccountListLimit}.`);
    }
    return this.accounts.list(limit);
  }

  /** Revokes every session of that account and clears any lockout. */
  async setPassword(username: string, password: string): Promise<boolean> {
    const name = normalizeUsername(username);
    if (!name) throw new AccountInputError("Unknown or invalid username.");
    validatePassword(password);
    return this.accounts.setPassword(
      name,
      await this.hasher.hash(password),
      this.now(),
    );
  }

  /** Returns null for every failure so callers cannot tell the causes apart. */
  async login(
    username: string,
    password: string,
    context: LoginContext = {},
  ): Promise<AccountLogin | null> {
    // A bad label is the caller's mistake, not a failed sign-in.
    const app = appOf(context);
    const name = normalizeUsername(username);
    const record = name ? await this.accounts.findForLogin(name) : null;

    // Always spend one hash verification so timing doesn't reveal usernames.
    const tooLong = Array.from(password).length > maxPasswordLength;
    const passwordOk =
      !tooLong &&
      (await this.hasher.verify(
        password,
        record?.passwordHash ?? (await this.getDummyHash()),
      ));
    // The username is only recorded for an existing account: a typo in the
    // username field may really be a password, which must never be stored.
    if (!record) {
      await this.auditFailure("unknown_user", context.ip);
      return null;
    }

    const now = this.now();
    const locked = record.lockedUntil !== null && record.lockedUntil > now;
    if (!passwordOk) {
      if (!locked) {
        await this.accounts.recordLoginFailure(
          record.account.id,
          now,
          lockoutPolicy,
        );
      }
      await this.auditFailure(
        locked ? "account_locked" : "bad_password",
        context.ip,
        record.account,
      );
      return null;
    }
    if (locked || record.account.status !== "active") {
      await this.auditFailure(
        locked ? "account_locked" : "account_disabled",
        context.ip,
        record.account,
      );
      return null;
    }

    await this.accounts.recordLoginSuccess(record.account.id);
    const login = await this.openSession(record.account, now, app);
    await this.audit?.record({
      action: "account.login.succeeded",
      actorType: "account",
      actorId: record.account.id,
      actorLabel: record.account.username,
      ip: context.ip ?? null,
      ...(context.app && {
        targetType: "session",
        targetId: login.session.id,
        details: { client: "app" },
      }),
    });
    return login;
  }

  private async openSession(
    account: Account,
    now: Date,
    app?: { label: string | null },
  ): Promise<AccountLogin> {
    const secret = this.secrets.generateSecret();
    const session = await this.accounts.createSession({
      accountId: account.id,
      verifier: this.secrets.createVerifier(secret),
      csrfToken: this.secrets.generateSecret(),
      createdAt: now,
      expiresAt: new Date(
        now.getTime() + (app ? appSessionTtlMs : accountSessionTtlMs),
      ),
      kind: app ? "app" : "browser",
      label: app?.label ?? null,
    });
    return {
      account,
      session,
      token: `hubs_${session.id.replaceAll("-", "")}.${secret}`,
    };
  }

  private async auditFailure(
    reason: string,
    ip: string | undefined,
    account?: Account,
  ): Promise<void> {
    await this.audit?.record({
      action: "account.login.failed",
      actorType: account ? "account" : "anonymous",
      actorId: account?.id ?? null,
      actorLabel: account?.username ?? null,
      ip: ip ?? null,
      details: { reason },
    });
  }

  async authenticate(token: string): Promise<AuthenticatedAccount | null> {
    const match = tokenPattern.exec(token);
    if (!match?.[1] || !match[2]) return null;

    const record = await this.accounts.findSession(formatUuid(match[1]));
    if (!record || !this.secrets.verify(match[2], record.verifier)) return null;

    const now = this.now();
    const { session, account } = record;
    if (
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= now.getTime() ||
      now.getTime() - session.lastSeenAt.getTime() >
        (session.kind === "app" ? appIdleTimeoutMs : accountIdleTimeoutMs) ||
      account.status !== "active"
    ) {
      return null;
    }
    await this.accounts.touchSession(session.id, now);
    return { account, session };
  }

  async logout(sessionId: string): Promise<void> {
    await this.accounts.revokeSession(sessionId, this.now());
  }

  /** The account's app sign-ins that still work, newest first. */
  async listAppSessions(accountId: string): Promise<AccountSession[]> {
    const id = normalizeUuid(accountId);
    if (!id) return [];
    const now = this.now();
    const sessions = await this.accounts.listSessions(
      id,
      "app",
      now,
      maxAppSessionsListed,
    );
    return sessions.filter(
      (s) => now.getTime() - s.lastSeenAt.getTime() <= appIdleTimeoutMs,
    );
  }

  /** Ends one of the account's app sign-ins. False when it isn't theirs. */
  async revokeAppSession(
    accountId: string,
    sessionId: string,
  ): Promise<boolean> {
    const owner = normalizeUuid(accountId);
    const id = normalizeUuid(sessionId);
    if (!owner || !id) return false;
    return this.accounts.revokeOwnedSession(owner, id, "app", this.now());
  }

  /**
   * An app says which device it runs as, so disabling that device also ends
   * this session. Only one of the account's own active devices.
   */
  async linkAppSessionDevice(
    auth: AuthenticatedAccount,
    deviceId: string,
  ): Promise<boolean> {
    if (auth.session.kind !== "app") {
      throw new AccountInputError("Only an app sign-in can have a device.");
    }
    const id = normalizeUuid(deviceId);
    if (!id) return false;
    return this.accounts.linkSessionDevice(
      auth.account.id,
      auth.session.id,
      id,
    );
  }

  /**
   * Self-service signup with an invitation. Always a `user`. Returns
   * null when the invitation is unknown, expired, revoked or used up (all
   * look alike); a bad username or password is an input error. The new
   * person is signed in straight away.
   */
  async signUp(
    inviteToken: string,
    username: string,
    password: string,
    context: { ip?: string } = {},
  ): Promise<AccountLogin | null> {
    const match = inviteTokenPattern.exec(inviteToken);
    const name = this.validateUsername(username);
    validatePassword(password);
    const record = match?.[1]
      ? await this.accounts.findSignupLink(formatUuid(match[1]))
      : null;
    const now = this.now();
    if (
      !match?.[2] ||
      !record ||
      !this.secrets.verify(match[2], record.verifier)
    ) {
      return null;
    }
    const result = await this.accounts.signUp({
      linkId: record.link.id,
      username: name,
      passwordHash: await this.hasher.hash(password),
      at: now,
    });
    if (result.status === "link_invalid") return null;
    if (result.status === "username_taken") {
      throw new AccountInputError("Username is already taken.");
    }
    await this.audit?.record({
      action: "account.signed_up",
      actorType: "account",
      actorId: result.account.id,
      actorLabel: result.account.username,
      targetType: "signup_link",
      targetId: record.link.id,
      ip: context.ip ?? null,
    });
    return this.openSession(result.account, now);
  }

  /**
   * Signs in the account that belongs to this Google identity. For a new
   * person it makes a signed, short-lived ticket instead (nothing is stored)
   * that `signUpWithGoogle` accepts. A password lockout doesn't apply: no
   * password is involved.
   */
  async signInWithGoogle(
    identity: GoogleIdentityInput,
    context: LoginContext = {},
  ): Promise<GoogleSignInResult> {
    const app = appOf(context);
    const account = await this.accounts.findByIdentity(
      "google",
      identity.subject,
    );
    const now = this.now();
    if (!account) {
      const payload = Buffer.from(
        JSON.stringify({
          sub: identity.subject,
          name: suggestUsername(identity.email),
          exp: now.getTime() + googleTicketTtlMs,
        }),
      ).toString("base64url");
      const mac = Buffer.from(this.googleTicketMac(payload));
      return {
        status: "new",
        ticket: `${payload}.${mac.toString("base64url")}`,
      };
    }
    if (account.status !== "active") {
      await this.auditFailure("account_disabled", context.ip, account);
      return { status: "refused" };
    }
    const login = await this.openSession(account, now, app);
    await this.audit?.record({
      action: "account.login.succeeded",
      actorType: "account",
      actorId: account.id,
      actorLabel: account.username,
      ip: context.ip ?? null,
      ...(app && { targetType: "session", targetId: login.session.id }),
      details: { method: "google", ...(app && { client: "app" }) },
    });
    return { status: "ok", login };
  }

  /** Null when the ticket is forged, damaged or expired. */
  readGoogleTicket(
    ticket: string,
  ): { subject: string; suggestedUsername: string } | null {
    const match = googleTicketPattern.exec(ticket);
    if (
      !match?.[1] ||
      !match[2] ||
      !this.secrets.verify(
        `google-signup:${match[1]}`,
        Buffer.from(match[2], "base64url"),
      )
    ) {
      return null;
    }
    // Signed by us, so the shape is known.
    const { sub, name, exp } = JSON.parse(
      Buffer.from(match[1], "base64url").toString(),
    ) as { sub: string; name: string; exp: number };
    return exp > this.now().getTime()
      ? { subject: sub, suggestedUsername: name }
      : null;
  }

  /**
   * Finishes a Google sign-up. Always a `user`. Null for a bad ticket; a bad
   * or taken username is an input error and the ticket stays usable. Sent
   * twice, the second one just signs in (`created` false).
   */
  async signUpWithGoogle(
    ticket: string,
    username: string,
    context: LoginContext = {},
  ): Promise<{ login: AccountLogin; created: boolean } | null> {
    const app = appOf(context);
    const found = this.readGoogleTicket(ticket);
    if (!found) return null;
    const name = this.validateUsername(username);
    const result = await this.accounts.signUpWithIdentity({
      provider: "google",
      subject: found.subject,
      username: name,
      // No password: the hash of a secret nobody has. Password sign-in then
      // fails like any wrong password, and a reset link can set a real one.
      passwordHash: await this.hasher.hash(this.secrets.generateSecret()),
    });
    if (result.status === "username_taken") {
      throw new AccountInputError("Username is already taken.");
    }
    if (result.status === "identity_taken") {
      const again = await this.signInWithGoogle(
        { subject: found.subject, email: null },
        context,
      );
      return again.status === "ok"
        ? { login: again.login, created: false }
        : null;
    }
    await this.audit?.record({
      action: "account.signed_up",
      actorType: "account",
      actorId: result.account.id,
      actorLabel: result.account.username,
      ip: context.ip ?? null,
      details: { method: "google", ...(app && { client: "app" }) },
    });
    return {
      login: await this.openSession(result.account, this.now(), app),
      created: true,
    };
  }

  // The prefix keeps a ticket's MAC apart from every other verifier.
  private googleTicketMac(payload: string): Uint8Array {
    return this.secrets.createVerifier(`google-signup:${payload}`);
  }

  /**
   * Admin path: a one-time link for a user to choose a new password. The
   * token is shown once. Admins are reset from the command line.
   */
  async createResetLink(
    adminId: string,
    accountId: string,
  ): Promise<{ token: string; expiresAt: Date; username: string }> {
    const creator = normalizeUuid(adminId);
    const id = normalizeUuid(accountId);
    const target = id ? await this.accounts.findById(id) : null;
    if (!creator || !target) throw new AccountInputError("Account not found.");
    if (target.role !== "user") {
      throw new AccountInputError(
        "Admin passwords are reset from the command line.",
      );
    }
    const secret = this.secrets.generateSecret();
    const link = await this.accounts.createResetLink({
      accountId: target.id,
      verifier: this.secrets.createVerifier(secret),
      createdBy: creator,
      expiresAt: new Date(this.now().getTime() + resetLinkTtlHours * 3_600_000),
    });
    return {
      token: `hubr_${link.id.replaceAll("-", "")}.${secret}`,
      expiresAt: link.expiresAt,
      username: target.username,
    };
  }

  /**
   * Spends a reset link. Null for every bad, used or expired link (they look
   * alike); a weak password is an input error and leaves the link usable.
   */
  async resetPassword(
    token: string,
    password: string,
    context: { ip?: string } = {},
  ): Promise<Account | null> {
    const match = resetTokenPattern.exec(token);
    validatePassword(password);
    const record = match?.[1]
      ? await this.accounts.findResetLink(formatUuid(match[1]))
      : null;
    const now = this.now();
    if (
      !match?.[2] ||
      !record ||
      record.usedAt !== null ||
      record.expiresAt.getTime() <= now.getTime() ||
      !this.secrets.verify(match[2], record.verifier)
    ) {
      return null;
    }
    const account = await this.accounts.useResetLink({
      linkId: record.id,
      passwordHash: await this.hasher.hash(password),
      at: now,
    });
    if (!account) return null;
    await this.audit?.record({
      action: "account.password_reset",
      actorType: "account",
      actorId: account.id,
      actorLabel: account.username,
      targetType: "account",
      targetId: account.id,
      targetLabel: account.username,
      ip: context.ip ?? null,
    });
    return account;
  }

  /** The returned token is the only time the invitation secret is available. */
  async createSignupLink(
    createdBy: string,
    input: { label?: string; maxUses?: number; ttlDays?: number } = {},
  ): Promise<{ link: SignupLink; token: string }> {
    const creator = normalizeUuid(createdBy);
    if (!creator) throw new AccountInputError("Account ID must be a UUID.");
    const maxUses = input.maxUses ?? 1;
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > maxSignupUses) {
      throw new AccountInputError(
        `Uses must be a whole number from 1 to ${maxSignupUses}.`,
      );
    }
    const ttlDays = input.ttlDays ?? defaultSignupTtlDays;
    if (
      !Number.isInteger(ttlDays) ||
      ttlDays < 1 ||
      ttlDays > maxSignupTtlDays
    ) {
      throw new AccountInputError(
        `Lifetime must be 1 to ${maxSignupTtlDays} days.`,
      );
    }
    const label = inviteLabel(input.label);
    const secret = this.secrets.generateSecret();
    const link = await this.accounts.createSignupLink({
      verifier: this.secrets.createVerifier(secret),
      label,
      createdBy: creator,
      maxUses,
      expiresAt: new Date(this.now().getTime() + ttlDays * dayMs),
    });
    return { link, token: inviteToken(link.id, secret) };
  }

  /**
   * A member's own invitation: one use, 7 days. Null when `limit` people are
   * already invited. The token is only available here.
   */
  async createPersonalInvite(
    accountId: string,
    limit: number,
    input: { label?: string } = {},
  ): Promise<{ link: SignupLink; token: string } | null> {
    const label = inviteLabel(input.label);
    const secret = this.secrets.generateSecret();
    const create = () => {
      const at = this.now();
      return this.accounts.createPersonalInvite({
        accountId,
        verifier: this.secrets.createVerifier(secret),
        label,
        limit,
        at,
        expiresAt: new Date(at.getTime() + defaultSignupTtlDays * dayMs),
      });
    };
    const turn = (this.inviting.get(accountId) ?? Promise.resolve()).then(
      create,
      create,
    );
    this.inviting.set(accountId, turn);
    try {
      const link = await turn;
      return link && { link, token: inviteToken(link.id, secret) };
    } finally {
      if (this.inviting.get(accountId) === turn) {
        this.inviting.delete(accountId);
      }
    }
  }

  /** The member's invites, and how many more people they may invite. */
  async listPersonalInvites(
    accountId: string,
    limit: number,
  ): Promise<{ links: SignupLink[]; remaining: number }> {
    const links = await this.accounts.listPersonalInvites(accountId);
    const now = this.now();
    // Same rule as the repository: a dead invite nobody used costs nothing.
    const spent = links.filter(
      (l) => l.useCount > 0 || (l.revokedAt === null && l.expiresAt > now),
    ).length;
    return { links, remaining: Math.max(0, limit - spent) };
  }

  async revokePersonalInvite(accountId: string, id: string): Promise<boolean> {
    const linkId = normalizeUuid(id);
    return linkId
      ? this.accounts.revokePersonalInvite(accountId, linkId, this.now())
      : false;
  }

  async listSignupLinks(): Promise<SignupLinkView[]> {
    return this.accounts.listSignupLinks(signupLinkListLimit);
  }

  /** False when the link doesn't exist. */
  async revokeSignupLink(id: string): Promise<boolean> {
    const linkId = normalizeUuid(id);
    return linkId ? this.accounts.revokeSignupLink(linkId, this.now()) : false;
  }

  private validateUsername(username: string): string {
    const name = normalizeUsername(username);
    if (!name) {
      throw new AccountInputError(
        "Username must be 3 to 32 characters: lowercase letters, digits, '.', '_' or '-', starting with a letter or digit.",
      );
    }
    return name;
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hasher.hash("dummy-password-for-timing");
    return this.dummyHash;
  }
}
