import type { MessagePage } from "@hub/application";
import { accountBearer, idParams, limitQuerySchema } from "../context.js";
import { toMessageDto, toMessageList } from "../dto.js";
import type { HttpContext } from "../context.js";

export function registerMessageRoutes(ctx: HttpContext): void {
  const {
    server,
    requireDevice,
    requireAccount,
    messages,
    limits,
    rateLimited,
  } = ctx;

  server.post<{
    Params: { id: string };
    Body: { payload: unknown; replyTo?: string; notify?: boolean };
  }>(
    "/api/v1/channels/:id/messages",
    {
      // Room for the 64 KiB payload limit plus the JSON envelope.
      bodyLimit: 80_000,
      schema: {
        params: idParams,
        body: {
          type: "object",
          required: ["payload"],
          additionalProperties: false,
          properties: {
            payload: {},
            replyTo: { type: "string", format: "uuid" },
            // Push to closed phones? Default: chat yes, JSON no.
            notify: { type: "boolean" },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireDevice(request, reply, "channel:publish");
      if (!auth) return reply;
      const budget = limits?.publish.take(auth.credential.id);
      if (budget && !budget.allowed) {
        return rateLimited(request, reply, budget.retryAfterMs);
      }
      const message = await messages.publish(
        auth,
        request.params.id,
        request.body.payload,
        request.body.replyTo,
        ...(request.body.notify !== undefined ? [request.body.notify] : []),
      );
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(toMessageDto(message));
    },
  );

  // Devices authenticate with a bearer token; otherwise the account session is
  // used, and only the channels that account belongs to can be read.
  server.get<{
    Params: { id: string };
    Querystring: {
      limit?: string;
      before?: string;
      after?: string;
      peek?: string;
    };
  }>(
    "/api/v1/channels/:id/messages",
    {
      schema: {
        params: idParams,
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
      const { limit, before, after, peek } = request.query;
      const options = {
        ...(limit !== undefined && { limit: Number(limit) }),
        ...(before !== undefined && { before }),
        ...(after !== undefined && { after }),
        // Only a device read counts as "read"; peek lets a client look
        // (e.g. count unread) without marking anything.
        ...(peek === "true" && { peek: true }),
      };
      let page: MessagePage;
      if (
        request.headers.authorization !== undefined &&
        accountBearer(request) === undefined
      ) {
        const auth = await requireDevice(request, reply, "channel:read");
        if (!auth) return reply;
        page = await messages.readAsDevice(auth, request.params.id, options);
      } else {
        const auth = await requireAccount(request, reply, { csrf: false });
        if (!auth) return reply;
        page = await messages.readAsMember(
          auth.account.id,
          request.params.id,
          options,
        );
      }
      reply.header("Cache-Control", "no-store");
      return toMessageList(page);
    },
  );
}
