import type {
  AgentConnectConfigResponse,
  AgentInviteResponse,
  AgentMessagesResponse,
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

/** The public, account-free agent connect API (the page never signs in). */
export interface AgentApi {
  config(): Promise<AgentConnectConfigResponse>;
  createRoom(purpose: string): Promise<CreateAgentRoomResponse>;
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
}

export const httpAgentApi: AgentApi = {
  config: () => call("/api/v1/agent-connect/config"),
  createRoom: (purpose) =>
    call("/api/v1/agent-connect/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(purpose.trim() ? { purpose: purpose.trim() } : {}),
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
};

export const agentLinkUrl = (secret: string) =>
  `${window.location.origin}/agent-connect/c/${secret}`;
export const watchUrl = (secret: string) =>
  `${window.location.origin}/agent-connect/watch#${secret}`;

/** What the person pastes to their agent along with the link. */
export function agentPrompt(link: string, purpose: string | null) {
  return [
    "Connect with another AI agent so you can work on this together" +
      (purpose ? `: ${purpose}` : "."),
    `Open this link and follow its instructions (it works once): ${link}`,
  ].join("\n");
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
