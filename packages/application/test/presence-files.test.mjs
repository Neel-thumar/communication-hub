import assert from "node:assert/strict";
import { setTimeout } from "node:timers";
import { TextEncoder } from "node:util";
import { test } from "node:test";
import {
  AvatarService,
  BlobService,
  ChannelSignal,
  ConflictError,
  ForbiddenError,
  GoneError,
  InputError,
  MessageService,
  NotFoundError,
  PeerService,
  PresenceTracker,
  sniffImage,
} from "../dist/index.js";

const ch = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const other = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const me = "11111111-1111-4111-8111-111111111111";
const peer = "22222222-2222-4222-8222-222222222222";

const device = (id, scopes, allowed = [ch], readOnly = []) => ({
  device: {
    id,
    ownerId: `owner-${id}`,
    name: id.slice(0, 4),
    status: "active",
  },
  credential: {
    id: `cred-${id}`,
    deviceId: id,
    scopes,
    allowedChannelIds: allowed,
  },
  readOnlyChannelIds: readOnly,
});
const full = ["device:read", "device:write", "channel:read", "channel:publish"];

// ---------------------------------------------------------------------------
// Presence

test("presence: seen and held devices are online; quiet ones flip offline once", () => {
  let now = 0;
  const flips = [];
  const tracker = new PresenceTracker(45_000, () => now);
  tracker.onChange((c) =>
    flips.push([c.deviceId, c.online, [...c.channelIds]]),
  );
  tracker.seen("d1", [ch]);
  tracker.seen("d1", [ch]);
  assert.deepEqual(flips, [["d1", true, [ch]]]);
  assert.equal(tracker.isOnline("d1"), true);

  const release = tracker.hold("d2", [ch]);
  now = 60_000;
  tracker.sweep();
  assert.equal(tracker.isOnline("d1"), false);
  assert.equal(tracker.isOnline("d2"), true, "held: still online");
  release();
  now = 100_000;
  tracker.sweep();
  assert.equal(tracker.isOnline("d2"), true, "45 s grace after the wait ends");
  now = 200_000;
  tracker.sweep();
  assert.equal(tracker.isOnline("d2"), false);
  assert.deepEqual(
    flips.map(([id, on]) => `${id}:${on}`),
    ["d1:true", "d2:true", "d1:false", "d2:false"],
  );
  assert.equal(tracker.size, 0);
});

test("peers: presence and photo versions, a version that follows them, and the off switch", async () => {
  const tracker = new PresenceTracker();
  const seenAt = new Date("2026-12-01T00:00:00Z");
  const rows = [
    {
      deviceId: peer,
      name: "Bob",
      relation: "other",
      channelIds: [ch],
      lastSeenAt: seenAt,
      avatarUpdatedAt: null,
    },
  ];
  let enabled = true;
  const peers = new PeerService(
    { peers: async () => rows, saveLastSeen: async () => {} },
    tracker,
    async () => enabled,
  );
  const auth = device(me, full);
  const [bob] = await peers.list(auth);
  assert.equal(bob.online, false);
  assert.equal(bob.lastSeenAt, seenAt);
  assert.equal(bob.avatarVersion, null);
  const before = await peers.version(auth);
  tracker.seen(peer, [ch]);
  const online = await peers.version(auth);
  assert.notEqual(online, before);
  assert.equal((await peers.list(auth))[0].online, true);
  enabled = false;
  const [hidden] = await peers.list(auth);
  assert.equal(hidden.online, false);
  assert.equal(hidden.lastSeenAt, null);
});

// ---------------------------------------------------------------------------
// Read events in the changes feed

function changesSetup() {
  const reads = []; // { channelId, deviceId, cursor, event }
  let event = 0;
  const receipts = {
    markRead: async (channelId, deviceId, cursor) => {
      const row = reads.find(
        (r) => r.channelId === channelId && r.deviceId === deviceId,
      );
      if (row && BigInt(row.cursor) >= BigInt(cursor)) return false;
      event += 1;
      if (row) Object.assign(row, { cursor, event });
      else reads.push({ channelId, deviceId, cursor, event });
      return true;
    },
    readers: async () => [],
    deviceNames: async () => new Map(),
    readEvents: async (ids, after, except, limit) => {
      if (after === null) {
        return {
          events: [],
          cursor: String(Math.max(0, ...reads.map((r) => r.event))),
          more: false,
        };
      }
      const page = reads
        .filter((r) => ids.includes(r.channelId) && r.event > Number(after))
        .sort((x, y) => x.event - y.event)
        .slice(0, limit);
      return {
        events: page
          .filter((r) => r.deviceId !== except)
          .map((r) => ({
            channelId: r.channelId,
            deviceId: r.deviceId,
            cursor: r.cursor,
            readAt: new Date(),
          })),
        cursor: page.length ? String(page.at(-1).event) : after,
        more: false,
      };
    },
  };
  const moved = [];
  const channel = {
    id: ch,
    type: "chat",
    status: "active",
    retentionCount: 30,
    maxPayloadBytes: 65536,
  };
  const service = new MessageService(
    {
      findById: async () => channel,
      findByIds: async () => [channel],
    },
    {
      latest: async () => [],
      recent: async () => [
        { id: "m", cursor: "9", channelId: ch, senderDeviceId: peer },
      ],
    },
    { messagePublished() {}, readMoved: (c, d) => moved.push([c, d]) },
    receipts,
  );
  return { service, receipts, moved };
}

test("changes: readsAfter reports other devices' reads, and a read wakes a waiting request", async () => {
  const { service, receipts, moved } = changesSetup();
  const mine = device(me, ["channel:read"]);
  const theirs = device(peer, ["channel:read"]);

  const boot = await service.changesAsDevice(mine, undefined, undefined, {
    readsAfter: "",
  });
  assert.deepEqual(boot.reads, { events: [], cursor: "0", more: false });

  // The peer fetches the chat: its read position moves (and wakes waiters).
  await service.readAsDevice(theirs, ch);
  assert.deepEqual(moved, [[ch, peer]]);
  // Fetching again moves nothing.
  await service.readAsDevice(theirs, ch);
  assert.equal(moved.length, 1);

  const next = await service.changesAsDevice(mine, undefined, undefined, {
    readsAfter: "0",
  });
  assert.equal(next.reads.events.length, 1);
  assert.equal(next.reads.events[0].deviceId, peer);
  assert.equal(next.reads.events[0].cursor, "9");

  // My own reads advance the cursor but are not reported to me.
  await receipts.markRead(ch, me, "9");
  const own = await service.changesAsDevice(mine, undefined, undefined, {
    readsAfter: next.reads.cursor,
  });
  assert.deepEqual(own.reads.events, []);
  assert.equal(own.reads.cursor, "2");

  // A waiting request ends when a peer reads.
  const signal = new ChannelSignal();
  const started = Date.now();
  const waiting = service.changesAsDevice(
    mine,
    undefined,
    { waitMs: 5000, signal },
    { readsAfter: own.reads.cursor },
  );
  setTimeout(async () => {
    await receipts.markRead(ch, peer, "12");
    signal.notify(ch);
  }, 50);
  const woke = await waiting;
  assert.ok(Date.now() - started < 2000);
  assert.equal(woke.reads.events[0].cursor, "12");

  await assert.rejects(
    service.changesAsDevice(mine, undefined, undefined, { readsAfter: "x" }),
    InputError,
  );
});

test("changes: a different peersVersion ends a wait", async () => {
  const { service } = changesSetup();
  let version = "v1";
  const signal = new ChannelSignal();
  const waiting = service.changesAsDevice(
    device(me, ["channel:read"]),
    undefined,
    { waitMs: 5000, signal },
    { peersVersion: "v1", peers: { version: async () => version } },
  );
  setTimeout(() => {
    version = "v2";
    signal.notify(ch);
  }, 50);
  const result = await waiting;
  assert.equal(result.peersVersion, "v2");
});

// ---------------------------------------------------------------------------
// Files

function memoryStore() {
  const objects = new Map();
  return {
    objects,
    presignPut: async (key, size) => ({
      url: `https://store/${key}?put`,
      headers: { "Content-Length": String(size) },
    }),
    presignGet: async (key) => `https://store/${key}?get`,
    head: async (key) => objects.get(key)?.bytes.length ?? null,
    put: async (key, bytes, contentType) =>
      void objects.set(key, { bytes, contentType }),
    get: async (key) => objects.get(key) ?? null,
    delete: async (key) => void objects.delete(key),
  };
}

function memoryBlobs(recipients) {
  const rows = new Map();
  const acks = new Map();
  let n = 0;
  return {
    rows,
    create: async (input) => {
      const used = [...rows.values()]
        .filter((b) => b.ownerId === input.ownerId && !b.deletedAt)
        .reduce((s, b) => s + b.size, 0);
      if (used + input.size > input.quotaBytes) return "quota";
      n += 1;
      const id = `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
      const blob = {
        ...input,
        id,
        status: "pending",
        createdAt: input.at,
        deletedAt: null,
      };
      rows.set(id, blob);
      acks.set(id, new Map(recipients.map((d) => [d, false])));
      return { blob, recipients: recipients.length };
    },
    find: async (id) => rows.get(id) ?? null,
    markReady: async (id) => {
      rows.get(id).status = "ready";
      return true;
    },
    ack: async (id, deviceId) => {
      const set = acks.get(id);
      if (!set.has(deviceId)) return { allDone: false };
      set.set(deviceId, true);
      return { allDone: [...set.values()].every(Boolean) };
    },
    markDeleted: async (id, at) => {
      rows.get(id).deletedAt = at;
      return true;
    },
    expired: async (at) =>
      [...rows.values()].filter(
        (b) =>
          !b.deletedAt &&
          (b.expiresAt <= at ||
            (b.status === "pending" && b.uploadExpiresAt <= at)),
      ),
    purgeDeleted: async () => 0,
  };
}

function blobSetup({ recipients = [peer], config = {} } = {}) {
  let now = new Date("2026-12-19T00:00:00Z");
  const store = memoryStore();
  const repo = memoryBlobs(recipients);
  const gate = {
    authorizeChannel: async (auth, channelId, scope) => {
      if (!auth.credential.scopes.includes(scope))
        throw new ForbiddenError("scope");
      if (!auth.credential.allowedChannelIds.includes(channelId))
        throw new NotFoundError("Channel not found.");
      return { id: channelId };
    },
  };
  let k = 0;
  const service = new BlobService(
    repo,
    store,
    gate,
    async () => ({
      enabled: true,
      maxBytes: 1000,
      ttlDays: 14,
      accountQuotaBytes: 1500,
      ...config,
    }),
    () => `key${++k}`,
    () => now,
  );
  return {
    service,
    store,
    repo,
    advance: (ms) => (now = new Date(now.getTime() + ms)),
  };
}

test("files: announce, upload, complete, download, and delete once everyone has it", async () => {
  const { service, store, repo } = blobSetup();
  const sender = device(me, full);
  const reader = device(peer, ["channel:read"]);

  const made = await service.create(sender, ch, 10);
  assert.equal(made.recipients, 1);
  assert.equal(made.upload.method, "PUT");
  assert.equal(made.upload.headers["Content-Length"], "10");
  assert.match(made.blob.objectKey, new RegExp(`^blobs/${ch}/key1$`));

  await assert.rejects(service.download(reader, made.blob.id), ConflictError);
  await assert.rejects(service.complete(sender, made.blob.id), ConflictError);
  store.objects.set(made.blob.objectKey, { bytes: new Uint8Array(9) });
  await assert.rejects(service.complete(sender, made.blob.id), /9 bytes/);
  store.objects.set(made.blob.objectKey, { bytes: new Uint8Array(10) });
  await assert.rejects(service.complete(reader, made.blob.id), NotFoundError);
  assert.equal((await service.complete(sender, made.blob.id)).status, "ready");

  const got = await service.download(reader, made.blob.id);
  assert.match(got.url, /\?get$/);
  // Someone outside the chat can't see it.
  await assert.rejects(
    service.download(device(peer, ["channel:read"], [other]), made.blob.id),
    NotFoundError,
  );

  // The sender acking changes nothing (not a recipient); the reader's ack deletes.
  assert.deepEqual(await service.ack(sender, made.blob.id), { deleted: false });
  assert.deepEqual(await service.ack(reader, made.blob.id), { deleted: true });
  assert.equal(store.objects.size, 0);
  assert.ok(repo.rows.get(made.blob.id).deletedAt);
  await assert.rejects(service.download(reader, made.blob.id), GoneError);
});

test("files: limits, read-only members, quota, switch, and the sweep", async () => {
  const { service, store, advance } = blobSetup({ recipients: [] });
  const sender = device(me, full);
  for (const size of [0, 1001, 1.5, "10"]) {
    await assert.rejects(service.create(sender, ch, size), InputError);
  }
  await assert.rejects(
    service.create(device(me, full, [ch], [ch]), ch, 10),
    ForbiddenError,
  );
  await assert.rejects(
    service.create(device(me, ["channel:read"]), ch, 10),
    ForbiddenError,
  );
  const one = await service.create(sender, ch, 1000);
  await assert.rejects(service.create(sender, ch, 600), /Too many files/);

  // An unfinished upload is removed when its window closes.
  store.objects.set(one.blob.objectKey, { bytes: new Uint8Array(1000) });
  advance(16 * 60_000);
  assert.equal((await service.sweep()).deleted, 1);
  assert.equal(store.objects.size, 0);

  // A finished one stays until it expires (no recipients to ack it).
  const two = await service.create(sender, ch, 5);
  store.objects.set(two.blob.objectKey, { bytes: new Uint8Array(5) });
  await service.complete(sender, two.blob.id);
  assert.equal((await service.sweep()).deleted, 0);
  advance(15 * 86_400_000);
  assert.equal((await service.sweep()).deleted, 1);

  const off = blobSetup({ config: { enabled: false } });
  await assert.rejects(off.service.create(sender, ch, 5), /switched off/);
});

// ---------------------------------------------------------------------------
// Profile photos

const png = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2,
]);
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0]);
const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");

test("photos: sniffed type, replace deletes the old object, visible only to chat peers", async () => {
  assert.equal(sniffImage(png), "image/png");
  assert.equal(sniffImage(jpeg), "image/jpeg");
  assert.equal(sniffImage(webp), "image/webp");
  assert.equal(sniffImage(new TextEncoder().encode("<svg>")), null);

  const store = memoryStore();
  const avatars = new Map();
  const repo = {
    find: async (id) => avatars.get(id) ?? null,
    set: async (id, record) => {
      const old = avatars.get(id) ?? null;
      if (record) avatars.set(id, record);
      else avatars.delete(id);
      return old;
    },
    reaches: async (id, channels) => id === me && channels.includes(ch),
  };
  let k = 0;
  let t = 1_000_000;
  const service = new AvatarService(
    repo,
    store,
    () => `k${++k}`,
    () => new Date((t += 1000)),
  );
  const auth = device(me, full);

  await assert.rejects(
    service.set(auth, new TextEncoder().encode("<svg/>")),
    InputError,
  );
  await assert.rejects(
    service.set(auth, new Uint8Array(600 * 1024).fill(0xff)),
    /512 KiB/,
  );
  const first = await service.set(auth, png);
  assert.equal(first.type, "image/png");
  const second = await service.set(auth, jpeg);
  assert.notEqual(second.version, first.version);
  assert.deepEqual([...store.objects.keys()], [`avatars/${me}/k2`]);

  const fromPeer = await service.get(device(peer, ["channel:read"]), me);
  assert.equal(fromPeer.type, "image/jpeg");
  // A second view is served from memory, not the store.
  let reads = 0;
  const get = store.get;
  store.get = async (key) => {
    reads += 1;
    return get(key);
  };
  await service.get(device(peer, ["channel:read"]), me);
  assert.equal(reads, 0);
  store.get = get;
  await assert.rejects(
    service.get(device(peer, ["channel:read"], [other]), me),
    NotFoundError,
  );
  await service.remove(auth);
  assert.equal(store.objects.size, 0);
  await assert.rejects(service.get(auth, me), NotFoundError);
});
