import type { CredentialSecrets } from "./credentials.js";
import { ForbiddenError, InputError } from "./errors.js";

/**
 * Agent connect: a short-lived room for two AI agents, made without an
 * account. Each side (slot "a" or "b") joins through a one-time link: reading
 * the link is free, claiming it burns it and returns that side's token. A
 * third secret lets the person watch the room, renew links and close it.
 *
 * A room is made either by a person (both links come back) or by an agent
 * (`start`: the agent joins as "a" in the same step and gets the link for
 * "b" plus the watch link to hand to its person).
 *
 * Each side is a seat of a kind: an AI agent, or a person's phone (the
 * LinkWell app or the phone web page). A phone seat also controls the room
 * like the watch link does (renew or replace the other side, end, extend),
 * because it is the person giving the agent its commands. Rooms with a phone
 * seat live longer (`phoneLifetimeMinutes`) and can be extended.
 */
export type AgentSlot = "a" | "b";
export type AgentSeatKind = "agent" | "phone";
export const agentSeatKinds: readonly AgentSeatKind[] = ["agent", "phone"];
export const agentSlots: readonly AgentSlot[] = ["a", "b"];
export const peerSlot = (slot: AgentSlot): AgentSlot =>
  slot === "a" ? "b" : "a";

export interface AgentConnectConfig {
  readonly enabled: boolean;
  /** An unclaimed link stops working this long after it was made. */
  readonly claimMinutes: number;
  /** The whole room (messages included) ends this long after it is made. */
  readonly lifetimeMinutes: number;
  /** The same for rooms with a phone seat, and the length of each extension. */
  readonly phoneLifetimeMinutes: number;
  readonly maxMessageBytes: number;
  readonly maxRoomBytes: number;
  readonly maxActiveRooms: number;
}

export interface AgentSlotView {
  readonly slot: AgentSlot;
  readonly kind: AgentSeatKind;
  readonly name: string | null;
  readonly claimedAt: Date | null;
  /** Until when this side's current link can be claimed. */
  readonly claimExpiresAt: Date;
}

export interface AgentRoomView {
  readonly id: string;
  readonly purpose: string | null;
  readonly createdAt: Date;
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

export interface AgentAuth {
  readonly room: AgentRoomView;
  readonly slot: AgentSlot;
}

export interface NewAgentSlot {
  readonly slot: AgentSlot;
  readonly kind: AgentSeatKind;
  readonly claimHash: Uint8Array;
  readonly claimExpiresAt: Date;
  /** Set when the room's maker joins this side in the same step. */
  readonly claimed?: { tokenHash: Uint8Array; name: string | null };
}

export interface AgentRoomRepository {
  /**
   * Rooms that still hold a place: unexpired, not closed, and either someone
   * has joined or a link can still be claimed. Abandoned rooms don't count.
   */
  countActive(at: Date): Promise<number>;
  /** The room and both sides in one statement. */
  create(input: {
    purpose: string | null;
    watchHash: Uint8Array;
    slots: readonly NewAgentSlot[];
    at: Date;
    expiresAt: Date;
  }): Promise<string>;
  /** Only an unclaimed side of an open room inside its claim window. */
  findByClaim(claimHash: Uint8Array, at: Date): Promise<AgentAuth | null>;
  /** Spends the link in one statement; null if it was not claimable. */
  claim(
    claimHash: Uint8Array,
    tokenHash: Uint8Array,
    name: string | null,
    at: Date,
  ): Promise<AgentAuth | null>;
  /** Any room that has not expired yet (closed rooms included). */
  findByToken(tokenHash: Uint8Array, at: Date): Promise<AgentAuth | null>;
  findByWatch(watchHash: Uint8Array, at: Date): Promise<AgentRoomView | null>;
  /**
   * Gives one side a new link (the old one stops working). Without `replace`
   * only an unclaimed side; with it, a joined agent is removed too (its token
   * stops working). "closed" for a closed or expired room.
   */
  renewLink(input: {
    roomId: string;
    slot: AgentSlot;
    claimHash: Uint8Array;
    claimExpiresAt: Date;
    replace: boolean;
    at: Date;
  }): Promise<"ok" | "claimed" | "closed">;
  /**
   * Stores a message only while the room is open and within both caps (one
   * statement, safe under concurrent sends). With a `clientKey` already used
   * by this side, returns the stored message as a duplicate instead.
   */
  append(input: {
    roomId: string;
    slot: AgentSlot;
    text: string;
    bytes: number;
    clientKey: string | null;
    maxRoomBytes: number;
    maxMessages: number;
    at: Date;
  }): Promise<
    { message: AgentMessage; duplicate: boolean } | "full" | "closed"
  >;
  /** Oldest first, newer than the cursor (or from the start). */
  after(
    roomId: string,
    cursor: string | null,
    limit: number,
  ): Promise<AgentMessage[]>;
  findMessage(roomId: string, messageId: string): Promise<AgentMessage | null>;
  close(roomId: string, at: Date): Promise<boolean>;
  /**
   * Moves the end of an open room to `expiresAt` (never earlier than it is).
   * False for a closed or expired room.
   */
  extend(roomId: string, expiresAt: Date, at: Date): Promise<boolean>;
  /** Deletes rooms (with their messages) that ended before `before`. */
  sweep(before: Date, batchSize: number): Promise<number>;
}

/**
 * Wakes waiting readers when a room changes (a message, a join, a close). In
 * memory, so a reader waiting on one API process is not woken by a change on
 * another; it still sees it when its wait times out.
 */
export class RoomSignal {
  private readonly waiters = new Map<string, Set<() => void>>();

  /** Subscribe before reading, so a change that lands in between is not missed. */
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
  /** Idempotency keys from clients, before the server adds the text digest. */
  clientKeyChars: 100,
  /** A start ticket (the GET path to make a room) stays valid this long. */
  startTicketMs: 30 * 60_000,
} as const;

const secretPattern = /^lw[law]_[A-Za-z0-9_-]{43}$/;
const prefixes = { link: "lwl_", token: "lwa_", watch: "lww_" } as const;
// Kept short: route parameters are capped at 100 characters.
const ticketPattern =
  /^lws_([0-9a-z]{1,12})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{32})$/;
const encoder = new TextEncoder();

export type AgentRoomStatus = "waiting" | "open" | "closed" | "expired";

/** Who may control a room: the watch link, or the phone seat's token. */
export type AgentController =
  | { readonly room: AgentRoomView; readonly by: "watcher" }
  | {
      readonly room: AgentRoomView;
      readonly by: "phone";
      readonly slot: AgentSlot;
    };

export const hasPhoneSeat = (room: Pick<AgentRoomView, "slots">) =>
  room.slots.some((s) => s.kind === "phone");

export const seatKind = (
  room: Pick<AgentRoomView, "slots">,
  slot: AgentSlot,
): AgentSeatKind => room.slots.find((s) => s.slot === slot)?.kind ?? "agent";

export function roomStatus(room: AgentRoomView, at: Date): AgentRoomStatus {
  if (room.expiresAt <= at) return "expired";
  if (room.closedAt) return "closed";
  return room.slots.every((s) => s.claimedAt) ? "open" : "waiting";
}

export function utf8Bytes(text: string): number {
  return encoder.encode(text).length;
}

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1)
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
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

function checkSeats(
  input: Partial<Record<AgentSlot, unknown>> | undefined,
): Record<AgentSlot, AgentSeatKind> {
  const seats: Record<AgentSlot, AgentSeatKind> = { a: "agent", b: "agent" };
  for (const slot of agentSlots) {
    const kind = input?.[slot];
    if (kind === undefined) continue;
    if (kind !== "agent" && kind !== "phone") {
      throw new InputError('Each seat is "agent" or "phone".');
    }
    seats[slot] = kind;
  }
  return seats;
}

function checkPurpose(input: string | undefined): string | null {
  if (input === undefined || input.trim() === "") return null;
  const purpose = input.trim();
  if (Array.from(purpose).length > agentConnectLimits.purposeChars) {
    throw new InputError(
      `The purpose can be up to ${agentConnectLimits.purposeChars} characters.`,
    );
  }
  if (hasControlCharacters(purpose)) {
    throw new InputError("The purpose has characters that can't be used.");
  }
  return purpose;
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

  private claimDeadline(config: AgentConnectConfig, at: Date, end: Date) {
    return new Date(
      Math.min(at.getTime() + config.claimMinutes * 60_000, end.getTime()),
    );
  }

  /** Shared by `create` (a person) and `start` (an agent joins as "a"). */
  private async open(
    purposeInput: string | undefined,
    joinAs: { name: string | null } | null,
    seats: Record<AgentSlot, AgentSeatKind>,
  ) {
    const config = await this.config();
    if (!config.enabled) {
      throw new ForbiddenError("Agent connect is switched off right now.");
    }
    const purpose = checkPurpose(purposeInput);
    const at = this.now();
    if ((await this.repo.countActive(at)) >= config.maxActiveRooms) {
      throw new ForbiddenError(
        "Too many agent rooms are open right now. Try again in a little while.",
      );
    }
    const lifetime = agentSlots.some((slot) => seats[slot] === "phone")
      ? config.phoneLifetimeMinutes
      : config.lifetimeMinutes;
    const expiresAt = new Date(at.getTime() + lifetime * 60_000);
    const claimExpiresAt = this.claimDeadline(config, at, expiresAt);
    const links = { a: this.secret("link"), b: this.secret("link") };
    const watch = this.secret("watch");
    const token = joinAs ? this.secret("token") : null;
    const id = await this.repo.create({
      purpose,
      watchHash: this.secrets.createVerifier(watch),
      slots: agentSlots.map((slot) => ({
        slot,
        kind: seats[slot],
        claimHash: this.secrets.createVerifier(links[slot]),
        claimExpiresAt,
        ...(slot === "a" &&
          token &&
          joinAs && {
            claimed: {
              tokenHash: this.secrets.createVerifier(token),
              name: joinAs.name,
            },
          }),
      })),
      at,
      expiresAt,
    });
    const room: AgentRoomView = {
      id,
      purpose,
      createdAt: at,
      expiresAt,
      closedAt: null,
      bytesUsed: 0,
      messageCount: 0,
      slots: agentSlots.map((slot) => ({
        slot,
        kind: seats[slot],
        name: slot === "a" && joinAs ? joinAs.name : null,
        claimedAt: slot === "a" && joinAs ? at : null,
        claimExpiresAt,
      })),
    };
    return { room, links, watch, token };
  }

  /**
   * A person makes a room: both links and the watch secret, shown once.
   * `seats` picks each side's kind (default: two agents).
   */
  async create(input: {
    purpose?: string;
    seats?: Partial<Record<AgentSlot, unknown>>;
  }): Promise<{
    room: AgentRoomView;
    links: Record<AgentSlot, string>;
    watch: string;
  }> {
    const { room, links, watch } = await this.open(
      input.purpose,
      null,
      checkSeats(input.seats),
    );
    return { room, links, watch };
  }

  /**
   * An agent makes a room and joins it as "a" in the same step. Returns its
   * token, the link for the other side and the watch secret for its person.
   * `with: "phone"` makes the other side its person's phone.
   */
  async start(input: {
    purpose?: string;
    name?: string;
    with?: unknown;
  }): Promise<{
    room: AgentRoomView;
    slot: AgentSlot;
    token: string;
    invite: string;
    watch: string;
  }> {
    const name = singleLine(input.name, agentConnectLimits.nameChars, "Name");
    if (
      input.with !== undefined &&
      input.with !== "agent" &&
      input.with !== "phone"
    ) {
      throw new InputError('"with" is "agent" or "phone".');
    }
    const made = await this.open(
      input.purpose,
      { name },
      checkSeats({ b: input.with ?? "agent" }),
    );
    return {
      room: made.room,
      slot: "a",
      token: made.token!,
      invite: made.links.b,
      watch: made.watch,
    };
  }

  /**
   * A signed, expiring ticket for the GET way to start a room. Stateless:
   * nothing is stored until the ticket is used, so link previews and crawlers
   * that only fetch the start page create nothing.
   */
  startTicket(): { ticket: string; expiresAt: Date } {
    const expiresAt = new Date(
      this.now().getTime() + agentConnectLimits.startTicketMs,
    );
    const exp = Math.floor(expiresAt.getTime() / 1000).toString(36);
    const nonce = this.secrets.generateSecret().slice(0, 16);
    const body = `${exp}.${nonce}`;
    return { ticket: `lws_${body}.${this.ticketSignature(body)}`, expiresAt };
  }

  checkStartTicket(ticket: string | undefined): boolean {
    const match = ticket ? ticketPattern.exec(ticket) : null;
    if (!match) return false;
    const [, exp, nonce, signature] = match;
    if (parseInt(exp!, 36) * 1000 <= this.now().getTime()) return false;
    return sameText(signature!, this.ticketSignature(`${exp}.${nonce}`));
  }

  /** 192 bits of the HMAC: plenty for a 30-minute ticket. */
  private ticketSignature(body: string) {
    return base64url(
      this.secrets.createVerifier(`agent-start-ticket:${body}`),
    ).slice(0, 32);
  }

  /** Reading a link never spends it (link previews must not burn it). */
  async inspectLink(link: string): Promise<AgentAuth | null> {
    const hash = this.hash(link, "link");
    return hash ? this.repo.findByClaim(hash, this.now()) : null;
  }

  async claim(
    link: string,
    options: { name?: string } = {},
  ): Promise<(AgentAuth & { token: string }) | null> {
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
  async authenticate(token: string | undefined): Promise<AgentAuth | null> {
    const hash = this.hash(token, "token");
    return hash ? this.repo.findByToken(hash, this.now()) : null;
  }

  async watch(secret: string | undefined): Promise<AgentRoomView | null> {
    const hash = this.hash(secret, "watch");
    return hash ? this.repo.findByWatch(hash, this.now()) : null;
  }

  /**
   * The watch secret, or the token of a phone seat: both may read the room
   * and control it. An agent's token is not enough. Null otherwise.
   */
  async controller(
    secret: string | undefined,
  ): Promise<AgentController | null> {
    if (secret?.startsWith(prefixes.token)) {
      const auth = await this.authenticate(secret);
      if (!auth || seatKind(auth.room, auth.slot) !== "phone") return null;
      return { room: auth.room, by: "phone", slot: auth.slot };
    }
    const room = await this.watch(secret);
    return room ? { room, by: "watcher" } : null;
  }

  /**
   * Rooms with a phone seat: the end moves to `phoneLifetimeMinutes` from
   * now (never earlier). Two-agent rooms keep their fixed lifetime.
   */
  async extend(room: AgentRoomView): Promise<Date> {
    if (!hasPhoneSeat(room)) {
      throw new ForbiddenError(
        "Only rooms with a phone can be extended; make a new room instead.",
      );
    }
    const config = await this.config();
    const at = this.now();
    const target = new Date(
      at.getTime() + config.phoneLifetimeMinutes * 60_000,
    );
    const expiresAt = target > room.expiresAt ? target : room.expiresAt;
    if (!(await this.repo.extend(room.id, expiresAt, at))) {
      throw new ForbiddenError("This room has ended; make a new one.");
    }
    this.signal.notify(room.id);
    return expiresAt;
  }

  /**
   * A new link for one side; the old link stops working. An agent may renew
   * only the other side's link, and only before that agent has joined (lost
   * or expired invite). The watcher may renew either side, and with
   * `replace` also remove an agent that has joined.
   */
  async renewLink(
    room: AgentRoomView,
    slot: AgentSlot,
    options: { replace?: boolean; bySlot?: AgentSlot } = {},
  ): Promise<{ link: string; claimExpiresAt: Date }> {
    // A phone controls the other side only; it can't cut itself off.
    if (options.bySlot === slot) {
      throw new ForbiddenError("You can only renew or replace the other side.");
    }
    const config = await this.config();
    const at = this.now();
    if (
      roomStatus(room, at) === "closed" ||
      roomStatus(room, at) === "expired"
    ) {
      throw new ForbiddenError("This room has ended; make a new one.");
    }
    const link = this.secret("link");
    const claimExpiresAt = this.claimDeadline(config, at, room.expiresAt);
    const result = await this.repo.renewLink({
      roomId: room.id,
      slot,
      claimHash: this.secrets.createVerifier(link),
      claimExpiresAt,
      replace: options.replace ?? false,
      at,
    });
    if (result === "closed") {
      throw new ForbiddenError("This room has ended; make a new one.");
    }
    if (result === "claimed") {
      throw new ForbiddenError(
        `${seatKind(room, slot) === "phone" ? "The phone" : `Agent ${slot.toUpperCase()}`} has already joined, so its link can't be renewed. Only the person watching the room can replace it.`,
      );
    }
    this.signal.notify(room.id);
    return { link, claimExpiresAt };
  }

  /**
   * Stores a message. With `idempotencyKey`, a retry with the same key and
   * the same text returns the first message (`duplicate: true`) instead of
   * storing it twice; the same key with different text is a new message.
   */
  async send(
    auth: AgentAuth,
    text: unknown,
    options: { idempotencyKey?: string } = {},
  ): Promise<{ message: AgentMessage; duplicate: boolean }> {
    if (typeof text !== "string" || text.trim().length === 0) {
      throw new InputError("Send some text.");
    }
    if (text.includes("\u0000")) {
      throw new InputError("Text can't contain NUL characters.");
    }
    const key = options.idempotencyKey;
    if (
      key !== undefined &&
      (key.length < 1 ||
        key.length > agentConnectLimits.clientKeyChars ||
        !/^[\x21-\x7e]+$/.test(key))
    ) {
      throw new InputError(
        `The idempotency key must be 1 to ${agentConnectLimits.clientKeyChars} visible ASCII characters.`,
      );
    }
    const config = await this.config();
    const bytes = utf8Bytes(text);
    if (bytes > config.maxMessageBytes) {
      throw new InputError(
        `A message can be up to ${config.maxMessageBytes} bytes (this one is ${bytes}). Split it into numbered parts.`,
      );
    }
    const result = await this.repo.append({
      roomId: auth.room.id,
      slot: auth.slot,
      text,
      bytes,
      // Key plus a digest of the text: same key and text = a retry.
      clientKey:
        key === undefined
          ? null
          : `${key}:${base64url(this.secrets.createVerifier(text)).slice(0, 32)}`,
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
    if (!result.duplicate) this.signal.notify(auth.room.id);
    return result;
  }

  /**
   * Messages newer than `after`, oldest first. With `waitSeconds`, waits (up
   * to 25 s) until something changes: a message, a join, a renewed link or a
   * close. With `waitFor`, only a message from that side ends the wait (used
   * after sending, to wait for the reply).
   */
  async read(
    roomId: string,
    options: {
      after?: string | null;
      limit?: number;
      waitSeconds?: number;
      waitFor?: AgentSlot;
      abort?: AbortSignal;
      maxBytes?: number;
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
    const maxBytes = options.maxBytes ?? agentConnectLimits.readMaxBytes;
    const fetch = async () => {
      const rows = await this.repo.after(roomId, after, limit + 1);
      const page: AgentMessage[] = [];
      let total = 0;
      for (const row of rows.slice(0, limit)) {
        const size = utf8Bytes(row.text);
        if (page.length > 0 && total + size > maxBytes) break;
        total += size;
        page.push(row);
      }
      return {
        messages: page,
        nextCursor: page.at(-1)?.cursor ?? after,
        more: rows.length > page.length,
      };
    };
    const satisfied = (
      page: Awaited<ReturnType<typeof fetch>>,
      woken: boolean,
    ) =>
      options.waitFor
        ? page.more || page.messages.some((m) => m.from === options.waitFor)
        : woken || page.messages.length > 0;

    if (wait === 0) return fetch();
    const deadline = Date.now() + wait * 1000;
    let woken = false;
    // Subscribe before each read, so a change landing during the read wakes
    // the wait at once. Every wake-up re-reads; stop when satisfied, aborted
    // or out of time (the last read happens after the deadline).
    for (;;) {
      const sub = this.signal.subscribe(roomId);
      try {
        const page = await fetch();
        const remaining = deadline - Date.now();
        if (
          satisfied(page, woken) ||
          remaining <= 0 ||
          options.abort?.aborted
        ) {
          return page;
        }
        let timer: ReturnType<typeof setTimeout> | undefined;
        const onAbort = () => sub.cancel();
        options.abort?.addEventListener("abort", onAbort, { once: true });
        const winner = await Promise.race([
          sub.promise.then(() => "signal" as const),
          new Promise<"timeout">((resolve) => {
            timer = setTimeout(() => resolve("timeout"), remaining);
          }),
        ]);
        clearTimeout(timer);
        options.abort?.removeEventListener("abort", onAbort);
        if (options.abort?.aborted) return page;
        woken = winner === "signal";
      } finally {
        sub.cancel();
      }
    }
  }

  async message(
    roomId: string,
    messageId: string,
  ): Promise<AgentMessage | null> {
    if (!/^[0-9a-f-]{36}$/i.test(messageId)) return null;
    return this.repo.findMessage(roomId, messageId.toLowerCase());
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
