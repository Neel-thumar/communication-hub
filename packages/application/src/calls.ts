import { randomUUID } from "node:crypto";
import {
  ConflictError,
  ForbiddenError,
  InputError,
  NotFoundError,
} from "./errors.js";

/**
 * Voice and video call signalling between two phones (WebRTC, peer to peer).
 * The hub only carries the offer, the answer and the network candidates for
 * a few seconds; audio and video never pass through it. Everything is in memory, per
 * process: a restart just fails the call. No connection is kept open after
 * the call connects (both sides report `connected`, then the call is dropped).
 */
export const callLimits = {
  ringSeconds: 30,
  /** Longer when a push has to wake the called phone first. */
  pushedRingSeconds: 45,
  /** Longest from "start" until both sides are connected. */
  setupSeconds: 90,
  /** A phone counts as call-capable this long after its last `calls=1` poll. */
  readySeconds: 60,
  /** Video offers (many codecs) are far larger than audio ones. */
  maxSignalBytes: 32_768,
  maxSignalsPerCall: 200,
  maxCalls: 2000,
  maxWaitSeconds: 25,
} as const;

export const callSignalTypes = ["offer", "answer", "ice"] as const;
export type CallSignalType = (typeof callSignalTypes)[number];

export const callMedia = ["audio", "video"] as const;
export type CallMedia = (typeof callMedia)[number];

export type CallStatus = "ringing" | "accepted" | "ended";
export type CallEndReason =
  "declined" | "missed" | "ended" | "timeout" | "connected";

export interface CallSignal {
  readonly seq: number;
  readonly from: string;
  readonly type: CallSignalType;
  readonly data: string;
}

interface Call {
  id: string;
  channelId: string;
  media: CallMedia;
  caller: { deviceId: string; name: string };
  callee: { deviceId: string; name: string };
  status: CallStatus;
  reason?: CallEndReason;
  createdAt: number;
  ringUntil: number;
  setupUntil: number;
  endedAt?: number;
  connected: Set<string>;
  signals: CallSignal[];
  seq: number;
  waiters: Set<() => void>;
}

export interface CallView {
  readonly id: string;
  readonly channelId: string;
  readonly media: CallMedia;
  readonly status: CallStatus;
  readonly reason?: CallEndReason;
  readonly role: "caller" | "callee";
  readonly peer: { deviceId: string; name: string };
}

export interface IncomingCall {
  readonly id: string;
  readonly channelId: string;
  readonly media: CallMedia;
  readonly from: { deviceId: string; name: string };
  readonly expiresInSeconds: number;
}

/** Told when a call starts ringing, is accepted or ends (live and push). */
export type CallListener = (change: {
  event: "ringing" | "accepted" | "ended";
  caller: string;
  callee: string;
  /** With "ended": nobody had answered yet. */
  unanswered: boolean;
  /** The call as that device sees it. */
  view(deviceId: string): CallView;
}) => void;

export class CallService {
  private listener: CallListener = () => {};

  private readonly calls = new Map<string, Call>();
  private readonly byDevice = new Map<string, string>();
  private readonly ready = new Map<string, number>();

  constructor(
    /** Wakes the callee's waiting `changes` request. */
    private readonly notifyChannel: (channelId: string) => void,
    private readonly now: () => number = () => Date.now(),
  ) {}

  onChange(listener: CallListener): void {
    this.listener = listener;
  }

  /** The phone's app polled with `calls=1`: it can take calls right now. */
  markReady(deviceId: string): void {
    this.ready.set(deviceId, this.now() + callLimits.readySeconds * 1000);
    if (this.ready.size > 20_000) this.purgeReady();
  }

  isReady(deviceId: string): boolean {
    const until = this.ready.get(deviceId);
    if (until === undefined) return false;
    if (until < this.now()) {
      this.ready.delete(deviceId);
      return false;
    }
    return true;
  }

  start(input: {
    channelId: string;
    /** What the caller asked for; the hub only tells the callee. Default audio. */
    media?: CallMedia;
    caller: { deviceId: string; name: string };
    callee: { deviceId: string; name: string };
    /** Default `callLimits.ringSeconds`. */
    ringSeconds?: number;
  }): CallView {
    this.purge();
    if (input.caller.deviceId === input.callee.deviceId) {
      throw new InputError("You cannot call yourself.");
    }
    if (
      this.active(input.caller.deviceId) ||
      this.active(input.callee.deviceId)
    ) {
      throw new ConflictError("busy");
    }
    if (this.calls.size >= callLimits.maxCalls) {
      throw new ConflictError("busy");
    }
    const at = this.now();
    const ringMs = (input.ringSeconds ?? callLimits.ringSeconds) * 1000;
    const call: Call = {
      id: randomUUID(),
      channelId: input.channelId,
      media: input.media ?? "audio",
      caller: input.caller,
      callee: input.callee,
      status: "ringing",
      createdAt: at,
      ringUntil: at + ringMs,
      setupUntil: at + callLimits.setupSeconds * 1000,
      connected: new Set(),
      signals: [],
      seq: 0,
      waiters: new Set(),
    };
    this.calls.set(call.id, call);
    this.byDevice.set(call.caller.deviceId, call.id);
    this.byDevice.set(call.callee.deviceId, call.id);
    this.notifyChannel(call.channelId);
    this.emit(call, "ringing");
    // Nobody may ask again, so an unanswered call has to end by itself.
    setTimeout(() => this.expire(call), ringMs + 50).unref();
    return this.view(call, input.caller.deviceId);
  }

  /** A call ringing this device right now, if any. */
  incoming(deviceId: string): IncomingCall | null {
    const call = this.active(deviceId);
    if (
      !call ||
      call.status !== "ringing" ||
      call.callee.deviceId !== deviceId
    ) {
      return null;
    }
    return {
      id: call.id,
      channelId: call.channelId,
      media: call.media,
      from: call.caller,
      expiresInSeconds: Math.max(
        0,
        Math.ceil((call.ringUntil - this.now()) / 1000),
      ),
    };
  }

  get(id: string, deviceId: string): CallView {
    return this.view(this.mine(id, deviceId), deviceId);
  }

  accept(id: string, deviceId: string): CallView {
    const call = this.mine(id, deviceId);
    if (call.callee.deviceId !== deviceId) {
      throw new ForbiddenError("Only the called phone can answer.");
    }
    if (call.status !== "ringing")
      throw new ConflictError("Call is not ringing.");
    call.status = "accepted";
    this.wake(call);
    this.emit(call, "accepted");
    return this.view(call, deviceId);
  }

  /** Decline (callee, while ringing) or hang up / cancel (either side). */
  end(id: string, deviceId: string): CallView {
    const call = this.mine(id, deviceId);
    if (call.status !== "ended") {
      const declined =
        call.status === "ringing" && call.callee.deviceId === deviceId;
      this.finish(call, declined ? "declined" : "ended");
    }
    return this.view(call, deviceId);
  }

  /** Each side says "media is flowing"; when both did, nothing more is needed. */
  connected(id: string, deviceId: string): CallView {
    const call = this.mine(id, deviceId);
    if (call.status !== "accepted")
      throw new ConflictError("Call is not active.");
    call.connected.add(deviceId);
    if (call.connected.size >= 2) this.finish(call, "connected");
    return this.view(call, deviceId);
  }

  signal(
    id: string,
    deviceId: string,
    type: CallSignalType,
    data: string,
  ): void {
    const call = this.mine(id, deviceId);
    if (call.status === "ended") throw new ConflictError("Call has ended.");
    if (call.status === "ringing" && call.caller.deviceId !== deviceId) {
      throw new ConflictError("Answer the call first.");
    }
    if (Buffer.byteLength(data) > callLimits.maxSignalBytes) {
      throw new InputError("Signal is too large.");
    }
    if (call.signals.length >= callLimits.maxSignalsPerCall) {
      throw new ConflictError("Too many signals.");
    }
    call.signals.push({ seq: ++call.seq, from: deviceId, type, data });
    this.wake(call);
  }

  /** The other side's signals after `after`; waits up to `waitMs` when none. */
  async poll(
    id: string,
    deviceId: string,
    after: number,
    waitMs: number,
    aborted?: () => boolean,
  ): Promise<{ call: CallView; signals: CallSignal[]; cursor: number }> {
    const deadline =
      this.now() + Math.min(waitMs, callLimits.maxWaitSeconds * 1000);
    for (;;) {
      const call = this.mine(id, deviceId);
      const signals = call.signals.filter(
        (s) => s.seq > after && s.from !== deviceId,
      );
      const left = deadline - this.now();
      if (
        signals.length > 0 ||
        call.status === "ended" ||
        left <= 0 ||
        aborted?.()
      ) {
        const cursor =
          signals.length > 0 ? signals[signals.length - 1]!.seq : after;
        return { call: this.view(call, deviceId), signals, cursor };
      }
      let wake!: () => void;
      const woken = new Promise<void>((resolve) => (wake = resolve));
      call.waiters.add(wake);
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        woken,
        new Promise<void>((resolve) => (timer = setTimeout(resolve, left))),
      ]);
      clearTimeout(timer);
      call.waiters.delete(wake);
    }
  }

  /** Wakes every waiter (shutdown). */
  wakeAll(): void {
    for (const call of this.calls.values()) this.wake(call);
  }

  // The call this device is in, if it hasn't ended; expires stale ones first.
  private active(deviceId: string): Call | undefined {
    const id = this.byDevice.get(deviceId);
    const call = id ? this.calls.get(id) : undefined;
    if (!call) return undefined;
    this.expire(call);
    return call.status === "ended" ? undefined : call;
  }

  private mine(id: string, deviceId: string): Call {
    const call = this.calls.get(id);
    if (
      !call ||
      (call.caller.deviceId !== deviceId && call.callee.deviceId !== deviceId)
    ) {
      throw new NotFoundError("Call not found.");
    }
    this.expire(call);
    return call;
  }

  private expire(call: Call): void {
    if (call.status === "ended") return;
    const at = this.now();
    if (call.status === "ringing" && at > call.ringUntil) {
      this.finish(call, "missed");
    } else if (at > call.setupUntil) {
      this.finish(call, "timeout");
    }
  }

  private finish(call: Call, reason: CallEndReason): void {
    const unanswered = call.status === "ringing";
    call.status = "ended";
    call.reason = reason;
    call.endedAt = this.now();
    for (const d of [call.caller.deviceId, call.callee.deviceId]) {
      if (this.byDevice.get(d) === call.id) this.byDevice.delete(d);
    }
    this.wake(call);
    // The ringing phone's waiting request learns the ring stopped.
    this.notifyChannel(call.channelId);
    this.emit(call, "ended", unanswered);
  }

  private emit(
    call: Call,
    event: "ringing" | "accepted" | "ended",
    unanswered = false,
  ): void {
    try {
      this.listener({
        event,
        caller: call.caller.deviceId,
        callee: call.callee.deviceId,
        unanswered,
        view: (deviceId) => this.view(call, deviceId),
      });
    } catch {
      // Telling others is best effort; the call itself goes on.
    }
  }

  private wake(call: Call): void {
    for (const w of call.waiters) w();
  }

  private view(call: Call, deviceId: string): CallView {
    const caller = call.caller.deviceId === deviceId;
    return {
      id: call.id,
      channelId: call.channelId,
      media: call.media,
      status: call.status,
      ...(call.reason && { reason: call.reason }),
      role: caller ? "caller" : "callee",
      peer: caller ? call.callee : call.caller,
    };
  }

  // Ended calls stay a minute so the other side can read how it ended.
  private purge(): void {
    const at = this.now();
    for (const call of this.calls.values()) {
      this.expire(call);
      if (call.status === "ended" && at - (call.endedAt ?? at) > 60_000) {
        this.calls.delete(call.id);
      }
    }
  }

  private purgeReady(): void {
    const at = this.now();
    for (const [id, until] of this.ready) if (until < at) this.ready.delete(id);
  }
}
