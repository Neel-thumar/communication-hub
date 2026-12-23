import type {
  CreateSignupLinkResponse,
  MemberInviteListResponse,
} from "@hub/contracts";
import { accountActor, idParams } from "../context.js";
import type { HttpContext } from "../context.js";
import { toSignupLinkDto } from "../dto.js";

/** People each member may invite now; 0 = off, or sign-ups are paused. */
export async function memberInviteLimit(ctx: HttpContext): Promise<number> {
  if (!ctx.settings) return 0;
  if (!(await ctx.settings.get<boolean>("signup.enabled"))) return 0;
  return ctx.settings.get<number>("signup.user_invites");
}

/** A member's own sign-up invites: one use, 7 days, up to the admin's limit. */
export function registerMemberInviteRoutes(ctx: HttpContext): void {
  const { server, accounts, audit, sendError, requireAccount } = ctx;

  server.get("/api/v1/auth/invites", async (request, reply) => {
    const auth = await requireAccount(request, reply, { csrf: false });
    if (!auth) return reply;
    const limit = await memberInviteLimit(ctx);
    const { links, remaining } = await accounts.listPersonalInvites(
      auth.account.id,
      limit,
    );
    const body: MemberInviteListResponse = {
      invites: links.map(toSignupLinkDto),
      limit,
      remaining,
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  server.post<{ Body: { label?: string } }>(
    "/api/v1/auth/invites",
    {
      bodyLimit: 1024,
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          properties: { label: { type: "string", maxLength: 200 } },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      if (
        ctx.settings &&
        !(await ctx.settings.get<boolean>("signup.enabled"))
      ) {
        return sendError(
          request,
          reply,
          403,
          "Sign-ups are paused right now. Ask an admin.",
        );
      }
      const limit = await memberInviteLimit(ctx);
      if (limit === 0) {
        return sendError(
          request,
          reply,
          403,
          "Members can't invite people on this hub. Ask an admin.",
        );
      }
      const created = await accounts.createPersonalInvite(
        auth.account.id,
        limit,
        request.body,
      );
      if (!created) {
        return sendError(
          request,
          reply,
          409,
          "You have used all your invites.",
        );
      }
      await audit(request, {
        action: "signup_link.created",
        ...accountActor(auth),
        targetType: "signup_link",
        targetId: created.link.id,
        targetLabel: created.link.label,
        details: {
          maxUses: created.link.maxUses,
          expiresAt: created.link.expiresAt.toISOString(),
          personal: true,
        },
      });
      const body: CreateSignupLinkResponse = {
        link: toSignupLinkDto(created.link),
        token: created.token,
      };
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(body);
    },
  );

  server.delete<{ Params: { id: string } }>(
    "/api/v1/auth/invites/:id",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const { id } = request.params;
      if (!(await accounts.revokePersonalInvite(auth.account.id, id))) {
        return sendError(request, reply, 404, "Invitation not found.");
      }
      await audit(request, {
        action: "signup_link.revoked",
        ...accountActor(auth),
        targetType: "signup_link",
        targetId: id.toLowerCase(),
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );
}
