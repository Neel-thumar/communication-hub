import {
  hasScope,
  isChannelType,
  type Channel,
  type CredentialScope,
  type Message,
} from "@hub/domain";
import type { AuthenticatedDevice } from "./credentials.js";
import { ForbiddenError, InputError, NotFoundError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

export interface NewChannel {
  readonly type: Channel["type"];
  readonly name: string;
  readonly retentionCount: number;
  readonly maxPayloadBytes: number;
}

export interface ChannelRepository {
  /** Returns null when the name is taken (case-insensitive). */
  create(input: NewChannel): Promise<Channel | null>;
  findById(id: string): Promise<Channel | null>;
  /** Newest first. */
  list(limit: number): Promise<Channel[]>;
  disable(id: string): Promise<Channel | null>;
  /** Null when missing; "name_taken" when another channel has that name. */
  update(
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
}

export interface NewMessage {
  readonly channelId: string;
  readonly senderDeviceId: string;
  readonly type: string;
  readonly payload: unknown;
  readonly retentionCount: number;
}

export interface MessageRepository {
  /** Stores the message and drops the channel's messages beyond its retention. */
  append(input: NewMessage): Promise<Message>;
  /** Newest first; `before` is a cursor from an earlier result. */
  recent(channelId: string, limit: number, before?: string): Promise<Message[]>;
  /** Oldest first: messages newer than `after`, a cursor from an earlier result. */
  after(channelId: string, after: string, limit: number): Promise<Message[]>;
}

export interface ChannelReader {
  readonly deviceId: string;
  /** Cursor of the newest message this device has fetched. */
  readonly lastReadCursor: string;
  readonly lastReadAt: Date;
}

/** Who has fetched how far, for read receipts. */
export interface ReceiptRepository {
  /** Moves the device's read position forward; it never moves back. */
  markRead(channelId: string, deviceId: string, cursor: string): Promise<void>;
  readers(channelId: string): Promise<ChannelReader[]>;
  /** Device display names by id; unknown ids are absent. */
  deviceNames(ids: string[]): Promise<Map<string, string>>;
}

/** Told about every stored message so live transports can deliver it. */
export interface MessageEvents {
  /** Must not throw or block; delivery problems are the listener's to handle. */
  messagePublished(message: Message): void;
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

export class ChannelService {
  constructor(private readonly channels: ChannelRepository) {}

  async create(input: CreateChannelInput): Promise<Channel> {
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
    const channel = await this.channels.create({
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

  async list(limit = maxChannelListLimit): Promise<Channel[]> {
    return this.channels.list(
      validateInt(limit, maxChannelListLimit, maxChannelListLimit, "Limit"),
    );
  }

  /** The type is fixed at creation; everything else may be edited. */
  async update(id: string, input: ChannelPatch): Promise<Channel> {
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
      ? await this.channels.update(channelId, patch)
      : null;
    if (result === "name_taken") {
      throw new InputError("A channel with that name already exists.");
    }
    if (!result) throw new NotFoundError("Channel not found.");
    return result;
  }

  async disable(id: string): Promise<Channel> {
    const channelId = normalizeUuid(id);
    const channel = channelId ? await this.channels.disable(channelId) : null;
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
  ): Promise<Message> {
    const channel = await this.authorizeChannel(
      auth,
      channelId,
      "channel:publish",
    );
    const { type, value } = validatePayload(channel, payload);
    const message = await this.messages.append({
      channelId: channel.id,
      senderDeviceId: auth.device.id,
      type,
      payload: value,
      retentionCount: channel.retentionCount,
    });
    // The message is stored; a failing listener must never fail the publish.
    try {
      this.events?.messagePublished(message);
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
    const page = await this.page(channel.id, options);
    return this.withReceipts(auth, channel.id, page, options);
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
    const rows = await this.messages.after(channel.id, after, replayLimit + 1);
    return {
      messages: rows.slice(0, replayLimit),
      truncated: rows.length > replayLimit,
    };
  }

  /** Admins may read any channel, including disabled ones. */
  async readAsAdmin(
    channelId: string,
    options: ReadMessagesOptions = {},
  ): Promise<MessagePage> {
    const id = normalizeUuid(channelId);
    const channel = id ? await this.channels.findById(id) : null;
    if (!channel) throw new NotFoundError("Channel not found.");
    return this.page(channel.id, options);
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
        await receipts.markRead(channelId, auth.device.id, newest.cursor);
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
      const rows = await this.messages.after(channelId, after, size);
      return { messages: rows.reverse(), nextCursor: null };
    }
    const rows = await this.messages.recent(channelId, size + 1, before);
    const messages = rows.slice(0, size);
    const last = messages.at(-1);
    return {
      messages,
      nextCursor: rows.length > size && last ? last.cursor : null,
    };
  }
}
