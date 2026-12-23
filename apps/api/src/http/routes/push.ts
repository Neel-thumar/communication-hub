import { pushLimits } from "@hub/application";
import type { PushStatusResponse } from "@hub/contracts";
import { idParams, type HttpContext } from "../context.js";

/** A phone registers for push notifications and mutes chats. */
export function registerPushRoutes(ctx: HttpContext): void {
  const { server, requireDevice, messages, limits, push } = ctx;
  if (!push) return;

  server.get("/api/v1/devices/me/push", async (request, reply) => {
    const auth = await requireDevice(request, reply, "device:read");
    if (!auth) return reply;
    const status = await push.status(auth);
    const body: PushStatusResponse = {
      enabled: status.enabled,
      registered: status.registered,
      mutes: status.mutes.map((m) => ({
        channelId: m.channelId,
        until: m.until?.toISOString() ?? null,
      })),
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  server.put<{ Body: { token: string } }>(
    "/api/v1/devices/me/push",
    {
      schema: {
        body: {
          type: "object",
          required: ["token"],
          additionalProperties: false,
          properties: {
            token: {
              type: "string",
              minLength: pushLimits.minTokenChars,
              maxLength: pushLimits.maxTokenChars,
            },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireDevice(request, reply, "device:write");
      if (!auth) return reply;
      await push.register(auth, request.body.token);
      return reply.header("Cache-Control", "no-store").code(204).send();
    },
  );

  server.delete("/api/v1/devices/me/push", async (request, reply) => {
    const auth = await requireDevice(request, reply, "device:write");
    if (!auth) return reply;
    await push.unregister(auth);
    return reply.header("Cache-Control", "no-store").code(204).send();
  });

  server.post("/api/v1/devices/me/push/test", async (request, reply) => {
    const auth = await requireDevice(request, reply, "device:write");
    if (!auth) return reply;
    const budget = limits?.publish.take(auth.credential.id);
    if (budget && !budget.allowed) {
      return ctx.rateLimited(request, reply, budget.retryAfterMs);
    }
    const result = await push.test(auth);
    reply.header("Cache-Control", "no-store");
    return { result };
  });

  server.put<{ Params: { id: string }; Body: { until?: string } | null }>(
    "/api/v1/devices/me/channels/:id/mute",
    {
      schema: {
        params: idParams,
        body: {
          type: ["object", "null"],
          additionalProperties: false,
          properties: { until: { type: "string", format: "date-time" } },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireDevice(request, reply, "device:write");
      if (!auth) return reply;
      const channel = await messages.authorizeChannel(
        auth,
        request.params.id,
        "channel:read",
      );
      const until = request.body?.until;
      await push.mute(auth, channel.id, until ? new Date(until) : null);
      return reply.header("Cache-Control", "no-store").code(204).send();
    },
  );

  server.delete<{ Params: { id: string } }>(
    "/api/v1/devices/me/channels/:id/mute",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireDevice(request, reply, "device:write");
      if (!auth) return reply;
      await push.unmute(auth, request.params.id);
      return reply.header("Cache-Control", "no-store").code(204).send();
    },
  );
}
