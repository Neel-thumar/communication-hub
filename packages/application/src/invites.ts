import {
  historyModes,
  inviteAudiences,
  type ChannelBlock,
  type ChannelGuest,
  type ChannelInvite,
  type HistoryMode,
  type InviteAudience,
  type JoinRequest,
} from "@hub/domain";
import type { ChannelRepository } from "./channels.js";
import type { CredentialSecrets } from "./credentials.js";
import { ForbiddenError, InputError, NotFoundError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

export interface ChannelSummary {
  readonly id: string;
  readonly name: string;
  readonly type: "chat" | "json";
  readonly status: "active" | "disabled";
}

export interface NewInvite {
  readonly channelId: string;
  readonly verifier: Uint8Array;
  readonly label: string | null;
  readonly createdBy: string;
  readonly audience: InviteAudience;
  readonly role: "member" | "readonly";
  readonly maxUses: number | null;
  readonly requireApproval: boolean;
  readonly history: HistoryMode;
  readonly expiresAt: Date;
}

export interface InviteRecord {
  readonly invite: ChannelInvite;
  readonly verifier: Uint8Array;
  readonly channel: ChannelSummary;
}

export type AccountJoin =
  | {
      readonly status: "joined" | "pending" | "already_member";
      readonly channelId: string;
    }
  | { readonly status: "invalid" };

export interface GuestGranted {
  readonly status: "joined";
  readonly channelId: string;
  readonly guestId: string;
  readonly deviceId: string;
  readonly credentialId: string;
  readonly displayName: string;
}

export type GuestJoin =
  | GuestGranted
  | { readonly status: "pending"; readonly requestId: string }
  | { readonly status: "invalid" };

export interface GuestRequestRecord {
  readonly id: string;
  readonly status: "pending" | "approved" | "denied" | "collected";
  readonly verifier: Uint8Array;
}

export type GuestCollect =
  GuestGranted | { readonly status: "pending" | "denied" | "gone" };

/** Hard caps so one channel can't grow without bound. */
export const inviteLimits = {
  maxMembers: 100,
  maxGuests: 50,
  maxPendingRequests: 50,
  maxActiveInvites: 20,
  guestCredentialDays: 30,
} as const;

export interface InviteRepository {
  /** Null when the channel already has the maximum number of live invites. */
  create(input: NewInvite): Promise<ChannelInvite | null>;
  /** Newest first; `createdBy` limits the list to one person's links. */
  list(channelId: string, createdBy?: string): Promise<ChannelInvite[]>;
  find(id: string): Promise<InviteRecord | null>;
  /** False when missing; `createdBy` restricts the revoke to that person's links. */
  revoke(
    channelId: string,
    id: string,
    at: Date,
    createdBy?: string,
  ): Promise<boolean>;
  /**
   * One statement: the invitation is used only if the person really joins (or
   * files a request). Blocked, full, expired, revoked and used-up links all
   * come back as `invalid`.
   */
  joinAsAccount(input: {
    inviteId: string;
    accountId: string;
    at: Date;
  }): Promise<AccountJoin>;
  /**
   * Creates the guest (a flagged device plus a channel-scoped credential), or a
   * pending request when the link needs approval, and uses up one invitation.
   */
  joinAsGuest(input: {
    inviteId: string;
    displayName: string;
    /** Set only when the link needs approval. */
    requestVerifier: Uint8Array | null;
    credentialVerifier: Uint8Array;
    credentialExpiresAt: Date;
    at: Date;
  }): Promise<GuestJoin>;
  findGuestRequest(id: string): Promise<GuestRequestRecord | null>;
  /** Turns an approved request into a guest, once. */
  collectGuest(input: {
    requestId: string;
    credentialVerifier: Uint8Array;
    credentialExpiresAt: Date;
    at: Date;
  }): Promise<GuestCollect>;
  /** Pending only, oldest first. */
  listRequests(channelId: string): Promise<JoinRequest[]>;
  /** Null when there is no such pending request. */
  decideRequest(
    channelId: string,
    requestId: string,
    approve: boolean,
    at: Date,
  ): Promise<JoinRequest | null>;
  listGuests(channelId: string): Promise<ChannelGuest[]>;
  /**
   * Deletes the guest, detaches and disables its device and revokes its
   * credentials. Returns the device id, or null when there is no such guest.
   */
  removeGuest(channelId: string, guestId: string): Promise<string | null>;
  /** Removes a non-owner member (and their devices) and bars them from joining. */
  block(
    channelId: string,
    accountId: string,
    blockedBy: string,
  ): Promise<boolean>;
  unblock(channelId: string, accountId: string): Promise<boolean>;
  listBlocks(channelId: string): Promise<ChannelBlock[]>;
}

export interface CreateInviteInput {
  readonly label?: string;
  readonly audience?: string;
  readonly role?: string;
  readonly ttlDays?: number;
  /** `null` is unlimited. */
  readonly maxUses?: number | null;
  readonly requireApproval?: boolean;
  readonly history?: string;
}

export interface InvitePreview {
  readonly channelName: string;
  readonly channelType: "chat" | "json";
  readonly audience: InviteAudience;
  readonly role: "member" | "readonly";
  readonly requireApproval: boolean;
  readonly history: HistoryMode;
  readonly invitedBy: string;
}

export type GuestOutcome =
  | {
      readonly status: "joined";
      readonly channelId: string;
      readonly guestId: string;
      readonly deviceId: string;
      readonly displayName: string;
      readonly token: string;
    }
  | { readonly status: "pending"; readonly requestToken: string }
  | { readonly status: "denied" | "gone" };

export const defaultInviteTtlDays = 7;
export const maxInviteTtlDays = 90;
export const maxInviteUses = 10_000;
const dayMs = 24 * 60 * 60 * 1000;
const inviteTokenPattern = /^hubc_([0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/;
const requestTokenPattern = /^hubr_([0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/;

function formatUuid(hex: string): string {
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

function uuid(value: string, message: string): string {
  const id = normalizeUuid(value);
  if (!id) throw new NotFoundError(message);
  return id;
}

function validDisplayName(value: string): string {
  const name = value.trim();
  if (
    name.length === 0 ||
    Array.from(name).length > 40 ||
    /\p{Cc}/u.test(name)
  ) {
    throw new InputError(
      "Name must contain 1 to 40 characters without control characters.",
    );
  }
  return name;
}

/**
 * Invitations into a channel, the people who arrive through them (accounts
 * and guests), approvals, and blocking. Role rules: owners and plain members
 * create links; the owner alone approves, removes guests and blocks.
 */
export class InviteService {
  constructor(
    private readonly invites: InviteRepository,
    private readonly channels: Pick<ChannelRepository, "findForMember">,
    private readonly secrets: CredentialSecrets,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private async role(accountId: string, channelId: string) {
    const account = uuid(accountId, "Channel not found.");
    const channel = uuid(channelId, "Channel not found.");
    const access = await this.channels.findForMember(account, channel);
    if (!access) throw new NotFoundError("Channel not found.");
    return { account, channel, role: access.role };
  }

  private async asOwner(accountId: string, channelId: string) {
    const found = await this.role(accountId, channelId);
    if (found.role !== "owner") {
      throw new ForbiddenError("Only the channel owner can do that.");
    }
    return found;
  }

  /** The returned token is the only time the link's secret is available. */
  async create(
    accountId: string,
    channelId: string,
    input: CreateInviteInput = {},
  ): Promise<{ invite: ChannelInvite; token: string }> {
    const { account, channel, role } = await this.role(accountId, channelId);
    if (role === "readonly") {
      throw new ForbiddenError("Read-only members can't create invitations.");
    }
    const audience = input.audience ?? "account";
    if (!(inviteAudiences as readonly string[]).includes(audience)) {
      throw new InputError("Audience must be account or anyone.");
    }
    const grant = input.role ?? "member";
    if (grant !== "member" && grant !== "readonly") {
      throw new InputError("Role must be member or readonly.");
    }
    const history = input.history ?? "from_join";
    if (!(historyModes as readonly string[]).includes(history)) {
      throw new InputError("History must be all or from_join.");
    }
    const ttlDays = input.ttlDays ?? defaultInviteTtlDays;
    if (
      !Number.isInteger(ttlDays) ||
      ttlDays < 1 ||
      ttlDays > maxInviteTtlDays
    ) {
      throw new InputError(`Lifetime must be 1 to ${maxInviteTtlDays} days.`);
    }
    const maxUses = input.maxUses === undefined ? 1 : input.maxUses;
    if (
      maxUses !== null &&
      (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > maxInviteUses)
    ) {
      throw new InputError(
        `Uses must be a whole number from 1 to ${maxInviteUses}, or unlimited.`,
      );
    }
    if (
      input.requireApproval !== undefined &&
      typeof input.requireApproval !== "boolean"
    ) {
      throw new InputError("requireApproval must be true or false.");
    }
    const label = input.label?.trim() ?? "";
    if (Array.from(label).length > 60 || /\p{Cc}/u.test(label)) {
      throw new InputError(
        "Label must be at most 60 characters without control characters.",
      );
    }
    const secret = this.secrets.generateSecret();
    const invite = await this.invites.create({
      channelId: channel,
      verifier: this.secrets.createVerifier(secret),
      label: label === "" ? null : label,
      createdBy: account,
      audience: audience as InviteAudience,
      role: grant,
      maxUses,
      requireApproval: input.requireApproval ?? false,
      history: history as HistoryMode,
      expiresAt: new Date(this.now().getTime() + ttlDays * dayMs),
    });
    if (!invite) {
      throw new InputError(
        `A channel can have at most ${inviteLimits.maxActiveInvites} live invitations; revoke one first.`,
      );
    }
    return { invite, token: `hubc_${invite.id.replaceAll("-", "")}.${secret}` };
  }

  /** The owner sees every link; a member sees only their own. */
  async list(accountId: string, channelId: string): Promise<ChannelInvite[]> {
    const { account, channel, role } = await this.role(accountId, channelId);
    return this.invites.list(channel, role === "owner" ? undefined : account);
  }

  async revoke(
    accountId: string,
    channelId: string,
    inviteId: string,
  ): Promise<void> {
    const { account, channel, role } = await this.role(accountId, channelId);
    const id = uuid(inviteId, "Invitation not found.");
    const ok = await this.invites.revoke(
      channel,
      id,
      this.now(),
      role === "owner" ? undefined : account,
    );
    if (!ok) throw new NotFoundError("Invitation not found.");
  }

  /** The record for a well-formed, correctly-signed, still usable token. */
  private async usable(token: string): Promise<InviteRecord | null> {
    const match = inviteTokenPattern.exec(token);
    if (!match?.[1] || !match[2]) return null;
    const record = await this.invites.find(formatUuid(match[1]));
    if (!record || !this.secrets.verify(match[2], record.verifier)) return null;
    const { invite, channel } = record;
    const at = this.now().getTime();
    if (
      invite.revokedAt !== null ||
      invite.expiresAt.getTime() <= at ||
      (invite.maxUses !== null && invite.useCount >= invite.maxUses) ||
      channel.status !== "active"
    ) {
      return null;
    }
    return record;
  }

  /** Null for every kind of bad link, so callers can't tell them apart. */
  async preview(token: string): Promise<InvitePreview | null> {
    const record = await this.usable(token);
    if (!record) return null;
    return {
      channelName: record.channel.name,
      channelType: record.channel.type,
      audience: record.invite.audience,
      role: record.invite.role,
      requireApproval: record.invite.requireApproval,
      history: record.invite.history,
      invitedBy: record.invite.createdByName,
    };
  }

  /** A signed-in person joins (or files a request). Null for any bad link. */
  async accept(
    accountId: string,
    token: string,
  ): Promise<{
    status: "joined" | "pending" | "already_member";
    channelId: string;
  } | null> {
    const account = uuid(accountId, "Account not found.");
    const record = await this.usable(token);
    if (!record) return null;
    const result = await this.invites.joinAsAccount({
      inviteId: record.invite.id,
      accountId: account,
      at: this.now(),
    });
    return result.status === "invalid" ? null : result;
  }

  /**
   * Someone with no account joins through an `anyone` link. Returns null for
   * any bad link. With approval required they get a request token to poll.
   */
  async joinAsGuest(
    token: string,
    displayName: string,
  ): Promise<GuestOutcome | null> {
    const name = validDisplayName(displayName);
    const record = await this.usable(token);
    if (!record || record.invite.audience !== "anyone") return null;
    const at = this.now();
    const credentialSecret = this.secrets.generateSecret();
    const requestSecret = record.invite.requireApproval
      ? this.secrets.generateSecret()
      : null;
    const result = await this.invites.joinAsGuest({
      inviteId: record.invite.id,
      displayName: name,
      requestVerifier: requestSecret
        ? this.secrets.createVerifier(requestSecret)
        : null,
      credentialVerifier: this.secrets.createVerifier(credentialSecret),
      credentialExpiresAt: this.guestExpiry(at),
      at,
    });
    if (result.status === "invalid") return null;
    if (result.status === "pending") {
      return {
        status: "pending",
        requestToken: `hubr_${result.requestId.replaceAll("-", "")}.${requestSecret ?? ""}`,
      };
    }
    return this.granted(result, credentialSecret);
  }

  /** A waiting guest checks in; once approved they collect their token once. */
  async guestStatus(
    requestToken: string,
  ): Promise<GuestOutcome | { status: "pending" } | null> {
    const match = requestTokenPattern.exec(requestToken);
    if (!match?.[1] || !match[2]) return null;
    const request = await this.invites.findGuestRequest(formatUuid(match[1]));
    if (!request || !this.secrets.verify(match[2], request.verifier))
      return null;
    if (request.status === "pending") return { status: "pending" };
    if (request.status === "denied") return { status: "denied" };
    if (request.status === "collected") return { status: "gone" };
    const at = this.now();
    const credentialSecret = this.secrets.generateSecret();
    const result = await this.invites.collectGuest({
      requestId: request.id,
      credentialVerifier: this.secrets.createVerifier(credentialSecret),
      credentialExpiresAt: this.guestExpiry(at),
      at,
    });
    if (result.status === "joined")
      return this.granted(result, credentialSecret);
    return result.status === "pending"
      ? { status: "pending" }
      : { status: result.status };
  }

  private guestExpiry(at: Date): Date {
    return new Date(at.getTime() + inviteLimits.guestCredentialDays * dayMs);
  }

  private granted(result: GuestGranted, secret: string): GuestOutcome {
    return {
      status: "joined",
      channelId: result.channelId,
      guestId: result.guestId,
      deviceId: result.deviceId,
      displayName: result.displayName,
      token: `hubt_${result.credentialId.replaceAll("-", "")}.${secret}`,
    };
  }

  async listRequests(
    accountId: string,
    channelId: string,
  ): Promise<JoinRequest[]> {
    const { channel } = await this.asOwner(accountId, channelId);
    return this.invites.listRequests(channel);
  }

  async decide(
    accountId: string,
    channelId: string,
    requestId: string,
    approve: boolean,
  ): Promise<JoinRequest> {
    const { channel } = await this.asOwner(accountId, channelId);
    const id = uuid(requestId, "Request not found.");
    const request = await this.invites.decideRequest(
      channel,
      id,
      approve,
      this.now(),
    );
    if (!request) throw new NotFoundError("Request not found.");
    return request;
  }

  async listGuests(
    accountId: string,
    channelId: string,
  ): Promise<ChannelGuest[]> {
    const { channel } = await this.asOwner(accountId, channelId);
    return this.invites.listGuests(channel);
  }

  /** Returns the removed guest's device id so live connections can be closed. */
  async removeGuest(
    accountId: string,
    channelId: string,
    guestId: string,
  ): Promise<string> {
    const { channel } = await this.asOwner(accountId, channelId);
    const id = uuid(guestId, "Guest not found.");
    const deviceId = await this.invites.removeGuest(channel, id);
    if (!deviceId) throw new NotFoundError("Guest not found.");
    return deviceId;
  }

  async block(
    accountId: string,
    channelId: string,
    targetId: string,
  ): Promise<void> {
    const { account, channel } = await this.asOwner(accountId, channelId);
    const target = uuid(targetId, "Member not found.");
    if (!(await this.invites.block(channel, target, account))) {
      throw new NotFoundError("Member not found.");
    }
  }

  async unblock(
    accountId: string,
    channelId: string,
    targetId: string,
  ): Promise<void> {
    const { channel } = await this.asOwner(accountId, channelId);
    const target = uuid(targetId, "Account not found.");
    if (!(await this.invites.unblock(channel, target))) {
      throw new NotFoundError("That account isn't blocked.");
    }
  }

  async listBlocks(
    accountId: string,
    channelId: string,
  ): Promise<ChannelBlock[]> {
    const { channel } = await this.asOwner(accountId, channelId);
    return this.invites.listBlocks(channel);
  }
}
