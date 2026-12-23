import type {
  AccountListResponse,
  CreateSignupLinkResponse,
  PlatformStatsResponse,
  ReportListResponse,
  ResetLinkResponse,
  SignupLinkListResponse,
} from "@hub/contracts";
import { accountActor, idParams } from "../context.js";
import { toAdminAccountDto, toReportDto, toSignupLinkDto } from "../dto.js";
import type { HttpContext } from "../context.js";

/**
 * Platform administration: who may sign up and who has signed up. Admins see
 * accounts and invitations, never anyone's devices, channels or messages.
 */
export function registerAdminRoutes(ctx: HttpContext): void {
  const { audit, server, accounts, platform, live, sendError, requireAdmin } =
    ctx;

  server.get("/api/v1/admin/accounts", async (request, reply) => {
    if (!(await requireAdmin(request, reply, { csrf: false }))) return reply;
    const body: AccountListResponse = {
      accounts: (await platform.list()).map(toAdminAccountDto),
      defaults: {
        ...(await platform.defaults()),
      },
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  server.get("/api/v1/admin/signup-links", async (request, reply) => {
    if (!(await requireAdmin(request, reply, { csrf: false }))) return reply;
    const body: SignupLinkListResponse = {
      links: (await accounts.listSignupLinks()).map((link) => ({
        ...toSignupLinkDto(link),
        personal: link.personal,
        createdByName: link.createdByName,
      })),
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  server.post<{
    Body: { label?: string; maxUses?: number; ttlDays?: number };
  }>(
    "/api/v1/admin/signup-links",
    {
      bodyLimit: 2048,
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            label: { type: "string", maxLength: 200 },
            maxUses: { type: "integer" },
            ttlDays: { type: "integer" },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAdmin(request, reply, { csrf: true });
      if (!auth) return reply;
      const { label, maxUses, ttlDays } = request.body;
      const created = await accounts.createSignupLink(auth.account.id, {
        ...(label !== undefined && { label }),
        ...(maxUses !== undefined && { maxUses }),
        ...(ttlDays !== undefined && { ttlDays }),
      });
      await audit(request, {
        action: "signup_link.created",
        ...accountActor(auth),
        targetType: "signup_link",
        targetId: created.link.id,
        targetLabel: created.link.label,
        details: {
          maxUses: created.link.maxUses,
          expiresAt: created.link.expiresAt.toISOString(),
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
    "/api/v1/admin/signup-links/:id",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAdmin(request, reply, { csrf: true });
      if (!auth) return reply;
      if (!(await accounts.revokeSignupLink(request.params.id))) {
        return sendError(request, reply, 404, "Invitation not found.");
      }
      await audit(request, {
        action: "signup_link.revoked",
        ...accountActor(auth),
        targetType: "signup_link",
        targetId: request.params.id.toLowerCase(),
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );

  // Suspend or reactivate, and set limits. Never touches anyone's content.
  server.patch<{
    Params: { id: string };
    Body: {
      status?: string;
      maxDevices?: number | null;
      maxChannels?: number | null;
    };
  }>(
    "/api/v1/admin/accounts/:id",
    {
      bodyLimit: 512,
      schema: {
        params: idParams,
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            status: { type: "string", maxLength: 20 },
            maxDevices: { type: ["integer", "null"] },
            maxChannels: { type: ["integer", "null"] },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAdmin(request, reply, { csrf: true });
      if (!auth) return reply;
      const { status, ...quotas } = request.body;
      let overview;
      if (status !== undefined) {
        overview = await platform.setStatus(
          auth.account.id,
          request.params.id,
          status,
        );
        await audit(request, {
          action:
            status === "disabled" ? "account.suspended" : "account.reactivated",
          ...accountActor(auth),
          targetType: "account",
          targetId: overview.account.id,
          targetLabel: overview.account.username,
        });
      }
      if (Object.keys(quotas).length > 0) {
        overview = await platform.setQuotas(request.params.id, quotas);
        await audit(request, {
          action: "account.quota_changed",
          ...accountActor(auth),
          targetType: "account",
          targetId: overview.account.id,
          targetLabel: overview.account.username,
          details: quotas,
        });
      }
      if (!overview) {
        return sendError(request, reply, 400, "Nothing to change.");
      }
      reply.header("Cache-Control", "no-store");
      return toAdminAccountDto(overview);
    },
  );

  // Removes the account and everything it owns. The console asks twice.
  server.delete<{ Params: { id: string } }>(
    "/api/v1/admin/accounts/:id",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAdmin(request, reply, { csrf: true });
      if (!auth) return reply;
      const { account, channelIds } = await platform.deleteAccount(
        auth.account.id,
        request.params.id,
      );
      for (const id of channelIds) live?.channelDisabled(id);
      await audit(request, {
        action: "account.deleted",
        ...accountActor(auth),
        targetType: "account",
        targetId: account.id,
        targetLabel: account.username,
        details: { channels: channelIds.length },
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );

  server.post<{ Params: { id: string } }>(
    "/api/v1/admin/accounts/:id/reset-link",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAdmin(request, reply, { csrf: true });
      if (!auth) return reply;
      const created = await accounts.createResetLink(
        auth.account.id,
        request.params.id,
      );
      await audit(request, {
        action: "account.reset_link_created",
        ...accountActor(auth),
        targetType: "account",
        targetId: request.params.id.toLowerCase(),
        targetLabel: created.username,
      });
      const body: ResetLinkResponse = {
        token: created.token,
        expiresAt: created.expiresAt.toISOString(),
        username: created.username,
      };
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(body);
    },
  );

  server.get("/api/v1/admin/stats", async (request, reply) => {
    if (!(await requireAdmin(request, reply, { csrf: false }))) return reply;
    const body: PlatformStatsResponse = await platform.stats().then((s) => ({
      ...s,
      events24h: [...s.events24h],
      daily: [...s.daily],
    }));
    reply.header("Cache-Control", "no-store");
    return body;
  });

  server.get("/api/v1/admin/reports", async (request, reply) => {
    if (!(await requireAdmin(request, reply, { csrf: false }))) return reply;
    const body: ReportListResponse = {
      reports: (await platform.listReports()).map(toReportDto),
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  server.post<{ Params: { id: string }; Body: { action: string } }>(
    "/api/v1/admin/reports/:id/resolve",
    {
      bodyLimit: 256,
      schema: {
        params: idParams,
        body: {
          type: "object",
          required: ["action"],
          additionalProperties: false,
          properties: { action: { type: "string", maxLength: 20 } },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAdmin(request, reply, { csrf: true });
      if (!auth) return reply;
      const { report, disabledChannelId } = await platform.resolveReport(
        auth.account.id,
        request.params.id,
        request.body.action,
      );
      if (disabledChannelId) live?.channelDisabled(disabledChannelId);
      await audit(request, {
        action: "report.resolved",
        ...accountActor(auth),
        targetType: "report",
        targetId: report.id,
        details: { outcome: report.status },
      });
      reply.header("Cache-Control", "no-store");
      return toReportDto(report);
    },
  );
}
