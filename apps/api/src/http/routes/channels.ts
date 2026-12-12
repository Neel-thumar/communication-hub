import type { ChannelListResponse } from "@hub/contracts";
import { adminActor, idParams, limitQuerySchema } from "../context.js";
import { toChannelDto } from "../dto.js";
import type { HttpContext } from "../context.js";

export function registerChannelRoutes(ctx: HttpContext): void {
  const { server, requireAdmin, channels, live, audit } = ctx;

  server.post<{
    Body: {
      type: string;
      name: string;
      retentionCount?: number;
      maxPayloadBytes?: number;
    };
  }>(
    "/api/v1/channels",
    {
      bodyLimit: 4096,
      schema: {
        body: {
          type: "object",
          required: ["type", "name"],
          additionalProperties: false,
          properties: {
            type: { type: "string", maxLength: 20 },
            name: { type: "string", maxLength: 400 },
            retentionCount: { type: "integer" },
            maxPayloadBytes: { type: "integer" },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAdmin(request, reply, { csrf: true });
      if (!auth) return reply;
      const { type, name, retentionCount, maxPayloadBytes } = request.body;
      const channel = await channels.create({
        type,
        name,
        ...(retentionCount !== undefined && { retentionCount }),
        ...(maxPayloadBytes !== undefined && { maxPayloadBytes }),
      });
      await audit(request, {
        action: "channel.created",
        ...adminActor(auth),
        targetType: "channel",
        targetId: channel.id,
        targetLabel: channel.name,
        details: {
          type: channel.type,
          retentionCount: channel.retentionCount,
        },
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(toChannelDto(channel));
    },
  );

  server.get<{ Querystring: { limit?: string } }>(
    "/api/v1/channels",
    { schema: { querystring: limitQuerySchema } },
    async (request, reply) => {
      if (!(await requireAdmin(request, reply, { csrf: false }))) return reply;
      const { limit } = request.query;
      const body: ChannelListResponse = {
        channels: (
          await channels.list(limit === undefined ? undefined : Number(limit))
        ).map(toChannelDto),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  server.post<{ Params: { id: string } }>(
    "/api/v1/channels/:id/disable",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAdmin(request, reply, { csrf: true });
      if (!auth) return reply;
      const channel = await channels.disable(request.params.id);
      live?.channelDisabled(channel.id);
      await audit(request, {
        action: "channel.disabled",
        ...adminActor(auth),
        targetType: "channel",
        targetId: channel.id,
        targetLabel: channel.name,
      });
      reply.header("Cache-Control", "no-store");
      return toChannelDto(channel);
    },
  );
}
