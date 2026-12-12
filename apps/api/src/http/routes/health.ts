import type {
  HealthResponse,
  NotReadyResponse,
  ReadyResponse,
} from "@hub/contracts";
import type { HttpContext } from "../context.js";

export function registerHealthRoutes(ctx: HttpContext): void {
  const { server, checkReadiness } = ctx;

  server.get<{ Reply: HealthResponse }>("/api/v1/health", async () => ({
    status: "ok",
  }));

  server.get<{ Reply: { 200: ReadyResponse; 503: NotReadyResponse } }>(
    "/api/v1/ready",
    async (request, reply) => {
      reply.header("Cache-Control", "no-store");
      try {
        await checkReadiness();
      } catch (err) {
        request.log.warn({ err }, "Readiness check failed");
        return reply.code(503).send({
          status: "not_ready",
          requestId: request.id,
        });
      }
      return reply.code(200).send({ status: "ready" });
    },
  );
}
