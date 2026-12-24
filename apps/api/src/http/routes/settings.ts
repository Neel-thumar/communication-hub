import type { PublicConfigResponse, SettingsResponse } from "@hub/contracts";
import { accountActor } from "../context.js";
import { toSettingDto } from "../dto.js";
import type { HttpContext } from "../context.js";

/**
 * Platform flags. Admins read and change them at any time; a tiny public
 * subset (is sign-up open, is the hub read-only, the notice) is readable by
 * anyone so the sign-in pages and the banner can say so.
 */
export function registerSettingsRoutes(ctx: HttpContext): void {
  const { server, settings, audit, requireAdmin } = ctx;
  if (!settings) return;

  server.get("/api/v1/public-config", async (_request, reply) => {
    const body: PublicConfigResponse = {
      ...(await settings.publicConfig()),
      googleSignIn: ctx.google !== undefined,
      googleSignup:
        ctx.google !== undefined &&
        (await settings.get<boolean>("signup.enabled")) &&
        (await settings.get<boolean>("signup.google")),
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  server.get("/api/v1/admin/settings", async (request, reply) => {
    if (!(await requireAdmin(request, reply, { csrf: false }))) return reply;
    const body: SettingsResponse = {
      settings: (await settings.list()).map(toSettingDto),
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  server.patch<{ Body: { changes: Record<string, unknown> } }>(
    "/api/v1/admin/settings",
    {
      bodyLimit: 4096,
      schema: {
        body: {
          type: "object",
          required: ["changes"],
          additionalProperties: false,
          properties: {
            changes: {
              type: "object",
              minProperties: 1,
              maxProperties: 30,
              additionalProperties: {
                type: ["boolean", "integer", "string"],
                maxLength: 500,
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAdmin(request, reply, { csrf: true });
      if (!auth) return reply;
      const applied = await settings.update(
        auth.account.id,
        request.body.changes,
      );
      if (applied.length > 0) {
        // Values are plain flags and numbers, never secrets.
        await audit(request, {
          action: "settings.changed",
          ...accountActor(auth),
          details: { changes: applied },
        });
      }
      const body: SettingsResponse = {
        settings: (await settings.list()).map(toSettingDto),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );
}
