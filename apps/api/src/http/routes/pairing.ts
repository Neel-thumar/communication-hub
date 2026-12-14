import type { PairingCodeResponse, PairResponse } from "@hub/contracts";
import { accountActor, idParams } from "../context.js";
import type { HttpContext } from "../context.js";

/**
 * Connect a device with a short code. The owner asks for a code for one of
 * their own devices; the device (a phone, a script, the chat page) trades it
 * for a token once. No token is ever typed or pasted.
 */
export function registerPairingRoutes(ctx: HttpContext): void {
  const {
    server,
    requireAccount,
    pairing,
    audit,
    sendError,
    limits,
    rateLimited,
    clientIp,
  } = ctx;

  server.post<{
    Params: { id: string };
    Body: { scopes?: string[]; ttlDays?: number };
  }>(
    "/api/v1/devices/:id/pairing-code",
    {
      bodyLimit: 1024,
      schema: {
        params: idParams,
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            scopes: {
              type: "array",
              maxItems: 10,
              items: { type: "string", maxLength: 40 },
            },
            ttlDays: { type: "integer" },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      if (
        ctx.settings &&
        !(await ctx.settings.get<boolean>("pairing.enabled"))
      ) {
        return sendError(
          request,
          reply,
          403,
          "Pairing codes are switched off right now. Connect with a token instead.",
        );
      }
      const { scopes, ttlDays } = request.body;
      const made = await pairing.create(auth.account.id, request.params.id, {
        ...(scopes !== undefined && { scopes }),
        ...(ttlDays !== undefined && { ttlDays }),
      });
      await audit(request, {
        action: "device.pairing_code_created",
        ...accountActor(auth),
        targetType: "device",
        targetId: request.params.id.toLowerCase(),
        // The code itself never enters the audit trail.
      });
      const body: PairingCodeResponse = {
        code: made.code,
        expiresAt: made.expiresAt.toISOString(),
      };
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(body);
    },
  );

  // Public: whoever holds a valid code gets the device's token, once.
  server.post<{ Body: { code: string } }>(
    "/api/v1/pair",
    {
      bodyLimit: 512,
      schema: {
        body: {
          type: "object",
          required: ["code"],
          additionalProperties: false,
          properties: { code: { type: "string", minLength: 1, maxLength: 40 } },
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
        !(await ctx.settings.get<boolean>("pairing.enabled"))
      ) {
        return sendError(
          request,
          reply,
          403,
          "Pairing codes are switched off right now. Connect with a token instead.",
        );
      }
      const paired = await pairing.redeem(request.body.code);
      if (!paired) {
        limits?.authFailures.take(ip);
        return sendError(
          request,
          reply,
          400,
          "That code isn't valid or has expired. Ask for a new one.",
        );
      }
      await audit(request, {
        action: "device.paired",
        actorType: "anonymous",
        targetType: "device",
        targetLabel: paired.deviceName,
      });
      const body: PairResponse = {
        deviceName: paired.deviceName,
        token: paired.token,
        scopes: [...paired.scopes],
        expiresAt: paired.expiresAt.toISOString(),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );
}
