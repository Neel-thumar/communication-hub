import { googleTicketTtlMs } from "@hub/application";
import type {
  GoogleAppLoginResponse,
  GoogleSignupResponse,
} from "@hub/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import { randomBytes } from "node:crypto";
import { GoogleTokenError } from "../../google.js";
import { originOf } from "../agent-shared.js";
import {
  constantTimeEqual,
  readCookie,
  sessionCookieMaxAgeSeconds,
} from "../context.js";
import type { HttpContext } from "../context.js";
import { appLoginBody, createWelcomeChat, sessionBody } from "./auth.js";

const cookiePath = "/api/v1/auth/google";
/** state.nonce.codeVerifier.next, while the person is at Google. */
const flowCookie = "hub_google_flow";
/** The signed ticket of a new person who still has to pick a username. */
const ticketCookie = "hub_google_signup";
const flowSeconds = 10 * 60;
const ticketSeconds = 15 * 60;

const paused = "Sign-ups are paused right now. Ask an admin.";
const refused = "This Google sign-in did not work. Please try again.";
const expired = "This Google sign-up has expired. Please start again.";

/** May a new person make an account with Google right now? */
export async function googleSignupOpen(ctx: HttpContext): Promise<boolean> {
  if (!ctx.google) return false;
  return (
    !ctx.settings ||
    ((await ctx.settings.get<boolean>("signup.enabled")) &&
      (await ctx.settings.get<boolean>("signup.google")))
  );
}

/**
 * Sign in or sign up with Google. The browser goes to Google and back (no
 * Google script on our pages); a new person then picks a username.
 */
export function registerGoogleRoutes(ctx: HttpContext): void {
  const { server, accounts, google, limits, clientIp, sendError } = ctx;
  if (!google) return;

  // Lax for the flow: Google's redirect back is a cross-site navigation.
  const cookie = (
    name: string,
    value: string,
    maxAge: number,
    sameSite: "Lax" | "Strict",
  ) =>
    [
      `${name}=${value}`,
      `Path=${cookiePath}`,
      `Max-Age=${maxAge}`,
      "HttpOnly",
      `SameSite=${sameSite}`,
      ...(ctx.cookieSecure ? ["Secure"] : []),
    ].join("; ");
  const clearFlow = cookie(flowCookie, "", 0, "Lax");
  const clearTicket = cookie(ticketCookie, "", 0, "Strict");

  const redirectUri = (request: FastifyRequest) =>
    `${originOf(request)}${cookiePath}/callback`;
  const signupOpen = () => googleSignupOpen(ctx);

  /** True (and answered) when this address must wait. */
  const mustWait = (request: FastifyRequest, reply: FastifyReply) => {
    const ip = clientIp(request);
    const attempt = limits?.login.take(ip);
    const blocked =
      attempt?.allowed === false ? attempt : limits?.authFailures.peek(ip);
    if (!blocked || blocked.allowed) return false;
    ctx.rateLimited(request, reply, blocked.retryAfterMs);
    return true;
  };

  server.get<{ Querystring: { next?: "join" } }>(
    "/api/v1/auth/google/start",
    {
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          // Only a page we know, never a URL (no open redirect).
          properties: { next: { type: "string", enum: ["join"] } },
        },
      },
    },
    (request, reply) => {
      const [state, nonce, codeVerifier] = Array.from({ length: 3 }, () =>
        randomBytes(32).toString("base64url"),
      ) as [string, string, string];
      const flow = [state, nonce, codeVerifier, request.query.next ?? ""];
      return reply
        .header("Cache-Control", "no-store")
        .header(
          "Set-Cookie",
          cookie(flowCookie, flow.join("."), flowSeconds, "Lax"),
        )
        .redirect(
          google.authorizeUrl({
            redirectUri: redirectUri(request),
            state,
            nonce,
            codeVerifier,
          }),
          302,
        );
    },
  );

  // Google sends the browser here, so every outcome is a page, never JSON.
  server.get<{ Querystring: Record<string, unknown> }>(
    "/api/v1/auth/google/callback",
    async (request, reply) => {
      const [state, nonce, codeVerifier, next] = (
        readCookie(request.headers.cookie, flowCookie) ?? ""
      ).split(".");
      const go = (path: string, ...cookies: string[]) =>
        reply
          .header("Cache-Control", "no-store")
          .header("Set-Cookie", [clearFlow, ...cookies])
          .redirect(path, 302);
      const fail = (reason: string) => go(`/login?google=${reason}`);

      const { state: sent, code } = request.query;
      if (
        !state ||
        !nonce ||
        !codeVerifier ||
        typeof sent !== "string" ||
        !constantTimeEqual(sent, state)
      ) {
        return fail("expired");
      }
      // The person pressed Cancel at Google (`error=access_denied`).
      if (typeof code !== "string") return fail("cancelled");
      const ip = clientIp(request);
      const attempt = limits?.login.take(ip);
      if (attempt && !attempt.allowed) return fail("busy");

      let identity;
      try {
        identity = await google.identify({
          code,
          redirectUri: redirectUri(request),
          nonce,
          codeVerifier,
        });
      } catch (err) {
        request.log.warn({ err }, "Google sign-in failed");
        return fail("failed");
      }
      const result = await accounts.signInWithGoogle(identity, { ip });
      if (result.status === "refused") return fail("failed");
      if (result.status === "ok") {
        return go(
          next === "join" ? "/join" : "/overview",
          ctx.sessionCookie(result.login.token, sessionCookieMaxAgeSeconds),
        );
      }
      if (!(await signupOpen())) return fail("closed");
      return go(
        next === "join" ? "/signup/google?next=join" : "/signup/google",
        cookie(ticketCookie, result.ticket, ticketSeconds, "Strict"),
      );
    },
  );

  const ticketOf = (request: FastifyRequest) =>
    readCookie(request.headers.cookie, ticketCookie) ?? "";

  server.get("/api/v1/auth/google/signup", async (request, reply) => {
    const found = accounts.readGoogleTicket(ticketOf(request));
    if (!found) return sendError(request, reply, 400, expired);
    const body: GoogleSignupResponse = {
      suggestedUsername: found.suggestedUsername,
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  // The ticket cookie is SameSite=Strict and the body must be JSON, so another
  // site can't post this for somebody.
  server.post<{ Body: { username: string } }>(
    "/api/v1/auth/google/signup",
    {
      bodyLimit: 4096,
      schema: {
        body: {
          type: "object",
          required: ["username"],
          additionalProperties: false,
          properties: {
            username: { type: "string", minLength: 1, maxLength: 64 },
          },
        },
      },
    },
    async (request, reply): Promise<FastifyReply> => {
      const ip = clientIp(request);
      if (mustWait(request, reply)) return reply;
      if (!(await signupOpen())) {
        return sendError(request, reply, 403, paused);
      }
      const result = await accounts.signUpWithGoogle(
        ticketOf(request),
        request.body.username,
        { ip },
      );
      if (!result) {
        limits?.authFailures.take(ip);
        return sendError(request, reply, 400, expired);
      }
      const { login, created } = result;
      if (created) await createWelcomeChat(ctx, request, login.account);
      return reply
        .code(201)
        .header("Cache-Control", "no-store")
        .header("Set-Cookie", [
          clearTicket,
          ctx.sessionCookie(login.token, sessionCookieMaxAgeSeconds),
        ])
        .send(sessionBody(login.account, login.session.csrfToken));
    },
  );

  // Native apps: the phone's own Google dialog gives the app an ID token. No
  // cookies: a new person's ticket travels in the JSON instead.
  server.post<{ Body: { idToken: string; label?: string } }>(
    "/api/v1/auth/google/app-login",
    {
      bodyLimit: 8192,
      schema: {
        body: {
          type: "object",
          required: ["idToken"],
          additionalProperties: false,
          properties: {
            idToken: { type: "string", minLength: 1, maxLength: 6000 },
            label: { type: "string", minLength: 1, maxLength: 120 },
          },
        },
      },
    },
    async (request, reply) => {
      if (mustWait(request, reply)) return reply;
      const ip = clientIp(request);
      reply.header("Cache-Control", "no-store");
      let identity;
      try {
        identity = await google.verifyIdToken(request.body.idToken);
      } catch (err) {
        if (!(err instanceof GoogleTokenError)) {
          request.log.warn({ err }, "Could not check a Google ID token");
          return sendError(
            request,
            reply,
            503,
            "Google can't be reached right now. Try again.",
          );
        }
        limits?.authFailures.take(ip);
        return sendError(request, reply, 401, refused);
      }
      const result = await accounts.signInWithGoogle(identity, {
        ip,
        app: { label: request.body.label },
      });
      if (result.status === "refused") {
        return sendError(request, reply, 401, refused);
      }
      if (result.status === "ok") {
        const body: GoogleAppLoginResponse = {
          status: "signed_in",
          ...appLoginBody(result.login),
        };
        return body;
      }
      if (!(await signupOpen())) return sendError(request, reply, 403, paused);
      const body: GoogleAppLoginResponse = {
        status: "username_needed",
        ticket: result.ticket,
        ticketExpiresInSeconds: googleTicketTtlMs / 1000,
        suggestedUsername:
          accounts.readGoogleTicket(result.ticket)?.suggestedUsername ?? "",
      };
      return body;
    },
  );

  server.post<{ Body: { ticket: string; username: string; label?: string } }>(
    "/api/v1/auth/google/app-signup",
    {
      bodyLimit: 4096,
      schema: {
        body: {
          type: "object",
          required: ["ticket", "username"],
          additionalProperties: false,
          properties: {
            ticket: { type: "string", minLength: 1, maxLength: 1100 },
            username: { type: "string", minLength: 1, maxLength: 64 },
            label: { type: "string", minLength: 1, maxLength: 120 },
          },
        },
      },
    },
    async (request, reply): Promise<FastifyReply> => {
      if (mustWait(request, reply)) return reply;
      const ip = clientIp(request);
      if (!(await signupOpen())) return sendError(request, reply, 403, paused);
      const { ticket, username, label } = request.body;
      const result = await accounts.signUpWithGoogle(ticket, username, {
        ip,
        app: { label },
      });
      if (!result) {
        limits?.authFailures.take(ip);
        return sendError(request, reply, 400, expired);
      }
      if (result.created) {
        await createWelcomeChat(ctx, request, result.login.account);
      }
      return reply
        .code(201)
        .header("Cache-Control", "no-store")
        .send(appLoginBody(result.login));
    },
  );
}
