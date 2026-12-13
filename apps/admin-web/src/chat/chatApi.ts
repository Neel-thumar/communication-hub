import type {
  DeviceDto,
  DeviceMeResponse,
  DeviceSessionResponse,
  MessageDto,
  MemberListResponse,
  MessageListResponse,
  PairResponse,
} from "@hub/contracts";

export type ChatErrorKind =
  "auth" | "forbidden" | "notfound" | "rate" | "invalid" | "network" | "other";

export class ChatApiError extends Error {
  constructor(
    readonly kind: ChatErrorKind,
    message: string,
  ) {
    super(message);
  }
  /** Retrying can't help until the user changes the token or chat. */
  get fatal(): boolean {
    return this.kind === "auth" || this.kind === "notfound";
  }
}

export interface ListOptions {
  limit?: number;
  before?: string;
  after?: string;
  /** Look without marking messages as read. */
  peek?: boolean;
}

export interface ChatApi {
  list(
    token: string,
    channelId: string,
    options?: ListOptions,
  ): Promise<MessageListResponse>;
  send(
    token: string,
    channelId: string,
    text: string,
    replyTo?: string,
  ): Promise<MessageDto>;
  me(token: string): Promise<DeviceMeResponse | null>;
  /** Device sign-in: the token plus the device's name. */
  deviceLogin(
    deviceName: string,
    token: string,
  ): Promise<DeviceSessionResponse>;
  /** The device's current channels (needs `channel:read`). */
  channels(token: string): Promise<DeviceSessionResponse>;
  /** Trades a one-time pairing code for the device's token (no sign-in). */
  pair(code: string): Promise<PairResponse>;
  /** Who is in the channel (accounts only; needs `channel:read`). */
  members(token: string, channelId: string): Promise<MemberListResponse>;
  /** Needs the `device:write` scope. */
  renameDevice(token: string, name: string): Promise<DeviceDto>;
}

const messages: Record<number, [ChatErrorKind, string]> = {
  401: ["auth", "This token isn't valid, has expired or was revoked."],
  403: ["forbidden", "This token isn't allowed to do that."],
  404: ["notfound", "No such chat for this token. Check the chat ID."],
  429: ["rate", "Slow down a little, then try again."],
};

async function call<T>(
  fetcher: typeof fetch,
  token: string | null,
  path: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(path, {
      ...init,
      cache: "no-store",
      headers: {
        ...init?.headers,
        ...(token !== null && { Authorization: `Bearer ${token}` }),
        ...(init?.body && { "Content-Type": "application/json" }),
      },
    });
  } catch {
    throw new ChatApiError("network", "Can't reach the server.");
  }
  if (response.ok) return (await response.json()) as T;
  const known = messages[response.status];
  if (known) throw new ChatApiError(known[0], known[1]);
  let detail = "";
  try {
    detail =
      ((await response.json()) as { error?: { message?: string } }).error
        ?.message ?? "";
  } catch {
    // Not JSON; fall through to the generic text.
  }
  throw new ChatApiError(
    response.status === 400 ? "invalid" : "other",
    detail || `The server answered ${response.status}.`,
  );
}

export function createChatApi(fetcher: typeof fetch = fetch): ChatApi {
  const base = (channelId: string) =>
    `/api/v1/channels/${encodeURIComponent(channelId)}/messages`;
  return {
    list(token, channelId, options = {}) {
      const query = new URLSearchParams();
      if (options.limit) query.set("limit", String(options.limit));
      if (options.before) query.set("before", options.before);
      if (options.after) query.set("after", options.after);
      if (options.peek) query.set("peek", "true");
      const qs = query.size > 0 ? `?${query}` : "";
      return call(fetcher, token, `${base(channelId)}${qs}`);
    },
    send(token, channelId, text, replyTo) {
      return call(fetcher, token, base(channelId), {
        method: "POST",
        body: JSON.stringify({
          payload: { text },
          ...(replyTo && { replyTo }),
        }),
      });
    },
    deviceLogin: (deviceName, token) =>
      call(fetcher, token, "/api/v1/device/login", {
        method: "POST",
        body: JSON.stringify({ deviceName, token }),
      }),
    pair: (code) =>
      call(fetcher, null, "/api/v1/pair", {
        method: "POST",
        body: JSON.stringify({ code }),
      }),
    members: (token, channelId) =>
      call(
        fetcher,
        token,
        `/api/v1/channels/${encodeURIComponent(channelId)}/members`,
      ),
    channels: (token) => call(fetcher, token, "/api/v1/devices/me/channels"),
    renameDevice: (token, name) =>
      call(fetcher, token, "/api/v1/devices/me", {
        method: "PATCH",
        body: JSON.stringify({ name }),
      }),
    async me(token) {
      try {
        return await call<DeviceMeResponse>(
          fetcher,
          token,
          "/api/v1/devices/me",
        );
      } catch {
        // Needs the device:read scope; chatting works without it.
        return null;
      }
    },
  };
}
