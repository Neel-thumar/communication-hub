import {
  ConflictError,
  ForbiddenError,
  GoneError,
  InputError,
  NotFoundError,
} from "@hub/application";
import Fastify, { type FastifyError } from "fastify";
import { registerConsole } from "./http/console.js";

import { createHttpContext, type ServerOptions } from "./http/context.js";
import { errorDiagnostic } from "./http/logging.js";
import { registerAdminRoutes } from "./http/routes/admin.js";
import { registerAppRoutes } from "./http/routes/app.js";
import { registerCallRoutes } from "./http/routes/calls.js";
import { registerTerminalRoutes } from "./http/routes/terminal.js";
import { registerPushRoutes } from "./http/routes/push.js";
import { registerFileRoutes } from "./http/routes/files.js";
import { registerAuthRoutes } from "./http/routes/auth.js";
import { registerGoogleRoutes } from "./http/routes/google.js";
import { registerMemberInviteRoutes } from "./http/routes/member-invites.js";
import { registerAuditRoutes } from "./http/routes/audit.js";
import { registerChannelRoutes } from "./http/routes/channels.js";
import { registerCredentialRoutes } from "./http/routes/credentials.js";
import { registerDeviceRoutes } from "./http/routes/devices.js";
import { registerHealthRoutes } from "./http/routes/health.js";
import { registerAccessRoutes } from "./http/routes/access.js";
import { registerInviteRoutes } from "./http/routes/invites.js";
import { registerMemberRoutes } from "./http/routes/members.js";
import { registerSettingsRoutes } from "./http/routes/settings.js";
import { registerPairingRoutes } from "./http/routes/pairing.js";
import { registerAgentConnectRoutes } from "./http/routes/agent-connect.js";
import {
  createAgentDoor,
  registerAgentWebRoutes,
} from "./http/routes/agent-web.js";
import { registerViewRoutes } from "./http/routes/view.js";
import { registerMessageRoutes } from "./http/routes/messages.js";
import { registerOperationsRoutes } from "./http/routes/operations.js";

export { sessionCookieName, type ServerOptions } from "./http/context.js";

/** The released LinkWell Android app (see mobile-bridge). */
const androidAppPackage = "com.linkwell.app";

/**
 * Changing requests that never change who may read what. Everything else that
 * succeeds re-checks the open live connections, so a new route is safe by
 * default. Those requests just used the database, so this never wakes it.
 */
const keepsAccess =
  /^\/api\/v1\/(agent-connect\/|terminal\/|calls\/|blobs\/|devices\/me\/(avatar|push|channels\/)|auth\/(login|app-login|google\/app-login|logout)$)|\/(messages|blobs|calls|report)$/;

export function buildServer(options: ServerOptions) {
  const server = Fastify({
    logger: options.logger
      ? {
          serializers: {
            req: (request) => ({ method: request.method }),
            err: (error) => ({
              type: "Error",
              message: "Internal error details withheld",
              stack: "",
              ...errorDiagnostic(error),
            }),
          },
        }
      : false,
    // Reject malformed input instead of coercing or silently stripping it.
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });
  const ctx = createHttpContext(server, options);
  server.addHook("onRequest", async (_request, reply) => {
    reply.headers({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    });
  });
  server.addHook("onResponse", async (request, reply) => {
    if (request.method === "GET" || request.method === "HEAD") return;
    if (reply.statusCode >= 400) return;
    const route = request.routeOptions.url;
    if (route?.startsWith("/api/") && !keepsAccess.test(route)) {
      options.live?.accessChanged?.();
    }
  });
  server.setNotFoundHandler((request, reply) =>
    ctx.sendError(request, reply, 404, "Route not found."),
  );

  server.setErrorHandler(
    (err: Error & Partial<FastifyError>, request, reply) => {
      if (err instanceof InputError) {
        return ctx.sendError(request, reply, 400, err.message);
      }
      if (err instanceof ForbiddenError) {
        return ctx.sendError(request, reply, 403, err.message);
      }
      if (err instanceof NotFoundError) {
        return ctx.sendError(request, reply, 404, err.message);
      }
      if (err instanceof ConflictError) {
        return ctx.sendError(request, reply, 409, err.message);
      }
      if (err instanceof GoneError) {
        return ctx.sendError(request, reply, 410, err.message);
      }
      const clientError =
        typeof err.statusCode === "number" &&
        err.statusCode >= 400 &&
        err.statusCode < 500;
      if (clientError)
        return ctx.sendError(request, reply, 400, "Bad request.");
      request.log.error({ err }, "Unhandled request error");
      return ctx.sendError(request, reply, 500, "Internal server error.");
    },
  );

  registerHealthRoutes(ctx);
  registerDeviceRoutes(ctx);
  registerAccessRoutes(ctx);
  registerAppRoutes(ctx);
  registerFileRoutes(ctx);
  registerCallRoutes(ctx);
  registerTerminalRoutes(ctx);
  registerPushRoutes(ctx);
  registerAuthRoutes(ctx);
  registerGoogleRoutes(ctx);
  registerMemberInviteRoutes(ctx);
  registerAdminRoutes(ctx);
  registerSettingsRoutes(ctx);
  registerAuditRoutes(ctx);
  registerCredentialRoutes(ctx);
  registerChannelRoutes(ctx);
  registerMessageRoutes(ctx);
  registerMemberRoutes(ctx);
  registerPairingRoutes(ctx);
  registerAgentConnectRoutes(ctx);
  registerAgentWebRoutes(ctx);
  registerInviteRoutes(ctx);
  registerViewRoutes(ctx);
  if (options.readOperations)
    registerOperationsRoutes(ctx, options.readOperations);
  const fingerprints = options.androidAppFingerprints ?? [];
  if (fingerprints.length > 0) {
    // Android App Links: https://<host>/agent-connect/phone#... opens the app.
    const statement = JSON.stringify([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: androidAppPackage,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ]);
    server.get("/.well-known/assetlinks.json", (_request, reply) =>
      reply
        .type("application/json")
        .header("Cache-Control", "public, max-age=3600")
        .send(statement),
    );
  }
  if (options.consoleRoot) {
    const root = options.consoleRoot;
    const agentDoor = createAgentDoor(ctx);
    server.register(async (instance) =>
      registerConsole(instance, root, agentDoor),
    );
  }

  return server;
}
