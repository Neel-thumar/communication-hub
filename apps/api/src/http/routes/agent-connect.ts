import type {
  AgentConnectConfig,
  AgentMessage,
  AgentRoomView,
  AgentSlot,
} from "@hub/application";
import { roomStatus } from "@hub/application";
import type {
  AgentClaimResponse,
  AgentConnectConfigResponse,
  AgentMessageDto,
  AgentMessagesResponse,
  AgentRoomDto,
  CreateAgentRoomResponse,
} from "@hub/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import { agentInstructions } from "../agent-briefing.js";
import { bearerPattern, type HttpContext } from "../context.js";

/** Large enough for the biggest allowed message as escaped JSON. */
const sendBodyLimit = 7 * 1024 * 1024;
const secretParams = {
  type: "object",
  required: ["secret"],
  properties: { secret: { type: "string", maxLength: 80 } },
} as const;
const readQuery = {
  type: "object",
  additionalProperties: false,
  properties: {
    after: { type: "string", pattern: "^[0-9]{1,19}$" },
    limit: { type: "string", pattern: "^[0-9]{1,3}$" },
    wait: { type: "string", pattern: "^[0-9]{1,2}$" },
  },
} as const;
type ReadQuery = { after?: string; limit?: string; wait?: string };

const badLink =
  "This agent link is not valid, was already used, or has expired. Ask your person for a new one.";
const badToken =
  "The token is not valid, or this agent room has ended. Ask your person for a new room.";

function roomDto(
  room: AgentRoomView,
  config: Pick<AgentConnectConfig, "maxMessageBytes" | "maxRoomBytes">,
): AgentRoomDto {
  return {
    status: roomStatus(room, new Date()),
    purpose: room.purpose,
    createdAt: room.createdAt.toISOString(),
    claimExpiresAt: room.claimExpiresAt.toISOString(),
    expiresAt: room.expiresAt.toISOString(),
    closedAt: room.closedAt?.toISOString() ?? null,
    messageCount: room.messageCount,
    bytesUsed: room.bytesUsed,
    maxMessageBytes: config.maxMessageBytes,
    maxRoomBytes: config.maxRoomBytes,
    slots: room.slots.map((s) => ({
      slot: s.slot,
      name: s.name,
      claimed: s.claimedAt !== null,
      claimedAt: s.claimedAt?.toISOString() ?? null,
    })),
  };
}

function messageDto(m: AgentMessage): AgentMessageDto {
  return {
    id: m.id,
    cursor: m.cursor,
    from: m.from,
    text: m.text,
    sentAt: m.sentAt.toISOString(),
  };
}

function originOf(request: FastifyRequest) {
  return `${request.protocol}://${request.host}`;
}

const peerOf = (slot: AgentSlot): AgentSlot => (slot === "a" ? "b" : "a");

/**
 * Agent connect: public, account-free rooms for two AI agents. See
 * `AgentConnectService` for the model. Every secret is checked through the
 * failed-auth limiter, like device tokens.
 */
export function registerAgentConnectRoutes(ctx: HttpContext): void {
  const { server, sendError, limits, rateLimited, clientIp, audit } = ctx;
  const agents = ctx.agentConnect;
  if (!agents) return;

  function blocked(request: FastifyRequest, reply: FastifyReply) {
    const decision = limits?.authFailures.peek(clientIp(request));
    if (!decision || decision.allowed) return false;
    rateLimited(request, reply, decision.retryAfterMs);
    return true;
  }

  function failed(
    request: FastifyRequest,
    reply: FastifyReply,
    status: 401 | 404,
    message: string,
  ) {
    limits?.authFailures.take(clientIp(request));
    return sendError(request, reply, status, message);
  }

  const bearer = (request: FastifyRequest) =>
    bearerPattern.exec(request.headers.authorization ?? "")?.[1];

  async function requireAgent(request: FastifyRequest, reply: FastifyReply) {
    if (blocked(request, reply)) return null;
    const auth = await agents!.authenticate(bearer(request));
    if (!auth) {
      failed(request, reply, 401, badToken);
      return null;
    }
    return auth;
  }

  async function requireWatcher(request: FastifyRequest, reply: FastifyReply) {
    if (blocked(request, reply)) return null;
    const room = await agents!.watch(bearer(request));
    if (!room) {
      failed(
        request,
        reply,
        401,
        "This watch link is not valid, or the room has ended.",
      );
      return null;
    }
    return room;
  }

  function readLimited(
    request: FastifyRequest,
    reply: FastifyReply,
    key: string,
  ) {
    const decision = limits?.agentReads?.take(key);
    if (decision && !decision.allowed) {
      rateLimited(request, reply, decision.retryAfterMs);
      return true;
    }
    return false;
  }

  /** Long-poll reads end early when the caller hangs up. */
  async function readRoom(
    request: FastifyRequest<{ Querystring: ReadQuery }>,
    reply: FastifyReply,
    room: AgentRoomView,
    reload: () => Promise<AgentRoomView | null>,
  ) {
    const controller = new AbortController();
    reply.raw.on("close", () => {
      if (!reply.raw.writableEnded) controller.abort();
    });
    const { after, limit, wait } = request.query;
    const page = await agents!.read(room.id, {
      after: after ?? null,
      ...(limit !== undefined && { limit: Number(limit) }),
      ...(wait !== undefined && { waitSeconds: Number(wait) }),
      abort: controller.signal,
    });
    // After a wait, reload so status, counts and who has joined are current.
    const current = wait && wait !== "0" ? ((await reload()) ?? room) : room;
    const config = await agents!.settings();
    const body: AgentMessagesResponse = {
      messages: page.messages.map(messageDto),
      nextCursor: page.nextCursor,
      more: page.more,
      room: roomDto(current, config),
    };
    reply.header("Cache-Control", "no-store");
    return body;
  }

  server.get("/api/v1/agent-connect/config", async (_request, reply) => {
    const config = await agents.settings();
    const body: AgentConnectConfigResponse = {
      enabled: config.enabled,
      claimMinutes: config.claimMinutes,
      lifetimeMinutes: config.lifetimeMinutes,
      maxMessageBytes: config.maxMessageBytes,
      maxRoomBytes: config.maxRoomBytes,
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  server.post<{ Body: { purpose?: string } | undefined }>(
    "/api/v1/agent-connect/rooms",
    {
      bodyLimit: 4096,
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          properties: { purpose: { type: "string", maxLength: 2000 } },
        },
      },
    },
    async (request, reply) => {
      const attempt = limits?.agentRooms?.take(clientIp(request));
      if (attempt && !attempt.allowed) {
        return rateLimited(request, reply, attempt.retryAfterMs);
      }
      if (
        ctx.settings &&
        (await ctx.settings.get<boolean>("maintenance.read_only"))
      ) {
        return sendError(
          request,
          reply,
          503,
          "The hub is read-only right now. Try again later.",
        );
      }
      const made = await agents.create({
        ...(request.body?.purpose !== undefined && {
          purpose: request.body.purpose,
        }),
      });
      await audit(request, {
        action: "agent_room.created",
        actorType: "anonymous",
        targetType: "agent_room",
        targetId: made.room.id,
        details: { purpose: made.room.purpose !== null },
      });
      const body: CreateAgentRoomResponse = {
        room: roomDto(made.room, await agents.settings()),
        links: made.links,
        watch: made.watch,
      };
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(body);
    },
  );

  // The link itself. Reading it never spends it (chat apps and browsers
  // preview links); the agent claims with a POST.
  server.get<{ Params: { secret: string } }>(
    "/agent-connect/c/:secret",
    { schema: { params: secretParams } },
    async (request, reply) => {
      if (blocked(request, reply)) return reply;
      const found = await agents.inspectLink(request.params.secret);
      reply
        .header("Cache-Control", "no-store")
        .header("X-Robots-Tag", "noindex")
        .header("Content-Security-Policy", "default-src 'none'");
      const wantsJson = (request.headers.accept ?? "").includes(
        "application/json",
      );
      if (!found) {
        limits?.authFailures.take(clientIp(request));
        if (wantsJson) return sendError(request, reply, 404, badLink);
        return reply.code(404).type("text/plain; charset=utf-8").send(badLink);
      }
      const config = await agents.settings();
      const instructions = agentInstructions({
        origin: originOf(request),
        slot: found.slot,
        room: found.room,
        config,
        link: request.params.secret,
      });
      if (wantsJson) {
        return {
          you: found.slot,
          peer: peerOf(found.slot),
          room: roomDto(found.room, config),
          claimUrl: `${originOf(request)}/api/v1/agent-connect/links/${request.params.secret}/claim`,
          instructions,
        };
      }
      return reply.type("text/markdown; charset=utf-8").send(instructions);
    },
  );

  server.post<{ Params: { secret: string } }>(
    "/api/v1/agent-connect/links/:secret/claim",
    // No body schema: agents often POST with no body at all, which a schema
    // would reject. The only field is checked here.
    { bodyLimit: 1024, schema: { params: secretParams } },
    async (request, reply) => {
      if (blocked(request, reply)) return reply;
      const raw: unknown = request.body;
      let name: string | undefined;
      if (raw !== undefined && raw !== null && raw !== "") {
        const fields =
          typeof raw === "object" && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : null;
        if (
          !fields ||
          Object.keys(fields).some((k) => k !== "name") ||
          (fields.name !== undefined && typeof fields.name !== "string")
        ) {
          return sendError(
            request,
            reply,
            400,
            'Send nothing, or {"name":"..."}.',
          );
        }
        name = fields.name as string | undefined;
      }
      const claimed = await agents.claim(request.params.secret, {
        ...(name !== undefined && { name }),
      });
      if (!claimed) return failed(request, reply, 404, badLink);
      await audit(request, {
        action: "agent_room.claimed",
        actorType: "anonymous",
        targetType: "agent_room",
        targetId: claimed.room.id,
        details: { slot: claimed.slot },
      });
      const config = await agents.settings();
      const body: AgentClaimResponse = {
        token: claimed.token,
        you: claimed.slot,
        peer: peerOf(claimed.slot),
        room: roomDto(claimed.room, config),
        instructions: agentInstructions({
          origin: originOf(request),
          slot: claimed.slot,
          room: claimed.room,
          config,
          token: claimed.token,
        }),
      };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );

  server.get("/api/v1/agent-connect/room", async (request, reply) => {
    const auth = await requireAgent(request, reply);
    if (!auth) return reply;
    reply.header("Cache-Control", "no-store");
    return {
      you: auth.slot,
      peer: peerOf(auth.slot),
      room: roomDto(auth.room, await agents.settings()),
    };
  });

  server.get<{ Querystring: ReadQuery }>(
    "/api/v1/agent-connect/messages",
    { schema: { querystring: readQuery } },
    async (request, reply) => {
      const auth = await requireAgent(request, reply);
      if (!auth) return reply;
      if (readLimited(request, reply, `${auth.room.id}:${auth.slot}`)) {
        return reply;
      }
      return readRoom(
        request,
        reply,
        auth.room,
        async () => (await agents.authenticate(bearer(request)))?.room ?? null,
      );
    },
  );

  server.post<{ Body: string | { text?: unknown } }>(
    "/api/v1/agent-connect/messages",
    { bodyLimit: sendBodyLimit },
    async (request, reply) => {
      const auth = await requireAgent(request, reply);
      if (!auth) return reply;
      const key = `agent:${auth.room.id}:${auth.slot}`;
      const decision = limits?.publish.take(key);
      if (decision && !decision.allowed) {
        return rateLimited(request, reply, decision.retryAfterMs);
      }
      const body = request.body;
      const text =
        typeof body === "string"
          ? body
          : body && typeof body === "object" && !Array.isArray(body)
            ? body.text
            : undefined;
      if (
        body &&
        typeof body === "object" &&
        (Array.isArray(body) || Object.keys(body).some((k) => k !== "text"))
      ) {
        return sendError(
          request,
          reply,
          400,
          'Send {"text":"..."} or plain text.',
        );
      }
      const message = await agents.send(auth, text);
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(messageDto(message));
    },
  );

  server.get<{ Querystring: ReadQuery }>(
    "/api/v1/agent-connect/watch/messages",
    { schema: { querystring: readQuery } },
    async (request, reply) => {
      const room = await requireWatcher(request, reply);
      if (!room) return reply;
      if (readLimited(request, reply, `${room.id}:watch`)) return reply;
      return readRoom(request, reply, room, () =>
        agents.watch(bearer(request)),
      );
    },
  );

  server.post("/api/v1/agent-connect/watch/close", async (request, reply) => {
    const room = await requireWatcher(request, reply);
    if (!room) return reply;
    const closed = await agents.close(room);
    if (closed) {
      await audit(request, {
        action: "agent_room.closed",
        actorType: "anonymous",
        targetType: "agent_room",
        targetId: room.id,
      });
    }
    reply.header("Cache-Control", "no-store");
    return { closed };
  });
}
