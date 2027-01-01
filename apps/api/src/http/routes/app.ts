import {
  defaultSignupTtlDays,
  accountIdleTimeoutMs,
  accountSessionTtlMs,
  appIdleTimeoutMs,
  appSessionTtlMs,
  defaultCredentialTtlDays,
  defaultRetentionCount,
  maxChangesWaitSeconds,
  maxChatTextChars,
  maxCredentialTtlDays,
  maxEncryptedTextChars,
  maxMessageLimit,
  maxPayloadBytesLimit,
  maxRetentionCount,
  pairingCodeTtlMs,
  avatarLimits,
  callLimits,
  presenceLimits,
} from "@hub/application";
import type {
  CapabilitiesResponse,
  ChannelChangesResponse,
} from "@hub/contracts";
import { deviceActor, type HttpContext } from "../context.js";
import { terminalLimits } from "../../terminal.js";
import { googleSignupOpen } from "./google.js";
import { memberInviteLimit } from "./member-invites.js";

/** Waiting changes requests per credential; more are answered at once. */
const maxWaitsPerCredential = 2;
const minPollIntervalSeconds = 5;

/**
 * Routes for native apps: one request to learn which chats changed (with an
 * optional long-poll), a device signing itself out, and what this hub can do.
 */
export function registerAppRoutes(ctx: HttpContext): void {
  const { server, requireDevice, messages, devices, live, audit } = ctx;
  const waiting = new Map<string, number>();

  if (ctx.changeSignal) {
    const signal = ctx.changeSignal;
    // Let waiting requests answer instead of holding up shutdown.
    server.addHook("onClose", async () => signal.wakeAll());
  }

  server.get<{
    Querystring: {
      after?: string;
      wait?: string;
      readsAfter?: string;
      peersVersion?: string;
      calls?: string;
    };
  }>(
    "/api/v1/devices/me/changes",
    {
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: {
            after: { type: "string", pattern: "^[0-9]{1,18}$" },
            wait: { type: "string", pattern: "^[0-9]{1,2}$" },
            // Empty = "just give me the current reads cursor".
            readsAfter: { type: "string", pattern: "^[0-9]{0,18}$" },
            peersVersion: { type: "string", pattern: "^[0-9a-z]{1,20}$" },
            // "1": this app can take voice calls (also reports a ringing call).
            calls: { type: "string", enum: ["1"] },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireDevice(request, reply, "channel:read");
      if (!auth) return reply;
      const { after } = request.query;
      const seconds = Math.min(
        Number(request.query.wait ?? 0),
        maxChangesWaitSeconds,
      );
      const key = auth.credential.id;
      const busy = waiting.get(key) ?? 0;
      const canWait =
        seconds > 0 &&
        ctx.changeSignal !== undefined &&
        busy < maxWaitsPerCredential;
      if (canWait) waiting.set(key, busy + 1);
      // A device waiting for news is online for as long as it waits.
      const release = canWait
        ? ctx.presence?.hold(auth.device.id, auth.credential.allowedChannelIds)
        : undefined;
      const { readsAfter, peersVersion } = request.query;
      const calls =
        request.query.calls === "1" && ctx.calls ? ctx.calls : undefined;
      if (calls) calls.markReady(auth.device.id);
      try {
        const changes = await messages.changesAsDevice(
          auth,
          after,
          canWait
            ? {
                waitMs: seconds * 1000,
                signal: ctx.changeSignal!,
                aborted: () => request.raw.destroyed,
              }
            : undefined,
          {
            ...(readsAfter !== undefined && { readsAfter }),
            ...(peersVersion !== undefined && { peersVersion }),
            ...(ctx.peers && { peers: ctx.peers }),
            ...(calls && {
              pending: () => calls.incoming(auth.device.id) !== null,
            }),
          },
        );
        // A phone that waits stays ready for calls until it stops waiting.
        if (calls) calls.markReady(auth.device.id);
        const incoming = calls?.incoming(auth.device.id) ?? null;
        const body: ChannelChangesResponse = {
          cursor: changes.cursor,
          channels: changes.channels.map((c) => ({
            channelId: c.channelId,
            latestCursor: c.cursor,
            latestAt: c.createdAt.toISOString(),
          })),
          channelIds: changes.channelIds,
          ...(changes.reads && {
            reads: {
              events: changes.reads.events.map((e) => ({
                channelId: e.channelId,
                deviceId: e.deviceId,
                latestReadCursor: e.cursor,
                readAt: e.readAt.toISOString(),
              })),
              cursor: changes.reads.cursor,
              more: changes.reads.more,
            },
          }),
          ...(changes.peersVersion !== undefined && {
            peersVersion: changes.peersVersion,
          }),
          ...(incoming && { incomingCall: incoming }),
        };
        reply.header("Cache-Control", "no-store");
        return body;
      } finally {
        release?.();
        if (canWait) {
          const left = (waiting.get(key) ?? 1) - 1;
          if (left > 0) waiting.set(key, left);
          else waiting.delete(key);
        }
      }
    },
  );

  // "Sign out" on a phone: the device stops working (every token of it, and
  // the app session linked to it) and
  // no longer counts toward the account's device limit. Its owner can turn it
  // back on from the console.
  server.post("/api/v1/devices/me/sign-out", async (request, reply) => {
    const auth = await requireDevice(request, reply, "device:write");
    if (!auth) return reply;
    await devices.disable(auth.device.ownerId, auth.device.id);
    live?.deviceDisabled(auth.device.id);
    await audit(request, {
      action: "device.signed_out",
      ...deviceActor(auth),
      targetType: "device",
      targetId: auth.device.id,
      targetLabel: auth.device.name,
    });
    reply.header("Cache-Control", "no-store");
    return reply.code(204).send();
  });

  server.get("/api/v1/capabilities", async (_request, reply) => {
    const blobs = ctx.blobs ? await ctx.blobs.settings() : null;
    const callsOn = ctx.settings
      ? await ctx.settings.get<boolean>("calls.enabled")
      : true;
    const terminal = await ctx.terminal?.settings();
    const pushOn = (await ctx.push?.isEnabled()) ?? false;
    const inviteLimit = await memberInviteLimit(ctx);
    const body: CapabilitiesResponse = {
      apiVersion: 1,
      features: [
        "app-sessions",
        "session-device",
        ...(ctx.google ? ["google-app-login"] : []),
        ...(inviteLimit > 0 ? ["user-invites"] : []),
        ...(ctx.changeSignal ? ["changes-wait"] : []),
        "changes",
        "device-sign-out",
        "channel-manage",
        "key-id",
        "token-refresh",
        "pairing",
        "replies",
        "encryption-enc1",
        "read-receipts",
        "read-events",
        ...(ctx.peers ? ["presence"] : []),
        ...(ctx.avatars ? ["avatars"] : []),
        ...(blobs?.enabled ? ["blobs"] : []),
        ...(ctx.calls && callsOn
          ? ["calls", "video-calls", "own-device-calls"]
          : []),
        ...(terminal?.enabled ? ["terminal"] : []),
        ...(ctx.liveEnabled ? ["live-events"] : []),
        ...(pushOn ? ["push", "push-notify"] : []),
        ...(pushOn && ctx.calls && callsOn ? ["push-calls"] : []),
      ],
      liveWebSocket: ctx.liveEnabled,
      ...(ctx.google && {
        google: {
          serverClientId: ctx.google.clientId,
          signup: await googleSignupOpen(ctx),
        },
      }),
      ...(ctx.calls &&
        callsOn && {
          calls: {
            stunServers: ctx.callStunServers,
            ringSeconds: callLimits.ringSeconds,
            setupSeconds: callLimits.setupSeconds,
            signalMaxBytes: callLimits.maxSignalBytes,
            ...(pushOn && { pushedRingSeconds: callLimits.pushedRingSeconds }),
          },
        }),
      ...(terminal?.enabled && {
        terminal: {
          streamsPerAccount: terminalLimits.streamsPerAccount,
          maxFrameBytes: terminalLimits.maxFrameBytes,
          monthlyBytes: terminal.monthlyBytes,
        },
      }),
      limits: {
        minPollIntervalSeconds,
        changesMaxWaitSeconds: ctx.changeSignal ? maxChangesWaitSeconds : 0,
        retentionMax: maxRetentionCount,
        retentionDefault: defaultRetentionCount,
        chatTextMaxChars: maxChatTextChars,
        encryptedTextMaxChars: maxEncryptedTextChars,
        jsonPayloadMaxBytes: maxPayloadBytesLimit,
        messagePageMax: maxMessageLimit,
        browserSessionHours: accountSessionTtlMs / 3_600_000,
        browserIdleMinutes: accountIdleTimeoutMs / 60_000,
        appSessionDays: appSessionTtlMs / 86_400_000,
        appIdleDays: appIdleTimeoutMs / 86_400_000,
        deviceTokenMaxDays: maxCredentialTtlDays,
        deviceTokenDefaultDays: defaultCredentialTtlDays,
        pairingCodeMinutes: pairingCodeTtlMs / 60_000,
        presenceOnlineSeconds: presenceLimits.onlineSeconds,
        ...(ctx.avatars && { avatarMaxBytes: avatarLimits.maxBytes }),
        ...(blobs?.enabled && {
          blobMaxBytes: blobs.maxBytes,
          blobTtlDays: blobs.ttlDays,
        }),
        ...(inviteLimit > 0 && {
          userInvitesPerAccount: inviteLimit,
          userInviteDays: defaultSignupTtlDays,
        }),
      },
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });
}
