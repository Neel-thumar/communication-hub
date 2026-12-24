import type { AuthenticatedDevice } from "@hub/application";
import { hasScope, type CredentialScope } from "@hub/domain";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { RawData, WebSocket } from "ws";

export const terminalLimits = {
  linkSeconds: 600,
  /** Links open at once on the whole hub; they are made without an account. */
  maxLinks: 1000,
  maxPayloadChars: 4096,
  maxWaitSeconds: 25,
  /** How long a phone waits for a computer that may still be waking up. */
  hostWaitSeconds: 60,
  /** How long the computer may take to fetch a phone it was told about. */
  streamWaitSeconds: 15,
  streamsPerAccount: 4,
  /** One WebSocket message. SSH packets are at most about 35 KB. */
  maxFrameBytes: 128 * 1024,
  /** What a phone may send before the computer has joined. */
  maxEarlyBytes: 64 * 1024,
} as const;

/** WebSocket close codes of the relay (PROTOCOL.md of linkwell-terminal). */
export const terminalClose = {
  unauthorized: 4401,
  unreachable: 4404,
  replaced: 4409,
  limit: 4429,
} as const;

/** Above this the other side is told to wait; below half of it, to go on. */
const highWater = 256 * 1024;

const sha256 = (value: string) => createHash("sha256").update(value).digest();
const randomId = () => randomBytes(24).toString("base64url");

interface Link {
  readonly secret: Buffer;
  readonly expiresAt: number;
  payload: string | null;
  readonly waiting: Set<() => void>;
}

/**
 * The meeting point of a computer and a phone that scanned its QR code. In
 * memory only: a payload is encrypted with a key the hub never sees, handed
 * over once, and gone after ten minutes.
 */
export class TerminalLinks {
  private readonly links = new Map<string, Link>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Null when too many links are open. */
  create(): { id: string; secret: string; expiresInSeconds: number } | null {
    this.sweep();
    if (this.links.size >= terminalLimits.maxLinks) return null;
    const id = randomId();
    const secret = randomId();
    this.links.set(id, {
      secret: sha256(secret),
      expiresAt: this.now() + terminalLimits.linkSeconds * 1000,
      payload: null,
      waiting: new Set(),
    });
    return { id, secret, expiresInSeconds: terminalLimits.linkSeconds };
  }

  /** False when the link is unknown, expired or already answered. */
  answer(id: string, payload: string): boolean {
    const link = this.find(id);
    if (!link || link.payload !== null) return false;
    link.payload = payload;
    for (const wake of link.waiting) wake();
    return true;
  }

  /** The payload, "waiting", or null for a link that is not there. */
  async read(
    id: string,
    secret: string,
    waitSeconds: number,
    abort?: AbortSignal,
  ): Promise<{ payload: string } | "waiting" | null> {
    const link = this.find(id);
    if (!link || !timingSafeEqual(link.secret, sha256(secret))) return null;
    if (link.payload === null && waitSeconds > 0 && !abort?.aborted) {
      await new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer);
          link.waiting.delete(done);
          resolve();
        };
        const timer = setTimeout(done, waitSeconds * 1000);
        link.waiting.add(done);
        abort?.addEventListener("abort", done, { once: true });
      });
    }
    return link.payload === null ? "waiting" : { payload: link.payload };
  }

  delete(id: string): void {
    this.links.delete(id);
  }

  wakeAll(): void {
    for (const link of this.links.values())
      for (const wake of link.waiting) wake();
  }

  private find(id: string): Link | undefined {
    const link = this.links.get(id);
    return link && link.expiresAt > this.now() ? link : undefined;
  }

  private sweep(): void {
    for (const [id, link] of this.links)
      if (link.expiresAt <= this.now()) this.links.delete(id);
  }
}

/** What the audit trail hears about one terminal connection. */
export interface TerminalEvent {
  action: "terminal.opened" | "terminal.closed";
  phone: AuthenticatedDevice["device"];
  computer: { id: string; name: string };
  ip: string;
  details: Record<string, string | number>;
}

export interface TerminalRelayOptions {
  authenticate(token: string): Promise<AuthenticatedDevice | null>;
  /** The device, only if this account owns it. */
  findDevice(
    ownerId: string,
    id: string,
  ): Promise<{ id: string; name: string; status: string } | null>;
  settings(): Promise<{ enabled: boolean; monthlyBytes: number }>;
  /** Bytes an account already used since then (from the audit trail). */
  usedSince(ownerId: string, since: Date): Promise<number>;
  record(event: TerminalEvent): Promise<void>;
  now?: () => number;
  hostWaitMs?: number;
  streamWaitMs?: number;
}

/** One authenticated socket, whichever of the three kinds it is. */
interface Line {
  readonly ws: WebSocket;
  readonly auth: AuthenticatedDevice;
  readonly token: string;
  readonly scope: CredentialScope;
  alive: boolean;
}

interface Phone extends Line {
  readonly computer: { id: string; name: string };
  readonly ip: string;
  /** Frames that came before the computer did. */
  early: [Buffer, boolean][];
  earlyBytes: number;
  streamId: string | null;
  timer: NodeJS.Timeout | null;
  other: Line | null;
  openedAt: number;
  bytes: number;
}

export type TerminalTarget =
  | { kind: "host" }
  | { kind: "connect"; computer: { id: string; name: string } }
  | { kind: "stream"; id: string };

const toBuffer = (data: RawData): Buffer =>
  Array.isArray(data)
    ? Buffer.concat(data)
    : data instanceof ArrayBuffer
      ? Buffer.from(data)
      : data;

/**
 * Joins a phone's socket with a socket of a computer of the same account and
 * passes frames between them, unread: SSH runs inside, from end to end. One
 * hub process is assumed, both sides must meet in the same one.
 */
export class TerminalRelay {
  readonly links = new TerminalLinks();
  private readonly lines = new Set<Line>();
  private readonly hosts = new Map<string, Line>();
  private readonly phones = new Set<Phone>();
  private readonly usage = new Map<string, { month: string; bytes: number }>();
  private readonly records = new Set<Promise<void>>();
  private readonly now: () => number;

  constructor(private readonly options: TerminalRelayOptions) {
    this.now = options.now ?? Date.now;
  }

  settings(): Promise<{ enabled: boolean; monthlyBytes: number }> {
    return this.options.settings();
  }

  async enabled(): Promise<boolean> {
    return (await this.options.settings()).enabled;
  }

  /**
   * Checks an upgrade before there is a socket: the HTTP status to refuse
   * with, or what the path leads to.
   */
  async admit(
    pathname: string,
    auth: AuthenticatedDevice,
  ): Promise<TerminalTarget | 403 | 404> {
    if (!(await this.enabled())) return 404;
    const [, kind, id] =
      /^\/api\/v1\/terminal\/(host|connect|stream)(?:\/([\w-]{1,64}))?$/.exec(
        pathname,
      ) ?? [];
    if (kind === "host" && !id) {
      return hasScope(auth.credential, "terminal:host") ? { kind } : 403;
    }
    if (kind === "stream" && id) {
      if (!hasScope(auth.credential, "terminal:host")) return 403;
      return this.waitingPhone(id, auth) ? { kind, id } : 404;
    }
    if (kind === "connect" && id) {
      if (!hasScope(auth.credential, "channel:publish")) return 403;
      if (!/^[0-9a-f-]{36}$/i.test(id) || id === auth.device.id) return 404;
      const found = await this.options.findDevice(auth.device.ownerId, id);
      if (!found || found.status !== "active") return 404;
      return { kind, computer: { id: found.id, name: found.name } };
    }
    return 404;
  }

  attach(
    ws: WebSocket,
    target: TerminalTarget,
    auth: AuthenticatedDevice,
    token: string,
    ip: string,
  ): void {
    const line: Line = {
      ws,
      auth,
      token,
      scope: target.kind === "connect" ? "channel:publish" : "terminal:host",
      alive: true,
    };
    ws.on("pong", () => (line.alive = true));
    ws.on("error", () => {}); // "close" follows and does the work
    if (target.kind === "host") return this.host(line);
    if (target.kind === "stream") return this.stream(line, target.id);
    const phone: Phone = Object.assign(line, {
      computer: target.computer,
      ip,
      early: [],
      earlyBytes: 0,
      streamId: null,
      timer: null,
      other: null,
      openedAt: 0,
      bytes: 0,
    });
    this.phone(phone);
  }

  /** The computer's waiting line; a new one takes the place of the old. */
  private host(line: Line): void {
    const id = line.auth.device.id;
    const old = this.hosts.get(id);
    this.hosts.set(id, line);
    this.lines.add(line);
    old?.ws.close(terminalClose.replaced, "Replaced by a new connection.");
    line.ws.on("close", () => {
      this.lines.delete(line);
      if (this.hosts.get(id) === line) this.hosts.delete(id);
    });
    for (const phone of this.phones)
      if (phone.computer.id === id && !phone.streamId) this.call(phone);
  }

  private phone(phone: Phone): void {
    const owner = phone.auth.device.ownerId;
    const open = [...this.phones].filter(
      (p) => p.auth.device.ownerId === owner,
    );
    if (open.length >= terminalLimits.streamsPerAccount) {
      phone.ws.close(terminalClose.limit, "Too many open terminals.");
      return;
    }
    this.phones.add(phone);
    this.lines.add(phone);
    phone.ws.on("close", () => this.left(phone));
    phone.ws.on("message", (data, binary) => {
      if (phone.other) return; // joined: `pipe` passes it on
      const frame = toBuffer(data);
      phone.earlyBytes += frame.length;
      if (phone.earlyBytes > terminalLimits.maxEarlyBytes) {
        phone.ws.close(1009, "Wait for the computer first.");
        return;
      }
      phone.early.push([frame, binary]);
    });
    this.overLimit(owner).then(
      (over) => {
        if (over) this.outOfData(phone);
        else if (this.phones.has(phone) && !phone.streamId) {
          this.wait(
            phone,
            this.options.hostWaitMs ?? terminalLimits.hostWaitSeconds * 1000,
          );
          this.call(phone);
        }
      },
      () => phone.ws.close(1011, "Internal error."),
    );
  }

  private wait(phone: Phone, ms: number): void {
    if (phone.timer) clearTimeout(phone.timer);
    phone.timer = setTimeout(
      () =>
        phone.ws.close(terminalClose.unreachable, "Computer not reachable."),
      ms,
    );
  }

  /** Tells the computer about a phone, if it is there. */
  private call(phone: Phone): void {
    const host = this.hosts.get(phone.computer.id);
    // `timer` is set once the phone passed the data limit.
    if (!host || !phone.timer) return;
    phone.streamId = randomId();
    host.ws.send(JSON.stringify({ type: "open", id: phone.streamId }));
    this.wait(
      phone,
      this.options.streamWaitMs ?? terminalLimits.streamWaitSeconds * 1000,
    );
  }

  private waitingPhone(
    id: string,
    auth: AuthenticatedDevice,
  ): Phone | undefined {
    for (const phone of this.phones)
      if (
        phone.streamId === id &&
        !phone.other &&
        phone.computer.id === auth.device.id
      )
        return phone;
    return undefined;
  }

  private stream(line: Line, id: string): void {
    const phone = this.waitingPhone(id, line.auth);
    if (!phone || phone.ws.readyState !== phone.ws.OPEN) {
      line.ws.close(terminalClose.unreachable, "Phone is gone.");
      return;
    }
    if (phone.timer) clearTimeout(phone.timer);
    phone.other = line;
    phone.openedAt = this.now();
    this.lines.add(line);
    line.ws.on("close", () => {
      this.lines.delete(line);
      phone.ws.close(1000, "Computer closed the terminal.");
      phone.ws.resume();
    });
    this.log(phone, "terminal.opened", {});
    for (const [frame, binary] of phone.early.splice(0))
      this.pass(phone, frame, binary, phone.ws, line.ws);
    phone.ws.on("message", (data, binary) =>
      this.pass(phone, toBuffer(data), binary, phone.ws, line.ws),
    );
    line.ws.on("message", (data, binary) =>
      this.pass(phone, toBuffer(data), binary, line.ws, phone.ws),
    );
  }

  /** One frame on, unchanged. A slow reader makes the writer wait. */
  private pass(
    phone: Phone,
    frame: Buffer,
    binary: boolean,
    from: WebSocket,
    to: WebSocket,
  ): void {
    if (to.readyState !== to.OPEN) return;
    phone.bytes += frame.length;
    const used = this.usage.get(phone.auth.device.ownerId);
    if (used) used.bytes += frame.length;
    to.send(frame, { binary }, () => {
      if (from.isPaused && to.bufferedAmount < highWater / 2) from.resume();
    });
    if (to.bufferedAmount > highWater) from.pause();
  }

  private left(phone: Phone): void {
    if (!this.phones.delete(phone)) return;
    this.lines.delete(phone);
    if (phone.timer) clearTimeout(phone.timer);
    phone.early = [];
    if (!phone.other) return;
    phone.other.ws.close(1000, "Phone closed the terminal.");
    // Paused sockets don't notice a goodbye.
    phone.other.ws.resume();
    this.log(phone, "terminal.closed", {
      seconds: Math.round((this.now() - phone.openedAt) / 1000),
      bytes: phone.bytes,
      // The monthly limit adds these up again after a restart.
      account: phone.auth.device.ownerId,
    });
  }

  private log(
    phone: Phone,
    action: TerminalEvent["action"],
    details: TerminalEvent["details"],
  ): void {
    const done = this.options
      .record({
        action,
        phone: phone.auth.device,
        computer: phone.computer,
        ip: phone.ip,
        details,
      })
      .catch(() => {})
      .finally(() => this.records.delete(done));
    this.records.add(done);
  }

  private async overLimit(ownerId: string): Promise<boolean> {
    const month = new Date(this.now()).toISOString().slice(0, 7);
    if (this.usage.get(ownerId)?.month !== month) {
      const bytes = await this.options.usedSince(
        ownerId,
        new Date(`${month}-01T00:00:00Z`),
      );
      // Another terminal may have asked at the same time and counted since.
      if (this.usage.get(ownerId)?.month !== month)
        this.usage.set(ownerId, { month, bytes });
    }
    const { monthlyBytes } = await this.options.settings();
    return this.usage.get(ownerId)!.bytes >= monthlyBytes;
  }

  private outOfData(phone: Phone): void {
    phone.ws.close(terminalClose.limit, "This month's data is used up.");
  }

  /** Every 30 s: drops dead lines, expired tokens and accounts over the limit. */
  async heartbeat(): Promise<void> {
    for (const line of this.lines) {
      if (line.auth.credential.expiresAt.getTime() <= this.now()) {
        line.ws.close(terminalClose.unauthorized, "Token expired.");
        continue;
      }
      // A paused line can't answer; the slow side of the pair is the one to
      // watch, and it isn't paused.
      if (line.ws.isPaused) {
        line.alive = true;
        continue;
      }
      if (!line.alive) {
        line.ws.terminate();
        continue;
      }
      line.alive = false;
      line.ws.ping();
    }
    for (const phone of [...this.phones])
      if (phone.other && (await this.overLimit(phone.auth.device.ownerId)))
        this.outOfData(phone);
  }

  /** Something about access changed: closes what is no longer allowed. */
  async revalidate(): Promise<void> {
    if (this.lines.size === 0) return;
    const enabled = await this.enabled();
    const checked = new Map<string, Promise<AuthenticatedDevice | null>>();
    for (const line of [...this.lines]) {
      if (!checked.has(line.token))
        checked.set(line.token, this.options.authenticate(line.token));
      const auth = enabled ? await checked.get(line.token) : null;
      if (!auth || !hasScope(auth.credential, line.scope)) this.cut(line);
    }
  }

  credentialRevoked(id: string): void {
    for (const line of [...this.lines])
      if (line.auth.credential.id === id) this.cut(line);
  }

  deviceDisabled(id: string): void {
    for (const line of [...this.lines])
      if (line.auth.device.id === id) this.cut(line);
  }

  private cut(line: Line): void {
    line.ws.close(terminalClose.unauthorized, "Not allowed any more.");
    // At once, also for a client that ignores the goodbye.
    setTimeout(() => line.ws.terminate(), 1000).unref();
    line.ws.resume();
    // Nothing more goes through while it says goodbye.
    line.ws.removeAllListeners("message");
  }

  /** Ends every line and waits until the audit trail has them. */
  async close(): Promise<void> {
    this.links.wakeAll();
    for (const line of [...this.lines]) {
      line.ws.close(1001, "Server is shutting down.");
      line.ws.terminate();
    }
    for (const phone of [...this.phones]) this.left(phone);
    await Promise.all(this.records);
  }
}
