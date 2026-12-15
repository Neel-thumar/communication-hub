import type { CredentialSecrets } from "./credentials.js";
import { ForbiddenError, InputError } from "./errors.js";

/**
 * Agent connect: a person without an account makes a short-lived room for two
 * AI agents. Each agent gets a one-time link (slot "a" or "b"); reading the
 * link is free, claiming it (a POST) burns it and returns the agent's bearer
 * token. A third secret lets the person watch the room and close it.
 */
export type AgentSlot = "a" | "b";
export const agentSlots: readonly AgentSlot[] = ["a", "b"];

export interface AgentConnectConfig {
  readonly enabled: boolean;
  /** Unclaimed links stop working this long after the room is made. */
  readonly claimMinutes: number;
  /** The whole room (messages included) ends this long after it is made. */
  readonly lifetimeMinutes: number;
  readonly maxMessageBytes: number;
  readonly maxRoomBytes: number;
  readonly maxActiveRooms: number;
}

export interface AgentSlotView {
  readonly slot: AgentSlot;
  readonly name: string | null;
  readonly claimedAt: Date | null;
}

export interface AgentRoomView {
  readonly id: string;
  readonly purpose: string | null;
  readonly createdAt: Date;
  readonly claimExpiresAt: Date;
  readonly expiresAt: Date;
  readonly closedAt: Date | null;
  readonly bytesUsed: number;
  readonly messageCount: number;
  readonly slots: readonly AgentSlotView[];
}

export interface AgentMessage {
  readonly id: string;
  /** Opaque, increasing position; pass it back as `after`. */
  readonly cursor: string;
  readonly from: AgentSlot;
  readonly text: string;
  readonly sentAt: Date;
}

export interface AgentRoomRepository {
  countActive(at: Date): Promise<number>;
  create(input: {
    purpose: string | null;
    watchHash: Uint8Array;
    claimHashes: Record<AgentSlot, Uint8Array>;
    at: Date;
    claimExpiresAt: Date;
    expiresAt: Date;
  }): Promise<string>;
  /** Only an unclaimed slot of an open room inside its claim window. */
  findByClaim(
    claimHash: Uint8Array,
    at: Date,
  ): Promise<{ room: AgentRoomView; slot: AgentSlot } | null>;
  /** Spends the link in one statement; null if it was not claimable. */
  claim(
    claimHash: Uint8Array,
    tokenHash: Uint8Array,
    name: string | null,
    at: Date,
  ): Promise<{ room: AgentRoomView; slot: AgentSlot } | null>;
  /** Any room that has not expired yet (closed rooms included). */
  findByToken(
    tokenHash: Uint8Array,
    at: Date,
  ): Promise<{ room: AgentRoomView; slot: AgentSlot } | null>;
  findByWatch(watchHash: Uint8Array, at: Date): Promise<AgentRoomView | null>;
  /**
   * Stores a message only while the room is open and the total stays within
   * `maxRoomBytes` (checked in the same statement).
   */
  append(input: {
    roomId: string;
    slot: AgentSlot;
    text: string;
    bytes: number;
    maxRoomBytes: number;
    maxMessages: number;
    at: Date;
  }): Promise<AgentMessage | "full" | "closed">;
  /** Oldest first, newer than the cursor (or from the start). */
  after(
    roomId: string,
    cursor: string | null,
    limit: number,
  ): Promise<AgentMessage[]>;
  close(roomId: string, at: Date): Promise<boolean>;
  /** Deletes rooms (with their messages) that ended before `before`. */
  sweep(before: Date, batchSize: number): Promise<number>;
}

/**
 * Wakes waiting readers when a room gets a message. In memory, so a reader
 * waiting on one API process is not woken by a publish on another; it still
 * sees the message when its wait times out.
 */
export class RoomSignal {
  private readonly waiters = new Map<string, Set<() => void>>();

  /** Subscribe before reading, so a message that lands in between is not missed. */
  subscribe(roomId: string): { promise: Promise<void>; cancel(): void } {
    let wake!: () => void;
    const promise = new Promise<void>((resolve) => (wake = resolve));
    const set = this.waiters.get(roomId) ?? new Set();
    set.add(wake);
    this.waiters.set(roomId, set);
    const cancel = () => {
      set.delete(wake);
      if (set.size === 0 && this.waiters.get(roomId) === set) {
        this.waiters.delete(roomId);
      }
      wake();
    };
    return { promise, cancel };
  }

  notify(roomId: string): void {
    const set = this.waiters.get(roomId);
    if (!set) return;
    this.waiters.delete(roomId);
    for (const wake of set) wake();
  }

  get waiting(): number {
    let n = 0;
    for (const set of this.waiters.values()) n += set.size;
    return n;
  }
}

export const agentConnectLimits = {
  purposeChars: 500,
  nameChars: 60,
  maxMessagesPerRoom: 5000,
  readDefault: 50,
  readMax: 200,
  /** A single read returns at most this many bytes of text (at least one message). */
  readMaxBytes: 2 * 1024 * 1024,
  maxWaitSeconds: 25,
} as const;

const secretPattern = /^lw[law]_[A-Za-z0-9_-]{43}$/;
const prefixes = { link: "lwl_", token: "lwa_", watch: "lww_" } as const;
const encoder = new TextEncoder();

export type AgentRoomStatus = "waiting" | "open" | "closed" | "expired";

export function roomStatus(room: AgentRoomView, at: Date): AgentRoomStatus {
  if (room.expiresAt <= at) return "expired";
  if (room.closedAt) return "closed";
  return room.slots.every((s) => s.claimedAt) ? "open" : "waiting";
}

function singleLine(value: string | undefined, max: number, what: string) {
  if (value === undefined) return null;
  const text = value.trim();
  if (text.length === 0) return null;
  if (Array.from(text).length > max || /[\p{Cc}]/u.test(text)) {
    throw new InputError(
      `${what} can be up to ${max} characters, on one line.`,
    );
  }
  return text;
}

/** Control characters other than tab and line breaks. */
function hasControlCharacters(text: string) {
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (
      (code < 32 && code !== 9 && code !== 10 && code !== 13) ||
      code === 127
    ) {
      return true;
    }
  }
  return false;
}

export class AgentConnectService {
  constructor(
    private readonly repo: AgentRoomRepository,
    private readonly secrets: Pick<
      CredentialSecrets,
      "generateSecret" | "createVerifier"
    >,
    private readonly config: () => Promise<AgentConnectConfig>,
    private readonly signal: RoomSignal = new RoomSignal(),
    private readonly now: () => Date = () => new Date(),
  ) {}

  settings(): Promise<AgentConnectConfig> {
    return this.config();
  }

  private hash(secret: string | undefined, kind: keyof typeof prefixes) {
    if (!secret || !secretPattern.test(secret)) return null;
    if (!secret.startsWith(prefixes[kind])) return null;
    return this.secrets.createVerifier(secret);
  }

  private secret(kind: keyof typeof prefixes) {
    return prefixes[kind] + this.secrets.generateSecret();
  }

  /** Secrets are returned once; only their hashes are stored. */
  async create(input: { purpose?: string }): Promise<{
    room: AgentRoomView;
    links: Record<AgentSlot, string>;
    watch: string;
  }> {
    const config = await this.config();
    if (!config.enabled) {
      throw new ForbiddenError("Agent connect is switched off right now.");
    }
    const purpose =
      input.purpose === undefined || input.purpose.trim() === ""
        ? null
        : input.purpose.trim();
    if (purpose !== null) {
      if (Array.from(purpose).length > agentConnectLimits.purposeChars) {
        throw new InputError(
          `The purpose can be up to ${agentConnectLimits.purposeChars} characters.`,
        );
      }
      if (hasControlCharacters(purpose)) {
        throw new InputError("The purpose has characters that can't be used.");
      }
    }
    const at = this.now();
    if ((await this.repo.countActive(at)) >= config.maxActiveRooms) {
      throw new ForbiddenError(
        "Too many agent rooms are open right now. Try again in a little while.",
      );
    }
    const expiresAt = new Date(at.getTime() + config.lifetimeMinutes * 60_000);
    const claimExpiresAt = new Date(
      Math.min(
        at.getTime() + config.claimMinutes * 60_000,
        expiresAt.getTime(),
      ),
    );
    const links = { a: this.secret("link"), b: this.secret("link") };
    const watch = this.secret("watch");
    const id = await this.repo.create({
      purpose,
      watchHash: this.secrets.createVerifier(watch),
      claimHashes: {
        a: this.secrets.createVerifier(links.a),
        b: this.secrets.createVerifier(links.b),
      },
      at,
      claimExpiresAt,
      expiresAt,
    });
    const room: AgentRoomView = {
      id,
      purpose,
      createdAt: at,
      claimExpiresAt,
      expiresAt,
      closedAt: null,
      bytesUsed: 0,
      messageCount: 0,
      slots: agentSlots.map((slot) => ({ slot, name: null, claimedAt: null })),
    };
    return { room, links, watch };
  }

  /** Reading a link never spends it (link previews must not burn it). */
  async inspectLink(
    link: string,
  ): Promise<{ room: AgentRoomView; slot: AgentSlot } | null> {
    const hash = this.hash(link, "link");
    return hash ? this.repo.findByClaim(hash, this.now()) : null;
  }

  async claim(
    link: string,
    options: { name?: string } = {},
  ): Promise<{ token: string; room: AgentRoomView; slot: AgentSlot } | null> {
    const hash = this.hash(link, "link");
    if (!hash) return null;
    const name = singleLine(options.name, agentConnectLimits.nameChars, "Name");
    const token = this.secret("token");
    const claimed = await this.repo.claim(
      hash,
      this.secrets.createVerifier(token),
      name,
      this.now(),
    );
    if (!claimed) return null;
    this.signal.notify(claimed.room.id);
    return { token, ...claimed };
  }

  /** Null for a bad token or an expired room. */
  async authenticate(
    token: string | undefined,
  ): Promise<{ room: AgentRoomView; slot: AgentSlot } | null> {
    const hash = this.hash(token, "token");
    return hash ? this.repo.findByToken(hash, this.now()) : null;
  }

  async watch(secret: string | undefined): Promise<AgentRoomView | null> {
    const hash = this.hash(secret, "watch");
    return hash ? this.repo.findByWatch(hash, this.now()) : null;
  }

  async send(
    auth: { room: AgentRoomView; slot: AgentSlot },
    text: unknown,
  ): Promise<AgentMessage> {
    if (typeof text !== "string" || text.trim().length === 0) {
      throw new InputError("Send some text.");
    }
    if (text.includes("\u0000")) {
      throw new InputError("Text can't contain NUL characters.");
    }
    const config = await this.config();
    const bytes = encoder.encode(text).length;
    if (bytes > config.maxMessageBytes) {
      throw new InputError(
        `A message can be up to ${config.maxMessageBytes} bytes (this one is ${bytes}). Split it into parts.`,
      );
    }
    const result = await this.repo.append({
      roomId: auth.room.id,
      slot: auth.slot,
      text,
      bytes,
      maxRoomBytes: config.maxRoomBytes,
      maxMessages: agentConnectLimits.maxMessagesPerRoom,
      at: this.now(),
    });
    if (result === "closed") {
      throw new ForbiddenError("This room is closed; no more messages.");
    }
    if (result === "full") {
      throw new ForbiddenError(
        "This room is full (size or message limit). Ask your person for a new room.",
      );
    }
    this.signal.notify(auth.room.id);
    return result;
  }

  /**
   * Messages newer than `after`, oldest first. With `waitSeconds`, waits (up
   * to 25 s) for the next message when there is nothing new yet.
   */
  async read(
    roomId: string,
    options: {
      after?: string | null;
      limit?: number;
      waitSeconds?: number;
      abort?: AbortSignal;
    } = {},
  ): Promise<{
    messages: AgentMessage[];
    nextCursor: string | null;
    more: boolean;
  }> {
    const after = options.after ?? null;
    if (after !== null && !/^[0-9]{1,19}$/.test(after)) {
      throw new InputError("after must be a cursor from an earlier read.");
    }
    const limit = options.limit ?? agentConnectLimits.readDefault;
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > agentConnectLimits.readMax
    ) {
      throw new InputError(`limit must be 1 to ${agentConnectLimits.readMax}.`);
    }
    const wait = options.waitSeconds ?? 0;
    if (
      !Number.isInteger(wait) ||
      wait < 0 ||
      wait > agentConnectLimits.maxWaitSeconds
    ) {
      throw new InputError(
        `wait must be 0 to ${agentConnectLimits.maxWaitSeconds} seconds.`,
      );
    }
    const fetch = async () => {
      const rows = await this.repo.after(roomId, after, limit + 1);
      const page: AgentMessage[] = [];
      let total = 0;
      for (const row of rows.slice(0, limit)) {
        const size = encoder.encode(row.text).length;
        if (page.length > 0 && total + size > agentConnectLimits.readMaxBytes) {
          break;
        }
        total += size;
        page.push(row);
      }
      return {
        messages: page,
        nextCursor: page.at(-1)?.cursor ?? after,
        more: rows.length > page.length,
      };
    };
    if (wait === 0) return fetch();
    const sub = this.signal.subscribe(roomId);
    try {
      const first = await fetch();
      if (first.messages.length > 0 || options.abort?.aborted) return first;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const onAbort = () => sub.cancel();
      options.abort?.addEventListener("abort", onAbort, { once: true });
      await Promise.race([
        sub.promise,
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, wait * 1000);
        }),
      ]);
      clearTimeout(timer);
      options.abort?.removeEventListener("abort", onAbort);
      if (options.abort?.aborted) return first;
      return fetch();
    } finally {
      sub.cancel();
    }
  }

  /** The watcher may end the room early; links and tokens stop at once. */
  async close(room: AgentRoomView): Promise<boolean> {
    const closed = await this.repo.close(room.id, this.now());
    if (closed) this.signal.notify(room.id);
    return closed;
  }

  /** Deletes rooms that ended more than ten minutes ago. */
  sweep(batchSize = 500): Promise<number> {
    return this.repo.sweep(
      new Date(this.now().getTime() - 10 * 60_000),
      batchSize,
    );
  }
}
