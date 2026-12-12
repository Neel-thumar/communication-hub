import type { OperationsResponse } from "@hub/contracts";
import type { HttpContext } from "../context.js";

export function registerOperationsRoutes(
  ctx: HttpContext,
  readOperations: () => Promise<OperationsResponse>,
) {
  ctx.server.get("/api/v1/admin/operations", async (request, reply) => {
    if (!(await ctx.requireAdmin(request, reply, { csrf: false })))
      return reply;
    const snapshot = await readOperations();
    reply.header("Cache-Control", "no-store");
    return snapshot;
  });
}
