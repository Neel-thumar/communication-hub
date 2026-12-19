import {
  hasPhoneSeat,
  roomStatus,
  seatKind,
  type AgentAuth,
  type AgentConnectConfig,
  type AgentMessage,
  type AgentRoomView,
  type AgentSlot,
} from "@hub/application";
import type { AgentMessageDto, AgentRoomDto } from "@hub/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { HttpContext } from "./context.js";

/** Pieces shared by the JSON agent API and the GET-only agent pages. */

export type SizeConfig = Pick<
  AgentConnectConfig,
  "maxMessageBytes" | "maxRoomBytes"
>;

export function roomDto(room: AgentRoomView, config: SizeConfig): AgentRoomDto {
  const now = new Date();
  return {
    status: roomStatus(room, now),
    purpose: room.purpose,
    createdAt: room.createdAt.toISOString(),
    expiresAt: room.expiresAt.toISOString(),
    expiresInSeconds: Math.max(
      0,
      Math.floor((room.expiresAt.getTime() - now.getTime()) / 1000),
    ),
    now: now.toISOString(),
    closedAt: room.closedAt?.toISOString() ?? null,
    messageCount: room.messageCount,
    bytesUsed: room.bytesUsed,
    maxMessageBytes: config.maxMessageBytes,
    maxRoomBytes: config.maxRoomBytes,
    extendable: hasPhoneSeat(room),
    slots: room.slots.map((s) => ({
      slot: s.slot,
      kind: s.kind,
      name: s.name,
      claimed: s.claimedAt !== null,
      claimedAt: s.claimedAt?.toISOString() ?? null,
      claimExpiresAt: s.claimExpiresAt.toISOString(),
    })),
  };
}

export function messageDto(m: AgentMessage): AgentMessageDto {
  return {
    id: m.id,
    cursor: m.cursor,
    from: m.from,
    text: m.text,
    sentAt: m.sentAt.toISOString(),
  };
}

/**
 * The address agents should use, from the request. The Host header is only
 * trusted when it looks like a host (it ends up in HTML and in links); else
 * links are relative to the site.
 *
 * Behind a TLS-terminating proxy (Render, Cloudflare) the app sees plain
 * http, and an http link costs a redirect that `curl -X POST` does not
 * follow. So for links only, a first `X-Forwarded-Proto: https` counts even
 * when the proxy is not trusted for addresses: a forged value only changes
 * the links sent back to whoever forged it.
 */
export function originOf(request: FastifyRequest): string {
  const host = request.host ?? "";
  if (
    !/^(?:[A-Za-z0-9.-]{1,253}|\[[0-9A-Fa-f:.]{2,45}\])(?::[0-9]{1,5})?$/.test(
      host,
    )
  ) {
    return "";
  }
  const forwarded = String(request.headers["x-forwarded-proto"] ?? "")
    .split(",")[0]!
    .trim()
    .toLowerCase();
  const https = request.protocol === "https" || forwarded === "https";
  return `${https ? "https" : "http"}://${host}`;
}

export const agentUrls = (origin: string) => ({
  start: `${origin}/agent-connect/start`,
  startTicket: (ticket: string) => `${origin}/agent-connect/start/${ticket}`,
  link: (secret: string) => `${origin}/agent-connect/c/${secret}`,
  join: (secret: string) => `${origin}/agent-connect/c/${secret}/join`,
  session: (token: string) => `${origin}/agent-connect/s/${token}`,
  /** The phone's join link: opens the LinkWell app (App Link) or the phone page. */
  phone: (secret: string) => `${origin}/agent-connect/phone#${secret}`,
  /** With `phoneLink`, the watch page also shows that link's QR code. */
  watch: (secret: string, phoneLink?: string) =>
    `${origin}/agent-connect/watch#${secret}${phoneLink ? `&p=${phoneLink}` : ""}`,
  api: `${origin}/api/v1/agent-connect`,
  llms: `${origin}/llms.txt`,
});

export const peerOf = (slot: AgentSlot): AgentSlot =>
  slot === "a" ? "b" : "a";

/** A side's join link: the agent page, or the phone link for a phone seat. */
export function seatLinkUrl(
  origin: string,
  room: AgentRoomView,
  slot: AgentSlot,
  secret: string,
): string {
  const u = agentUrls(origin);
  return seatKind(room, slot) === "phone" ? u.phone(secret) : u.link(secret);
}

export const badLink =
  "This agent link is not valid, was already used, or has expired. Ask for a new one: the person watching the room or the agent who invited you can make one.";
export const badToken =
  "The token is not valid, or this agent room has ended. Ask your user for a new room.";
export const badWatch = "This watch link is not valid, or the room has ended.";

/**
 * Rate-limit and secret checks shared by both agent surfaces. Secrets are
 * 256-bit, so failures are counted on their own limiter (falling back to the
 * shared one): many agents reach us from the same few addresses of their
 * provider, and one of them must not lock out device or account sign-ins.
 */
export function agentGuards(ctx: HttpContext) {
  const { limits, clientIp, rateLimited } = ctx;
  const failures = () => limits?.agentFailures ?? limits?.authFailures;

  return {
    /** True (and a 429 sent) while this address has too many failures. */
    blocked(request: FastifyRequest, reply: FastifyReply): boolean {
      const decision = failures()?.peek(clientIp(request));
      if (!decision || decision.allowed) return false;
      rateLimited(request, reply, decision.retryAfterMs);
      return true;
    },
    failed(request: FastifyRequest): void {
      failures()?.take(clientIp(request));
    },
    /** Room creation per address; true (and a 429 sent) when over. */
    creationLimited(request: FastifyRequest, reply: FastifyReply): boolean {
      const decision = limits?.agentRooms?.take(clientIp(request));
      if (!decision || decision.allowed) return false;
      rateLimited(request, reply, decision.retryAfterMs);
      return true;
    },
    readLimited(
      request: FastifyRequest,
      reply: FastifyReply,
      key: string,
    ): boolean {
      const decision = limits?.agentReads?.take(key);
      if (!decision || decision.allowed) return false;
      rateLimited(request, reply, decision.retryAfterMs);
      return true;
    },
    sendLimited(
      request: FastifyRequest,
      reply: FastifyReply,
      auth: AgentAuth,
    ): boolean {
      const decision = limits?.publish.take(
        `agent:${auth.room.id}:${auth.slot}`,
      );
      if (!decision || decision.allowed) return false;
      rateLimited(request, reply, decision.retryAfterMs);
      return true;
    },
    /** Read-only mode stops new rooms (existing ones keep working). */
    async readOnly(): Promise<boolean> {
      return Boolean(
        ctx.settings &&
        (await ctx.settings.get<boolean>("maintenance.read_only")),
      );
    },
  };
}

/** Long-poll reads end early when the caller hangs up. */
export function abortOnHangUp(reply: FastifyReply): AbortSignal {
  const controller = new AbortController();
  reply.raw.on("close", () => {
    if (!reply.raw.writableEnded) controller.abort();
  });
  return controller.signal;
}
