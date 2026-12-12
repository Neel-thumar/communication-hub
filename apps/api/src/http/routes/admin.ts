import type { AdminSessionResponse } from "@hub/contracts";
import { adminActor, adminCookieMaxAgeSeconds } from "../context.js";
import type { HttpContext } from "../context.js";

export function registerAdminRoutes(ctx: HttpContext): void {
  const {
    audit,
    server,
    admin,
    sendError,
    requireAdmin,
    sessionCookie,
    limits,
    rateLimited,
    clientIp,
  } = ctx;

  server.post<{ Body: { username: string; password: string } }>(
    "/api/v1/admin/login",
    {
      bodyLimit: 4096,
      schema: {
        body: {
          type: "object",
          required: ["username", "password"],
          additionalProperties: false,
          properties: {
            username: { type: "string", minLength: 1, maxLength: 64 },
            password: { type: "string", minLength: 1, maxLength: 512 },
          },
        },
      },
    },
    async (request, reply) => {
      const ip = clientIp(request);
      const attempt = limits?.login.take(ip);
      if (attempt && !attempt.allowed) {
        return rateLimited(request, reply, attempt.retryAfterMs);
      }
      const login = await admin.login(
        request.body.username,
        request.body.password,
        { ip },
      );
      if (!login) {
        return sendError(request, reply, 401, "Invalid username or password.");
      }
      const body: AdminSessionResponse = {
        admin: { id: login.admin.id, username: login.admin.username },
        csrfToken: login.session.csrfToken,
      };
      reply.header("Cache-Control", "no-store");
      reply.header(
        "Set-Cookie",
        sessionCookie(login.token, adminCookieMaxAgeSeconds),
      );
      return body;
    },
  );

  server.get("/api/v1/admin/me", async (request, reply) => {
    const auth = await requireAdmin(request, reply, { csrf: false });
    if (!auth) return reply;
    const body: AdminSessionResponse = {
      admin: { id: auth.admin.id, username: auth.admin.username },
      csrfToken: auth.session.csrfToken,
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  server.post("/api/v1/admin/logout", async (request, reply) => {
    const auth = await requireAdmin(request, reply, { csrf: true });
    if (!auth) return reply;
    await admin.logout(auth.session.id);
    await audit(request, { action: "admin.logout", ...adminActor(auth) });
    reply.header("Cache-Control", "no-store");
    reply.header("Set-Cookie", sessionCookie("", 0));
    return reply.code(204).send();
  });
}
