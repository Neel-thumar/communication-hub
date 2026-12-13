import type { AuthenticatedDevice } from "@hub/application";
import { hasScope } from "@hub/domain";
import { limitQuerySchema, type HttpContext } from "../context.js";
import { toDeviceSession, toMessageDto, toMessageList } from "../dto.js";

const deviceParams = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "string", maxLength: 36 } },
} as const;

const deviceChannelParams = {
  type: "object",
  required: ["id", "channelId"],
  properties: {
    id: { type: "string", maxLength: 36 },
    channelId: { type: "string", maxLength: 36 },
  },
} as const;

/**
 * "View as device": a signed-in person acts as one of their own devices with
 * no token, seeing and sending exactly what that device could (same channels,
 * same read-only limits, reads recorded as that device). Everything is checked
 * against the session's account; another account's device is "not found".
 */
export function registerViewRoutes(ctx: HttpContext): void {
  const {
    server,
    requireAccount,
    access,
    messages,
    sendError,
    limits,
    rateLimited,
  } = ctx;

  async function asDevice(
    request: Parameters<typeof requireAccount>[0],
    reply: Parameters<typeof requireAccount>[1],
    deviceId: string,
    csrf: boolean,
  ): Promise<AuthenticatedDevice | null> {
    const auth = await requireAccount(request, reply, { csrf });
    if (!auth) return null;
    const principal = await access.viewAsDevice(auth.account.id, deviceId);
    if (!principal) {
      sendError(request, reply, 404, "Device not found.");
      return null;
    }
    return principal;
  }

  server.get<{ Params: { id: string } }>(
    "/api/v1/devices/:id/session",
    { schema: { params: deviceParams } },
    async (request, reply) => {
      const principal = await asDevice(
        request,
        reply,
        request.params.id,
        false,
      );
      if (!principal) return reply;
      const channels = hasScope(principal.credential, "channel:read")
        ? await access.channelsFor(principal)
        : [];
      reply.header("Cache-Control", "no-store");
      return toDeviceSession(principal, channels);
    },
  );

  server.get<{
    Params: { id: string; channelId: string };
    Querystring: {
      limit?: string;
      before?: string;
      after?: string;
      peek?: string;
    };
  }>(
    "/api/v1/devices/:id/channels/:channelId/messages",
    {
      schema: {
        params: deviceChannelParams,
        querystring: {
          ...limitQuerySchema,
          properties: {
            ...limitQuerySchema.properties,
            before: { type: "string", pattern: "^[0-9]{1,18}$" },
            after: { type: "string", pattern: "^[0-9]{1,18}$" },
            peek: { type: "string", enum: ["true", "false"] },
          },
        },
      },
    },
    async (request, reply) => {
      const principal = await asDevice(
        request,
        reply,
        request.params.id,
        false,
      );
      if (!principal) return reply;
      const { limit, before, after, peek } = request.query;
      const page = await messages.readAsDevice(
        principal,
        request.params.channelId,
        {
          ...(limit !== undefined && { limit: Number(limit) }),
          ...(before !== undefined && { before }),
          ...(after !== undefined && { after }),
          ...(peek === "true" && { peek: true }),
        },
      );
      reply.header("Cache-Control", "no-store");
      return toMessageList(page);
    },
  );

  server.post<{
    Params: { id: string; channelId: string };
    Body: { payload: unknown; replyTo?: string };
  }>(
    "/api/v1/devices/:id/channels/:channelId/messages",
    {
      bodyLimit: 80_000,
      schema: {
        params: deviceChannelParams,
        body: {
          type: "object",
          required: ["payload"],
          additionalProperties: false,
          properties: {
            payload: {},
            replyTo: { type: "string", format: "uuid" },
          },
        },
      },
    },
    async (request, reply) => {
      const principal = await asDevice(request, reply, request.params.id, true);
      if (!principal) return reply;
      // Same budget as the device's own token would have.
      const budget = limits?.publish.take(`view:${principal.device.id}`);
      if (budget && !budget.allowed) {
        return rateLimited(request, reply, budget.retryAfterMs);
      }
      const message = await messages.publish(
        principal,
        request.params.channelId,
        request.body.payload,
        request.body.replyTo,
      );
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(toMessageDto(message));
    },
  );
}
