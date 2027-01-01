import {
  callLimits,
  callMedia,
  callSignalTypes,
  ConflictError,
  ForbiddenError,
  InputError,
  normalizeUuid,
  NotFoundError,
  type CallMedia,
  type CallSignalType,
} from "@hub/application";
import type { HttpContext } from "../context.js";

const idParam = {
  type: "object",
  required: ["callId"],
  properties: { callId: { type: "string", format: "uuid" } },
} as const;

/**
 * Peer-to-peer voice and video calls between two phones: the hub only passes the
 * set-up messages (offer, answer, network candidates). Plain HTTP with a
 * short long-poll, so nothing stays open once the call connects. A call needs
 * exactly two people in the chat, or one person with two devices in it (a phone
 * and the owner's own computer).
 */
export function registerCallRoutes(ctx: HttpContext): void {
  const { server, requireDevice, messages, members, peers, limits } = ctx;
  const calls = ctx.calls;
  if (!calls || !peers) return;

  server.addHook("onClose", async () => calls.wakeAll());

  const enabled = async () =>
    ctx.settings ? await ctx.settings.get<boolean>("calls.enabled") : true;

  server.post<{ Params: { id: string }; Body: unknown }>(
    "/api/v1/channels/:id/calls",
    async (request, reply) => {
      const auth = await requireDevice(request, reply, "channel:publish");
      if (!auth) return reply;
      const decision = limits?.publish.take(`call:${auth.device.id}`);
      if (decision && !decision.allowed) {
        return ctx.rateLimited(request, reply, decision.retryAfterMs);
      }
      // Optional body {media: "audio"|"video", deviceId}; no body = audio.
      const body = request.body;
      if (
        body !== undefined &&
        body !== null &&
        (typeof body !== "object" ||
          Array.isArray(body) ||
          Object.keys(body).some((k) => k !== "media" && k !== "deviceId"))
      ) {
        throw new InputError("Body may only hold media and deviceId.");
      }
      const { media, deviceId: wanted } = (body ?? {}) as {
        media?: unknown;
        deviceId?: unknown;
      };
      if (media !== undefined && !callMedia.includes(media as CallMedia)) {
        throw new InputError('media must be "audio" or "video".');
      }
      const deviceId =
        typeof wanted === "string" ? normalizeUuid(wanted) : undefined;
      if (wanted !== undefined && !deviceId) {
        throw new InputError("deviceId must be a UUID.");
      }
      if (deviceId === auth.device.id) {
        throw new InputError("You cannot call yourself.");
      }
      if (!(await enabled())) throw new ForbiddenError("Calls are turned off.");
      const channel = await messages.authorizeChannel(
        auth,
        request.params.id,
        "channel:publish",
      );
      if (auth.readOnlyChannelIds?.includes(channel.id)) {
        throw new ForbiddenError("This chat is read-only for you.");
      }
      const people = await members.listForChannel(channel.id);
      // The caller's own devices: when alone in the chat, or asked for by id.
      const own = people.length === 1 || deviceId !== undefined;
      const callable = (await peers.list(auth)).filter(
        (p) =>
          p.channelIds.includes(channel.id) &&
          (p.relation === "other" || (own && p.relation === "own")),
      );
      // Two people (guests are not listed), or one with another device here.
      if (
        people.length !== 2 &&
        !(people.length === 1 && callable.length > 0)
      ) {
        throw new ConflictError("Calls need a chat with exactly two people.");
      }
      if (deviceId && !callable.some((p) => p.deviceId === deviceId)) {
        throw new NotFoundError("That device is not in this chat.");
      }
      // An open app first; else wake a phone with a push.
      const open = callable.find(
        (p) =>
          p.online &&
          (!deviceId || p.deviceId === deviceId) &&
          (calls.isReady(p.deviceId) || ctx.live?.takesCalls?.(p.deviceId)),
      );
      const pushed = await ctx.push?.callTarget(channel.id, auth.device.id, {
        own,
        ...(deviceId && { deviceId }),
      });
      const callee = open ?? pushed;
      if (!callee) throw new ConflictError("offline");
      const connected = ctx.live?.takesCalls?.(callee.deviceId) ?? false;
      const view = calls.start({
        channelId: channel.id,
        ...(media !== undefined && { media: media as CallMedia }),
        caller: { deviceId: auth.device.id, name: auth.device.name },
        callee: { deviceId: callee.deviceId, name: callee.name },
        ...(!connected &&
          pushed?.deviceId === callee.deviceId && {
            ringSeconds: callLimits.pushedRingSeconds,
          }),
      });
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(view);
    },
  );

  server.get<{ Params: { callId: string } }>(
    "/api/v1/calls/:callId",
    { schema: { params: idParam } },
    async (request, reply) => {
      const auth = await requireDevice(request, reply, "channel:read");
      if (!auth) return reply;
      reply.header("Cache-Control", "no-store");
      return calls.get(request.params.callId, auth.device.id);
    },
  );

  for (const action of ["accept", "end", "connected"] as const) {
    server.post<{ Params: { callId: string } }>(
      `/api/v1/calls/:callId/${action}`,
      { schema: { params: idParam } },
      async (request, reply) => {
        const auth = await requireDevice(request, reply, "channel:publish");
        if (!auth) return reply;
        reply.header("Cache-Control", "no-store");
        return calls[action](request.params.callId, auth.device.id);
      },
    );
  }

  server.post<{
    Params: { callId: string };
    Body: { type: CallSignalType; data: string };
  }>(
    "/api/v1/calls/:callId/signals",
    {
      schema: {
        params: idParam,
        body: {
          type: "object",
          required: ["type", "data"],
          additionalProperties: false,
          properties: {
            type: { type: "string", enum: [...callSignalTypes] },
            data: {
              type: "string",
              minLength: 1,
              maxLength: callLimits.maxSignalBytes,
            },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireDevice(request, reply, "channel:publish");
      if (!auth) return reply;
      const decision = limits?.publish.take(`call:${auth.device.id}`);
      if (decision && !decision.allowed) {
        return ctx.rateLimited(request, reply, decision.retryAfterMs);
      }
      calls.signal(
        request.params.callId,
        auth.device.id,
        request.body.type,
        request.body.data,
      );
      return reply.code(204).send();
    },
  );

  server.get<{
    Params: { callId: string };
    Querystring: { after?: string; wait?: string };
  }>(
    "/api/v1/calls/:callId/signals",
    {
      schema: {
        params: idParam,
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: {
            after: { type: "string", pattern: "^[0-9]{1,9}$" },
            wait: { type: "string", pattern: "^[0-9]{1,2}$" },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireDevice(request, reply, "channel:read");
      if (!auth) return reply;
      const result = await calls.poll(
        request.params.callId,
        auth.device.id,
        Number(request.query.after ?? 0),
        Number(request.query.wait ?? 0) * 1000,
        () => request.raw.destroyed,
      );
      reply.header("Cache-Control", "no-store");
      return {
        call: result.call,
        signals: result.signals.map((s) => ({
          seq: s.seq,
          type: s.type,
          data: s.data,
        })),
        cursor: result.cursor,
      };
    },
  );
}
