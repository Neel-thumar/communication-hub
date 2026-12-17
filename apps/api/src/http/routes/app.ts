import {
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
} from "@hub/application";
import type {
  CapabilitiesResponse,
  ChannelChangesResponse,
} from "@hub/contracts";
import { deviceActor, type HttpContext } from "../context.js";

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

  server.get<{ Querystring: { after?: string; wait?: string } }>(
    "/api/v1/devices/me/changes",
    {
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: {
            after: { type: "string", pattern: "^[0-9]{1,18}$" },
            wait: { type: "string", pattern: "^[0-9]{1,2}$" },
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
        );
        const body: ChannelChangesResponse = {
          cursor: changes.cursor,
          channels: changes.channels.map((c) => ({
            channelId: c.channelId,
            latestCursor: c.cursor,
            latestAt: c.createdAt.toISOString(),
          })),
          channelIds: changes.channelIds,
        };
        reply.header("Cache-Control", "no-store");
        return body;
      } finally {
        if (canWait) {
          const left = (waiting.get(key) ?? 1) - 1;
          if (left > 0) waiting.set(key, left);
          else waiting.delete(key);
        }
      }
    },
  );

  // "Sign out" on a phone: the device stops working (every token of it) and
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
    const body: CapabilitiesResponse = {
      apiVersion: 1,
      features: [
        "app-sessions",
        ...(ctx.changeSignal ? ["changes-wait"] : []),
        "changes",
        "device-sign-out",
        "pairing",
        "replies",
        "encryption-enc1",
        "read-receipts",
      ],
      liveWebSocket: ctx.liveEnabled,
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
      },
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });
}
