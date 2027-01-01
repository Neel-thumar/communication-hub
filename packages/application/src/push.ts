import type { Message } from "@hub/domain";
import type { AuthenticatedDevice } from "./credentials.js";
import { ForbiddenError, InputError } from "./errors.js";
import { normalizeUuid } from "./uuid.js";

export const pushLimits = {
  /** More messages in one chat within this time become one later push. */
  burstMs: 5_000,
  messageTtlSeconds: 86_400,
  minTokenChars: 20,
  maxTokenChars: 1024,
} as const;

export interface PushTarget {
  readonly deviceId: string;
  readonly token: string;
}

export interface PushNote {
  readonly token: string;
  readonly ttlSeconds: number;
  /** Ids only: never message text, chat names or people's names. */
  readonly data: Readonly<Record<string, string>>;
}

/** "gone" = the token is dead and must be forgotten. */
export type PushResult = "sent" | "gone" | "failed";

export interface PushSender {
  send(note: PushNote): Promise<PushResult>;
}

export interface ChannelMute {
  readonly channelId: string;
  /** null = until unmuted. */
  readonly until: Date | null;
}

export interface CallTargetOptions {
  /** Devices of the caller's own account count too. */
  readonly own: boolean;
  /** Only this device. */
  readonly deviceId?: string;
}

export interface PushRepository {
  /** Saves the phone's token; a token moves to the device that sent it last. */
  register(deviceId: string, token: string): Promise<void>;
  unregister(deviceId: string): Promise<void>;
  /** Forgets a dead token, whichever device has it. */
  forget(token: string): Promise<void>;
  find(deviceId: string): Promise<PushTarget | null>;
  /**
   * Phones to tell about a new message: able to read the chat now (active
   * device, attached, owner a member and not suspended, a working token),
   * registered for push, chat not muted, and not the sending device.
   */
  messageTargets(
    channelId: string,
    exceptDeviceId: string,
  ): Promise<PushTarget[]>;
  /**
   * The phone in the chat that registered last: another person's, or with
   * `own` also one of the caller's account. Never the caller or a guest.
   */
  callTarget(
    channelId: string,
    callerDeviceId: string,
    options: CallTargetOptions,
  ): Promise<(PushTarget & { name: string }) | null>;
  mute(deviceId: string, channelId: string, until: Date | null): Promise<void>;
  unmute(deviceId: string, channelId: string): Promise<void>;
  mutes(deviceId: string): Promise<ChannelMute[]>;
}

export interface PushLogger {
  warn(details: object, message: string): void;
}

interface Burst {
  timer: ReturnType<typeof setTimeout>;
  waiting?: { message: Message; token: string };
}

/**
 * Tells phones whose app is not connected that something happened. A push is
 * only a doorbell: the message itself stays in the database and the app
 * fetches it, so a lost push never loses a message.
 */
export class PushService {
  private readonly bursts = new Map<string, Burst>();
  private stopped = false;

  constructor(
    private readonly repo: PushRepository,
    private readonly sender: PushSender,
    /** True when the device already gets this chat over a live connection. */
    private readonly isLive: (deviceId: string, channelId: string) => boolean,
    private readonly enabled: () => Promise<boolean> = async () => true,
    private readonly logger?: PushLogger,
    private readonly now: () => number = () => Date.now(),
    private readonly burstMs: number = pushLimits.burstMs,
  ) {}

  isEnabled(): Promise<boolean> {
    return this.enabled();
  }

  async register(auth: AuthenticatedDevice, token: string): Promise<void> {
    if (
      token.length < pushLimits.minTokenChars ||
      token.length > pushLimits.maxTokenChars ||
      !/^[\x21-\x7e]+$/.test(token)
    ) {
      throw new InputError("The push token is not valid.");
    }
    await this.repo.register(auth.device.id, token);
  }

  async unregister(auth: AuthenticatedDevice): Promise<void> {
    await this.repo.unregister(auth.device.id);
  }

  async status(auth: AuthenticatedDevice) {
    const [target, mutes, enabled] = await Promise.all([
      this.repo.find(auth.device.id),
      this.repo.mutes(auth.device.id),
      this.enabled(),
    ]);
    return { enabled, registered: target !== null, mutes };
  }

  async mute(
    auth: AuthenticatedDevice,
    channelId: string,
    until: Date | null,
  ): Promise<void> {
    if (
      until !== null &&
      (Number.isNaN(until.getTime()) || until.getTime() <= this.now())
    ) {
      throw new InputError("until must be a time in the future.");
    }
    await this.repo.mute(auth.device.id, channelId, until);
  }

  async unmute(auth: AuthenticatedDevice, channelId: string): Promise<void> {
    const id = normalizeUuid(channelId);
    if (!id) throw new InputError("Channel ID must be a UUID.");
    await this.repo.unmute(auth.device.id, id);
  }

  /** A push to the calling phone itself, to check its set-up. */
  async test(auth: AuthenticatedDevice): Promise<PushResult> {
    if (!(await this.enabled())) {
      throw new ForbiddenError("Push notifications are turned off.");
    }
    const target = await this.repo.find(auth.device.id);
    if (!target) throw new InputError("This device has no push token yet.");
    return this.deliver(target.token, { type: "test" }, 60);
  }

  /** Fire and forget: a push problem never fails or delays a publish. */
  messagePublished(message: Message, notify: boolean): void {
    if (!notify) return;
    void this.guard(async () => {
      if (!(await this.enabled())) return;
      const targets = await this.repo.messageTargets(
        message.channelId,
        message.senderDeviceId,
      );
      for (const target of targets) {
        // Checked after the lookup, so a phone that just left is not missed.
        if (!this.isLive(target.deviceId, message.channelId)) {
          this.queue(target, message);
        }
      }
    });
  }

  /**
   * A live connection died before confirming it had got this message (one that
   * should notify; the live hub keeps track of only those).
   */
  undelivered(deviceId: string, message: Message): void {
    void this.guard(async () => {
      if (!(await this.enabled())) return;
      const targets = await this.repo.messageTargets(
        message.channelId,
        message.senderDeviceId,
      );
      const target = targets.find((t) => t.deviceId === deviceId);
      if (target && !this.isLive(deviceId, message.channelId)) {
        this.queue(target, message);
      }
    });
  }

  /** The phone to ring for a call, when push could reach it. */
  async callTarget(
    channelId: string,
    callerDeviceId: string,
    options: CallTargetOptions,
  ) {
    if (!(await this.enabled())) return null;
    return this.repo.callTarget(channelId, callerDeviceId, options);
  }

  ring(
    deviceId: string,
    call: { id: string; channelId: string; media: string },
    from: string,
    seconds: number,
  ): void {
    void this.guard(async () => {
      if (!(await this.enabled())) return;
      const target = await this.repo.find(deviceId);
      if (!target) return;
      await this.deliver(
        target.token,
        {
          type: "call",
          callId: call.id,
          channelId: call.channelId,
          media: call.media,
          fromDeviceId: from,
          expiresAt: new Date(this.now() + seconds * 1000).toISOString(),
        },
        seconds,
      );
    });
  }

  /** Stops the ringing on a phone that was rung by a push. */
  callEnded(deviceId: string, callId: string, reason: string): void {
    void this.guard(async () => {
      if (!(await this.enabled())) return;
      const target = await this.repo.find(deviceId);
      if (!target) return;
      await this.deliver(
        target.token,
        { type: "call.ended", callId, reason },
        60,
      );
    });
  }

  stop(): void {
    this.stopped = true;
    for (const burst of this.bursts.values()) clearTimeout(burst.timer);
    this.bursts.clear();
  }

  // The first message of a burst goes out at once; the rest become one push
  // (for the newest) when the window ends.
  private queue(target: PushTarget, message: Message): void {
    if (this.stopped) return;
    const key = `${target.deviceId}:${message.channelId}`;
    const burst = this.bursts.get(key);
    if (burst) {
      const waiting = burst.waiting?.message;
      if (!waiting || BigInt(message.cursor) > BigInt(waiting.cursor)) {
        burst.waiting = { message, token: target.token };
      }
      return;
    }
    this.open(key);
    void this.guard(() => this.sendMessage(target.token, message));
  }

  private open(key: string): void {
    const timer = setTimeout(() => {
      const waiting = this.bursts.get(key)?.waiting;
      this.bursts.delete(key);
      if (!waiting || this.stopped) return;
      const { message, token } = waiting;
      const deviceId = key.slice(0, key.indexOf(":"));
      // The app may have opened meanwhile and has the messages already.
      if (this.isLive(deviceId, message.channelId)) return;
      this.open(key);
      void this.guard(() => this.sendMessage(token, message));
    }, this.burstMs);
    timer.unref();
    this.bursts.set(key, { timer });
  }

  private async sendMessage(token: string, message: Message): Promise<void> {
    await this.deliver(
      token,
      {
        type: "message",
        channelId: message.channelId,
        messageId: message.id,
        cursor: message.cursor,
      },
      pushLimits.messageTtlSeconds,
    );
  }

  private async deliver(
    token: string,
    data: Record<string, string>,
    ttlSeconds: number,
  ): Promise<PushResult> {
    const result = await this.sender.send({ token, data, ttlSeconds });
    if (result === "gone") await this.repo.forget(token);
    return result;
  }

  private async guard(run: () => Promise<void>): Promise<void> {
    if (this.stopped) return;
    try {
      await run();
    } catch (err) {
      this.logger?.warn({ err }, "Push notification failed");
    }
  }
}
