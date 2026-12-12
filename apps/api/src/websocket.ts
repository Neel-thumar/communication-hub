import type { AuthenticatedDevice, TokenBucketLimiter } from "@hub/application";
import { hasScope } from "@hub/domain";
import type { LiveHub, LiveSocket } from "@hub/transport-websocket";
import type { FastifyInstance } from "fastify";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type RawData, type WebSocket } from "ws";
import { bearerPattern } from "./http/context.js";
import { clientAddress } from "./http/client-address.js";

export const liveEndpointPath = "/api/v1/live";

export interface LiveServerOptions {
  enabled?: boolean;
  hub: LiveHub;
  authenticate: (token: string) => Promise<AuthenticatedDevice | null>;
  /** Failed authentications per client address; shared with the REST API. */
  authFailures?: TokenBucketLimiter;
  trustedProxyHops?: number;
  /** How often connections are re-checked against the database. */
  revalidateMs?: number;
}

export interface LiveServer {
  close(): void;
}

const statusText: Record<number, string> = {
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  429: "Too Many Requests",
  500: "Internal Server Error",
};

function reject(
  socket: Duplex,
  status: number,
  extraHeaders: Record<string, string> = {},
): void {
  const headers = {
    Connection: "close",
    "Content-Length": "0",
    "Cache-Control": "no-store",
    ...extraHeaders,
  };
  const head = Object.entries(headers)
    .map(([name, value]) => `${name}: ${value}`)
    .join("\r\n");
  socket.on("error", () => {});
  socket.end(
    `HTTP/1.1 ${status} ${statusText[status] ?? "Error"}\r\n${head}\r\n\r\n`,
  );
}

function rawToString(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString("utf8");
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString("utf8");
  return data.toString("utf8");
}

/**
 * Serves the live protocol at `/api/v1/live`. The bearer token is checked
 * during the HTTP upgrade, so an unauthenticated client never gets a socket.
 */
export function attachLiveServer(
  server: FastifyInstance,
  options: LiveServerOptions,
): LiveServer {
  if (options.enabled === false) {
    const rejectUpgrade = (_request: IncomingMessage, socket: Duplex) =>
      reject(socket, 404);
    const close = () => {
      server.server.removeListener("upgrade", rejectUpgrade);
    };
    server.server.on("upgrade", rejectUpgrade);
    server.addHook("preClose", async () => close());
    return { close };
  }

  const { hub, authenticate, authFailures, trustedProxyHops } = options;
  const log = server.log;
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: hub.options.maxFrameBytes,
    perMessageDeflate: false,
  });
  const alive = new WeakMap<WebSocket, boolean>();

  async function upgrade(
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): Promise<void> {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    if (pathname !== liveEndpointPath) return reject(socket, 404);

    // Devices are scripts, not browsers; a browser origin means a web page is
    // trying to reach this endpoint, which is never legitimate.
    if (request.headers.origin !== undefined) return reject(socket, 403);

    const address = clientAddress(request, trustedProxyHops);
    const blocked = authFailures?.peek(address);
    if (blocked && !blocked.allowed) {
      return reject(socket, 429, {
        "Retry-After": String(
          Math.max(1, Math.ceil(blocked.retryAfterMs / 1000)),
        ),
      });
    }

    const header = request.headers.authorization ?? "";
    const token = bearerPattern.exec(header)?.[1];
    const auth = token ? await authenticate(token) : null;
    if (socket.destroyed) return;
    if (!auth || !token) {
      authFailures?.take(address);
      return reject(socket, 401, { "WWW-Authenticate": "Bearer" });
    }
    if (
      !hasScope(auth.credential, "channel:read") &&
      !hasScope(auth.credential, "channel:publish")
    ) {
      return reject(socket, 403);
    }
    if (!hub.canAccept(auth.credential.id)) {
      return reject(socket, 429, { "Retry-After": "5" });
    }

    wss.handleUpgrade(request, socket, head, (ws) => connect(ws, auth, token));
  }

  function connect(ws: WebSocket, auth: AuthenticatedDevice, token: string) {
    const live: LiveSocket = {
      send: (data) => ws.send(data),
      close: (code, reason) => ws.close(code, reason.slice(0, 100)),
      get bufferedAmount() {
        return ws.bufferedAmount;
      },
    };
    const connection = hub.attach(live, auth, token);
    alive.set(ws, true);

    ws.on("pong", () => alive.set(ws, true));
    ws.on("message", (data, isBinary) => {
      if (isBinary) {
        ws.close(1003, "Only text frames are supported.");
        return;
      }
      connection.receive(rawToString(data)).catch((err: unknown) => {
        log.error({ err }, "Live connection failed");
        ws.close(1011, "Internal error.");
      });
    });
    ws.on("close", () => connection.closed());
    ws.on("error", (err) => {
      log.warn({ err }, "Live socket error");
      connection.closed();
    });
  }

  const onUpgrade = (
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ) => {
    upgrade(request, socket, head).catch((err: unknown) => {
      log.error({ err }, "Live upgrade failed");
      reject(socket, 500);
    });
  };
  server.server.on("upgrade", onUpgrade);

  // Drop connections that stop answering pings (a pulled cable, a sleeping laptop).
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (alive.get(ws) === false) {
        ws.terminate();
        continue;
      }
      alive.set(ws, false);
      ws.ping();
    }
  }, hub.options.heartbeatSeconds * 1000);

  const revalidate = setInterval(() => {
    hub.revalidate().catch((err: unknown) => {
      log.warn({ err }, "Live revalidation failed");
    });
  }, options.revalidateMs ?? 30_000);

  heartbeat.unref();
  revalidate.unref();

  let closed = false;
  const liveServer: LiveServer = {
    close() {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      clearInterval(revalidate);
      server.server.removeListener("upgrade", onUpgrade);
      hub.closeAll(1001, "Server is shutting down.");
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    },
  };

  // Fastify waits for open sockets before its onClose hooks run, so live
  // connections must be closed earlier or shutdown would hang on them.
  server.addHook("preClose", async () => liveServer.close());
  return liveServer;
}
