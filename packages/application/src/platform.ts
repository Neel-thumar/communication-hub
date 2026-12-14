import type { Account } from "@hub/domain";
import { ForbiddenError, InputError, NotFoundError } from "./errors.js";
import type { SettingsService } from "./settings.js";
import { normalizeUuid } from "./uuid.js";

/** What an account may own unless an admin sets its own limit. */
export const defaultMaxDevices = 50;
export const defaultMaxChannels = 50;
export const maxQuota = 10_000;
export const maxReportReasonChars = 500;
export const maxReportList = 200;

export type QuotaKind = "devices" | "channels";

/** An account with its limits and how much of them it uses (counts only). */
export interface AccountOverview {
  readonly account: Account;
  /** Null = the platform default. */
  readonly maxDevices: number | null;
  readonly maxChannels: number | null;
  readonly deviceCount: number;
  readonly channelCount: number;
}

export interface QuotaUsage {
  readonly maxDevices: number | null;
  readonly maxChannels: number | null;
  readonly deviceCount: number;
  readonly channelCount: number;
}

export interface PlatformStats {
  readonly accounts: {
    readonly total: number;
    readonly active: number;
    readonly suspended: number;
    readonly admins: number;
    readonly signupsLast7Days: number;
    readonly signupsLast30Days: number;
    /** Distinct accounts that signed in during the last 7 days. */
    readonly activeLast7Days: number;
  };
  readonly devices: { readonly total: number; readonly active: number };
  readonly channels: {
    readonly total: number;
    readonly active: number;
    readonly encrypted: number;
    readonly chat: number;
    readonly json: number;
  };
  readonly guests: number;
  readonly messages: number;
  readonly messagesLast24h: number;
  readonly openReports: number;
  /** Invitations that can still be used. */
  readonly openInvitations: number;
  /** One entry per day for the last 14 days, oldest first (UTC dates). */
  readonly daily: readonly {
    readonly date: string;
    readonly signups: number;
    readonly messages: number;
    readonly signIns: number;
  }[];
  /** Audit events in the last 24 hours by action, most frequent first. */
  readonly events24h: readonly { action: string; count: number }[];
}

/** Metadata only: never the channel's name, members' words or messages. */
export interface ReportView {
  readonly id: string;
  readonly channelId: string;
  readonly ownerUsername: string;
  readonly memberCount: number;
  readonly messageCount: number;
  readonly reporterUsername: string;
  readonly reason: string;
  readonly status: "open" | "dismissed" | "actioned";
  readonly createdAt: Date;
  readonly resolvedAt: Date | null;
}

export type ReportResolution = "dismiss" | "disable_channel";

export interface PlatformRepository {
  listAccounts(limit: number): Promise<AccountOverview[]>;
  findOverview(id: string): Promise<AccountOverview | null>;
  /** Suspending also ends every session. Null when there is no such account. */
  setStatus(
    id: string,
    status: Account["status"],
    at: Date,
  ): Promise<Account | null>;
  /** `undefined` leaves a limit alone, `null` restores the default. */
  setQuotas(
    id: string,
    quotas: { maxDevices?: number | null; maxChannels?: number | null },
  ): Promise<AccountOverview | null>;
  /**
   * Removes the account with its devices, tokens, channels and everything in
   * them. Only a `user` can be deleted. Returns the removed channel ids, or
   * null when there is no such deletable account.
   */
  deleteAccount(id: string): Promise<{ channelIds: string[] } | null>;
  usage(accountId: string): Promise<QuotaUsage | null>;
  stats(now: Date): Promise<PlatformStats>;
  /** "duplicate" when this person already has an open report on the channel. */
  createReport(input: {
    channelId: string;
    reporterId: string;
    reason: string;
  }): Promise<"ok" | "duplicate" | "not_member">;
  listReports(limit: number): Promise<ReportView[]>;
  /** Null when it does not exist or is already resolved. */
  resolveReport(
    id: string,
    adminId: string,
    status: "dismissed" | "actioned",
    at: Date,
  ): Promise<ReportView | null>;
  /** Admin-side disable, whoever owns it. False when there is no such channel. */
  disableChannel(channelId: string): Promise<boolean>;
}

function uuid(value: string, message: string): string {
  const id = normalizeUuid(value);
  if (!id) throw new NotFoundError(message);
  return id;
}

function quotaValue(value: unknown, label: string): number | null | undefined {
  if (value === undefined || value === null) return value;
  if (
    !Number.isInteger(value) ||
    (value as number) < 0 ||
    (value as number) > maxQuota
  ) {
    throw new InputError(
      `${label} must be a whole number from 0 to ${maxQuota}.`,
    );
  }
  return value as number;
}

/**
 * Platform administration beyond sign-up: suspend, delete, limits, usage
 * numbers and channel reports. Nothing here returns messages or channel names.
 */
export class PlatformService {
  constructor(
    private readonly repo: PlatformRepository,
    private readonly now: () => Date = () => new Date(),
    /** Source of the default limits; without it the built-in 50 apply. */
    private readonly settings?: Pick<SettingsService, "get">,
  ) {}

  /** The limits an account gets unless an admin set its own. */
  async defaults(): Promise<{ maxDevices: number; maxChannels: number }> {
    if (!this.settings) {
      return { maxDevices: defaultMaxDevices, maxChannels: defaultMaxChannels };
    }
    const [maxDevices, maxChannels] = await Promise.all([
      this.settings.get<number>("limits.default_devices"),
      this.settings.get<number>("limits.default_channels"),
    ]);
    return { maxDevices, maxChannels };
  }

  list(limit = 200): Promise<AccountOverview[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
      throw new InputError("Limit must be 1 to 500.");
    }
    return this.repo.listAccounts(limit);
  }

  /** Suspend or reactivate. An admin cannot suspend themselves or another admin. */
  async setStatus(
    actorId: string,
    id: string,
    status: string,
  ): Promise<AccountOverview> {
    if (status !== "active" && status !== "disabled") {
      throw new InputError("Status must be active or disabled.");
    }
    const target = await this.target(id);
    if (target.account.id === normalizeUuid(actorId)) {
      throw new ForbiddenError("You cannot suspend your own account.");
    }
    if (target.account.role !== "user") {
      throw new ForbiddenError(
        "Admin accounts are managed from the command line.",
      );
    }
    await this.repo.setStatus(target.account.id, status, this.now());
    return this.target(id);
  }

  async setQuotas(
    id: string,
    input: { maxDevices?: number | null; maxChannels?: number | null },
  ): Promise<AccountOverview> {
    const maxDevices = quotaValue(input.maxDevices, "Device limit");
    const maxChannels = quotaValue(input.maxChannels, "Channel limit");
    if (maxDevices === undefined && maxChannels === undefined) {
      throw new InputError("Nothing to change.");
    }
    const target = await this.target(id);
    const updated = await this.repo.setQuotas(target.account.id, {
      ...(maxDevices !== undefined && { maxDevices }),
      ...(maxChannels !== undefined && { maxChannels }),
    });
    if (!updated) throw new NotFoundError("Account not found.");
    return updated;
  }

  /** Deletes a user and everything they own. Returns what to cut off live. */
  async deleteAccount(
    actorId: string,
    id: string,
  ): Promise<{ account: Account; channelIds: string[] }> {
    const target = await this.target(id);
    if (target.account.id === normalizeUuid(actorId)) {
      throw new ForbiddenError("You cannot delete your own account.");
    }
    if (target.account.role !== "user") {
      throw new ForbiddenError(
        "Admin accounts are managed from the command line.",
      );
    }
    const removed = await this.repo.deleteAccount(target.account.id);
    if (!removed) throw new NotFoundError("Account not found.");
    return { account: target.account, channelIds: removed.channelIds };
  }

  /**
   * Throws when creating one more would pass the account's limit. A check, not
   * a lock: two simultaneous creates can overshoot by one.
   */
  async assertRoom(ownerId: string, kind: QuotaKind): Promise<void> {
    const usage = await this.repo.usage(uuid(ownerId, "Account not found."));
    if (!usage) throw new NotFoundError("Account not found.");
    const defaults = await this.defaults();
    const limit =
      kind === "devices"
        ? (usage.maxDevices ?? defaults.maxDevices)
        : (usage.maxChannels ?? defaults.maxChannels);
    const used = kind === "devices" ? usage.deviceCount : usage.channelCount;
    if (used >= limit) {
      throw new ForbiddenError(
        `You have reached your limit of ${limit} ${kind}. Ask an admin to raise it.`,
      );
    }
  }

  stats(): Promise<PlatformStats> {
    return this.repo.stats(this.now());
  }

  /** A member reports a channel; the reason is the only thing admins see. */
  async report(
    reporterId: string,
    channelId: string,
    reason: string,
  ): Promise<void> {
    const text = reason.trim();
    if (
      text === "" ||
      Array.from(text).length > maxReportReasonChars ||
      /[\p{Cc}]/u.test(text.replace(/[\n\t]/g, ""))
    ) {
      throw new InputError(
        `Say what is wrong in 1 to ${maxReportReasonChars} characters.`,
      );
    }
    const result = await this.repo.createReport({
      channelId: uuid(channelId, "Channel not found."),
      reporterId: uuid(reporterId, "Channel not found."),
      reason: text,
    });
    if (result === "not_member") throw new NotFoundError("Channel not found.");
    if (result === "duplicate") {
      throw new InputError("You already have an open report on this channel.");
    }
  }

  listReports(limit = 100): Promise<ReportView[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > maxReportList) {
      throw new InputError(`Limit must be 1 to ${maxReportList}.`);
    }
    return this.repo.listReports(limit);
  }

  /** `disable_channel` also switches the reported channel off. */
  async resolveReport(
    adminId: string,
    id: string,
    action: string,
  ): Promise<{ report: ReportView; disabledChannelId: string | null }> {
    if (action !== "dismiss" && action !== "disable_channel") {
      throw new InputError("Action must be dismiss or disable_channel.");
    }
    const reportId = uuid(id, "Report not found.");
    const report = await this.repo.resolveReport(
      reportId,
      uuid(adminId, "Report not found."),
      action === "dismiss" ? "dismissed" : "actioned",
      this.now(),
    );
    if (!report) throw new NotFoundError("Report not found.");
    let disabledChannelId: string | null = null;
    if (action === "disable_channel") {
      if (await this.repo.disableChannel(report.channelId)) {
        disabledChannelId = report.channelId;
      }
    }
    return { report, disabledChannelId };
  }

  private async target(id: string): Promise<AccountOverview> {
    const found = await this.repo.findOverview(uuid(id, "Account not found."));
    if (!found) throw new NotFoundError("Account not found.");
    return found;
  }
}
