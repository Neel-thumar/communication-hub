import type { AdminAccount, AdminSession } from "@hub/domain";
import { InputError } from "./errors.js";
import type { AuditService } from "./audit.js";
import type { CredentialSecrets } from "./credentials.js";

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, stored: string): Promise<boolean>;
}

export interface AdminLoginRecord {
  readonly account: AdminAccount;
  readonly passwordHash: string;
  readonly lockedUntil: Date | null;
}

export interface NewAdminSession {
  readonly adminId: string;
  readonly verifier: Uint8Array;
  readonly csrfToken: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
}

export interface AdminSessionRecord {
  readonly session: AdminSession;
  readonly verifier: Uint8Array;
  readonly admin: AdminAccount;
}

export interface LockoutPolicy {
  readonly maxAttempts: number;
  readonly lockMs: number;
}

export interface AdminRepository {
  /** Returns null when the username is taken. */
  createAccount(
    username: string,
    passwordHash: string,
  ): Promise<AdminAccount | null>;
  findForLogin(username: string): Promise<AdminLoginRecord | null>;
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
  createSession(input: NewAdminSession): Promise<AdminSession>;
  findSession(id: string): Promise<AdminSessionRecord | null>;
  /** May skip the write when the last recorded activity is recent. */
  touchSession(id: string, at: Date): Promise<void>;
  revokeSession(id: string, at: Date): Promise<boolean>;
}

export interface AdminLogin {
  readonly admin: AdminAccount;
  readonly session: AdminSession;
  readonly token: string;
}

export interface AuthenticatedAdmin {
  readonly admin: AdminAccount;
  readonly session: AdminSession;
}

export class AdminInputError extends InputError {}

export const adminSessionTtlMs = 8 * 60 * 60 * 1000;
export const adminIdleTimeoutMs = 30 * 60 * 1000;
export const lockoutPolicy: LockoutPolicy = {
  maxAttempts: 5,
  lockMs: 15 * 60 * 1000,
};
export const minPasswordLength = 12;
export const maxPasswordLength = 128;

const usernamePattern = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const tokenPattern = /^hubs_([0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/;

export function normalizeUsername(value: string): string | null {
  const username = value.trim().toLowerCase();
  return usernamePattern.test(username) ? username : null;
}

function validatePassword(password: string): void {
  const length = Array.from(password).length;
  if (length < minPasswordLength || length > maxPasswordLength) {
    throw new AdminInputError(
      `Password must be ${minPasswordLength} to ${maxPasswordLength} characters.`,
    );
  }
}

export class AdminAuthService {
  private dummyHash: Promise<string> | undefined;

  constructor(
    private readonly admins: AdminRepository,
    private readonly hasher: PasswordHasher,
    private readonly secrets: CredentialSecrets,
    private readonly now: () => Date = () => new Date(),
    private readonly audit?: Pick<AuditService, "record">,
  ) {}

  async createAdmin(username: string, password: string) {
    const name = normalizeUsername(username);
    if (!name) {
      throw new AdminInputError(
        "Username must be 3 to 32 characters: lowercase letters, digits, '.', '_' or '-', starting with a letter or digit.",
      );
    }
    validatePassword(password);
    const account = await this.admins.createAccount(
      name,
      await this.hasher.hash(password),
    );
    if (!account) throw new AdminInputError("Username is already taken.");
    return account;
  }

  /** Revokes every session of that admin and clears any lockout. */
  async setPassword(username: string, password: string): Promise<boolean> {
    const name = normalizeUsername(username);
    if (!name) throw new AdminInputError("Unknown or invalid username.");
    validatePassword(password);
    return this.admins.setPassword(
      name,
      await this.hasher.hash(password),
      this.now(),
    );
  }

  /** Returns null for every failure so callers cannot tell the causes apart. */
  async login(
    username: string,
    password: string,
    context: { ip?: string } = {},
  ): Promise<AdminLogin | null> {
    const name = normalizeUsername(username);
    const record = name ? await this.admins.findForLogin(name) : null;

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
        await this.admins.recordLoginFailure(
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

    await this.admins.recordLoginSuccess(record.account.id);
    const secret = this.secrets.generateSecret();
    const session = await this.admins.createSession({
      adminId: record.account.id,
      verifier: this.secrets.createVerifier(secret),
      csrfToken: this.secrets.generateSecret(),
      createdAt: now,
      expiresAt: new Date(now.getTime() + adminSessionTtlMs),
    });
    await this.audit?.record({
      action: "admin.login.succeeded",
      actorType: "admin",
      actorId: record.account.id,
      actorLabel: record.account.username,
      ip: context.ip ?? null,
    });
    return {
      admin: record.account,
      session,
      token: `hubs_${session.id.replaceAll("-", "")}.${secret}`,
    };
  }

  private async auditFailure(
    reason: string,
    ip: string | undefined,
    account?: AdminAccount,
  ): Promise<void> {
    await this.audit?.record({
      action: "admin.login.failed",
      actorType: account ? "admin" : "anonymous",
      actorId: account?.id ?? null,
      actorLabel: account?.username ?? null,
      ip: ip ?? null,
      details: { reason },
    });
  }

  async authenticate(token: string): Promise<AuthenticatedAdmin | null> {
    const match = tokenPattern.exec(token);
    if (!match?.[1] || !match[2]) return null;
    const hex = match[1];
    const id = [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20),
    ].join("-");

    const record = await this.admins.findSession(id);
    if (!record || !this.secrets.verify(match[2], record.verifier)) return null;

    const now = this.now();
    const { session, admin } = record;
    if (
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= now.getTime() ||
      now.getTime() - session.lastSeenAt.getTime() > adminIdleTimeoutMs ||
      admin.status !== "active"
    ) {
      return null;
    }
    await this.admins.touchSession(session.id, now);
    return { admin, session };
  }

  async logout(sessionId: string): Promise<void> {
    await this.admins.revokeSession(sessionId, this.now());
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hasher.hash("dummy-password-for-timing");
    return this.dummyHash;
  }
}
