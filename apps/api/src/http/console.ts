import fastifyStatic from "@fastify/static";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { access, constants, readFile } from "node:fs/promises";
import { join } from "node:path";
import { StartupError } from "../startup-error.js";
import {
  prefersMarkdown,
  sendMarkdown,
  type AgentDoor,
} from "./routes/agent-web.js";

/** Where the hidden agent brief goes (React replaces it when the app starts). */
export const rootMarker = '<div id="root"></div>';
/** Pages that answer agents with markdown when they ask for it. */
const agentPaths = new Set(["/", "/agent-connect"]);

const policy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");

export async function registerConsole(
  server: FastifyInstance,
  root: string,
  agentDoor?: AgentDoor,
) {
  await access(join(root, "index.html"), constants.R_OK).catch(() => {
    throw new StartupError(
      "Admin console build missing or unreadable; run pnpm web:build",
    );
  });
  // Read once: the build doesn't change while the process runs.
  const shell = await readFile(join(root, "index.html"), "utf8");
  // Agents' fetch tools don't run JavaScript, so the bare shell would show
  // them an empty page. The brief sits inside #root: hidden by the
  // stylesheet, replaced by React, read by anything that turns HTML into text.
  const html = (request: FastifyRequest) =>
    agentDoor && shell.includes(rootMarker)
      ? shell.replace(
          rootMarker,
          () =>
            `<div id="root"><div id="agent-brief">${agentDoor.html(request)}</div></div>`,
        )
      : shell;
  await server.register(fastifyStatic, {
    root,
    serve: false,
    index: false,
    dotfiles: "deny",
  });

  // Only actual client-side routes get the HTML shell; missing API/assets stay 404.
  for (const path of [
    "/",
    "/overview",
    "/devices",
    "/credentials",
    "/channels",
    "/messages",
    "/security",
    "/operations",
    "/linkwell-chat",
    "/linkwell-chat/new",
    "/access",
    "/people",
    "/login",
    "/signup",
    "/signup/google",
    "/join",
    "/reset",
    "/start",
    "/docs",
    "/docs/read",
    "/docs/access",
    "/docs/live",
    "/docs/encryption",
    "/docs/agents",
    "/docs/guide",
    "/docs/api",
    // One page per group of endpoints; the console sends unknown ones to /docs/api.
    "/docs/api/:group(^[a-z-]{1,40}$)",
    "/docs/errors",
    "/docs/ideas",
    "/ideas",
    // One page per project idea; the console sends unknown ones to /ideas.
    "/ideas/:id(^[a-z0-9-]{1,40}$)",
    "/terminal",
    "/agent-connect",
    "/agent-connect/watch",
    "/agent-connect/phone",
  ]) {
    server.get(path, async (request, reply) => {
      if (agentDoor && agentPaths.has(path)) {
        reply.header("Vary", "Accept");
        if (prefersMarkdown(request)) {
          return sendMarkdown(
            reply,
            200,
            await agentDoor.markdown(request, path),
          );
        }
      }
      return reply
        .header("Content-Security-Policy", policy)
        .header("Cache-Control", "no-store")
        .type("text/html; charset=utf-8")
        .send(html(request));
    });
    if (path !== "/") {
      server.get(`${path}/`, (request, reply) =>
        reply.redirect(request.url.replace(/\/(?=\?|$)/, ""), 308),
      );
    }
  }
  // Old chat addresses (before the Linkwell rename) keep working.
  server.get("/commut-chat", (_request, reply) =>
    reply.redirect("/linkwell-chat", 308),
  );
  server.get("/commut-chat/new", (_request, reply) =>
    reply.redirect("/linkwell-chat/new", 308),
  );
  server.get("/favicon.svg", (_request, reply) =>
    reply.sendFile("favicon.svg"),
  );
  // Plain-text API reference for AI agents (copied from public/ by Vite).
  server.get("/llms.txt", (_request, reply) =>
    reply
      .type("text/plain; charset=utf-8")
      .header("Cache-Control", "public, max-age=300")
      .sendFile("llms.txt", { cacheControl: false }),
  );
  server.get<{ Params: { file: string } }>(
    "/assets/:file",
    (request, reply) => {
      const file = request.params.file;
      if (!/^[\w-]+-[\w-]{8}\.(?:css|js|woff2)$/.test(file)) {
        return reply.callNotFound();
      }
      return reply.sendFile(`assets/${file}`, {
        maxAge: "1y",
        immutable: true,
      });
    },
  );
}
