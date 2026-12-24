import {
  AccessService,
  AgentConnectService,
  AccountService,
  AuditService,
  AvatarService,
  BlobService,
  ChannelService,
  CredentialService,
  DeviceRegistry,
  InviteService,
  MemberService,
  MessageService,
  ChannelSignal,
  PairingService,
  CallService,
  PeerService,
  PlatformService,
  PresenceTracker,
  PushService,
  SettingsService,
  TokenBucketLimiter,
} from "@hub/application";
import { HmacCredentialSecrets, ScryptPasswordHasher } from "@hub/auth";
import {
  checkPostgres,
  createPostgresPool,
  PostgresAccountRepository,
  PostgresAgentRoomRepository,
  PostgresAssignmentRepository,
  PostgresAuditRepository,
  PostgresAvatarRepository,
  PostgresBlobRepository,
  PostgresChannelRepository,
  PostgresCredentialRepository,
  PostgresDeviceRepository,
  PostgresInviteRepository,
  PostgresMemberRepository,
  PostgresMessageRepository,
  PostgresPairingRepository,
  PostgresPeerRepository,
  PostgresPlatformRepository,
  PostgresPushRepository,
  PostgresSettingsRepository,
  PostgresReceiptRepository,
  readPostgresStorage,
} from "@hub/persistence-postgres";
import { LiveHub } from "@hub/transport-websocket";
import { fileURLToPath } from "node:url";
import { loadConfig } from "./config.js";
import { createFcmSender } from "./fcm.js";
import { createGoogleSignIn } from "./google.js";
import { createObjectStore } from "./object-store.js";
import { errorDiagnostic } from "./http/logging.js";
import { buildServer } from "./server.js";
import { StartupError } from "./startup-error.js";
import { TerminalRelay } from "./terminal.js";
import { attachLiveServer } from "./websocket.js";

async function main() {
  const {
    databaseUrl,
    credentialPepper,
    host,
    port,
    cookieSecure,
    trustedProxyHops,
    auditRetentionDays,
    databaseConnectTimeoutMs,
    production,
    liveWebSocketEnabled,
    androidAppFingerprints,
    objectStore: objectStoreConfig,
    fcm,
    google,
  } = loadConfig(process.env);
  const pool = createPostgresPool(databaseUrl, databaseConnectTimeoutMs);
  const secrets = new HmacCredentialSecrets(credentialPepper);
  const channelRepository = new PostgresChannelRepository(pool);
  const credentials = new CredentialService(
    new PostgresCredentialRepository(pool),
    secrets,
  );

  const auditRepository = new PostgresAuditRepository(pool);

  // Rates are per process; with several replicas each keeps its own counts.
  const limits = {
    login: new TokenBucketLimiter({ capacity: 10, refillPerSecond: 1 / 6 }),
    authFailures: new TokenBucketLimiter({
      capacity: 20,
      refillPerSecond: 1 / 3,
    }),
    publish: new TokenBucketLimiter({ capacity: 60, refillPerSecond: 20 }),
    // Anonymous room creation per address: 20 at once, then one every 30 s.
    // Chat-app agents reach us from their provider's few addresses, so this
    // is generous; the open-rooms setting is the real cap.
    agentRooms: new TokenBucketLimiter({
      capacity: 20,
      refillPerSecond: 1 / 30,
    }),
    // Terminal pairing codes per address: 10 at once, then one a minute.
    terminalLinks: new TokenBucketLimiter({
      capacity: 10,
      refillPerSecond: 1 / 60,
    }),
    // Agent reads per room side: long-polls are cheap, tight loops are not.
    agentReads: new TokenBucketLimiter({ capacity: 30, refillPerSecond: 1 }),
    // Bad agent secrets per address, apart from sign-in failures (shared
    // provider addresses must not lock out device or account sign-ins).
    agentFailures: new TokenBucketLimiter({
      capacity: 60,
      refillPerSecond: 2,
    }),
  };
  const logRef: { current?: { warn(d: object, m: string): void } } = {};
  const logger = {
    warn: (details: object, message: string) =>
      logRef.current?.warn(details, message),
  };

  // The message service announces stored messages; the hub delivers them. Each
  // needs the other, so the announcement is bound once the hub exists.
  const hubRef: { current?: LiveHub } = {};
  const pushRef: { current?: PushService } = {};
  // Wakes apps waiting on GET /devices/me/changes (per process).
  const changeSignal = new ChannelSignal();
  const messages = new MessageService(
    channelRepository,
    new PostgresMessageRepository(pool),
    {
      messagePublished: (message, notify) => {
        changeSignal.notify(message.channelId);
        hubRef.current?.messagePublished(message, notify);
        pushRef.current?.messagePublished(message, notify);
      },
      // Someone read further: waiting apps report it (read ticks).
      readMoved: (channelId, deviceId, cursor) => {
        changeSignal.notify(channelId);
        hubRef.current?.readMoved(channelId, deviceId, cursor);
      },
    },
    new PostgresReceiptRepository(pool),
  );
  // Presence: in memory; only online/offline flips touch the database.
  const presence = new PresenceTracker();
  const liveHub = new LiveHub({
    authenticate: (token) => credentials.authenticate(token),
    messages,
    publishLimiter: limits.publish,
    logger,
    presence,
    undelivered: (deviceId, message) =>
      pushRef.current?.undelivered(deviceId, message),
  });
  hubRef.current = liveHub;

  // The audit service needs a logger before the server exists, so it logs
  // through the server once that has been created.
  const audit = new AuditService(auditRepository, logger);

  const settings = new SettingsService(new PostgresSettingsRepository(pool));
  const platform = new PlatformService(
    new PostgresPlatformRepository(pool),
    () => new Date(),
    settings,
  );

  const agentConnect = new AgentConnectService(
    new PostgresAgentRoomRepository(pool),
    secrets,
    async () => {
      const [
        enabled,
        claim,
        lifetime,
        phoneLifetime,
        messageKb,
        roomMb,
        active,
      ] = await Promise.all([
        settings.get<boolean>("agent_connect.enabled"),
        settings.get<number>("agent_connect.claim_minutes"),
        settings.get<number>("agent_connect.lifetime_minutes"),
        settings.get<number>("agent_connect.phone_lifetime_minutes"),
        settings.get<number>("agent_connect.max_message_kb"),
        settings.get<number>("agent_connect.max_room_mb"),
        settings.get<number>("agent_connect.max_active_rooms"),
      ]);
      return {
        enabled,
        claimMinutes: claim,
        lifetimeMinutes: lifetime,
        phoneLifetimeMinutes: phoneLifetime,
        maxMessageBytes: messageKb * 1024,
        maxRoomBytes: roomMb * 1024 * 1024,
        maxActiveRooms: active,
      };
    },
  );

  const push = fcm
    ? new PushService(
        new PostgresPushRepository(pool),
        createFcmSender(fcm, { logger }),
        (deviceId, channelId) => liveHub.isSubscribed(deviceId, channelId),
        () => settings.get<boolean>("push.enabled"),
        logger,
      )
    : undefined;
  if (push) pushRef.current = push;

  const peerRepository = new PostgresPeerRepository(pool);
  const calls = new CallService((channelId) => changeSignal.notify(channelId));
  calls.onChange(({ event, caller, callee, unanswered, view }) => {
    const called = view(callee);
    if (event === "ringing") {
      liveHub.callChanged(callee, event, called);
      if (!liveHub.isWatching(callee, "calls")) {
        push?.ring(
          callee,
          called,
          caller,
          calls.incoming(callee)?.expiresInSeconds ?? 0,
        );
      }
      return;
    }
    liveHub.callChanged(caller, event, view(caller));
    liveHub.callChanged(callee, event, called);
    // Stop the ringing on a phone that has not connected.
    if (
      event === "ended" &&
      unanswered &&
      called.reason !== "declined" &&
      !liveHub.isWatching(callee, "calls")
    ) {
      push?.callEnded(callee, called.id, called.reason!);
    }
  });
  // Comma-separated STUN urls; unset = public defaults. No TURN: peer to peer only.
  const callStun = process.env.CALL_STUN_SERVERS?.split(",")
    .map((u) => u.trim())
    .filter((u) => /^stuns?:/.test(u));
  const peers = new PeerService(peerRepository, presence, () =>
    settings.get<boolean>("presence.enabled"),
  );
  presence.onChange((change) => {
    const { deviceId, channelIds, at } = change;
    settings
      .get<boolean>("presence.enabled")
      .then((on) => on && liveHub.presenceChanged(change))
      .catch(() => {});
    for (const id of channelIds) changeSignal.notify(id);
    peerRepository.saveLastSeen(deviceId, at).catch(() => {});
  });

  // Shared files and profile photos need object storage (R2).
  const store = objectStoreConfig ? createObjectStore(objectStoreConfig) : null;
  const blobs = store
    ? new BlobService(
        new PostgresBlobRepository(pool),
        store,
        messages,
        async () => {
          const [enabled, maxMb, ttlDays, quotaMb] = await Promise.all([
            settings.get<boolean>("files.enabled"),
            settings.get<number>("files.max_mb"),
            settings.get<number>("files.ttl_days"),
            settings.get<number>("files.account_quota_mb"),
          ]);
          return {
            enabled,
            maxBytes: maxMb * 1024 * 1024,
            ttlDays,
            accountQuotaBytes: quotaMb * 1024 * 1024,
          };
        },
        () => secrets.generateSecret(),
      )
    : undefined;
  const avatars = store
    ? new AvatarService(new PostgresAvatarRepository(pool), store, () =>
        secrets.generateSecret(),
      )
    : undefined;

  const devices = new DeviceRegistry(
    new PostgresDeviceRepository(pool),
    platform,
  );
  const terminal = liveWebSocketEnabled
    ? new TerminalRelay({
        authenticate: (token) => credentials.authenticate(token),
        findDevice: (ownerId, id) => devices.get(ownerId, id),
        settings: async () => {
          const [enabled, monthlyMb] = await Promise.all([
            settings.get<boolean>("terminal.enabled"),
            settings.get<number>("terminal.monthly_mb"),
          ]);
          return { enabled, monthlyBytes: monthlyMb * 1024 * 1024 };
        },
        usedSince: (ownerId, since) =>
          auditRepository.terminalBytesSince(ownerId, since),
        record: ({ action, phone, computer, ip, details }) =>
          audit.record({
            action,
            actorType: "device",
            actorId: phone.id,
            actorLabel: phone.name,
            targetType: "device",
            targetId: computer.id,
            targetLabel: computer.name,
            ip,
            details,
          }),
      })
    : undefined;

  const server = buildServer({
    ...(terminal && { terminal }),
    agentConnect,
    presence,
    peers,
    calls,
    ...(push && { push }),
    ...(google && { google: createGoogleSignIn(google) }),
    ...(callStun && { callStunServers: callStun }),
    ...(blobs && { blobs }),
    ...(avatars && { avatars }),
    checkReadiness: () => checkPostgres(pool),
    credentials,
    devices,
    channels: new ChannelService(channelRepository, platform),
    platform,
    settings,
    pairing: new PairingService(
      new PostgresPairingRepository(pool),
      credentials,
      secrets,
    ),
    access: new AccessService(
      new PostgresAssignmentRepository(pool),
      channelRepository,
      new PostgresDeviceRepository(pool),
    ),
    invites: new InviteService(
      new PostgresInviteRepository(pool),
      channelRepository,
      secrets,
    ),
    members: new MemberService(
      new PostgresMemberRepository(pool),
      channelRepository,
    ),
    messages,
    changeSignal,
    liveEnabled: liveWebSocketEnabled,
    accounts: new AccountService(
      new PostgresAccountRepository(pool),
      new ScryptPasswordHasher(),
      secrets,
      () => new Date(),
      audit,
    ),
    audit,
    cookieSecure,
    trustedProxyHops,
    androidAppFingerprints,
    ...(production && {
      consoleRoot: fileURLToPath(
        new URL("../../admin-web/dist/", import.meta.url),
      ),
    }),
    readOperations: async () => ({
      liveEnabled: liveWebSocketEnabled,
      live: liveHub.snapshot(),
      storage: { ...(await readPostgresStorage(pool)), auditRetentionDays },
    }),
    limits,
    live: {
      credentialRevoked: (id) => {
        liveHub.closeCredential(id);
        terminal?.credentialRevoked(id);
      },
      deviceDisabled: (id) => {
        liveHub.closeDevice(id);
        terminal?.deviceDisabled(id);
      },
      channelDisabled: (id) => liveHub.channelUnavailable(id),
      accessChanged: () => {
        Promise.all([liveHub.revalidate(), terminal?.revalidate()]).catch(
          (err: unknown) => {
            logger.warn({ err }, "Live revalidation failed");
          },
        );
      },
      takesCalls: (id) => liveHub.isWatching(id, "calls"),
    },
    logger: true,
  });
  attachLiveServer(server, {
    enabled: liveWebSocketEnabled,
    hub: liveHub,
    ...(terminal && { terminal }),
    authenticate: (token) => credentials.authenticate(token),
    authFailures: limits.authFailures,
    trustedProxyHops,
  });

  logRef.current = server.log;

  pool.on("error", (err: Error) => {
    server.log.error({ err }, "Idle PostgreSQL connection failed");
  });
  server.addHook("onClose", () => pool.end());

  // Hourly housekeeping (one timer, so an idle serverless database is woken
  // at most once an hour): old audit events and ended agent rooms.
  const purgeAudit = () =>
    Promise.all([
      audit.purge(auditRetentionDays).catch((err: unknown) => {
        server.log.error({ err }, "Audit purge failed");
      }),
      agentConnect.sweep().catch((err: unknown) => {
        server.log.error({ err }, "Agent room sweep failed");
      }),
      blobs?.sweep().catch((err: unknown) => {
        server.log.error({ err }, "File sweep failed");
      }),
    ]);
  const purgeTimer = setInterval(() => void purgeAudit(), 3_600_000);
  purgeTimer.unref();
  server.addHook("onClose", () => clearInterval(purgeTimer));
  server.addHook("onClose", async () => push?.stop());
  // Presence: quiet devices go offline (memory only, every 10 s).
  const presenceTimer = setInterval(() => presence.sweep(), 10_000);
  presenceTimer.unref();
  server.addHook("onClose", () => clearInterval(presenceTimer));

  try {
    await server.listen({ host, port });
    void purgeAudit();
  } catch (err) {
    await server.close();
    throw err;
  }

  async function shutdown() {
    try {
      await server.close();
    } catch (err) {
      server.log.error({ err }, "API shutdown failed");
      process.exitCode = 1;
    }
  }
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
}

main().catch((err) => {
  console.error(
    "API startup failed:",
    err instanceof StartupError ? err.message : errorDiagnostic(err),
  );
  process.exitCode = 1;
});
