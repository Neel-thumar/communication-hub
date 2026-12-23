import {
  hasScope,
  isChannelType,
  type Channel,
  type CredentialScope,
  type MemberRole,
  type Message,
} from "@hub/domain";
import type { AuthenticatedDevice } from "./credentials.js";
import { ForbiddenError, InputError, NotFoundError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

export interface NewChannel {
  readonly ownerId: string;
  readonly type: Channel["type"];
  readonly name: string;
  readonly retentionCount: number;
  readonly maxPayloadBytes: number;
}

/** A channel together with the caller's role in it. */
export interface ChannelAccess {
  readonly channel: Channel;
  readonly role: MemberRole;
  /** Messages at or before this cursor are hidden from the member; null = all. */
  readonly historyFrom: string | null;
}

/**
 * Management methods take the owner: another account's channel is "not
 * found". `findById` and `findByIds` are unscoped on purpose; they serve
 * device access, which was already narrowed by the device's assignments.
 */
export interface ChannelRepository {
  /**
   * Returns null when the owner already has that name (case-insensitive).
   * The owner becomes a member with role `owner` in the same statement.
   */
  create(input: NewChannel): Promise<Channel | null>;
  findById(id: string): Promise<Channel | null>;
  /** The channel and the account's role, or null if it isn't a member. */
  findForMember(accountId: string, id: string): Promise<ChannelAccess | null>;
  /** Channels the account belongs to (owned or joined), newest first. */
  listForMember(accountId: string, limit: number): Promise<ChannelAccess[]>;
  disable(ownerId: string, id: string): Promise<Channel | null>;
  /** Null when missing; "name_taken" when another channel has that name. */
  update(
    ownerId: string,
    id: string,
    patch: ChannelPatch,
  ): Promise<Channel | null | "name_taken">;
  findByIds(ids: readonly string[]): Promise<Channel[]>;
}

export interface ChannelPatch {
  readonly name?: string;
  readonly retentionCount?: number;
  readonly maxPayloadBytes?: number;
  readonly status?: Channel["status"];
  readonly encrypted?: boolean;
  /** null clears it. */
  readonly keyId?: string | null;
}

export interface NewMessage {
  readonly channelId: string;
  readonly senderDeviceId: string;
  readonly type: string;
  readonly payload: unknown;
  readonly replyTo?: string | undefined;
  readonly retentionCount: number;
}

export interface MessageRepository {
  /** Stores the message and drops the channel's messages beyond its retention. */
  append(input: NewMessage): Promise<Message>;
  /**
   * Newest first; `before` is a cursor from an earlier result; `floor` hides
   * messages at or before that cursor (a member's history limit).
   */
  recent(
    channelId: string,
    limit: number,
    before?: string,
    floor?: string,
  ): Promise<Message[]>;
  /** Oldest first: messages newer than `after`, a cursor from an earlier result. */
  after(channelId: string, after: string, limit: number): Promise<Message[]>;
  /** True when a message with this public id is still stored in the channel. */
  existsInChannel(channelId: string, messageId: string): Promise<boolean>;
  /**
   * For each channel, its newest message if that is newer than the channel's
   * `after` cursor (null = any). Channels with nothing newer are left out.
   */
  latest(
    channels: readonly { channelId: string; after: string | null }[],
  ): Promise<ChannelLatest[]>;
}

export interface ChannelLatest {
  readonly channelId: string;
  readonly cursor: string;
  readonly createdAt: Date;
}

export interface ChannelChanges {
  /** Pass as `after` next time; null only when nothing was ever seen. */
  readonly cursor: string | null;
  readonly channels: ChannelLatest[];
  /** Every channel the device may read now, to spot added or removed chats. */
  readonly channelIds: string[];
  /** With `readsAfter` (or its bootstrap): read positions of other devices. */
  readonly reads?: ReadEvents;
  /** With a peers source: changes when a peer's presence, photo or name does. */
  readonly peersVersion?: string;
}

/** A device's read position that moved after the reads cursor. */
export interface ReadEvent {
  readonly channelId: string;
  readonly deviceId: string;
  /** Cursor of the newest message that device has fetched. */
  readonly cursor: string;
  readonly readAt: Date;
}

export interface ReadEvents {
  readonly events: ReadEvent[];
  /** Pass as `readsAfter` next time. */
  readonly cursor: string | null;
  /** More events wait beyond this page. */
  readonly more: boolean;
}

/** Extras the changes feed can report besides new messages. */
export interface ChangesExtras {
  /** Read events after this cursor; "" asks only for the current cursor. */
  readonly readsAfter?: string;
  /** The caller's last `peersVersion`; a different one ends a wait. */
  readonly peersVersion?: string;
  readonly peers?: { version(auth: AuthenticatedDevice): Promise<string> };
  /** True while something non-message needs the caller now (a ringing call); ends a wait. */
  readonly pending?: () => boolean;
}

export const readEventsPageSize = 200;

/** Longest wait a changes request may ask for, in seconds. */
export const maxChangesWaitSeconds = 25;

/**
 * Wakes waiting "changes" requests when a message lands in one of their
 * channels. In memory, per process (like the live hub).
 */
export class ChannelSignal {
  private readonly waiters = new Map<string, Set<() => void>>();

  /** Subscribe before reading, so a message that lands in between wakes it. */
  subscribe(channelIds: readonly string[]): {
    promise: Promise<void>;
    cancel(): void;
  } {
    let wake!: () => void;
    const promise = new Promise<void>((resolve) => (wake = resolve));
    for (const id of channelIds) {
      const set = this.waiters.get(id) ?? new Set();
      set.add(wake);
      this.waiters.set(id, set);
    }
    const cancel = () => {
      for (const id of channelIds) {
        const set = this.waiters.get(id);
        if (!set) continue;
        set.delete(wake);
        if (set.size === 0) this.waiters.delete(id);
      }
      wake();
    };
    return { promise, cancel };
  }

  notify(channelId: string): void {
    const set = this.waiters.get(channelId);
    if (!set) return;
    for (const wake of set) wake();
  }

  /** Wakes everyone (shutdown). */
  wakeAll(): void {
    for (const set of this.waiters.values()) for (const wake of set) wake();
  }

  get waiting(): number {
    const all = new Set<() => void>();
    for (const set of this.waiters.values()) for (const w of set) all.add(w);
    return all.size;
  }
}

export interface ChannelReader {
  readonly deviceId: string;
  /** Cursor of the newest message this device has fetched. */
  readonly lastReadCursor: string;
  readonly lastReadAt: Date;
}

/** Who has fetched how far, for read receipts. */
export interface ReceiptRepository {
  /**
   * Moves the device's read position forward (never back); true when it
   * moved. Each move gets a new read-event number.
   */
  markRead(
    channelId: string,
    deviceId: string,
    cursor: string,
  ): Promise<boolean | void>;
  /**
   * Read positions (of devices other than `exceptDeviceId`) whose event
   * number is above `after`, oldest event first, at most `limit`. `cursor`
   * is the highest event number looked at (own events included). With
   * `after` null: no events, only the current highest number.
   */
  readEvents?(
    channelIds: readonly string[],
    after: string | null,
    exceptDeviceId: string,
    limit: number,
  ): Promise<ReadEvents>;
  readers(channelId: string): Promise<ChannelReader[]>;
  /** Device display names by id; unknown ids are absent. */
  deviceNames(ids: string[]): Promise<Map<string, string>>;
}

/** Told about every stored message so live transports can deliver it. */
export interface MessageEvents {
  /** Must not throw or block; delivery problems are the listener's to handle. */
  /**
   * `notify`: phones that are not connected should get a push for it. Not
   * stored: it only matters at the moment of publishing.
   */
  messagePublished(message: Message, notify: boolean): void;
  /** A device's read position moved in this channel (wakes changes waits). */
  readMoved?(channelId: string, deviceId: string, cursor: string): void;
}

export interface MessageReplay {
  /** Oldest first, at most `replayLimit`. */
  readonly messages: Message[];
  /** True when more messages were missed than were returned. */
  readonly truncated: boolean;
}

export const replayLimit = 100;

export interface MessagePage {
  readonly messages: Message[];
  /** Pass as `before` for the next older page; null at the end. */
  readonly nextCursor: string | null;
  /** Device reads only: how far each device has read (receipts). */
  readonly readers?: ChannelReader[];
  /** Device reads only: names of the senders and readers in this page. */
  readonly devices?: { id: string; name: string }[];
}

export interface CreateChannelInput {
  readonly type: string;
  readonly name: string;
  readonly retentionCount?: number;
  readonly maxPayloadBytes?: number;
}

export interface ReadMessagesOptions {
  readonly limit?: number;
  readonly before?: string;
  /**
   * Instead of the newest page, the oldest `limit` messages newer than this
   * cursor (still listed newest first). Cheap polling for new messages.
   */
  readonly after?: string;
  /** Device reads only: don't record the fetch as a read. */
  readonly peek?: boolean;
}

export const defaultRetentionCount = 30;
export const maxRetentionCount = 1000;
export const maxPayloadBytesLimit = 65_536;
export const defaultMessageLimit = 30;
export const maxMessageLimit = 100;
export const maxChatTextChars = 2000;
export const maxJsonDepth = 32;
/** Room for AES-GCM ciphertext of a 2000-character message, base64url encoded. */
export const maxEncryptedTextChars = 11_000;
// Envelope (docs/adr/0010 section 7): chat "enc1.<kid>.<b64url>", json {enc,kid,ct}.
const base64url = /^[A-Za-z0-9_-]+$/;
const keyIdPattern = /^[0-9a-f]{8}$/;
const chatEnvelope = /^enc1\.[0-9a-f]{8}\.[A-Za-z0-9_-]+$/;

function isJsonEnvelope(payload: unknown): boolean {
  if (typeof payload !== "object" || payload === null) return false;
  if (Array.isArray(payload)) return false;
  const { enc, kid, ct, ...rest } = payload as Record<string, unknown>;
  return (
    Object.keys(rest).length === 0 &&
    enc === "1" &&
    typeof kid === "string" &&
    keyIdPattern.test(kid) &&
    typeof ct === "string" &&
    base64url.test(ct)
  );
}

const maxChannelListLimit = 100;
const cursorPattern = /^[0-9]{1,18}$/;

function validateInt(
  value: number | undefined,
  fallback: number,
  max: number,
  label: string,
): number {
  const result = value ?? fallback;
  if (!Number.isInteger(result) || result < 1 || result > max) {
    throw new InputError(`${label} must be a whole number from 1 to ${max}.`);
  }
  return result;
}

/** The larger of two cursors (numeric strings); `floor` may be absent. */
function laterOf(cursor: string, floor: string | undefined): string {
  return floor !== undefined && BigInt(floor) > BigInt(cursor) ? floor : cursor;
}

function exceedsDepth(value: unknown, limit: number): boolean {
  const stack: [unknown, number][] = [[value, 1]];
  while (stack.length > 0) {
    const [current, depth] = stack.pop()!;
    if (typeof current !== "object" || current === null) continue;
    if (depth > limit) return true;
    for (const child of Object.values(current)) stack.push([child, depth + 1]);
  }
  return false;
}

function validatePayload(
  channel: Channel,
  payload: unknown,
): { type: string; value: unknown } {
  if (channel.type === "chat") {
    const keys =
      typeof payload === "object" && payload !== null && !Array.isArray(payload)
        ? Object.keys(payload)
        : [];
    const text = (payload as { text?: unknown } | null)?.text;
    if (keys.length !== 1 || keys[0] !== "text" || typeof text !== "string") {
      throw new InputError('A chat message must be exactly {"text": "..."}.');
    }
    const trimmed = text.trim();
    if (channel.encrypted) {
      if (
        !chatEnvelope.test(trimmed) ||
        trimmed.length > maxEncryptedTextChars
      ) {
        throw new InputError(
          "This channel is encrypted: send an enc1.<keyId>.<ciphertext> text.",
        );
      }
      return { type: "chat.message", value: { text: trimmed } };
    }
    if (
      trimmed.length === 0 ||
      Array.from(trimmed).length > maxChatTextChars ||
      /[\p{Cc}]/u.test(trimmed.replace(/[\n\t]/g, ""))
    ) {
      throw new InputError(
        `Chat text must contain 1 to ${maxChatTextChars} characters without control characters.`,
      );
    }
    return { type: "chat.message", value: { text: trimmed } };
  }

  if (payload === undefined || payload === null) {
    throw new InputError("A JSON message needs a non-null payload.");
  }
  if (channel.encrypted && !isJsonEnvelope(payload)) {
    throw new InputError(
      'This channel is encrypted: send {"enc":"1","kid":"<keyId>","ct":"<base64url>"}.',
    );
  }
  if (exceedsDepth(payload, maxJsonDepth)) {
    throw new InputError(
      `Payload nesting must not exceed ${maxJsonDepth} levels.`,
    );
  }
  const bytes = new TextEncoder().encode(JSON.stringify(payload)).length;
  if (bytes > channel.maxPayloadBytes) {
    throw new InputError(
      `Payload is ${bytes} bytes; this channel allows ${channel.maxPayloadBytes}.`,
    );
  }
  return { type: "json.message", value: payload };
}

function validateOwner(ownerId: string): string {
  const owner = normalizeUuid(ownerId);
  if (!owner) throw new InputError("Owner ID must be a UUID.");
  return owner;
}

export class ChannelService {
  constructor(
    private readonly channels: ChannelRepository,
    /** Refuses when the owner is at their channel limit. */
    private readonly quota?: {
      assertRoom(ownerId: string, kind: "channels"): Promise<void>;
    },
  ) {}

  async create(ownerId: string, input: CreateChannelInput): Promise<Channel> {
    const owner = validateOwner(ownerId);
    if (!isChannelType(input.type)) {
      throw new InputError("Channel type must be 'chat' or 'json'.");
    }
    const name = input.name.trim();
    if (
      name.length === 0 ||
      Array.from(name).length > 100 ||
      /\p{Cc}/u.test(name)
    ) {
      throw new InputError(
        "Channel name must contain 1 to 100 characters without control characters.",
      );
    }
    await this.quota?.assertRoom(owner, "channels");
    const channel = await this.channels.create({
      ownerId: owner,
      type: input.type,
      name,
      retentionCount: validateInt(
        input.retentionCount,
        defaultRetentionCount,
        maxRetentionCount,
        "Retention count",
      ),
      maxPayloadBytes: validateInt(
        input.maxPayloadBytes,
        maxPayloadBytesLimit,
        maxPayloadBytesLimit,
        "Maximum payload size",
      ),
    });
    if (!channel)
      throw new InputError("A channel with that name already exists.");
    return channel;
  }

  /** Every channel the account belongs to, with its role in each. */
  async list(
    accountId: string,
    limit = maxChannelListLimit,
  ): Promise<ChannelAccess[]> {
    return this.channels.listForMember(
      validateOwner(accountId),
      validateInt(limit, maxChannelListLimit, maxChannelListLimit, "Limit"),
    );
  }

  /** The type is fixed at creation; everything else may be edited. */
  async update(
    ownerId: string,
    id: string,
    input: ChannelPatch,
  ): Promise<Channel> {
    const owner = validateOwner(ownerId);
    const channelId = normalizeUuid(id);
    const patch: { -readonly [K in keyof ChannelPatch]: ChannelPatch[K] } = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (
        name.length === 0 ||
        Array.from(name).length > 100 ||
        /\p{Cc}/u.test(name)
      ) {
        throw new InputError(
          "Channel name must contain 1 to 100 characters without control characters.",
        );
      }
      patch.name = name;
    }
    if (input.retentionCount !== undefined) {
      patch.retentionCount = validateInt(
        input.retentionCount,
        defaultRetentionCount,
        maxRetentionCount,
        "Retention count",
      );
    }
    if (input.maxPayloadBytes !== undefined) {
      patch.maxPayloadBytes = validateInt(
        input.maxPayloadBytes,
        maxPayloadBytesLimit,
        maxPayloadBytesLimit,
        "Maximum payload size",
      );
    }
    if (input.encrypted !== undefined) {
      if (typeof input.encrypted !== "boolean") {
        throw new InputError("encrypted must be true or false.");
      }
      patch.encrypted = input.encrypted;
    }
    if (input.status !== undefined) {
      if (input.status !== "active" && input.status !== "disabled") {
        throw new InputError("Status must be active or disabled.");
      }
      patch.status = input.status;
    }
    if (Object.keys(patch).length === 0) {
      throw new InputError("Nothing to change.");
    }
    const result = channelId
      ? await this.channels.update(owner, channelId, patch)
      : null;
    if (result === "name_taken") {
      throw new InputError("A channel with that name already exists.");
    }
    if (!result) throw new NotFoundError("Channel not found.");
    return result;
  }

  /** Owner publishes (or clears) the public id of the chat's current key. */
  async setKeyId(
    ownerId: string,
    id: string,
    keyId: string | null,
  ): Promise<Channel> {
    const owner = validateOwner(ownerId);
    const channelId = normalizeUuid(id);
    if (keyId !== null && !/^[0-9a-f]{8}$/.test(keyId)) {
      throw new InputError("keyId must be 8 lowercase hex characters or null.");
    }
    const result = channelId
      ? await this.channels.update(owner, channelId, { keyId })
      : null;
    if (result === "name_taken" || !result) {
      throw new NotFoundError("Channel not found.");
    }
    return result;
  }

  async disable(ownerId: string, id: string): Promise<Channel> {
    const owner = validateOwner(ownerId);
    const channelId = normalizeUuid(id);
    const channel = channelId
      ? await this.channels.disable(owner, channelId)
      : null;
    if (!channel) throw new NotFoundError("Channel not found.");
    return channel;
  }
}

export class MessageService {
  constructor(
    private readonly channels: ChannelRepository,
    private readonly messages: MessageRepository,
    private readonly events?: MessageEvents,
    private readonly receipts?: ReceiptRepository,
  ) {}

  async publish(
    auth: AuthenticatedDevice,
    channelId: string,
    payload: unknown,
    replyTo?: string,
    /**
     * Default: chat messages notify, JSON messages don't. The sender decides
     * for JSON, since the hub can't tell an encrypted message from a reaction.
     */
    notify?: boolean,
  ): Promise<Message> {
    const channel = await this.authorizeChannel(
      auth,
      channelId,
      "channel:publish",
    );
    // A read-only member may read but never publish, on any transport.
    if ((auth.readOnlyChannelIds ?? []).includes(channel.id)) {
      throw new ForbiddenError("You have read-only access to this channel.");
    }
    const { type, value } = validatePayload(channel, payload);
    if (
      replyTo !== undefined &&
      !(await this.messages.existsInChannel(channel.id, replyTo))
    ) {
      throw new InputError("replyTo must be a message in this channel.");
    }
    const message = await this.messages.append({
      channelId: channel.id,
      senderDeviceId: auth.device.id,
      type,
      payload: value,
      ...(replyTo !== undefined && { replyTo }),
      retentionCount: channel.retentionCount,
    });
    // The message is stored; a failing listener must never fail the publish.
    try {
      this.events?.messagePublished(message, notify ?? channel.type === "chat");
    } catch {
      // Live delivery is best effort. Clients can always read history.
    }
    return message;
  }

  async readAsDevice(
    auth: AuthenticatedDevice,
    channelId: string,
    options: ReadMessagesOptions = {},
  ): Promise<MessagePage> {
    const channel = await this.authorizeChannel(
      auth,
      channelId,
      "channel:read",
    );
    const page = await this.page(
      channel.id,
      options,
      auth.historyFloors?.[channel.id],
    );
    return this.withReceipts(auth, channel.id, page, options);
  }

  /**
   * Which of the device's channels have messages newer than `after` (one
   * global cursor: message cursors increase across all channels). History
   * floors apply. With `waitMs` and `signal`, an empty answer waits until a
   * message lands in one of the channels or the time is up, then looks again.
   */
  async changesAsDevice(
    auth: AuthenticatedDevice,
    after: string | undefined,
    wait:
      | { waitMs: number; signal: ChannelSignal; aborted?: () => boolean }
      | undefined,
    extras: ChangesExtras = {},
  ): Promise<ChannelChanges> {
    if (!hasScope(auth.credential, "channel:read")) {
      throw new ForbiddenError("The credential lacks the required scope.");
    }
    if (after !== undefined && !cursorPattern.test(after)) {
      throw new InputError("Cursor is not valid.");
    }
    const { readsAfter, peersVersion, peers, pending } = extras;
    if (
      readsAfter !== undefined &&
      readsAfter !== "" &&
      !cursorPattern.test(readsAfter)
    ) {
      throw new InputError("readsAfter is not valid.");
    }
    const readEvents =
      readsAfter !== undefined ? this.receipts?.readEvents : undefined;
    const active = (
      await this.channels.findByIds(auth.credential.allowedChannelIds)
    ).filter((channel) => channel.status === "active");
    const channelIds = active.map((channel) => channel.id);
    const query = active.map((channel) => {
      const floor = auth.historyFloors?.[channel.id];
      return {
        channelId: channel.id,
        after: after !== undefined ? laterOf(after, floor) : (floor ?? null),
      };
    });
    const look = async (): Promise<ChannelChanges> => {
      const found = query.length > 0 ? await this.messages.latest(query) : [];
      let cursor = after ?? null;
      for (const row of found) {
        if (cursor === null || BigInt(row.cursor) > BigInt(cursor)) {
          cursor = row.cursor;
        }
      }
      const reads = readEvents
        ? await readEvents.call(
            this.receipts,
            channelIds,
            readsAfter === "" ? null : readsAfter!,
            auth.device.id,
            readEventsPageSize,
          )
        : undefined;
      const version = peers ? await peers.version(auth) : undefined;
      return {
        cursor,
        channels: found,
        channelIds,
        ...(reads && { reads }),
        ...(version !== undefined && { peersVersion: version }),
      };
    };
    // Something to report: a message, someone else's read, or a peer change.
    const news = (result: ChannelChanges) =>
      pending?.() === true ||
      result.channels.length > 0 ||
      (result.reads?.events.length ?? 0) > 0 ||
      (peersVersion !== undefined &&
        result.peersVersion !== undefined &&
        result.peersVersion !== peersVersion);

    if (!wait || wait.waitMs <= 0 || channelIds.length === 0) return look();
    const deadline = Date.now() + wait.waitMs;
    for (;;) {
      const sub = wait.signal.subscribe(channelIds);
      try {
        const result = await look();
        const left = deadline - Date.now();
        if (news(result) || left <= 0 || wait.aborted?.()) {
          return result;
        }
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          sub.promise,
          new Promise<void>((resolve) => (timer = setTimeout(resolve, left))),
        ]);
        clearTimeout(timer);
        if (Date.now() >= deadline || wait.aborted?.()) return look();
      } finally {
        sub.cancel();
      }
    }
  }

  /**
   * Marks a chat read up to `cursor` without fetching messages (they came
   * over a live connection). Never past the newest stored message.
   */
  async markReadAsDevice(
    auth: AuthenticatedDevice,
    channelId: string,
    cursor: string,
  ): Promise<{ channelId: string; cursor: string }> {
    const channel = await this.authorizeChannel(
      auth,
      channelId,
      "channel:read",
    );
    if (!cursorPattern.test(cursor)) {
      throw new InputError("Cursor is not valid.");
    }
    const [newest] = await this.messages.latest([
      { channelId: channel.id, after: null },
    ]);
    if (!newest || !this.receipts) return { channelId: channel.id, cursor };
    const upTo =
      BigInt(cursor) < BigInt(newest.cursor) ? cursor : newest.cursor;
    if (await this.receipts.markRead(channel.id, auth.device.id, upTo)) {
      try {
        this.events?.readMoved?.(channel.id, auth.device.id, upTo);
      } catch {
        // Telling others is best effort.
      }
    }
    return { channelId: channel.id, cursor: upTo };
  }

  /** Messages a reconnecting device missed since `after`, oldest first. */
  async replayAsDevice(
    auth: AuthenticatedDevice,
    channelId: string,
    after: string,
  ): Promise<MessageReplay> {
    const channel = await this.authorizeChannel(
      auth,
      channelId,
      "channel:read",
    );
    if (!cursorPattern.test(after))
      throw new InputError("Cursor is not valid.");
    const rows = await this.messages.after(
      channel.id,
      laterOf(after, auth.historyFloors?.[channel.id]),
      replayLimit + 1,
    );
    return {
      messages: rows.slice(0, replayLimit),
      truncated: rows.length > replayLimit,
    };
  }

  /**
   * An account may read any channel it belongs to (any role), including
   * disabled ones; one it doesn't belong to looks like "not found".
   */
  async readAsMember(
    accountId: string,
    channelId: string,
    options: ReadMessagesOptions = {},
  ): Promise<MessagePage> {
    const account = validateOwner(accountId);
    const id = normalizeUuid(channelId);
    const access = id ? await this.channels.findForMember(account, id) : null;
    if (!access) throw new NotFoundError("Channel not found.");
    return this.page(
      access.channel.id,
      options,
      access.historyFrom ?? undefined,
    );
  }

  /**
   * Checks that this credential may use the channel for `scope`. A channel it
   * may not use looks the same as one that doesn't exist.
   */
  async authorizeChannel(
    auth: AuthenticatedDevice,
    channelId: string,
    scope: CredentialScope,
  ): Promise<Channel> {
    if (!hasScope(auth.credential, scope)) {
      throw new ForbiddenError("The credential lacks the required scope.");
    }
    const id = normalizeUuid(channelId);
    if (!id || !auth.credential.allowedChannelIds.includes(id)) {
      throw new NotFoundError("Channel not found.");
    }
    const channel = await this.channels.findById(id);
    if (!channel || channel.status !== "active") {
      throw new NotFoundError("Channel not found.");
    }
    return channel;
  }

  /**
   * Fetching is reading: a device's own fetch moves its read position to the
   * newest message it received, unless it only peeked. Receipts are best
   * effort; a storage hiccup must never fail the read itself.
   */
  private async withReceipts(
    auth: AuthenticatedDevice,
    channelId: string,
    page: MessagePage,
    { before, peek }: ReadMessagesOptions,
  ): Promise<MessagePage> {
    const receipts = this.receipts;
    if (!receipts) return page;
    try {
      // Messages are newest first, so the first one is the newest received.
      const newest = page.messages[0];
      if (newest && !peek && before === undefined) {
        const moved = await receipts.markRead(
          channelId,
          auth.device.id,
          newest.cursor,
        );
        if (moved) {
          try {
            this.events?.readMoved?.(channelId, auth.device.id, newest.cursor);
          } catch {
            // Waking waiters is best effort.
          }
        }
      }
      const readers = await receipts.readers(channelId);
      const ids = new Set([
        ...page.messages.map((m) => m.senderDeviceId),
        ...readers.map((r) => r.deviceId),
      ]);
      const names = await receipts.deviceNames([...ids]);
      return {
        ...page,
        readers,
        devices: [...names].map(([id, name]) => ({ id, name })),
      };
    } catch {
      return page;
    }
  }

  private async page(
    channelId: string,
    { limit, before, after }: ReadMessagesOptions,
    floor?: string,
  ): Promise<MessagePage> {
    const size = validateInt(
      limit,
      defaultMessageLimit,
      maxMessageLimit,
      "Limit",
    );
    if (
      (before !== undefined && !cursorPattern.test(before)) ||
      (after !== undefined && !cursorPattern.test(after))
    ) {
      throw new InputError("Cursor is not valid.");
    }
    if (before !== undefined && after !== undefined) {
      throw new InputError("Use either before or after, not both.");
    }
    if (after !== undefined) {
      const rows = await this.messages.after(
        channelId,
        laterOf(after, floor),
        size,
      );
      return { messages: rows.reverse(), nextCursor: null };
    }
    const rows = await this.messages.recent(channelId, size + 1, before, floor);
    const messages = rows.slice(0, size);
    const last = messages.at(-1);
    return {
      messages,
      nextCursor: rows.length > size && last ? last.cursor : null,
    };
  }
}
