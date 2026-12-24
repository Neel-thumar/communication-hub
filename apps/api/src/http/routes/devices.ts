import type {
  DeviceListResponse,
  DeviceMeResponse,
  IssueCredentialResponse,
} from "@hub/contracts";
import { accountActor, deviceActor, idParams } from "../context.js";
import { toCredentialDto, toDeviceDto } from "../dto.js";
import type { HttpContext } from "../context.js";

export function registerDeviceRoutes(ctx: HttpContext): void {
  const {
    server,
    requireDevice,
    requireAccount,
    devices,
    credentials,
    sendError,
    live,
    audit,
  } = ctx;

  server.get("/api/v1/devices/me", async (request, reply) => {
    const auth = await requireDevice(request, reply, "device:read");
    if (!auth) return reply;
    const body: DeviceMeResponse = {
      device: toDeviceDto(auth.device),
      credential: toCredentialDto(auth.credential),
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  // A device swaps its token for a fresh one (same scopes, label, narrowing and
  // lifetime). The old token works for 10 more minutes, so a lost reply is safe.
  server.post("/api/v1/devices/me/token/refresh", async (request, reply) => {
    const auth = await requireDevice(request, reply, [
      "device:write",
      "terminal:host",
    ]);
    if (!auth) return reply;
    const issued = await credentials.refresh(
      auth.device.ownerId,
      auth.credential.id,
    );
    await audit(request, {
      action: "credential.refreshed",
      ...deviceActor(auth),
      targetType: "credential",
      targetId: issued.credential.id,
      details: { previousCredentialId: auth.credential.id },
    });
    const body: IssueCredentialResponse = {
      credential: toCredentialDto(issued.credential),
      token: issued.token,
    };
    reply.header("Cache-Control", "no-store");
    return reply.code(201).send(body);
  });

  server.get<{ Querystring: { limit?: string } }>(
    "/api/v1/devices",
    {
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          // Query values are strings; the registry enforces the 1-100 range.
          properties: { limit: { type: "string", pattern: "^[0-9]{1,3}$" } },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: false });
      if (!auth) return reply;
      const { limit } = request.query;
      const body: DeviceListResponse = {
        devices: (
          await devices.list(
            auth.account.id,
            limit === undefined ? undefined : Number(limit),
          )
        ).map(toDeviceDto),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  server.post<{ Body: { name: string } }>(
    "/api/v1/devices",
    {
      bodyLimit: 4096,
      schema: {
        body: {
          type: "object",
          required: ["name"],
          additionalProperties: false,
          properties: { name: { type: "string", maxLength: 400 } },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const device = await devices.register(auth.account.id, request.body.name);
      await audit(request, {
        action: "device.registered",
        ...accountActor(auth),
        targetType: "device",
        targetId: device.id,
        targetLabel: device.name,
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(toDeviceDto(device));
    },
  );

  // Rename, and enable or disable (disabling also closes live connections).
  server.patch<{
    Params: { id: string };
    Body: { name?: string; status?: "active" | "disabled" };
  }>(
    "/api/v1/devices/:id",
    {
      bodyLimit: 2048,
      schema: {
        params: idParams,
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            name: { type: "string", maxLength: 400 },
            status: { type: "string", enum: ["active", "disabled"] },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const before = await devices.get(auth.account.id, request.params.id);
      const device = await devices.update(
        auth.account.id,
        request.params.id,
        request.body,
      );
      if (!device || !before) {
        return sendError(request, reply, 404, "Device not found.");
      }
      if (device.status === "disabled") live?.deviceDisabled(device.id);
      const base = {
        ...accountActor(auth),
        targetType: "device",
        targetId: device.id,
        targetLabel: device.name,
      };
      if (device.name !== before.name) {
        await audit(request, {
          ...base,
          action: "device.renamed",
          details: { from: before.name },
        });
      }
      if (device.status !== before.status) {
        await audit(request, {
          ...base,
          action:
            device.status === "active" ? "device.enabled" : "device.disabled",
        });
      }
      reply.header("Cache-Control", "no-store");
      return toDeviceDto(device);
    },
  );

  server.post<{ Params: { id: string } }>(
    "/api/v1/devices/:id/disable",
    { schema: { params: idParams } },
    async (request, reply) => {
      const auth = await requireAccount(request, reply, { csrf: true });
      if (!auth) return reply;
      const device = await devices.disable(auth.account.id, request.params.id);
      if (!device) return sendError(request, reply, 404, "Device not found.");
      live?.deviceDisabled(device.id);
      await audit(request, {
        action: "device.disabled",
        ...accountActor(auth),
        targetType: "device",
        targetId: device.id,
        targetLabel: device.name,
      });
      reply.header("Cache-Control", "no-store");
      return toDeviceDto(device);
    },
  );
}
