import type { MemberListResponse } from "@hub/contracts";
import { accountActor, accountBearer, idParams } from "../context.js";
import { toMemberDto } from "../dto.js";
import type { HttpContext } from "../context.js";

const memberParams = {
  type: "object",
  required: ["id", "accountId"],
  properties: {
    id: { type: "string", maxLength: 36 },
    accountId: { type: "string", maxLength: 36 },
  },
} as const;

/**
 * Who belongs to a channel. Any member may look and leave; only the owner
 * changes roles or removes people. There is deliberately no "add by username"
 * route: people join through invitations.
 */
export function registerMemberRoutes(ctx: HttpContext): void {
  const {
    server,
    requireAccount,
    requireDevice,
    members,
    messages,
    platform,
    audit,
  } = ctx;

  server.get<{ Params: { id: string } }>(
    "/api/v1/channels/:id/members",
    { schema: { params: idParams } },
    async (request, reply) => {
      // A device (bearer token with channel:read) may see who is in a channel
      // it can read, so chat clients can show a member list.
      if (
        request.headers.authorization !== undefined &&
        accountBearer(request) === undefined
      ) {
        const device = await requireDevice(request, reply, "channel:read");
        if (!device) return reply;
        const channel = await messages.authorizeChannel(
          device,
          request.params.id,
          "channel:read",
        );
        reply.header("Cache-Control", "no-store");
        return {
          members: (await members.listForChannel(channel.id)).map(toMemberDto),
        } satisfies MemberListResponse;
      }
      const auth = await requireAccount(request, reply, { csrf: false });
      if (!auth) return reply;
      const body: MemberListResponse = {
        members: (await members.list(auth.account.id, request.params.id)).map(
          toMemberDto,
        ),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  server.patch<{
    Params: { id: string; accountId: string };
    Body: { role: string };
  }>(
    "/api/v1/channels/:id/members/:accountId",
    {
      bodyLimit: 512,
      schema: {
        params: memberParams,
        body: {
          type: "object",
          required: ["role"],
          additionalProperties: false,
          properties: { role: { type: "string", maxLength: 20 } },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const { id, accountId } = request.params;
      const member = await members.setRole(
        auth.account.id,
        id,
        accountId,
        request.body.role,
      );
      await audit(request, {
        action: "channel.member_role_changed",
        ...accountActor(auth),
        targetType: "channel",
        targetId: id.toLowerCase(),
        details: { memberId: member.accountId, role: member.role },
      });
      reply.header("Cache-Control", "no-store");
      return toMemberDto(member);
    },
  );

  server.delete<{ Params: { id: string; accountId: string } }>(
    "/api/v1/channels/:id/members/:accountId",
    { schema: { params: memberParams } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const { id, accountId } = request.params;
      await members.remove(auth.account.id, id, accountId);
      await audit(request, {
        action: "channel.member_removed",
        ...accountActor(auth),
        targetType: "channel",
        targetId: id.toLowerCase(),
        details: { memberId: accountId.toLowerCase() },
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );

  server.post<{ Params: { id: string } }>(
    "/api/v1/channels/:id/leave",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      await members.leave(auth.account.id, request.params.id);
      await audit(request, {
        action: "channel.member_left",
        ...accountActor(auth),
        targetType: "channel",
        targetId: request.params.id.toLowerCase(),
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );

  // A member reports a channel. Admins see only metadata and this reason.
  server.post<{ Params: { id: string }; Body: { reason: string } }>(
    "/api/v1/channels/:id/report",
    {
      bodyLimit: 2048,
      schema: {
        params: idParams,
        body: {
          type: "object",
          required: ["reason"],
          additionalProperties: false,
          properties: { reason: { type: "string", maxLength: 2000 } },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      await platform.report(
        auth.account.id,
        request.params.id,
        request.body.reason,
      );
      await audit(request, {
        action: "channel.reported",
        ...accountActor(auth),
        targetType: "channel",
        targetId: request.params.id.toLowerCase(),
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );
}
