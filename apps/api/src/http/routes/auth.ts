import type { AccountLogin } from "@hub/application";
import { appIdleTimeoutMs } from "@hub/application";
import type {
  AccountSessionResponse,
  AppLoginResponse,
  AppSessionDto,
  AppSessionListResponse,
} from "@hub/contracts";
import type { AccountSession } from "@hub/domain";
import type { FastifyRequest } from "fastify";
import {
  accountActor,
  idParams,
  sessionCookieMaxAgeSeconds,
} from "../context.js";
import type { HttpContext } from "../context.js";

export function sessionBody(
  account: AccountLogin["account"],
  csrfToken: string,
): AccountSessionResponse {
  return {
    account: { id: account.id, username: account.username, role: account.role },
    csrfToken,
  };
}

/**
 * A fresh account starts with one chat so there is something to join in with.
 * Best effort: a failure here must never fail the signup.
 */
export async function createWelcomeChat(
  ctx: HttpContext,
  request: FastifyRequest,
  account: AccountLogin["account"],
): Promise<void> {
  try {
    if (
      ctx.settings &&
      !(await ctx.settings.get<boolean>("welcome_chat.enabled"))
    ) {
      return;
    }
    const welcome = await ctx.channels.create(account.id, {
      type: "chat",
      name: "General",
    });
    await ctx.audit(request, {
      action: "channel.created",
      actorType: "account",
      actorId: account.id,
      actorLabel: account.username,
      targetType: "channel",
      targetId: welcome.id,
      targetLabel: welcome.name,
      details: { type: welcome.type, welcome: true },
    });
  } catch (error) {
    request.log.warn({ err: error }, "Could not create the welcome chat");
  }
}

function appSessionDto(
  session: AccountSession,
  currentId: string | null,
): AppSessionDto {
  return {
    id: session.id,
    label: session.label,
    createdAt: session.createdAt.toISOString(),
    lastSeenAt: session.lastSeenAt.toISOString(),
    expiresAt: session.expiresAt.toISOString(),
    current: session.id === currentId,
    deviceId: session.deviceId,
  };
}

/** Sign-in, sign-up with an invitation, and sign-out; open to any account. */
export function registerAuthRoutes(ctx: HttpContext): void {
  const {
    audit,
    server,
    accounts,
    sendError,
    requireAccount,
    sessionCookie,
    limits,
    rateLimited,
    clientIp,
  } = ctx;

  server.post<{ Body: { username: string; password: string } }>(
    "/api/v1/auth/login",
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
      const login = await accounts.login(
        request.body.username,
        request.body.password,
        { ip },
      );
      if (!login) {
        return sendError(request, reply, 401, "Invalid username or password.");
      }
      reply.header("Cache-Control", "no-store");
      reply.header(
        "Set-Cookie",
        sessionCookie(login.token, sessionCookieMaxAgeSeconds),
      );
      return sessionBody(login.account, login.session.csrfToken);
    },
  );

  // Public, but only an invitation (an admin's or a member's) opens it. Always makes a `user`.
  // A bad invitation costs the same as a bad token: it is counted against the
  // caller's address and the reply never says why it failed.
  // An admin-issued one-time link lets a person choose a new password.
  server.post<{ Body: { token: string; password: string } }>(
    "/api/v1/auth/reset",
    {
      bodyLimit: 4096,
      schema: {
        body: {
          type: "object",
          required: ["token", "password"],
          additionalProperties: false,
          properties: {
            token: { type: "string", minLength: 1, maxLength: 100 },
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
      const blocked = limits?.authFailures.peek(ip);
      if (blocked && !blocked.allowed) {
        return rateLimited(request, reply, blocked.retryAfterMs);
      }
      const account = await accounts.resetPassword(
        request.body.token,
        request.body.password,
        { ip },
      );
      if (!account) {
        limits?.authFailures.take(ip);
        return sendError(
          request,
          reply,
          400,
          "This reset link is not valid or has expired. Ask an admin for a new one.",
        );
      }
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );

  server.post<{
    Body: { invite: string; username: string; password: string };
  }>(
    "/api/v1/auth/signup",
    {
      bodyLimit: 4096,
      schema: {
        body: {
          type: "object",
          required: ["invite", "username", "password"],
          additionalProperties: false,
          properties: {
            invite: { type: "string", minLength: 1, maxLength: 100 },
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
      const blocked = limits?.authFailures.peek(ip);
      if (blocked && !blocked.allowed) {
        return rateLimited(request, reply, blocked.retryAfterMs);
      }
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
      const { invite, username, password } = request.body;
      const login = await accounts.signUp(invite, username, password, { ip });
      if (!login) {
        limits?.authFailures.take(ip);
        return sendError(
          request,
          reply,
          400,
          "This invitation is not valid. Ask for a new one.",
        );
      }
      await createWelcomeChat(ctx, request, login.account);
      reply.header("Cache-Control", "no-store");
      reply.header(
        "Set-Cookie",
        sessionCookie(login.token, sessionCookieMaxAgeSeconds),
      );
      return reply
        .code(201)
        .send(sessionBody(login.account, login.session.csrfToken));
    },
  );

  server.get("/api/v1/auth/me", async (request, reply) => {
    const auth = await requireAccount(request, reply, {
      csrf: false,
      allowAdmin: true,
    });
    if (!auth) return reply;
    reply.header("Cache-Control", "no-store");
    return sessionBody(auth.account, auth.session.csrfToken);
  });

  // Native apps: the same check as /auth/login, but the reply carries a
  // long-lived token to send as a bearer instead of setting a cookie.
  server.post<{ Body: { username: string; password: string; label?: string } }>(
    "/api/v1/auth/app-login",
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
            label: { type: "string", minLength: 1, maxLength: 120 },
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
      const { username, password, label } = request.body;
      const login = await accounts.login(username, password, {
        ip,
        app: { label },
      });
      if (!login) {
        return sendError(request, reply, 401, "Invalid username or password.");
      }
      const body: AppLoginResponse = {
        account: {
          id: login.account.id,
          username: login.account.username,
          role: login.account.role,
        },
        token: login.token,
        session: appSessionDto(login.session, login.session.id),
        idleTimeoutSeconds: appIdleTimeoutMs / 1000,
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  // The account's app sign-ins, from the console or from an app.
  server.get("/api/v1/auth/app-sessions", async (request, reply) => {
    const auth = await requireAccount(request, reply, {
      csrf: false,
      allowAdmin: true,
    });
    if (!auth) return reply;
    const sessions = await accounts.listAppSessions(auth.account.id);
    const body: AppSessionListResponse = {
      sessions: sessions.map((s) => appSessionDto(s, auth.session.id)),
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  // Sign a lost or old phone out. Allowed in read-only mode on purpose.
  server.delete<{ Params: { id: string } }>(
    "/api/v1/auth/app-sessions/:id",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, {
        csrf: true,
        allowAdmin: true,
      });
      if (!auth) return reply;
      const revoked = await accounts.revokeAppSession(
        auth.account.id,
        request.params.id,
      );
      if (!revoked) {
        return sendError(request, reply, 404, "App sign-in not found.");
      }
      await audit(request, {
        action: "account.app_session_revoked",
        ...accountActor(auth),
        targetType: "session",
        targetId: request.params.id.toLowerCase(),
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );

  // The app says which device it runs as; disabling that device then ends this
  // session too. Explicit, because a session also makes devices for scripts
  // and other phones.
  server.put<{ Body: { deviceId: string } }>(
    "/api/v1/auth/app-sessions/current/device",
    {
      bodyLimit: 512,
      schema: {
        body: {
          type: "object",
          required: ["deviceId"],
          additionalProperties: false,
          properties: { deviceId: { type: "string", maxLength: 36 } },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const { deviceId } = request.body;
      if (!(await accounts.linkAppSessionDevice(auth, deviceId))) {
        return sendError(request, reply, 404, "Active device not found.");
      }
      await audit(request, {
        action: "account.app_session_linked",
        ...accountActor(auth),
        targetType: "device",
        targetId: deviceId.toLowerCase(),
        details: { sessionId: auth.session.id },
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );

  server.post("/api/v1/auth/logout", async (request, reply) => {
    const auth = await requireAccount(request, reply, {
      csrf: true,
      allowAdmin: true,
    });
    if (!auth) return reply;
    await accounts.logout(auth.session.id);
    await audit(request, { action: "account.logout", ...accountActor(auth) });
    reply.header("Cache-Control", "no-store");
    reply.header("Set-Cookie", sessionCookie("", 0));
    return reply.code(204).send();
  });
}
