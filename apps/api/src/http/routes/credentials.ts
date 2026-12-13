import type {
  CredentialListResponse,
  IssueCredentialResponse,
} from "@hub/contracts";
import { accountActor, idParams, limitQuerySchema } from "../context.js";
import { toCredentialDto } from "../dto.js";
import type { HttpContext } from "../context.js";

export function registerCredentialRoutes(ctx: HttpContext): void {
  const { server, requireAccount, credentials, sendError, live, audit } = ctx;

  server.get<{ Querystring: { limit?: string; deviceId?: string } }>(
    "/api/v1/credentials",
    {
      schema: {
        querystring: {
          ...limitQuerySchema,
          properties: {
            limit: { type: "string", pattern: "^[0-9]{1,3}$" },
            deviceId: { type: "string", maxLength: 36 },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: false });
      if (!auth) return reply;
      const { limit, deviceId } = request.query;
      const body: CredentialListResponse = {
        credentials: (
          await credentials.list(auth.account.id, {
            ...(limit !== undefined && { limit: Number(limit) }),
            ...(deviceId !== undefined && { deviceId }),
          })
        ).map(toCredentialDto),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  server.post<{
    Body: {
      deviceId: string;
      scopes: string[];
      allowedChannelIds?: string[];
      ttlDays?: number;
      label?: string;
    };
  }>(
    "/api/v1/credentials",
    {
      bodyLimit: 8192,
      schema: {
        body: {
          type: "object",
          required: ["deviceId", "scopes"],
          additionalProperties: false,
          properties: {
            deviceId: { type: "string", maxLength: 36 },
            scopes: {
              type: "array",
              maxItems: 10,
              items: { type: "string", maxLength: 40 },
            },
            allowedChannelIds: {
              type: "array",
              maxItems: 50,
              items: { type: "string", maxLength: 36 },
            },
            ttlDays: { type: "integer" },
            label: { type: "string", maxLength: 200 },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const { deviceId, scopes, allowedChannelIds, ttlDays, label } =
        request.body;
      const issued = await credentials.issue({
        ownerId: auth.account.id,
        deviceId,
        scopes,
        ...(allowedChannelIds !== undefined && { allowedChannelIds }),
        ...(ttlDays !== undefined && { ttlDays }),
        ...(label !== undefined && { label }),
      });
      await audit(request, {
        action: "credential.issued",
        ...accountActor(auth),
        targetType: "credential",
        targetId: issued.credential.id,
        details: {
          deviceId: issued.credential.deviceId,
          scopes: [...issued.credential.scopes],
          channelCount: issued.credential.allowedChannelIds.length,
          expiresAt: issued.credential.expiresAt.toISOString(),
        },
      });
      const body: IssueCredentialResponse = {
        credential: toCredentialDto(issued.credential),
        token: issued.token,
      };
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(body);
    },
  );

  // Edit a live token: label, scopes, channel narrowing, or renew its lifetime.
  server.patch<{
    Params: { id: string };
    Body: {
      scopes?: string[];
      allowedChannelIds?: string[];
      label?: string | null;
      ttlDays?: number;
    };
  }>(
    "/api/v1/credentials/:id",
    {
      bodyLimit: 8192,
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
            allowedChannelIds: {
              type: "array",
              maxItems: 50,
              items: { type: "string", maxLength: 36 },
            },
            label: { type: ["string", "null"], maxLength: 200 },
            ttlDays: { type: "integer" },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const credential = await credentials.update(
        auth.account.id,
        request.params.id,
        request.body,
      );
      await audit(request, {
        action: "credential.updated",
        ...accountActor(auth),
        targetType: "credential",
        targetId: credential.id,
        details: {
          changed: Object.keys(request.body),
          scopes: [...credential.scopes],
          expiresAt: credential.expiresAt.toISOString(),
        },
      });
      reply.header("Cache-Control", "no-store");
      return toCredentialDto(credential);
    },
  );

  server.delete<{ Params: { id: string } }>(
    "/api/v1/credentials/:id",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      if (!(await credentials.revoke(auth.account.id, request.params.id))) {
        return sendError(request, reply, 404, "Credential not found.");
      }
      live?.credentialRevoked(request.params.id.toLowerCase());
      await audit(request, {
        action: "credential.revoked",
        ...accountActor(auth),
        targetType: "credential",
        targetId: request.params.id.toLowerCase(),
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );
}
