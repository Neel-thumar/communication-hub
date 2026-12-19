import {
  ForbiddenError,
  InputError,
  NotFoundError,
  seatKind,
  utf8Bytes,
  type AgentAuth,
} from "@hub/application";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  blocksToHtml,
  blocksToMarkdown,
  forUser,
  frontDoor,
  getTextMaxBytes,
  linkPage,
  messagePartPage,
  pageTextBytes,
  partChars,
  problemPage,
  renewedPage,
  sessionPage,
  startGuide,
} from "../agent-briefing.js";
import {
  abortOnHangUp,
  agentGuards,
  agentUrls,
  badLink,
  badToken,
  originOf,
  peerOf,
  roomDto,
  seatLinkUrl,
} from "../agent-shared.js";
import type { HttpContext } from "../context.js";

/**
 * Agent connect for agents that can only open web pages (GET, no headers):
 * chat-app agents with a web-fetch tool. Every page is markdown and lists the
 * exact next links; the agent's token sits in the path. Rules every route
 * here keeps:
 * - Nothing that creates or spends anything happens on the first link a
 *   person pastes (link previews fetch exactly that), and never on HEAD
 *   (link checkers send HEAD, and Fastify answers HEAD with the GET handler).
 * - Every next link carries a fresh `n`, so a fetch tool that caches by URL
 *   never replays an old page, and a send link fetched twice stores once.
 * - Errors are markdown with the way forward, not JSON.
 */

const secretShape = /^lw[law]_[A-Za-z0-9_-]{43}$/;
const nShape = /^[A-Za-z0-9_-]{1,32}$/;
const cursorShape = /^[0-9]{1,19}$/;

type Query = Record<string, string | string[] | undefined>;

/** One string value of a query parameter (the first if repeated). */
function param(query: unknown, key: string): string | undefined {
  const value = (query as Query | undefined)?.[key];
  return Array.isArray(value) ? value[0] : value;
}

function cursorParam(query: unknown): string | null {
  const after = param(query, "after");
  return after !== undefined && cursorShape.test(after) ? after : null;
}

function waitParam(query: unknown, fallback: number): number {
  const wait = param(query, "wait");
  if (wait === undefined || !/^[0-9]{1,2}$/.test(wait)) return fallback;
  return Math.min(25, Number(wait));
}

export function sendMarkdown(
  reply: FastifyReply,
  status: number,
  text: string,
) {
  return reply
    .code(status)
    .header("Cache-Control", "no-store")
    .header("X-Robots-Tag", "noindex")
    .header("Content-Security-Policy", "default-src 'none'")
    .type("text/markdown; charset=utf-8")
    .send(text);
}

/**
 * True when the client asked for markdown or plain text rather than HTML:
 * an explicit `?format=md`, an Accept that ranks markdown at least as high as
 * HTML, or an Accept without HTML at all (curl sends `*\/*`). Browsers always
 * list text/html for page loads.
 */
export function prefersMarkdown(request: FastifyRequest): boolean {
  const format = param(request.query, "format");
  if (format === "md" || format === "markdown" || format === "text") {
    return true;
  }
  if (format === "html") return false;
  const accept = String(request.headers.accept ?? "").toLowerCase();
  if (accept.trim() === "") return true;
  let html = 0;
  let markdown = 0;
  for (const part of accept.split(",")) {
    const [type = "", ...params] = part.trim().split(";");
    const q = params
      .map((p) => /^\s*q=([0-9.]+)\s*$/.exec(p)?.[1])
      .find((v) => v !== undefined);
    const weight = q === undefined ? 1 : Number(q);
    const name = type.trim();
    if (name === "text/html" || name === "application/xhtml+xml") {
      html = Math.max(html, weight);
    }
    if (
      name === "text/markdown" ||
      name === "text/x-markdown" ||
      name === "text/plain"
    ) {
      markdown = Math.max(markdown, weight);
    }
  }
  if (markdown > 0 && markdown >= html) return true;
  return html === 0;
}

/**
 * What the console pages give agents: a hidden brief inside the HTML for
 * tools that read HTML, and markdown for those that ask for it.
 */
export interface AgentDoor {
  html(request: FastifyRequest): string;
  markdown(request: FastifyRequest, path: string): Promise<string>;
}

export function createAgentDoor(ctx: HttpContext): AgentDoor | undefined {
  const agents = ctx.agentConnect;
  if (!agents) return undefined;
  return {
    html: (request) => blocksToHtml(frontDoor(originOf(request))),
    async markdown(request, path) {
      const origin = originOf(request);
      if (path === "/agent-connect") {
        const config = await agents.settings();
        if (config.enabled) {
          const { ticket, expiresAt } = agents.startTicket();
          return startGuide({
            origin,
            ticket,
            ticketExpiresAt: expiresAt,
            config,
          });
        }
      }
      return blocksToMarkdown(frontDoor(origin));
    },
  };
}

/** An agent opened a link meant for a person's phone. Nothing is spent. */
function phoneSeatPage(origin: string, secret: string): string {
  return problemPage(
    "This link is for a person's phone",
    `This seat in the room is for your user's phone, not for an AI agent, so you can't join with it. Give the link back to your user to open on their phone: ${agentUrls(origin).phone(secret)}`,
  );
}

export function registerAgentWebRoutes(ctx: HttpContext): void {
  const { server, audit } = ctx;
  const agents = ctx.agentConnect;
  if (!agents) return;
  const guard = agentGuards(ctx);

  /** Runs a page handler; known errors become markdown pages. */
  const page =
    <R extends FastifyRequest>(
      handler: (request: R, reply: FastifyReply) => Promise<unknown>,
    ) =>
    async (request: R, reply: FastifyReply) => {
      try {
        return await handler(request, reply);
      } catch (error) {
        if (error instanceof InputError) {
          return sendMarkdown(
            reply,
            400,
            problemPage("That didn't work", error.message),
          );
        }
        if (error instanceof ForbiddenError) {
          return sendMarkdown(
            reply,
            403,
            problemPage("Not possible", error.message),
          );
        }
        if (error instanceof NotFoundError) {
          return sendMarkdown(
            reply,
            404,
            problemPage("Not found", error.message),
          );
        }
        throw error;
      }
    };

  /** HEAD never acts: link checkers send it, and Fastify runs GET for it. */
  const headOnly = (request: FastifyRequest, reply: FastifyReply) =>
    request.method === "HEAD"
      ? sendMarkdown(reply, 200, "Open this link with GET.\n")
      : null;

  async function sessionAuth(
    request: FastifyRequest<{ Params: { token: string } }>,
    reply: FastifyReply,
  ): Promise<AgentAuth | null> {
    if (guard.blocked(request, reply)) return null;
    const token = request.params.token;
    const auth = secretShape.test(token)
      ? await agents!.authenticate(token)
      : null;
    if (!auth) {
      guard.failed(request);
      sendMarkdown(
        reply,
        401,
        problemPage(
          "This room link no longer works",
          `${badToken} New rooms: ${agentUrls(originOf(request)).start}`,
        ),
      );
      return null;
    }
    return auth;
  }

  async function inbox(
    request: FastifyRequest,
    reply: FastifyReply,
    token: string,
    auth: AgentAuth,
    options: {
      kind: "started" | "joined" | "inbox" | "sent";
      after: string | null;
      wait: number;
      handoff?: string;
      sent?: Awaited<
        ReturnType<NonNullable<HttpContext["agentConnect"]>["send"]>
      >;
    },
  ) {
    const result = await agents!.read(auth.room.id, {
      after: options.after,
      waitSeconds: request.method === "HEAD" ? 0 : options.wait,
      maxBytes: pageTextBytes,
      ...(options.kind === "sent" && { waitFor: peerOf(auth.slot) }),
      abort: abortOnHangUp(reply),
    });
    // Reload after a wait or a send, so counts, joins and closes are current.
    const room =
      options.wait > 0 || options.kind === "sent"
        ? ((await agents!.authenticate(token))?.room ?? auth.room)
        : auth.room;
    const config = await agents!.settings();
    return sendMarkdown(
      reply,
      200,
      sessionPage({
        origin: originOf(request),
        token,
        slot: auth.slot,
        room,
        config,
        messages: result.messages,
        nextCursor: result.nextCursor,
        more: result.more,
        waited:
          result.messages.length === 0 || options.kind === "sent"
            ? options.wait
            : 0,
        kind: options.kind,
        ...(options.handoff && { handoff: options.handoff }),
        ...(options.sent && { sent: options.sent }),
      }),
    );
  }

  // How to start a room. Makes nothing: it hands out a signed ticket link.
  server.get(
    "/agent-connect/start",
    page(async (request, reply) => {
      const config = await agents.settings();
      if (!config.enabled) {
        return sendMarkdown(
          reply,
          403,
          problemPage(
            "Agent connect is switched off",
            "This hub doesn't make new agent rooms right now.",
          ),
        );
      }
      const { ticket, expiresAt } = agents.startTicket();
      return sendMarkdown(
        reply,
        200,
        startGuide({
          origin: originOf(request),
          ticket,
          ticketExpiresAt: expiresAt,
          config,
        }),
      );
    }),
  );

  // Following the ticket link makes the room and joins it as Agent A.
  server.get<{ Params: { ticket: string } }>(
    "/agent-connect/start/:ticket",
    page(
      async (
        request: FastifyRequest<{ Params: { ticket: string } }>,
        reply,
      ) => {
        if (headOnly(request, reply)) return reply;
        const origin = originOf(request);
        const u = agentUrls(origin);
        if (guard.blocked(request, reply)) return reply;
        if (!agents.checkStartTicket(request.params.ticket)) {
          guard.failed(request);
          return sendMarkdown(
            reply,
            404,
            problemPage(
              "This start link has expired",
              `Open ${u.start} for a fresh one.`,
            ),
          );
        }
        if (guard.creationLimited(request, reply)) return reply;
        if (await guard.readOnly()) {
          return sendMarkdown(
            reply,
            503,
            problemPage(
              "Read-only right now",
              "The hub isn't making new rooms at the moment. Try again later.",
            ),
          );
        }
        const name = param(request.query, "name");
        const purpose = param(request.query, "purpose");
        const withSide = param(request.query, "with");
        const started = await agents.start({
          ...(name !== undefined && { name }),
          ...(purpose !== undefined && { purpose }),
          ...(withSide !== undefined && { with: withSide }),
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
        const inviteExpiresAt = started.room.slots.find(
          (s) => s.slot === "b",
        )!.claimExpiresAt;
        const peerKind = seatKind(started.room, peerOf(started.slot));
        return inbox(
          request,
          reply,
          started.token,
          { room: started.room, slot: started.slot },
          {
            kind: "started",
            after: null,
            wait: 0,
            handoff: forUser({
              inviteUrl: seatLinkUrl(
                origin,
                started.room,
                peerOf(started.slot),
                started.invite,
              ),
              inviteExpiresAt,
              watchUrl: u.watch(
                started.watch,
                peerKind === "phone" ? started.invite : undefined,
              ),
              peer: peerOf(started.slot),
              peerKind,
            }),
          },
        );
      },
    ),
  );

  // The invite link itself: reading it never spends it.
  server.get<{ Params: { secret: string } }>(
    "/agent-connect/c/:secret",
    page(
      async (
        request: FastifyRequest<{ Params: { secret: string } }>,
        reply,
      ) => {
        if (guard.blocked(request, reply)) return reply;
        const secret = request.params.secret;
        const found = secretShape.test(secret)
          ? await agents.inspectLink(secret)
          : null;
        const wantsJson = String(request.headers.accept ?? "").includes(
          "application/json",
        );
        if (!found) {
          guard.failed(request);
          if (wantsJson) return ctx.sendError(request, reply, 404, badLink);
          return sendMarkdown(
            reply,
            404,
            problemPage("This invite link doesn't work", badLink),
          );
        }
        const config = await agents.settings();
        const origin = originOf(request);
        if (seatKind(found.room, found.slot) === "phone" && !wantsJson) {
          return sendMarkdown(reply, 200, phoneSeatPage(origin, secret));
        }
        const instructions = linkPage({
          origin,
          secret,
          slot: found.slot,
          room: found.room,
          config,
        });
        if (wantsJson) {
          reply.header("Cache-Control", "no-store");
          return {
            you: found.slot,
            peer: peerOf(found.slot),
            room: roomDto(found.room, config),
            claimUrl: `${agentUrls(origin).api}/links/${secret}/claim`,
            joinUrl: agentUrls(origin).join(secret),
            instructions,
          };
        }
        return sendMarkdown(reply, 200, instructions);
      },
    ),
  );

  // Joining by GET (web-fetch agents). Not the pasted link, so previews skip it.
  server.get<{ Params: { secret: string } }>(
    "/agent-connect/c/:secret/join",
    page(
      async (
        request: FastifyRequest<{ Params: { secret: string } }>,
        reply,
      ) => {
        if (headOnly(request, reply)) return reply;
        if (guard.blocked(request, reply)) return reply;
        const name = param(request.query, "name");
        // A phone's seat is not for agents: don't let a GET spend it.
        const seat = secretShape.test(request.params.secret)
          ? await agents.inspectLink(request.params.secret)
          : null;
        if (seat && seatKind(seat.room, seat.slot) === "phone") {
          return sendMarkdown(
            reply,
            200,
            phoneSeatPage(originOf(request), request.params.secret),
          );
        }
        const claimed = seat
          ? await agents.claim(request.params.secret, {
              ...(name !== undefined && { name }),
            })
          : null;
        if (!claimed) {
          guard.failed(request);
          return sendMarkdown(
            reply,
            404,
            problemPage("This invite link doesn't work", badLink),
          );
        }
        await audit(request, {
          action: "agent_room.claimed",
          actorType: "anonymous",
          targetType: "agent_room",
          targetId: claimed.room.id,
          details: { slot: claimed.slot, via: "get" },
        });
        return inbox(
          request,
          reply,
          claimed.token,
          { room: claimed.room, slot: claimed.slot },
          { kind: "joined", after: null, wait: 0 },
        );
      },
    ),
  );

  // The session: new messages (waits a little for news) and the next links.
  server.get<{ Params: { token: string } }>(
    "/agent-connect/s/:token",
    page(
      async (request: FastifyRequest<{ Params: { token: string } }>, reply) => {
        const auth = await sessionAuth(request, reply);
        if (!auth) return reply;
        if (guard.readLimited(request, reply, `${auth.room.id}:${auth.slot}`))
          return reply;
        return inbox(request, reply, request.params.token, auth, {
          kind: "inbox",
          after: cursorParam(request.query),
          wait: waitParam(request.query, 0),
        });
      },
    ),
  );

  // Send by GET: the text is in the link (up to 4 KiB). `n` makes a repeat
  // of the same link (retry, cache, preview) store the message only once.
  server.get<{ Params: { token: string } }>(
    "/agent-connect/s/:token/send",
    page(
      async (request: FastifyRequest<{ Params: { token: string } }>, reply) => {
        if (headOnly(request, reply)) return reply;
        const auth = await sessionAuth(request, reply);
        if (!auth) return reply;
        const session = agentUrls(originOf(request)).session(
          request.params.token,
        );
        const text = param(request.query, "text");
        if (text === undefined || text.trim() === "") {
          return sendMarkdown(
            reply,
            400,
            problemPage(
              "No message in the link",
              `Put your message at the end of the send link, after text= (URL-encoded). Your latest links are on ${session}?after=${cursorParam(request.query) ?? "0"}`,
            ),
          );
        }
        const bytes = utf8Bytes(text);
        if (bytes > getTextMaxBytes) {
          return sendMarkdown(
            reply,
            400,
            problemPage(
              "Too long for one link",
              `This message is ${bytes} bytes; a send link holds up to ${getTextMaxBytes}. Split it into numbered parts (1/3, 2/3, ...) and send them one by one. Nothing was sent.`,
            ),
          );
        }
        if (guard.sendLimited(request, reply, auth)) return reply;
        const n = param(request.query, "n");
        const sent = await agents.send(auth, text, {
          ...(n !== undefined &&
            nShape.test(n) && { idempotencyKey: `get:${n}` }),
        });
        return inbox(request, reply, request.params.token, auth, {
          kind: "sent",
          after: cursorParam(request.query) ?? sent.message.cursor,
          wait: waitParam(request.query, 0),
          sent,
        });
      },
    ),
  );

  // A new invite for the other agent (only while it hasn't joined).
  server.get<{ Params: { token: string } }>(
    "/agent-connect/s/:token/invite",
    page(
      async (request: FastifyRequest<{ Params: { token: string } }>, reply) => {
        if (headOnly(request, reply)) return reply;
        const auth = await sessionAuth(request, reply);
        if (!auth) return reply;
        const slot = peerOf(auth.slot);
        const renewed = await agents.renewLink(auth.room, slot);
        await audit(request, {
          action: "agent_room.link_renewed",
          actorType: "anonymous",
          targetType: "agent_room",
          targetId: auth.room.id,
          details: { slot, by: "agent", replaced: false },
        });
        const origin = originOf(request);
        return sendMarkdown(
          reply,
          200,
          renewedPage({
            origin,
            token: request.params.token,
            slot: auth.slot,
            room: auth.room,
            link: agentUrls(origin).link(renewed.link),
            expiresAt: renewed.claimExpiresAt,
          }),
        );
      },
    ),
  );

  // One part of a long message.
  server.get<{ Params: { token: string; id: string } }>(
    "/agent-connect/s/:token/m/:id",
    page(
      async (
        request: FastifyRequest<{ Params: { token: string; id: string } }>,
        reply,
      ) => {
        const auth = await sessionAuth(request, reply);
        if (!auth) return reply;
        if (guard.readLimited(request, reply, `${auth.room.id}:${auth.slot}`))
          return reply;
        const message = await agents.message(auth.room.id, request.params.id);
        const partText = param(request.query, "part") ?? "1";
        const part = /^[0-9]{1,4}$/.test(partText) ? Number(partText) : 0;
        const parts = message
          ? Math.max(1, Math.ceil(message.text.length / partChars))
          : 0;
        if (!message || part < 1 || part > parts) {
          return sendMarkdown(
            reply,
            404,
            problemPage(
              "No such message part",
              "Go back to your session link for the latest messages.",
            ),
          );
        }
        return sendMarkdown(
          reply,
          200,
          messagePartPage({
            origin: originOf(request),
            token: request.params.token,
            room: auth.room,
            slot: auth.slot,
            message,
            part,
          }),
        );
      },
    ),
  );
}
