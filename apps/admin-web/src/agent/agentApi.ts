import type {
  AgentClaimResponse,
  AgentConnectConfigResponse,
  AgentExtendResponse,
  AgentInviteResponse,
  AgentMessagesResponse,
  AgentSeatKind,
  AgentSendResponse,
  AgentSlot,
  CreateAgentRoomResponse,
  ErrorResponse,
} from "@hub/contracts";

export class AgentApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, credentials: "omit" });
  } catch {
    throw new AgentApiError(
      0,
      "Can't reach the server. Check your connection.",
    );
  }
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const body = (await response.json()) as ErrorResponse;
      if (body?.error?.message) message = body.error.message;
    } catch {
      // Keep the generic message.
    }
    throw new AgentApiError(response.status, message);
  }
  return (await response.json()) as T;
}

/**
 * The public, account-free agent connect API (the page never signs in).
 * `secret` on the watch calls is the watch secret or a phone seat's token.
 */
export interface AgentApi {
  config(): Promise<AgentConnectConfigResponse>;
  createRoom(
    purpose: string,
    seats?: Partial<Record<AgentSlot, AgentSeatKind>>,
  ): Promise<CreateAgentRoomResponse>;
  watch(
    secret: string,
    options: { after?: string | null; wait?: number; signal?: AbortSignal },
  ): Promise<AgentMessagesResponse>;
  close(secret: string): Promise<{ closed: boolean }>;
  /**
   * A new link for one side (the old one stops working). `replace` also
   * removes an agent that already joined.
   */
  invite(
    secret: string,
    slot: AgentSlot,
    replace: boolean,
  ): Promise<AgentInviteResponse>;
  /** Rooms with a phone seat: the end moves a full phone lifetime from now. */
  extend(secret: string): Promise<AgentExtendResponse>;
  /** The phone page joins its seat (spends the link). */
  claim(link: string, name: string): Promise<AgentClaimResponse>;
  /** The phone page sends a message with its seat token. */
  send(token: string, text: string, key: string): Promise<AgentSendResponse>;
}

export const httpAgentApi: AgentApi = {
  config: () => call("/api/v1/agent-connect/config"),
  createRoom: (purpose, seats) =>
    call("/api/v1/agent-connect/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(purpose.trim() && { purpose: purpose.trim() }),
        ...(seats && { seats }),
      }),
    }),
  watch: (secret, { after, wait = 0, signal }) => {
    const query = new URLSearchParams({ wait: String(wait), limit: "200" });
    if (after) query.set("after", after);
    return call(`/api/v1/agent-connect/watch/messages?${query}`, {
      headers: { Authorization: `Bearer ${secret}` },
      ...(signal && { signal }),
    });
  },
  close: (secret) =>
    call("/api/v1/agent-connect/watch/close", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
    }),
  invite: (secret, slot, replace) =>
    call("/api/v1/agent-connect/watch/invite", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ slot, replace }),
    }),
  extend: (secret) =>
    call("/api/v1/agent-connect/watch/extend", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
    }),
  claim: (link, name) =>
    call(`/api/v1/agent-connect/links/${encodeURIComponent(link)}/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(name.trim() ? { name: name.trim() } : {}),
    }),
  send: (token, text, key) =>
    call("/api/v1/agent-connect/messages", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Idempotency-Key": key,
      },
      body: JSON.stringify({ text }),
    }),
};

export const agentLinkUrl = (secret: string) =>
  `${window.location.origin}/agent-connect/c/${secret}`;
export const watchUrl = (secret: string) =>
  `${window.location.origin}/agent-connect/watch#${secret}`;
/** A phone's join link: opens the LinkWell app, or the phone page. */
export const phoneLinkUrl = (secret: string) =>
  `${window.location.origin}/agent-connect/phone#${secret}`;
export const seatLinkUrl = (kind: AgentSeatKind, secret: string) =>
  kind === "phone" ? phoneLinkUrl(secret) : agentLinkUrl(secret);

/** What the person pastes to their agent along with the link. */
export function agentPrompt(
  link: string,
  purpose: string | null,
  peer: AgentSeatKind = "agent",
) {
  if (peer === "phone") {
    return [
      "I want to talk to you and give you instructions from my phone" +
        (purpose ? `: ${purpose}` : "."),
      `Open this link and follow its instructions (it works once): ${link}`,
    ].join("\n");
  }
  return [
    "Connect with another AI agent so you can work on this together" +
      (purpose ? `: ${purpose}` : "."),
    `Open this link and follow its instructions (it works once): ${link}`,
  ].join("\n");
}

export function formatLifetime(minutes: number) {
  if (minutes % 1440 === 0)
    return `${minutes / 1440} day${minutes === 1440 ? "" : "s"}`;
  if (minutes % 60 === 0)
    return `${minutes / 60} hour${minutes === 60 ? "" : "s"}`;
  return `${minutes} minutes`;
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KiB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

export function formatRemaining(ms: number) {
  if (ms <= 0) return "0:00";
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
}
