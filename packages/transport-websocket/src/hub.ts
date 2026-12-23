import {
  ForbiddenError,
  InputError,
  NotFoundError,
  TokenBucketLimiter,
  type AuthenticatedDevice,
  type MessageEvents,
  type MessageService,
} from "@hub/application";
import {
  liveCloseCodes,
  liveProtocolVersion,
  toMessageDto,
  type LiveCallDto,
  type LiveClientFrame,
  type LiveErrorCode,
  type LiveServerFrame,
  type LiveWatchEvent,
  type OperationsResponse,
} from "@hub/contracts";
import { hasScope, type Message } from "@hub/domain";
import { parseClientFrame } from "./protocol.js";

/** The little a connection needs from a WebSocket; easy to fake in tests. */
export interface LiveSocket {
  send(data: string): void;
  close(code: number, reason: string): void;
  readonly bufferedAmount: number;
}

export interface LiveOptions {
  heartbeatSeconds: number;
  maxFrameBytes: number;
  maxSubscriptions: number;
  maxConnectionsPerCredential: number;
  maxConnections: number;
  /** A client this far behind is disconnected instead of buffered forever. */
  maxBufferedBytes: number;
  /** Frames a connection may send in a burst, then per second. */
  frameBurst: number;
  framesPerSecond: number;
  /** Bad or over-rate frames tolerated before the connection is closed. */
  maxViolations: number;
  /** Live messages held while a replay is being read. */
  maxPendingMessages: number;
}

export const defaultLiveOptions: LiveOptions = {
  heartbeatSeconds: 30,
  maxFrameBytes: 80_000,
  maxSubscriptions: 50,
  maxConnectionsPerCredential: 5,
  maxConnections: 1000,
  maxBufferedBytes: 1_048_576,
  frameBurst: 30,
  framesPerSecond: 10,
  maxViolations: 10,
  maxPendingMessages: 1000,
};

export interface LiveLogger {
  warn(details: object, message: string): void;
}

export interface LiveHubDeps {
  authenticate(token: string): Promise<AuthenticatedDevice | null>;
  messages: Pick<
    MessageService,
    "publish" | "authorizeChannel" | "replayAsDevice" | "markReadAsDevice"
  >;
  /** A connected device is online for as long as the connection lasts. */
  presence?: {
    hold(deviceId: string, channelIds: readonly string[]): () => void;
    seen(deviceId: string, channelIds: readonly string[]): void;
  };
  /**
   * The connection broke before the device proved it got this message, which
   * was one to notify about (a phone
   * that lost its network), so tell it another way.
   */
  undelivered?(deviceId: string, message: Message): void;
  /** Shared with REST so both transports count against one publish budget. */
  publishLimiter?: TokenBucketLimiter;
  options?: Partial<LiveOptions>;
  logger?: LiveLogger;
}

interface Subscription {
  state: "replaying" | "live";
  pending: Message[];
}

export interface LiveConnection {
  /** Handles one text frame. Frames of a connection run strictly in order. */
  receive(text: string): Promise<void>;
  /**
   * Call when the socket has closed, however that happened. `clean` = the
   * client said goodbye, so it got everything but the very last messages.
   */
  closed(clean?: boolean): void;
  /** Call when a transport ping goes out and when its answer comes back. */
  pinging(): void;
  ponged(): void;
}

/** After a clean close, messages this fresh may have crossed the goodbye. */
const crossedCloseMs = 2_000;

interface Unconfirmed {
  message: Message;
  sentAt: number;
}

const sameIds = (a: readonly string[] = [], b: readonly string[] = []) =>
  a.length === b.length && a.every((id) => b.includes(id));

class Connection implements LiveConnection {
  readonly subscriptions = new Map<string, Subscription>();
  private readonly frameLimiter: TokenBucketLimiter;
  private violations = 0;
  watching: ReadonlySet<LiveWatchEvent> = new Set();
  // Newest message to notify about per channel that the client has not proved
  // it received (others would hide it, e.g. a reaction after a message): a pong
  // confirms everything sent before its ping.
  private unconfirmed = new Map<string, Unconfirmed>();
  private beforePing = new Map<string, Unconfirmed>();
  releasePresence: (() => void) | undefined;
  private chain: Promise<void> = Promise.resolve();
  isClosed = false;

  constructor(
    private readonly hub: LiveHub,
    readonly socket: LiveSocket,
    public auth: AuthenticatedDevice,
    readonly token: string,
    private readonly options: LiveOptions,
  ) {
    this.frameLimiter = new TokenBucketLimiter({
      capacity: options.frameBurst,
      refillPerSecond: options.framesPerSecond,
      maxKeys: 1,
    });
  }

  receive(text: string): Promise<void> {
    if (this.isClosed) return Promise.resolve();
    this.chain = this.chain.then(() => this.handle(text));
    return this.chain;
  }

  closed(clean = true): void {
    if (this.isClosed) return;
    this.isClosed = true;
    this.hub.forget(this);
    this.releasePresence?.();
    const since = clean ? Date.now() - crossedCloseMs : 0;
    const lost = new Map([...this.beforePing, ...this.unconfirmed]);
    for (const { message, sentAt } of lost.values()) {
      if (sentAt >= since) this.hub.lost(this.auth.device.id, message);
    }
  }

  pinging(): void {
    for (const [id, sent] of this.unconfirmed) this.beforePing.set(id, sent);
    this.unconfirmed = new Map();
  }

  ponged(): void {
    this.beforePing = new Map();
  }

  send(frame: LiveServerFrame): void {
    if (this.isClosed) return;
    if (this.socket.bufferedAmount > this.options.maxBufferedBytes) {
      this.close(liveCloseCodes.policyViolation, "Client is too slow.", false);
      return;
    }
    try {
      this.socket.send(JSON.stringify(frame));
    } catch {
      this.closed(false);
    }
  }

  error(
    code: LiveErrorCode,
    message: string,
    requestId?: string,
    retryAfterMs?: number,
  ) {
    this.send({
      version: liveProtocolVersion,
      type: "error",
      ...(requestId !== undefined && { requestId }),
      code,
      message,
      ...(retryAfterMs !== undefined && { retryAfterMs }),
    });
  }

  close(code: number, reason: string, clean = true): void {
    if (this.isClosed) return;
    this.closed(clean);
    try {
      this.socket.close(code, reason);
    } catch {
      // The socket is already gone.
    }
  }

  /** Counts a misbehaving frame; too many and the connection is dropped. */
  private violation(): boolean {
    this.violations += 1;
    if (this.violations >= this.options.maxViolations) {
      this.close(
        liveCloseCodes.policyViolation,
        "Too many invalid or excessive frames.",
      );
      return true;
    }
    return false;
  }

  private async handle(text: string): Promise<void> {
    if (this.isClosed) return;

    const allowance = this.frameLimiter.take("c");
    if (!allowance.allowed) {
      if (!this.violation()) {
        this.error(
          "rate_limited",
          "Sending too fast.",
          undefined,
          allowance.retryAfterMs,
        );
      }
      return;
    }

    const parsed = parseClientFrame(text);
    if (!parsed.ok) {
      if (!this.violation())
        this.error(parsed.code, parsed.message, parsed.requestId);
      return;
    }

    const frame = parsed.frame;
    try {
      await this.dispatch(frame);
    } catch (err) {
      this.reportFailure(err, frame.requestId);
    }
  }

  private reportFailure(err: unknown, requestId: string): void {
    if (err instanceof InputError)
      this.error("bad_request", err.message, requestId);
    else if (err instanceof ForbiddenError)
      this.error("forbidden", err.message, requestId);
    else if (err instanceof NotFoundError)
      this.error("not_found", err.message, requestId);
    else {
      this.hub.logger?.warn({ err }, "Live frame failed");
      this.error("internal_error", "Internal error.", requestId);
    }
  }

  private async dispatch(frame: LiveClientFrame): Promise<void> {
    switch (frame.type) {
      case "ping":
        this.send({
          version: liveProtocolVersion,
          type: "pong",
          requestId: frame.requestId,
        });
        return;
      case "unsubscribe":
        return this.unsubscribe(frame);
      case "subscribe":
        return this.subscribe(frame);
      case "publish":
        return this.publish(frame);
      case "watch":
        return this.watch(frame);
      case "read":
        return this.markRead(frame);
      case "typing":
        return this.typing(frame);
    }
  }

  private watch(frame: Extract<LiveClientFrame, { type: "watch" }>): void {
    if (!hasScope(this.auth.credential, "channel:read")) {
      throw new ForbiddenError("The credential lacks the required scope.");
    }
    this.watching = new Set(frame.events);
    this.send({
      version: liveProtocolVersion,
      type: "watching",
      requestId: frame.requestId,
      events: frame.events,
    });
  }

  private async markRead(frame: Extract<LiveClientFrame, { type: "read" }>) {
    const saved = await this.hub.messages.markReadAsDevice(
      this.auth,
      frame.channelId,
      frame.cursor,
    );
    this.send({
      version: liveProtocolVersion,
      type: "read.saved",
      requestId: frame.requestId,
      ...saved,
    });
  }

  // In memory only: typing never touches the database.
  private typing(frame: Extract<LiveClientFrame, { type: "typing" }>): void {
    const channelId = frame.channelId.toLowerCase();
    if (!this.subscriptions.has(channelId)) {
      throw new NotFoundError("Not subscribed to that channel.");
    }
    if (
      !hasScope(this.auth.credential, "channel:publish") ||
      this.auth.readOnlyChannelIds?.includes(channelId)
    ) {
      throw new ForbiddenError("You have read-only access to this channel.");
    }
    this.hub.typing(this.auth.device.id, channelId, frame.active);
  }

  private unsubscribe(
    frame: Extract<LiveClientFrame, { type: "unsubscribe" }>,
  ): void {
    const key = frame.channelId.toLowerCase();
    if (!this.subscriptions.has(key)) {
      throw new NotFoundError("Not subscribed to that channel.");
    }
    this.hub.unsubscribe(this, key);
    this.send({
      version: liveProtocolVersion,
      type: "unsubscribed",
      requestId: frame.requestId,
      channelId: key,
    });
  }

  private async publish(frame: Extract<LiveClientFrame, { type: "publish" }>) {
    const allowance = this.hub.publishLimiter?.take(this.auth.credential.id);
    if (allowance && !allowance.allowed) {
      this.error(
        "rate_limited",
        "Publishing too fast.",
        frame.requestId,
        allowance.retryAfterMs,
      );
      return;
    }
    const message = await this.hub.messages.publish(
      this.auth,
      frame.channelId,
      frame.payload,
      frame.replyTo,
      ...(frame.notify !== undefined ? [frame.notify] : []),
    );
    this.send({
      version: liveProtocolVersion,
      type: "published",
      requestId: frame.requestId,
      channelId: message.channelId,
      messageId: message.id,
      cursor: message.cursor,
    });
  }

  private async subscribe(
    frame: Extract<LiveClientFrame, { type: "subscribe" }>,
  ) {
    if (this.subscriptions.size >= this.options.maxSubscriptions) {
      this.error(
        "too_many_subscriptions",
        `At most ${this.options.maxSubscriptions} subscriptions per connection.`,
        frame.requestId,
      );
      return;
    }
    const channel = await this.hub.messages.authorizeChannel(
      this.auth,
      frame.channelId,
      "channel:read",
    );
    if (this.isClosed) return;
    if (this.subscriptions.has(channel.id)) {
      throw new InputError("Already subscribed to this channel.");
    }

    // Register first so messages published while the replay is read are kept,
    // then sent after it with duplicates removed: no gap and no repeat.
    const subscription: Subscription = { state: "replaying", pending: [] };
    this.subscriptions.set(channel.id, subscription);
    this.hub.register(this, channel.id);

    let replayed = 0;
    let truncated = false;
    let lastCursor: bigint | null = null;
    try {
      if (frame.after !== undefined) {
        const replay = await this.hub.messages.replayAsDevice(
          this.auth,
          channel.id,
          frame.after,
        );
        if (this.isClosed) return;
        for (const message of replay.messages) {
          this.send({
            version: liveProtocolVersion,
            type: "message",
            channelId: channel.id,
            message: toMessageDto(message),
          });
          lastCursor = BigInt(message.cursor);
        }
        replayed = replay.messages.length;
        truncated = replay.truncated;
      }
    } catch (err) {
      this.hub.unsubscribe(this, channel.id);
      throw err;
    }
    if (this.isClosed) return;

    this.send({
      version: liveProtocolVersion,
      type: "subscribed",
      requestId: frame.requestId,
      channelId: channel.id,
      replayed,
      truncated,
    });
    subscription.state = "live";
    for (const message of subscription.pending) {
      if (lastCursor === null || BigInt(message.cursor) > lastCursor) {
        this.sendMessage(message);
      }
    }
    subscription.pending = [];
  }

  deliver(message: Message, notify: boolean): void {
    const subscription = this.subscriptions.get(message.channelId);
    if (!subscription) return;
    if (notify && message.senderDeviceId !== this.auth.device.id) {
      this.unconfirmed.set(message.channelId, {
        message,
        sentAt: Date.now(),
      });
    }
    if (subscription.state === "replaying") {
      if (subscription.pending.length >= this.options.maxPendingMessages) {
        this.close(1013, "Too many messages while subscribing; try again.");
        return;
      }
      subscription.pending.push(message);
      return;
    }
    this.sendMessage(message);
  }

  private sendMessage(message: Message): void {
    this.send({
      version: liveProtocolVersion,
      type: "message",
      channelId: message.channelId,
      message: toMessageDto(message),
    });
  }

  endSubscription(
    channelId: string,
    reason: "channel_unavailable" | "access_revoked",
  ) {
    if (!this.subscriptions.has(channelId)) return;
    this.hub.unsubscribe(this, channelId);
    this.send({
      version: liveProtocolVersion,
      type: "subscription.ended",
      channelId,
      reason,
    });
  }
}

/**
 * Tracks live connections and delivers each stored message to the devices
 * subscribed to its channel. Transport-agnostic: a WebSocket server feeds it
 * sockets and text frames.
 */
export class LiveHub implements MessageEvents {
  readonly messages: LiveHubDeps["messages"];
  readonly publishLimiter: TokenBucketLimiter | undefined;
  readonly logger: LiveLogger | undefined;
  readonly options: LiveOptions;
  private readonly authenticate: LiveHubDeps["authenticate"];
  private readonly deps: LiveHubDeps;
  private revalidating: Promise<void> | undefined;
  private revalidateAgain = false;
  private readonly connections = new Set<Connection>();
  private readonly byChannel = new Map<string, Set<Connection>>();

  constructor(deps: LiveHubDeps) {
    this.deps = deps;
    this.messages = deps.messages;
    this.publishLimiter = deps.publishLimiter;
    this.logger = deps.logger;
    this.authenticate = deps.authenticate;
    this.options = { ...defaultLiveOptions, ...deps.options };
  }

  get connectionCount(): number {
    return this.connections.size;
  }

  snapshot(): OperationsResponse["live"] {
    const devices = new Map<
      string,
      OperationsResponse["live"]["devices"][number]
    >();
    let subscriptions = 0;
    for (const connection of this.connections) {
      const { id, name } = connection.auth.device;
      let device = devices.get(id);
      if (!device) {
        device = { id, name, connections: 0, subscriptions: 0 };
        devices.set(id, device);
      }
      device.connections++;
      device.subscriptions += connection.subscriptions.size;
      subscriptions += connection.subscriptions.size;
    }
    return {
      connectionLimit: this.options.maxConnections,
      subscriptions,
      devices: [...devices.values()],
    };
  }

  /** Whether another connection for this credential may be accepted now. */
  canAccept(credentialId: string): boolean {
    if (this.connections.size >= this.options.maxConnections) return false;
    let count = 0;
    for (const connection of this.connections) {
      if (connection.auth.credential.id === credentialId) count += 1;
    }
    return count < this.options.maxConnectionsPerCredential;
  }

  attach(
    socket: LiveSocket,
    auth: AuthenticatedDevice,
    token: string,
  ): LiveConnection {
    const connection = new Connection(this, socket, auth, token, this.options);
    this.connections.add(connection);
    connection.releasePresence = this.deps.presence?.hold(
      auth.device.id,
      auth.credential.allowedChannelIds,
    );
    connection.send({
      version: liveProtocolVersion,
      type: "hello",
      deviceId: auth.device.id,
      credentialId: auth.credential.id,
      heartbeatSeconds: this.options.heartbeatSeconds,
      maxFrameBytes: this.options.maxFrameBytes,
    });
    return connection;
  }

  /** Delivers a stored message to every device subscribed to its channel. */
  messagePublished(message: Message, notify: boolean): void {
    const subscribers = this.byChannel.get(message.channelId);
    if (!subscribers) return;
    for (const connection of [...subscribers])
      connection.deliver(message, notify);
  }

  /** True when a message in this chat reaches the device over a connection. */
  isSubscribed(deviceId: string, channelId: string): boolean {
    for (const connection of this.byChannel.get(channelId) ?? []) {
      if (connection.auth.device.id === deviceId) return true;
    }
    return false;
  }

  /** True when the device has a connection that asked for these events. */
  isWatching(deviceId: string, event: LiveWatchEvent): boolean {
    for (const connection of this.connections) {
      if (
        connection.auth.device.id === deviceId &&
        connection.watching.has(event)
      ) {
        return true;
      }
    }
    return false;
  }

  /** Another device's read position moved. */
  readMoved(channelId: string, deviceId: string, cursor: string): void {
    this.tell("reads", [channelId], deviceId, {
      version: liveProtocolVersion,
      type: "read",
      channelId,
      deviceId,
      latestReadCursor: cursor,
      readAt: new Date().toISOString(),
    });
  }

  presenceChanged(change: {
    deviceId: string;
    online: boolean;
    channelIds: readonly string[];
    at: Date;
  }): void {
    this.tell("presence", change.channelIds, change.deviceId, {
      version: liveProtocolVersion,
      type: "presence",
      deviceId: change.deviceId,
      online: change.online,
      at: change.at.toISOString(),
    });
  }

  /** Tells one device about its call. */
  callChanged(
    deviceId: string,
    event: "ringing" | "accepted" | "ended",
    call: LiveCallDto,
  ): void {
    for (const connection of [...this.connections]) {
      if (
        connection.auth.device.id === deviceId &&
        connection.watching.has("calls")
      ) {
        connection.send({
          version: liveProtocolVersion,
          type: "call",
          event,
          call,
        });
      }
    }
  }

  // To every connection that watches `event`, can read one of the channels
  // and does not belong to the device the event is about.
  private tell(
    event: LiveWatchEvent,
    channelIds: readonly string[],
    aboutDeviceId: string,
    frame: LiveServerFrame,
  ): void {
    for (const connection of [...this.connections]) {
      if (
        connection.watching.has(event) &&
        connection.auth.device.id !== aboutDeviceId &&
        channelIds.some((id) =>
          connection.auth.credential.allowedChannelIds.includes(id),
        )
      ) {
        connection.send(frame);
      }
    }
  }

  /** Closes connections whose token has run out. Memory only, no database. */
  dropExpired(now = Date.now()): void {
    for (const connection of [...this.connections]) {
      const expiresAt = connection.auth.credential.expiresAt;
      if (expiresAt && expiresAt.getTime() <= now) {
        connection.close(
          liveCloseCodes.credentialInvalid,
          "Credential is no longer valid.",
        );
      }
    }
  }

  /**
   * Re-checks every connection against the database: after any request that
   * may have changed access, and now and then for changes made elsewhere (for
   * example from the command line). Calls that arrive during a run share one
   * further run, so each caller sees its own change applied.
   */
  revalidate(): Promise<void> {
    if (this.revalidating) {
      this.revalidateAgain = true;
      return this.revalidating;
    }
    const run = async () => {
      do {
        this.revalidateAgain = false;
        await this.checkAll();
      } while (this.revalidateAgain);
    };
    this.revalidating = run().finally(() => (this.revalidating = undefined));
    return this.revalidating;
  }

  private async checkAll(): Promise<void> {
    for (const connection of [...this.connections]) {
      if (connection.isClosed) continue;
      let auth: AuthenticatedDevice | null;
      try {
        auth = await this.authenticate(connection.token);
      } catch (err) {
        this.logger?.warn({ err }, "Live revalidation skipped");
        continue;
      }
      if (!auth) {
        connection.close(
          liveCloseCodes.credentialInvalid,
          "Credential is no longer valid.",
        );
        continue;
      }
      const before = connection.auth;
      connection.auth = auth;
      const { allowedChannelIds } = auth.credential;
      const readOnly = auth.readOnlyChannelIds ?? [];
      if (
        !sameIds(before.credential.allowedChannelIds, allowedChannelIds) ||
        !sameIds(before.readOnlyChannelIds, readOnly)
      ) {
        this.deps.presence?.seen(auth.device.id, allowedChannelIds);
        if (connection.watching.has("channels")) {
          connection.send({
            version: liveProtocolVersion,
            type: "channels.changed",
            channelIds: [...allowedChannelIds],
            readOnlyChannelIds: [...readOnly],
          });
        }
      }
      for (const channelId of [...connection.subscriptions.keys()]) {
        try {
          await this.messages.authorizeChannel(auth, channelId, "channel:read");
        } catch (err) {
          if (err instanceof NotFoundError) {
            connection.endSubscription(channelId, "channel_unavailable");
          } else if (err instanceof ForbiddenError) {
            connection.endSubscription(channelId, "access_revoked");
          } else {
            this.logger?.warn({ err }, "Live revalidation skipped");
          }
        }
      }
    }
  }

  closeCredential(credentialId: string): void {
    for (const connection of [...this.connections]) {
      if (connection.auth.credential.id === credentialId) {
        connection.close(
          liveCloseCodes.credentialInvalid,
          "Credential was revoked.",
        );
      }
    }
  }

  closeDevice(deviceId: string): void {
    for (const connection of [...this.connections]) {
      if (connection.auth.device.id === deviceId) {
        connection.close(
          liveCloseCodes.credentialInvalid,
          "Device was disabled.",
        );
      }
    }
  }

  channelUnavailable(channelId: string): void {
    for (const connection of [...(this.byChannel.get(channelId) ?? [])]) {
      connection.endSubscription(channelId, "channel_unavailable");
    }
  }

  closeAll(code: number, reason: string): void {
    for (const connection of [...this.connections])
      connection.close(code, reason);
  }

  // --- used by Connection ---

  typing(deviceId: string, channelId: string, active: boolean): void {
    for (const connection of [...(this.byChannel.get(channelId) ?? [])]) {
      if (
        connection.watching.has("typing") &&
        connection.auth.device.id !== deviceId
      ) {
        connection.send({
          version: liveProtocolVersion,
          type: "typing",
          channelId,
          deviceId,
          active,
        });
      }
    }
  }

  lost(deviceId: string, message: Message): void {
    if (this.isSubscribed(deviceId, message.channelId)) return;
    this.deps.undelivered?.(deviceId, message);
  }

  register(connection: Connection, channelId: string): void {
    let set = this.byChannel.get(channelId);
    if (!set) this.byChannel.set(channelId, (set = new Set()));
    set.add(connection);
  }

  unsubscribe(connection: Connection, channelId: string): void {
    connection.subscriptions.delete(channelId);
    const set = this.byChannel.get(channelId);
    set?.delete(connection);
    if (set?.size === 0) this.byChannel.delete(channelId);
  }

  forget(connection: Connection): void {
    this.connections.delete(connection);
    for (const channelId of [...connection.subscriptions.keys()]) {
      this.unsubscribe(connection, channelId);
    }
  }
}
