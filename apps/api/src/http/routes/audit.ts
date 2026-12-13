import type { AuditEventDto, AuditEventListResponse } from "@hub/contracts";
import type { AuditAction, AuditEvent } from "@hub/domain";
import type { HttpContext } from "../context.js";

function toAuditDto(event: AuditEvent): AuditEventDto {
  return {
    ...event,
    occurredAt: event.occurredAt.toISOString(),
    details: { ...event.details },
  };
}

export function registerAuditRoutes(ctx: HttpContext): void {
  const { server, requireAdmin, auditLog } = ctx;

  server.get<{
    Querystring: {
      limit?: string;
      before?: string;
      action?: string;
      prefix?: string;
    };
  }>(
    "/api/v1/admin/audit-events",
    {
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: {
            limit: { type: "string", pattern: "^[0-9]{1,3}$" },
            before: { type: "string", pattern: "^[0-9]{1,18}$" },
            action: { type: "string", pattern: "^[a-z_.]{1,40}$" },
            prefix: { type: "string", pattern: "^[a-z_.]{1,40}$" },
          },
        },
      },
    },
    async (request, reply) => {
      if (!(await requireAdmin(request, reply, { csrf: false }))) return reply;
      const { limit, before, action, prefix } = request.query;
      const page = await (auditLog?.list({
        filter: {
          ...(action !== undefined && { action: action as AuditAction }),
          ...(prefix !== undefined && { actionPrefix: prefix }),
        },
        ...(limit !== undefined && { limit: Number(limit) }),
        ...(before !== undefined && { before }),
      }) ?? Promise.resolve({ events: [], nextCursor: null }));
      const body: AuditEventListResponse = {
        events: page.events.map(toAuditDto),
        nextCursor: page.nextCursor,
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );
}
