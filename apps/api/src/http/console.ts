import fastifyStatic from "@fastify/static";
import type { FastifyInstance } from "fastify";
import { access, constants } from "node:fs/promises";
import { join } from "node:path";
import { StartupError } from "../startup-error.js";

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

export async function registerConsole(server: FastifyInstance, root: string) {
  await access(join(root, "index.html"), constants.R_OK).catch(() => {
    throw new StartupError(
      "Admin console build missing or unreadable; run pnpm web:build",
    );
  });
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
    "/join",
    "/reset",
    "/start",
    "/docs",
    "/docs/guide",
    "/docs/api",
    "/docs/agents",
    "/docs/ideas",
    "/agent-connect",
    "/agent-connect/watch",
  ]) {
    server.get(path, (_request, reply) =>
      reply
        .header("Content-Security-Policy", policy)
        .header("Cache-Control", "no-store")
        .sendFile("index.html", { cacheControl: false }),
    );
    if (path !== "/") {
      server.get(`${path}/`, (_request, reply) => reply.redirect(path, 308));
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
      if (!/^[\w-]+-[\w-]{8}\.(?:css|js)$/.test(file)) {
        return reply.callNotFound();
      }
      return reply.sendFile(`assets/${file}`, {
        maxAge: "1y",
        immutable: true,
      });
    },
  );
}
