import type {
  AcceptInviteResponse,
  BlockListResponse,
  CreateInviteResponse,
  GuestJoinResponse,
  GuestListResponse,
  InviteListResponse,
  InvitePreviewResponse,
  JoinRequestListResponse,
} from "@hub/contracts";
import { accountActor, idParams, type HttpContext } from "../context.js";
import {
  toBlockDto,
  toGuestDto,
  toInviteDto,
  toJoinRequestDto,
} from "../dto.js";

const twoParams = (second: string) =>
  ({
    type: "object",
    required: ["id", second],
    properties: {
      id: { type: "string", maxLength: 36 },
      [second]: { type: "string", maxLength: 36 },
    },
  }) as const;

const tokenBody = {
  type: "object",
  required: ["token"],
  additionalProperties: false,
  properties: { token: { type: "string", minLength: 1, maxLength: 100 } },
} as const;

/**
 * Invitation links into a channel, the people who arrive through them, the
 * owner's moderation tools (approve, remove guests, block), and the public
 * endpoints a link holder uses. A bad link is always the same generic answer.
 */
export function registerInviteRoutes(ctx: HttpContext): void {
  const {
    server,
    requireAccount,
    invites,
    audit,
    live,
    sendError,
    limits,
    rateLimited,
    clientIp,
  } = ctx;

  // Anyone may try a link, so every attempt costs the caller's address a
  // token and a bad link costs a failure token as well.
  function budget(
    request: Parameters<typeof clientIp>[0],
    reply: Parameters<typeof rateLimited>[1],
  ): boolean {
    const ip = clientIp(request);
    const attempt = limits?.login.take(ip);
    if (attempt && !attempt.allowed) {
      rateLimited(request, reply, attempt.retryAfterMs);
      return false;
    }
    const blocked = limits?.authFailures.peek(ip);
    if (blocked && !blocked.allowed) {
      rateLimited(request, reply, blocked.retryAfterMs);
      return false;
    }
    return true;
  }

  const badLink = (
    request: Parameters<typeof clientIp>[0],
    reply: Parameters<typeof rateLimited>[1],
  ) => {
    limits?.authFailures.take(clientIp(request));
    return sendError(
      request,
      reply,
      400,
      "This invitation is not valid. Ask for a new link.",
    );
  };

  // ---- Links, managed from inside a channel (any account) ----

  server.post<{
    Params: { id: string };
    Body: {
      label?: string;
      audience?: string;
      role?: string;
      ttlDays?: number;
      maxUses?: number | null;
      requireApproval?: boolean;
      history?: string;
    };
  }>(
    "/api/v1/channels/:id/invites",
    {
      bodyLimit: 2048,
      schema: {
        params: idParams,
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            label: { type: "string", maxLength: 200 },
            audience: { type: "string", maxLength: 20 },
            role: { type: "string", maxLength: 20 },
            ttlDays: { type: "integer" },
            maxUses: { type: ["integer", "null"] },
            requireApproval: { type: "boolean" },
            history: { type: "string", maxLength: 20 },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const created = await invites.create(
        auth.account.id,
        request.params.id,
        request.body,
      );
      await audit(request, {
        action: "channel.invite_created",
        ...accountActor(auth),
        targetType: "channel",
        targetId: request.params.id.toLowerCase(),
        details: {
          inviteId: created.invite.id,
          audience: created.invite.audience,
          role: created.invite.role,
          requireApproval: created.invite.requireApproval,
        },
      });
      const body: CreateInviteResponse = {
        invite: toInviteDto(created.invite),
        token: created.token,
      };
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(body);
    },
  );

  server.get<{ Params: { id: string } }>(
    "/api/v1/channels/:id/invites",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: false });
      if (!auth) return reply;
      const body: InviteListResponse = {
        invites: (await invites.list(auth.account.id, request.params.id)).map(
          toInviteDto,
        ),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  server.delete<{ Params: { id: string; inviteId: string } }>(
    "/api/v1/channels/:id/invites/:inviteId",
    { schema: { params: twoParams("inviteId") } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const { id, inviteId } = request.params;
      await invites.revoke(auth.account.id, id, inviteId);
      await audit(request, {
        action: "channel.invite_revoked",
        ...accountActor(auth),
        targetType: "channel",
        targetId: id.toLowerCase(),
        details: { inviteId: inviteId.toLowerCase() },
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );

  // ---- Joining (public, or any account) ----

  server.post<{ Body: { token: string } }>(
    "/api/v1/invites/preview",
    { bodyLimit: 1024, schema: { body: tokenBody } },
    async (request, reply) => {
      if (!budget(request, reply)) return reply;
      const preview = await invites.preview(request.body.token);
      if (!preview) return badLink(request, reply);
      const body: InvitePreviewResponse = { ...preview };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  server.post<{ Body: { token: string } }>(
    "/api/v1/invites/accept",
    { bodyLimit: 1024, schema: { body: tokenBody } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      if (!budget(request, reply)) return reply;
      const result = await invites.accept(auth.account.id, request.body.token);
      if (!result) return badLink(request, reply);
      if (result.status !== "already_member") {
        await audit(request, {
          action:
            result.status === "joined"
              ? "channel.joined"
              : "channel.join_requested",
          ...accountActor(auth),
          targetType: "channel",
          targetId: result.channelId,
        });
      }
      const body: AcceptInviteResponse = result;
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  server.post<{ Body: { token: string; displayName: string } }>(
    "/api/v1/invites/guest",
    {
      bodyLimit: 2048,
      schema: {
        body: {
          type: "object",
          required: ["token", "displayName"],
          additionalProperties: false,
          properties: {
            token: { type: "string", minLength: 1, maxLength: 100 },
            displayName: { type: "string", minLength: 1, maxLength: 200 },
          },
        },
      },
    },
    async (request, reply) => {
      if (!budget(request, reply)) return reply;
      if (
        ctx.settings &&
        !(await ctx.settings.get<boolean>("guests.enabled"))
      ) {
        return sendError(
          request,
          reply,
          403,
          "Guest links are switched off right now.",
        );
      }
      const result = await invites.joinAsGuest(
        request.body.token,
        request.body.displayName,
      );
      if (!result) return badLink(request, reply);
      await audit(request, {
        action:
          result.status === "joined"
            ? "channel.guest_joined"
            : "channel.join_requested",
        actorType: "anonymous",
        targetType: "channel",
        ...(result.status === "joined" && { targetId: result.channelId }),
        details: { guest: true },
      });
      const body: GuestJoinResponse = result;
      reply.header("Cache-Control", "no-store");
      return reply.code(result.status === "joined" ? 201 : 202).send(body);
    },
  );

  // A waiting guest checks in with the request token from `/invites/guest`.
  server.post<{ Body: { requestToken: string } }>(
    "/api/v1/invites/guest/status",
    {
      bodyLimit: 1024,
      schema: {
        body: {
          type: "object",
          required: ["requestToken"],
          additionalProperties: false,
          properties: {
            requestToken: { type: "string", minLength: 1, maxLength: 100 },
          },
        },
      },
    },
    async (request, reply) => {
      if (!budget(request, reply)) return reply;
      const result = await invites.guestStatus(request.body.requestToken);
      if (!result) return badLink(request, reply);
      if (result.status === "joined") {
        await audit(request, {
          action: "channel.guest_joined",
          actorType: "anonymous",
          targetType: "channel",
          targetId: result.channelId,
          details: { guest: true, approved: true },
        });
      }
      const body: GuestJoinResponse = result;
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  // ---- Owner moderation ----

  server.get<{ Params: { id: string } }>(
    "/api/v1/channels/:id/requests",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: false });
      if (!auth) return reply;
      const body: JoinRequestListResponse = {
        requests: (
          await invites.listRequests(auth.account.id, request.params.id)
        ).map(toJoinRequestDto),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  for (const decision of ["approve", "deny"] as const) {
    server.post<{ Params: { id: string; requestId: string } }>(
      `/api/v1/channels/:id/requests/:requestId/${decision}`,
      { schema: { params: twoParams("requestId") } },
      async (request, reply) => {
        const auth = await requireAccount(request, reply, { csrf: true });
        if (!auth) return reply;
        const { id, requestId } = request.params;
        const decided = await invites.decide(
          auth.account.id,
          id,
          requestId,
          decision === "approve",
        );
        await audit(request, {
          action: "channel.join_decided",
          ...accountActor(auth),
          targetType: "channel",
          targetId: id.toLowerCase(),
          details: { decision, kind: decided.kind },
        });
        reply.header("Cache-Control", "no-store");
        return reply.code(204).send();
      },
    );
  }

  server.get<{ Params: { id: string } }>(
    "/api/v1/channels/:id/guests",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: false });
      if (!auth) return reply;
      const body: GuestListResponse = {
        guests: (
          await invites.listGuests(auth.account.id, request.params.id)
        ).map(toGuestDto),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  server.delete<{ Params: { id: string; guestId: string } }>(
    "/api/v1/channels/:id/guests/:guestId",
    { schema: { params: twoParams("guestId") } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const { id, guestId } = request.params;
      const deviceId = await invites.removeGuest(auth.account.id, id, guestId);
      // The guest's device is already disabled; cut any open connection now.
      live?.deviceDisabled(deviceId);
      await audit(request, {
        action: "channel.guest_removed",
        ...accountActor(auth),
        targetType: "channel",
        targetId: id.toLowerCase(),
        details: { guestId: guestId.toLowerCase() },
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );

  server.get<{ Params: { id: string } }>(
    "/api/v1/channels/:id/blocks",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: false });
      if (!auth) return reply;
      const body: BlockListResponse = {
        blocks: (
          await invites.listBlocks(auth.account.id, request.params.id)
        ).map(toBlockDto),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  server.post<{ Params: { id: string }; Body: { accountId: string } }>(
    "/api/v1/channels/:id/blocks",
    {
      bodyLimit: 512,
      schema: {
        params: idParams,
        body: {
          type: "object",
          required: ["accountId"],
          additionalProperties: false,
          properties: { accountId: { type: "string", maxLength: 36 } },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      await invites.block(
        auth.account.id,
        request.params.id,
        request.body.accountId,
      );
      await audit(request, {
        action: "channel.member_blocked",
        ...accountActor(auth),
        targetType: "channel",
        targetId: request.params.id.toLowerCase(),
        details: { memberId: request.body.accountId.toLowerCase() },
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );

  server.delete<{ Params: { id: string; accountId: string } }>(
    "/api/v1/channels/:id/blocks/:accountId",
    { schema: { params: twoParams("accountId") } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const { id, accountId } = request.params;
      await invites.unblock(auth.account.id, id, accountId);
      await audit(request, {
        action: "channel.member_unblocked",
        ...accountActor(auth),
        targetType: "channel",
        targetId: id.toLowerCase(),
        details: { memberId: accountId.toLowerCase() },
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );
}
