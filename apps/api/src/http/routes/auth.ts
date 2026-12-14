import type { AccountLogin } from "@hub/application";
import type { AccountSessionResponse } from "@hub/contracts";
import { accountActor, sessionCookieMaxAgeSeconds } from "../context.js";
import type { HttpContext } from "../context.js";

function sessionBody(
  account: AccountLogin["account"],
  csrfToken: string,
): AccountSessionResponse {
  return {
    account: { id: account.id, username: account.username, role: account.role },
    csrfToken,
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
    channels,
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

  // Public, but only an admin's invitation opens it. Always makes a `user`.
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
      // A fresh account starts with one chat so there is something to join in
      // with. Best effort: a failure here must never fail the signup.
      try {
        const welcomeOn =
          !ctx.settings ||
          (await ctx.settings.get<boolean>("welcome_chat.enabled"));
        const welcome = !welcomeOn
          ? null
          : await channels.create(login.account.id, {
              type: "chat",
              name: "General",
            });
        if (welcome) {
          await audit(request, {
            action: "channel.created",
            actorType: "account",
            actorId: login.account.id,
            actorLabel: login.account.username,
            targetType: "channel",
            targetId: welcome.id,
            targetLabel: welcome.name,
            details: { type: welcome.type, welcome: true },
          });
        }
      } catch (error) {
        request.log.warn({ err: error }, "Could not create the welcome chat");
      }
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
