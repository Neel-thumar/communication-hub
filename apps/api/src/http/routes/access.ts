import type {
  AssignmentListResponse,
  DeviceSessionResponse,
} from "@hub/contracts";
import type { AuthenticatedDevice } from "@hub/application";
import { hasScope } from "@hub/domain";
import {
  adminActor,
  deviceActor,
  twoIdParams,
  type HttpContext,
} from "../context.js";
import { toChannelDto, toDeviceDto } from "../dto.js";

/** Which device may use which channel, and what a device sees of its own access. */
export function registerAccessRoutes(ctx: HttpContext): void {
  const {
    server,
    requireAdmin,
    requireDevice,
    requireDeviceLogin,
    access,
    devices,
    sendError,
    audit,
  } = ctx;

  async function sessionBody(
    auth: AuthenticatedDevice,
  ): Promise<DeviceSessionResponse> {
    return {
      device: toDeviceDto(auth.device),
      scopes: [...auth.credential.scopes],
      expiresAt: auth.credential.expiresAt.toISOString(),
      // Listing channels is reading, so it needs that scope.
      channels: hasScope(auth.credential, "channel:read")
        ? (await access.channelsFor(auth)).map(toChannelDto)
        : [],
    };
  }

  server.get<{ Querystring: { deviceId?: string; channelId?: string } }>(
    "/api/v1/assignments",
    {
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: {
            deviceId: { type: "string", maxLength: 36 },
            channelId: { type: "string", maxLength: 36 },
          },
        },
      },
    },
    async (request, reply) => {
      if (!(await requireAdmin(request, reply, { csrf: false }))) return reply;
      const { deviceId, channelId } = request.query;
      const body: AssignmentListResponse = {
        assignments: (
          await access.list({
            ...(deviceId !== undefined && { deviceId }),
            ...(channelId !== undefined && { channelId }),
          })
        ).map((a) => ({
          deviceId: a.deviceId,
          channelId: a.channelId,
          assignedAt: a.assignedAt.toISOString(),
        })),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  for (const method of ["put", "delete"] as const) {
    server[method]<{ Params: { id: string; channelId: string } }>(
      "/api/v1/devices/:id/channels/:channelId",
      { schema: { params: twoIdParams } },
      async (request, reply) => {
        const auth = await requireAdmin(request, reply, { csrf: true });
        if (!auth) return reply;
        const { id, channelId } = request.params;
        const assigning = method === "put";
        await (assigning
          ? access.assign(id, channelId)
          : access.unassign(id, channelId));
        await audit(request, {
          action: assigning
            ? "device.channel_assigned"
            : "device.channel_unassigned",
          ...adminActor(auth),
          targetType: "device",
          targetId: id.toLowerCase(),
          details: { channelId: channelId.toLowerCase() },
        });
        reply.header("Cache-Control", "no-store");
        return reply.code(204).send();
      },
    );
  }

  // Sign-in for the chat page: the token proves the device, the name is a
  // second check that it's the account the person meant.
  server.post<{ Body: { deviceName: string; token: string } }>(
    "/api/v1/device/login",
    {
      bodyLimit: 2048,
      schema: {
        body: {
          type: "object",
          required: ["deviceName", "token"],
          additionalProperties: false,
          properties: {
            deviceName: { type: "string", maxLength: 400 },
            token: { type: "string", maxLength: 200 },
          },
        },
      },
    },
    async (request, reply) => {
      const { deviceName, token } = request.body;
      const auth = await requireDeviceLogin(request, reply, token, deviceName);
      if (!auth) return reply;
      reply.header("Cache-Control", "no-store");
      return sessionBody(auth);
    },
  );

  server.get("/api/v1/devices/me/channels", async (request, reply) => {
    const auth = await requireDevice(request, reply, "channel:read");
    if (!auth) return reply;
    reply.header("Cache-Control", "no-store");
    return sessionBody(auth);
  });

  // A device may rename itself when its token carries `device:write`.
  server.patch<{ Body: { name: string } }>(
    "/api/v1/devices/me",
    {
      bodyLimit: 2048,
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
      const auth = await requireDevice(request, reply, "device:write");
      if (!auth) return reply;
      const device = await devices.update(auth.device.id, {
        name: request.body.name,
      });
      if (!device) return sendError(request, reply, 404, "Device not found.");
      await audit(request, {
        action: "device.renamed",
        ...deviceActor(auth),
        targetType: "device",
        targetId: device.id,
        targetLabel: device.name,
        details: { from: auth.device.name },
      });
      reply.header("Cache-Control", "no-store");
      return toDeviceDto(device);
    },
  );
}
