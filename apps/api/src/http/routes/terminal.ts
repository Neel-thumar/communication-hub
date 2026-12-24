import type {
  TerminalLinkCreatedResponse,
  TerminalLinkResponse,
} from "@hub/contracts";
import { terminalLimits } from "../../terminal.js";
import { abortOnHangUp } from "../agent-shared.js";
import { bearerPattern, type HttpContext } from "../context.js";

const params = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "string", pattern: "^[\\w-]{1,64}$" } },
} as const;

const gone = "This code has expired or was already used. Show a new one.";

/**
 * Pairing of a phone with a computer's terminal (the byte streams themselves
 * are WebSockets, see `terminal.ts`). The hub only keeps an encrypted answer
 * for the computer; it holds neither the key nor any terminal content.
 */
export function registerTerminalRoutes(ctx: HttpContext): void {
  const { server, terminal, limits, sendError, rateLimited, requireDevice } =
    ctx;
  if (!terminal) return;
  server.addHook("onClose", async () => terminal.links.wakeAll());

  server.post("/api/v1/terminal/links", async (request, reply) => {
    if (!(await terminal.enabled())) {
      return sendError(request, reply, 403, "The terminal is switched off.");
    }
    const decision = limits?.terminalLinks?.take(ctx.clientIp(request));
    if (decision && !decision.allowed) {
      return rateLimited(request, reply, decision.retryAfterMs);
    }
    const link = terminal.links.create();
    if (!link) {
      return sendError(request, reply, 503, "Too many open codes. Try later.");
    }
    const body: TerminalLinkCreatedResponse = link;
    reply.header("Cache-Control", "no-store");
    return reply.code(201).send(body);
  });

  server.put<{ Params: { id: string }; Body: { payload: string } }>(
    "/api/v1/terminal/links/:id",
    {
      bodyLimit: 8192,
      schema: {
        params,
        body: {
          type: "object",
          required: ["payload"],
          additionalProperties: false,
          properties: {
            payload: {
              type: "string",
              minLength: 1,
              maxLength: terminalLimits.maxPayloadChars,
              pattern: "^[\\w-]+$",
            },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await requireDevice(request, reply, "channel:publish");
      if (!auth) return reply;
      if (
        !(await terminal.enabled()) ||
        !terminal.links.answer(request.params.id, request.body.payload)
      ) {
        return sendError(request, reply, 404, gone);
      }
      reply.header("Cache-Control", "no-store");
      return reply.code(204).send();
    },
  );

  server.get<{ Params: { id: string }; Querystring: { wait?: string } }>(
    "/api/v1/terminal/links/:id",
    {
      schema: {
        params,
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: { wait: { type: "string", pattern: "^[0-9]{1,2}$" } },
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const secret = bearerPattern.exec(
        request.headers.authorization ?? "",
      )?.[1];
      const abort = abortOnHangUp(reply);
      const found = secret
        ? await terminal.links.read(
            id,
            secret,
            Math.min(
              Number(request.query.wait ?? 0),
              terminalLimits.maxWaitSeconds,
            ),
            abort,
          )
        : null;
      if (!found) return sendError(request, reply, 404, gone);
      // Kept until it really went out, so a broken line can ask again.
      if (found !== "waiting") {
        reply.raw.once("finish", () => terminal.links.delete(id));
      }
      const body: TerminalLinkResponse =
        found === "waiting"
          ? { status: "waiting" }
          : { status: "ready", payload: found.payload };
      reply.header("Cache-Control", "no-store");
      return body;
    },
  );
}
