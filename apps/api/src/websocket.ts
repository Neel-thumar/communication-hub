import type { AuthenticatedDevice, TokenBucketLimiter } from "@hub/application";
import { hasScope } from "@hub/domain";
import type {
  LiveConnection,
  LiveHub,
  LiveSocket,
} from "@hub/transport-websocket";
import type { FastifyInstance } from "fastify";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type RawData, type WebSocket } from "ws";
import type { TerminalRelay } from "./terminal.js";
import { terminalLimits } from "./terminal.js";
import { bearerPattern } from "./http/context.js";
import { clientAddress } from "./http/client-address.js";

export const liveEndpointPath = "/api/v1/live";

export interface LiveServerOptions {
  enabled?: boolean;
  hub: LiveHub;
  /** Serves `/api/v1/terminal/{host,connect,stream}` when given. */
  terminal?: TerminalRelay;
  authenticate: (token: string) => Promise<AuthenticatedDevice | null>;
  /** Failed authentications per client address; shared with the REST API. */
  authFailures?: TokenBucketLimiter;
  trustedProxyHops?: number;
  /**
   * How often connections are re-checked against the database, for changes
   * made outside this process (the CLI). Default hourly, together with the
   * other housekeeping: each check wakes a sleeping serverless database, and
   * changes made over HTTP are applied at once (see `accessChanged`).
   */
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

  const { hub, terminal, authenticate, authFailures, trustedProxyHops } =
    options;
  const log = server.log;
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: hub.options.maxFrameBytes,
    perMessageDeflate: false,
  });
  const terminalSockets = new WebSocketServer({
    noServer: true,
    maxPayload: terminalLimits.maxFrameBytes,
    perMessageDeflate: false,
  });
  const alive = new WeakMap<WebSocket, boolean>();
  const connections = new WeakMap<WebSocket, LiveConnection>();

  async function upgrade(
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): Promise<void> {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    const forTerminal =
      terminal !== undefined && pathname.startsWith("/api/v1/terminal/");
    if (pathname !== liveEndpointPath && !forTerminal) {
      return reject(socket, 404);
    }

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
    if (forTerminal) {
      const target = await terminal.admit(pathname, auth);
      if (socket.destroyed) return;
      if (typeof target === "number") return reject(socket, target);
      terminalSockets.handleUpgrade(request, socket, head, (ws) =>
        terminal.attach(ws, target, auth, token, address),
      );
      return;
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
    connections.set(ws, connection);

    ws.on("pong", () => {
      alive.set(ws, true);
      connection.ponged();
    });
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
    // 1000 and 1001 are a client's goodbye; anything else is a broken line.
    ws.on("close", (code) => connection.closed(code === 1000 || code === 1001));
    ws.on("error", (err) => {
      log.warn({ err }, "Live socket error");
      connection.closed(false);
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
    hub.dropExpired();
    for (const ws of wss.clients) {
      if (alive.get(ws) === false) {
        ws.terminate();
        continue;
      }
      alive.set(ws, false);
      connections.get(ws)?.pinging();
      ws.ping();
    }
  }, hub.options.heartbeatSeconds * 1000);

  const revalidate = setInterval(() => {
    Promise.all([hub.revalidate(), terminal?.revalidate()]).catch(
      (err: unknown) => {
        log.warn({ err }, "Live revalidation failed");
      },
    );
  }, options.revalidateMs ?? 3_600_000);

  const terminalBeat = setInterval(() => {
    terminal?.heartbeat().catch((err: unknown) => {
      log.warn({ err }, "Terminal check failed");
    });
  }, 30_000);
  terminalBeat.unref();

  heartbeat.unref();
  revalidate.unref();

  let closed = false;
  const liveServer: LiveServer = {
    close() {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      clearInterval(terminalBeat);
      clearInterval(revalidate);
      server.server.removeListener("upgrade", onUpgrade);
      hub.closeAll(1001, "Server is shutting down.");
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    },
  };

  // Fastify waits for open sockets before its onClose hooks run, so live
  // connections must be closed earlier or shutdown would hang on them.
  server.addHook("preClose", async () => {
    liveServer.close();
    await terminal?.close();
  });
  return liveServer;
}
