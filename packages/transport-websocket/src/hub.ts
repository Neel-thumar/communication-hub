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
  type LiveClientFrame,
  type LiveErrorCode,
  type LiveServerFrame,
  type OperationsResponse,
} from "@hub/contracts";
import type { Message } from "@hub/domain";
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
    "publish" | "authorizeChannel" | "replayAsDevice"
  >;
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
  /** Call when the socket has closed, however that happened. */
  closed(): void;
}

class Connection implements LiveConnection {
  readonly subscriptions = new Map<string, Subscription>();
  private readonly frameLimiter: TokenBucketLimiter;
  private violations = 0;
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

  closed(): void {
    if (this.isClosed) return;
    this.isClosed = true;
    this.hub.forget(this);
  }

  send(frame: LiveServerFrame): void {
    if (this.isClosed) return;
    if (this.socket.bufferedAmount > this.options.maxBufferedBytes) {
      this.close(liveCloseCodes.policyViolation, "Client is too slow.");
      return;
    }
    try {
      this.socket.send(JSON.stringify(frame));
    } catch {
      this.closed();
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

  close(code: number, reason: string): void {
    if (this.isClosed) return;
    this.closed();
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
    }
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

  deliver(message: Message): void {
    const subscription = this.subscriptions.get(message.channelId);
    if (!subscription) return;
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
  private readonly connections = new Set<Connection>();
  private readonly byChannel = new Map<string, Set<Connection>>();

  constructor(deps: LiveHubDeps) {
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
  messagePublished(message: Message): void {
    const subscribers = this.byChannel.get(message.channelId);
    if (!subscribers) return;
    for (const connection of [...subscribers]) connection.deliver(message);
  }

  /**
   * Re-checks every connection against the database, so expiry and changes
   * made elsewhere (for example from the command line) take effect promptly.
   */
  async revalidate(): Promise<void> {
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
      connection.auth = auth;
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
