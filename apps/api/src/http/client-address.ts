import type { IncomingMessage } from "node:http";
import { isIP } from "node:net";

export function clientAddress(request: IncomingMessage, trustedProxyHops = 0) {
  const peer = request.socket.remoteAddress ?? "unknown";
  if (trustedProxyHops === 0) return peer;

  const header = request.headers["x-forwarded-for"];
  const chain = (
    typeof header === "string" ? header : header?.join(",")
  )?.split(",");
  const address = chain?.at(-trustedProxyHops)?.trim();
  return address && isIP(address) ? address : peer;
}
