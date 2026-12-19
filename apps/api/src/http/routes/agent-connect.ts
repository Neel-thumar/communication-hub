import {
  InputError,
  seatKind,
  type AgentAuth,
  type AgentController,
  type AgentRoomView,
  type AgentSlot,
} from "@hub/application";
import type {
  AgentClaimResponse,
  AgentConnectConfigResponse,
  AgentExtendResponse,
  AgentInviteResponse,
  AgentMessagesResponse,
  AgentSendResponse,
  AgentStartResponse,
  CreateAgentRoomResponse,
} from "@hub/contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { apiInstructions, forUser, inviteMessage } from "../agent-briefing.js";
import {
  abortOnHangUp,
  agentGuards,
  agentUrls,
  badToken,
  badWatch,
  messageDto,
  originOf,
  peerOf,
  roomDto,
  seatLinkUrl,
} from "../agent-shared.js";
import { bearerPattern, type HttpContext } from "../context.js";

/** Large enough for the biggest allowed message as escaped JSON. */
const sendBodyLimit = 7 * 1024 * 1024;
const secretParams = {
  type: "object",
  required: ["secret"],
  properties: { secret: { type: "string", maxLength: 80 } },
} as const;
const cursorPattern = "^[0-9]{1,19}$";
const readQuery = {
  type: "object",
  additionalProperties: false,
  properties: {
    after: { type: "string", pattern: cursorPattern },
    limit: { type: "string", pattern: "^[0-9]{1,3}$" },
    wait: { type: "string", pattern: "^[0-9]{1,2}$" },
  },
} as const;
const sendQuery = {
  type: "object",
  additionalProperties: false,
  properties: {
    after: { type: "string", pattern: cursorPattern },
    wait: { type: "string", pattern: "^[0-9]{1,2}$" },
  },
} as const;
type ReadQuery = { after?: string; limit?: string; wait?: string };
type SendQuery = { after?: string; wait?: string };

/**
 * An optional JSON object body with only the given string fields. Agents
 * often POST with no body at all, which a body schema would reject.
 */
function optionalFields(
  input: unknown,
  allowed: readonly string[],
): Record<string, string> | null {
  let body = input;
  // JSON sent without a JSON content type (curl -d '{...}') arrives as text.
  if (typeof body === "string" && body.trim().startsWith("{")) {
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
  if (
    body === undefined ||
    body === null ||
    (typeof body === "string" && body.trim() === "")
  ) {
    return {};
  }
  if (typeof body !== "object" || Array.isArray(body)) return null;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(body)) {
    if (!allowed.includes(key)) return null;
    if (value === null || value === undefined) continue;
    if (typeof value !== "string") return null;
    out[key] = value;
  }
  return out;
}

/**
 * Takes `seats` ({"a"?: kind, "b"?: kind}) out of a create body; the rest
 * goes through `optionalFields`. `false` when `seats` has the wrong shape.
 */
function splitSeats(input: unknown): {
  seats: Partial<Record<AgentSlot, string>> | null | false;
  rest: unknown;
} {
  let body = input;
  if (typeof body === "string" && body.trim().startsWith("{")) {
    try {
      body = JSON.parse(body);
    } catch {
      return { seats: null, rest: input };
    }
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { seats: null, rest: input };
  }
  const { seats, ...rest } = body as Record<string, unknown>;
  if (seats === undefined || seats === null) return { seats: null, rest };
  if (
    typeof seats !== "object" ||
    Array.isArray(seats) ||
    Object.entries(seats).some(
      ([k, v]) => (k !== "a" && k !== "b") || typeof v !== "string",
    )
  ) {
    return { seats: false, rest };
  }
  return { seats: seats as Partial<Record<AgentSlot, string>>, rest };
}

/**
 * Body parsing for the agent routes only (agents get curl details wrong):
 * an empty JSON body is "no body", and any other content type (curl -d
 * sends form encoding) is read as plain text.
 */
function agentBodyParsers(scope: FastifyInstance) {
  scope.removeContentTypeParser("application/json");
  scope.addContentTypeParser(
    "application/json",
    { parseAs: "string" },
    (_request, body, done) => {
      const text = String(body);
      if (text.trim() === "") return done(null, undefined);
      try {
        done(null, JSON.parse(text));
      } catch {
        done(new InputError("The body is not valid JSON."), undefined);
      }
    },
  );
  scope.addContentTypeParser(
    "*",
    { parseAs: "string" },
    (_request, body, done) => done(null, String(body)),
  );
}

/**
 * Agent connect, JSON API: for people's pages and for agents with a shell
 * or an HTTP client. The GET-only pages for web-fetch agents are in
 * `agent-web.ts`. Rooms are public and account-free; every secret is
 * checked through the agent failure limiter.
 */
export function registerAgentConnectRoutes(ctx: HttpContext): void {
  if (!ctx.agentConnect) return;
  ctx.server.register(async (scope) => {
    agentBodyParsers(scope);
    routes(ctx, scope);
  });
}

function routes(ctx: HttpContext, server: FastifyInstance): void {
  const { sendError, audit } = ctx;
  const agents = ctx.agentConnect;
  if (!agents) return;
  const guard = agentGuards(ctx);

  const bearer = (request: FastifyRequest) =>
    bearerPattern.exec(request.headers.authorization ?? "")?.[1];

  async function requireAgent(request: FastifyRequest, reply: FastifyReply) {
    if (guard.blocked(request, reply)) return null;
    const auth = await agents!.authenticate(bearer(request));
    if (!auth) {
      guard.failed(request);
      sendError(request, reply, 401, badToken);
      return null;
    }
    return auth;
  }

  /** The watch secret, or a phone seat's token: both control the room. */
  async function requireWatcher(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<AgentController | null> {
    if (guard.blocked(request, reply)) return null;
    const control = await agents!.controller(bearer(request));
    if (!control) {
      guard.failed(request);
      sendError(request, reply, 401, badWatch);
      return null;
    }
    return control;
  }

  /** The room as its controller sees it now (after a change). */
  const reloadControlled = async (request: FastifyRequest) =>
    (await agents!.controller(bearer(request)))?.room ?? null;

  /** Refuses new rooms in read-only mode; true when the answer was sent. */
  async function creationRefused(request: FastifyRequest, reply: FastifyReply) {
    if (guard.creationLimited(request, reply)) return true;
    if (await guard.readOnly()) {
      sendError(
        request,
        reply,
        503,
        "The hub is read-only right now. Try again later.",
      );
      return true;
    }
    return false;
  }

  async function readRoom(
    request: FastifyRequest<{ Querystring: ReadQuery }>,
    reply: FastifyReply,
    room: AgentRoomView,
    reload: () => Promise<AgentRoomView | null>,
  ) {
    const { after, limit, wait } = request.query;
    const waitSeconds = wait === undefined ? 0 : Number(wait);
    const page = await agents!.read(room.id, {
      after: after ?? null,
      ...(limit !== undefined && { limit: Number(limit) }),
      waitSeconds,
      abort: abortOnHangUp(reply),
    });
    // After a wait, reload so status, counts and who has joined are current.
    const current = waitSeconds > 0 ? ((await reload()) ?? room) : room;
    const body: AgentMessagesResponse = {
      messages: page.messages.map(messageDto),
      nextCursor: page.nextCursor,
      more: page.more,
      room: roomDto(current, await agents!.settings()),
    };
    reply.header("Cache-Control", "no-store");
    return body;
  }

  async function invitePayload(
    request: FastifyRequest,
    room: AgentRoomView,
    slot: AgentSlot,
    renewed: { link: string; claimExpiresAt: Date },
    actor: "agent" | "watcher" | "phone",
    replaced: boolean,
  ): Promise<AgentInviteResponse> {
    const kind = seatKind(room, slot);
    const url = seatLinkUrl(originOf(request), room, slot, renewed.link);
    await audit(request, {
      action: "agent_room.link_renewed",
      actorType: "anonymous",
      targetType: "agent_room",
      targetId: room.id,
      details: { slot, by: actor, replaced },
    });
    return {
      slot,
      kind,
      link: renewed.link,
      url,
      expiresAt: renewed.claimExpiresAt.toISOString(),
      message:
        kind === "phone"
          ? `Open this on your phone to join the room (it works once): ${url}`
          : inviteMessage(url, renewed.claimExpiresAt),
      room: roomDto(room, await agents!.settings()),
    };
  }

  server.get("/api/v1/agent-connect/config", async (_request, reply) => {
    const config = await agents.settings();
    const body: AgentConnectConfigResponse = {
      enabled: config.enabled,
      claimMinutes: config.claimMinutes,
      lifetimeMinutes: config.lifetimeMinutes,
      phoneLifetimeMinutes: config.phoneLifetimeMinutes,
      maxMessageBytes: config.maxMessageBytes,
      maxRoomBytes: config.maxRoomBytes,
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });

  // A person makes a room on /agent-connect: both links come back.
  server.post(
    "/api/v1/agent-connect/rooms",
    { bodyLimit: 4096 },
    async (request, reply) => {
      // "seats" is an object, so it is taken out before the string fields.
      const { seats, rest } = splitSeats(request.body);
      const fields = seats === false ? null : optionalFields(rest, ["purpose"]);
      if (!fields || seats === false) {
        return sendError(
          request,
          reply,
          400,
          'Send nothing, or {"purpose":"...","seats":{"a":"agent","b":"phone"}}.',
        );
      }
      if (await creationRefused(request, reply)) return reply;
      const made = await agents.create({
        ...(fields.purpose !== undefined && { purpose: fields.purpose }),
        ...(seats && { seats }),
      });
      await audit(request, {
        action: "agent_room.created",
        actorType: "anonymous",
        targetType: "agent_room",
        targetId: made.room.id,
        details: {
          by: "person",
          purpose: made.room.purpose !== null,
          phone: made.room.slots.some((s) => s.kind === "phone"),
        },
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

  // An agent makes a room and joins it as "a" in one call.
  server.post(
    "/api/v1/agent-connect/start",
    { bodyLimit: 4096 },
    async (request, reply) => {
      const fields = optionalFields(request.body, ["purpose", "name", "with"]);
      if (!fields) {
        return sendError(
          request,
          reply,
          400,
          'Send nothing, or {"name":"...","purpose":"...","with":"agent"|"phone"}.',
        );
      }
      if (await creationRefused(request, reply)) return reply;
      const started = await agents.start({
        ...(fields.purpose !== undefined && { purpose: fields.purpose }),
        ...(fields.name !== undefined && { name: fields.name }),
        ...(fields.with !== undefined && { with: fields.with }),
      });
      await audit(request, {
        action: "agent_room.created",
        actorType: "anonymous",
        targetType: "agent_room",
        targetId: started.room.id,
        details: {
          by: "agent",
          purpose: started.room.purpose !== null,
          phone: seatKind(started.room, "b") === "phone",
        },
      });
      const config = await agents.settings();
      const u = agentUrls(originOf(request));
      const peerKind = seatKind(started.room, peerOf(started.slot));
      const inviteUrl = seatLinkUrl(
        originOf(request),
        started.room,
        peerOf(started.slot),
        started.invite,
      );
      const watchUrl = u.watch(
        started.watch,
        peerKind === "phone" ? started.invite : undefined,
      );
      const inviteExpiresAt = started.room.slots.find(
        (s) => s.slot === "b",
      )!.claimExpiresAt;
      const body: AgentStartResponse = {
        token: started.token,
        you: started.slot,
        peer: peerOf(started.slot),
        room: roomDto(started.room, config),
        invite: {
          kind: peerKind,
          url: inviteUrl,
          expiresAt: inviteExpiresAt.toISOString(),
          message:
            peerKind === "phone"
              ? `Open this on your phone to join the room (it works once): ${inviteUrl}`
              : inviteMessage(inviteUrl, inviteExpiresAt),
        },
        watchUrl,
        forUser: forUser({
          inviteUrl,
          inviteExpiresAt,
          watchUrl,
          peer: peerOf(started.slot),
          peerKind,
        }),
        sessionUrl: u.session(started.token),
        instructions: apiInstructions({
          origin: originOf(request),
          slot: started.slot,
          room: started.room,
          config,
          token: started.token,
        }),
      };
      reply.header("Cache-Control", "no-store");
      return reply.code(201).send(body);
    },
  );

  server.post<{ Params: { secret: string } }>(
    "/api/v1/agent-connect/links/:secret/claim",
    { bodyLimit: 1024, schema: { params: secretParams } },
    async (request, reply) => {
      if (guard.blocked(request, reply)) return reply;
      const fields = optionalFields(request.body, ["name"]);
      if (!fields) {
        return sendError(
          request,
          reply,
          400,
          'Send nothing, or {"name":"..."}.',
        );
      }
      const claimed = await agents.claim(request.params.secret, {
        ...(fields.name !== undefined && { name: fields.name }),
      });
      if (!claimed) {
        guard.failed(request);
        return sendError(
          request,
          reply,
          404,
          "This agent link is not valid, was already used, or has expired. Ask for a new one.",
        );
      }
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
        kind: seatKind(claimed.room, claimed.slot),
        peer: peerOf(claimed.slot),
        room: roomDto(claimed.room, config),
        sessionUrl: agentUrls(originOf(request)).session(claimed.token),
        instructions: apiInstructions({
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
      if (guard.readLimited(request, reply, `${auth.room.id}:${auth.slot}`)) {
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

  // Send; with ?wait= also wait for the other side's reply in the same call.
  server.post<{ Body: unknown; Querystring: SendQuery }>(
    "/api/v1/agent-connect/messages",
    { bodyLimit: sendBodyLimit, schema: { querystring: sendQuery } },
    async (request, reply) => {
      const auth = await requireAgent(request, reply);
      if (!auth) return reply;
      if (guard.sendLimited(request, reply, auth)) return reply;
      const raw = request.body;
      const type = String(request.headers["content-type"] ?? "");
      let text: unknown;
      if (typeof raw === "string") {
        text = raw;
        // {"text":"..."} sent without a JSON content type (curl -d) is still
        // the JSON form; real plain text (text/plain) is taken as it is.
        if (!type.startsWith("text/") && raw.trimStart().startsWith("{")) {
          try {
            const parsed = JSON.parse(raw) as unknown;
            if (
              parsed &&
              typeof parsed === "object" &&
              !Array.isArray(parsed) &&
              Object.keys(parsed).length === 1 &&
              typeof (parsed as { text?: unknown }).text === "string"
            ) {
              text = (parsed as { text: string }).text;
            }
          } catch {
            // Not JSON: keep the raw text.
          }
        }
      } else {
        const fields =
          raw && typeof raw === "object" && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : null;
        if (!fields || Object.keys(fields).some((k) => k !== "text")) {
          return sendError(
            request,
            reply,
            400,
            'Send {"text":"..."} or plain text.',
          );
        }
        text = fields.text;
      }
      const keyHeader = request.headers["idempotency-key"];
      const idempotencyKey =
        typeof keyHeader === "string" ? keyHeader : undefined;
      const sent = await agents.send(auth, text, {
        ...(idempotencyKey !== undefined && { idempotencyKey }),
      });
      const waitSeconds =
        request.query.wait === undefined ? 0 : Number(request.query.wait);
      let replies: AgentSendResponse["replies"];
      if (waitSeconds > 0 || request.query.after !== undefined) {
        const page = await agents.read(auth.room.id, {
          after: request.query.after ?? sent.message.cursor,
          waitSeconds,
          waitFor: peerOf(auth.slot),
          abort: abortOnHangUp(reply),
        });
        replies = {
          messages: page.messages.map(messageDto),
          nextCursor: page.nextCursor,
          more: page.more,
        };
      }
      // Reload: the room was read before this message (and any wait).
      const room =
        (await agents.authenticate(bearer(request)))?.room ?? auth.room;
      const body: AgentSendResponse = {
        ...messageDto(sent.message),
        duplicate: sent.duplicate,
        ...(replies && { replies }),
        room: roomDto(room, await agents.settings()),
      };
      reply.header("Cache-Control", "no-store");
      return reply.code(sent.duplicate ? 200 : 201).send(body);
    },
  );

  // A new invite for the other side, only while it hasn't joined.
  server.post("/api/v1/agent-connect/invite", async (request, reply) => {
    const auth: AgentAuth | null = await requireAgent(request, reply);
    if (!auth) return reply;
    const slot = peerOf(auth.slot);
    const renewed = await agents.renewLink(auth.room, slot);
    reply.header("Cache-Control", "no-store");
    return invitePayload(request, auth.room, slot, renewed, "agent", false);
  });

  server.get<{ Querystring: ReadQuery }>(
    "/api/v1/agent-connect/watch/messages",
    { schema: { querystring: readQuery } },
    async (request, reply) => {
      const control = await requireWatcher(request, reply);
      if (!control) return reply;
      const { room } = control;
      const key = control.by === "phone" ? control.slot : "watch";
      if (guard.readLimited(request, reply, `${room.id}:${key}`)) return reply;
      return readRoom(request, reply, room, () => reloadControlled(request));
    },
  );

  // The watcher renews either side's link; `replace` also removes a joined agent.
  server.post<{ Body: unknown }>(
    "/api/v1/agent-connect/watch/invite",
    { bodyLimit: 1024 },
    async (request, reply) => {
      const control = await requireWatcher(request, reply);
      if (!control) return reply;
      const { room } = control;
      const body = request.body as { slot?: unknown; replace?: unknown } | null;
      if (
        !body ||
        typeof body !== "object" ||
        Object.keys(body).some((k) => k !== "slot" && k !== "replace") ||
        (body.slot !== "a" && body.slot !== "b") ||
        (body.replace !== undefined && typeof body.replace !== "boolean")
      ) {
        return sendError(
          request,
          reply,
          400,
          'Send {"slot":"a"|"b","replace":true|false}.',
        );
      }
      const slot = body.slot as AgentSlot;
      const replace = body.replace === true;
      const renewed = await agents.renewLink(room, slot, {
        replace,
        ...(control.by === "phone" && { bySlot: control.slot }),
      });
      const fresh = (await reloadControlled(request)) ?? room;
      reply.header("Cache-Control", "no-store");
      return invitePayload(
        request,
        fresh,
        slot,
        renewed,
        control.by === "phone" ? "phone" : "watcher",
        replace,
      );
    },
  );

  server.post("/api/v1/agent-connect/watch/close", async (request, reply) => {
    const control = await requireWatcher(request, reply);
    if (!control) return reply;
    const closed = await agents.close(control.room);
    if (closed) {
      await audit(request, {
        action: "agent_room.closed",
        actorType: "anonymous",
        targetType: "agent_room",
        targetId: control.room.id,
        details: { by: control.by },
      });
    }
    reply.header("Cache-Control", "no-store");
    return { closed };
  });

  // Rooms with a phone seat: move the end to the phone lifetime from now.
  server.post("/api/v1/agent-connect/watch/extend", async (request, reply) => {
    const control = await requireWatcher(request, reply);
    if (!control) return reply;
    const expiresAt = await agents.extend(control.room);
    await audit(request, {
      action: "agent_room.extended",
      actorType: "anonymous",
      targetType: "agent_room",
      targetId: control.room.id,
      details: { by: control.by },
    });
    const room = (await reloadControlled(request)) ?? control.room;
    const body: AgentExtendResponse = {
      expiresAt: expiresAt.toISOString(),
      room: roomDto(room, await agents.settings()),
    };
    reply.header("Cache-Control", "no-store");
    return body;
  });
}
