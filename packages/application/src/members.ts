import { isMemberRole, type ChannelMember, type MemberRole } from "@hub/domain";
import type { ChannelRepository } from "./channels.js";
import { ForbiddenError, InputError, NotFoundError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

/** Roles that can be given to someone else; `owner` is set at creation only. */
export type GrantableRole = Exclude<MemberRole, "owner">;

export interface MemberRepository {
  /**
   * Adds the account (or returns it if already a member, unchanged). Null when
   * the channel or an active account doesn't exist.
   */
  add(
    channelId: string,
    accountId: string,
    role: GrantableRole,
  ): Promise<ChannelMember | null>;
  /** Owner first, then by join time. */
  list(channelId: string, limit: number): Promise<ChannelMember[]>;
  /** Null for the owner or a non-member: the owner's role never changes. */
  setRole(
    channelId: string,
    accountId: string,
    role: GrantableRole,
  ): Promise<ChannelMember | null>;
  /**
   * Removes a non-owner member and detaches all of that account's devices
   * from the channel in the same statement. False if there was no such member.
   */
  remove(channelId: string, accountId: string): Promise<boolean>;
}

export const maxMemberListLimit = 500;

function uuid(value: string, message: string): string {
  const id = normalizeUuid(value);
  if (!id) throw new NotFoundError(message);
  return id;
}

function grantable(role: string): GrantableRole {
  if (!isMemberRole(role) || role === "owner") {
    throw new InputError("Role must be member or readonly.");
  }
  return role;
}

/**
 * Who belongs to a channel. Everything takes the acting account first and
 * checks the role in the channel itself: a stranger sees "not found", a plain
 * member may look and leave, only the owner changes anyone else.
 */
export class MemberService {
  constructor(
    private readonly members: MemberRepository,
    private readonly channels: Pick<ChannelRepository, "findForMember">,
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

  /**
   * For a device that already passed `authorizeChannel`: everyone in the
   * channel, so a chat client can show who is in it. Accounts only.
   */
  async listForChannel(channelId: string): Promise<ChannelMember[]> {
    return this.members.list(
      uuid(channelId, "Channel not found."),
      maxMemberListLimit,
    );
  }

  async list(accountId: string, channelId: string): Promise<ChannelMember[]> {
    const { channel } = await this.role(accountId, channelId);
    return this.members.list(channel, maxMemberListLimit);
  }

  /**
   * Owner adds an existing account. There is no public route for this yet:
   * invitations (phase 3) are the way people join.
   */
  async add(
    ownerId: string,
    channelId: string,
    targetAccountId: string,
    role: string,
  ): Promise<ChannelMember> {
    const { channel } = await this.asOwner(ownerId, channelId);
    const target = uuid(targetAccountId, "Account not found.");
    const added = await this.members.add(channel, target, grantable(role));
    if (!added) throw new NotFoundError("Account not found.");
    return added;
  }

  async setRole(
    ownerId: string,
    channelId: string,
    targetAccountId: string,
    role: string,
  ): Promise<ChannelMember> {
    const { channel } = await this.asOwner(ownerId, channelId);
    const target = uuid(targetAccountId, "Member not found.");
    const member = await this.members.setRole(channel, target, grantable(role));
    if (!member) throw new NotFoundError("Member not found.");
    return member;
  }

  /** The owner removes someone else; the owner cannot be removed. */
  async remove(
    ownerId: string,
    channelId: string,
    targetAccountId: string,
  ): Promise<void> {
    const { channel } = await this.asOwner(ownerId, channelId);
    const target = uuid(targetAccountId, "Member not found.");
    if (!(await this.members.remove(channel, target))) {
      throw new NotFoundError("Member not found.");
    }
  }

  /** Any non-owner member leaves; the owner must disable the channel instead. */
  async leave(accountId: string, channelId: string): Promise<void> {
    const { account, channel, role } = await this.role(accountId, channelId);
    if (role === "owner") {
      throw new InputError(
        "The owner can't leave; disable the channel instead.",
      );
    }
    await this.members.remove(channel, account);
  }
}
