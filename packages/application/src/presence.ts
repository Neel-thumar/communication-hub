import type { AuthenticatedDevice } from "./credentials.js";

/**
 * Who is online. A device counts as online while it holds a waiting request
 * (the app's changes long-poll) or made any authenticated request in the
 * last `onlineSeconds`: an app that long-polls in a loop stays online, and
 * one that stops (closed, no network) goes offline within that time.
 *
 * In memory, per process (like the change signal). Only the flips are
 * written to the database (`last_seen_at`), so "last seen" survives a
 * restart without a write per request.
 */
export const presenceLimits = {
  onlineSeconds: 45,
  /** Peers (other devices in the caller's chats) listed at most. */
  maxPeers: 500,
  /** How long a device's peer list is reused for the changes version. */
  peerCacheMs: 30_000,
} as const;

export type PresenceListener = (change: {
  deviceId: string;
  online: boolean;
  channelIds: readonly string[];
  at: Date;
}) => void;

interface Entry {
  lastSeen: number;
  holds: number;
  online: boolean;
  channelIds: readonly string[];
}

export class PresenceTracker {
  private readonly entries = new Map<string, Entry>();
  private listener: PresenceListener = () => {};

  constructor(
    private readonly onlineMs = presenceLimits.onlineSeconds * 1000,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Told about every online/offline flip (to wake waiters and save it). */
  onChange(listener: PresenceListener): void {
    this.listener = listener;
  }

  /** The device made an authenticated request. */
  seen(deviceId: string, channelIds: readonly string[]): void {
    const at = this.now();
    const entry = this.entries.get(deviceId);
    if (entry) {
      entry.lastSeen = at;
      entry.channelIds = channelIds;
      if (!entry.online) {
        entry.online = true;
        this.emit(deviceId, entry);
      }
      return;
    }
    const fresh = { lastSeen: at, holds: 0, online: true, channelIds };
    this.entries.set(deviceId, fresh);
    this.emit(deviceId, fresh);
  }

  /** Online for as long as the returned release hasn't been called. */
  hold(deviceId: string, channelIds: readonly string[]): () => void {
    this.seen(deviceId, channelIds);
    const entry = this.entries.get(deviceId)!;
    entry.holds += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      entry.holds = Math.max(0, entry.holds - 1);
      entry.lastSeen = this.now();
    };
  }

  isOnline(deviceId: string): boolean {
    return this.entries.get(deviceId)?.online ?? false;
  }

  /** When this process last saw the device, if it has. */
  lastSeen(deviceId: string): Date | null {
    const entry = this.entries.get(deviceId);
    return entry ? new Date(entry.lastSeen) : null;
  }

  /** Marks quiet devices offline; call every few seconds. */
  sweep(): number {
    const at = this.now();
    let flipped = 0;
    for (const [deviceId, entry] of this.entries) {
      if (entry.holds > 0 || at - entry.lastSeen <= this.onlineMs) continue;
      this.entries.delete(deviceId);
      if (entry.online) {
        entry.online = false;
        flipped += 1;
        this.emit(deviceId, entry);
      }
    }
    return flipped;
  }

  get size(): number {
    return this.entries.size;
  }

  private emit(deviceId: string, entry: Entry) {
    try {
      this.listener({
        deviceId,
        online: entry.online,
        channelIds: entry.channelIds,
        at: new Date(entry.lastSeen),
      });
    } catch {
      // Presence is best effort; a listener must never break a request.
    }
  }
}

export interface PeerRow {
  readonly deviceId: string;
  readonly name: string;
  /**
   * Seen from the asking device: "own" = same account, "other" = another
   * account, "guest" = a guest, or the asking device is this account's guest.
   */
  readonly relation: "own" | "other" | "guest";
  /** The caller's chats this device is in. */
  readonly channelIds: readonly string[];
  readonly lastSeenAt: Date | null;
  readonly avatarUpdatedAt: Date | null;
}

export interface PeerRepository {
  /**
   * Active devices (other than `deviceId`) that can read any of the given
   * channels: attached, and their owner is a member (or they are its guest).
   */
  peers(
    deviceId: string,
    channelIds: readonly string[],
    limit: number,
  ): Promise<PeerRow[]>;
  saveLastSeen(deviceId: string, at: Date): Promise<void>;
}

export interface Peer extends PeerRow {
  readonly online: boolean;
  /** Changes whenever the photo changes; null without a photo. */
  readonly avatarVersion: string | null;
}

export const avatarVersion = (at: Date | null): string | null =>
  at ? at.getTime().toString(36) : null;

/** Peers of a device with their presence, and a version of that list. */
export class PeerService {
  private readonly cache = new Map<string, { at: number; rows: PeerRow[] }>();

  constructor(
    private readonly repo: PeerRepository,
    private readonly tracker: PresenceTracker,
    private readonly enabled: () => Promise<boolean> = async () => true,
    private readonly now: () => number = () => Date.now(),
  ) {}

  async list(auth: AuthenticatedDevice): Promise<Peer[]> {
    const rows = await this.repo.peers(
      auth.device.id,
      auth.credential.allowedChannelIds,
      presenceLimits.maxPeers,
    );
    this.cache.set(auth.device.id, { at: this.now(), rows });
    return this.decorate(rows, await this.enabled());
  }

  /**
   * A short string that changes when a peer comes online or goes offline,
   * changes its photo or name, or joins or leaves the caller's chats (the
   * last two within `peerCacheMs`).
   */
  async version(auth: AuthenticatedDevice): Promise<string> {
    const cached = this.cache.get(auth.device.id);
    let rows = cached?.rows;
    if (!cached || this.now() - cached.at > presenceLimits.peerCacheMs) {
      rows = await this.repo.peers(
        auth.device.id,
        auth.credential.allowedChannelIds,
        presenceLimits.maxPeers,
      );
      this.cache.set(auth.device.id, { at: this.now(), rows });
      if (this.cache.size > 5000) this.cache.clear();
    }
    const peers = this.decorate(rows ?? [], await this.enabled());
    return fingerprint(
      peers
        .map(
          (p) =>
            `${p.deviceId}:${p.online ? 1 : 0}:${p.avatarVersion ?? ""}:${p.name}`,
        )
        .sort()
        .join("|"),
    );
  }

  /** Forget a cached list (after the device's chats or a peer's photo change). */
  invalidate(deviceId?: string): void {
    if (deviceId === undefined) this.cache.clear();
    else this.cache.delete(deviceId);
  }

  private decorate(rows: readonly PeerRow[], enabled: boolean): Peer[] {
    return rows.map((row) => ({
      ...row,
      online: enabled && this.tracker.isOnline(row.deviceId),
      lastSeenAt: enabled
        ? (this.tracker.lastSeen(row.deviceId) ?? row.lastSeenAt)
        : null,
      avatarVersion: avatarVersion(row.avatarUpdatedAt),
    }));
  }
}

/** FNV-1a, 52 bits as base 36: enough to tell versions apart, not a secret. */
function fingerprint(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return (h1.toString(36) + h2.toString(36)).slice(0, 14);
}
