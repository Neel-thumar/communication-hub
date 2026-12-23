import type {
  ChannelChangesResponse,
  ChannelDto,
  DeviceSessionResponse,
  ErrorResponse,
  MessageDto,
  MessageListResponse,
} from "@hub/contracts";

/**
 * A small hub in memory for the docs. It never touches the network. Answers are
 * typed with the real contracts, and checks run in the server's order: shape
 * of the body (400), token (401), permission (403), channel (404), message (400).
 */
export interface HubRequest {
  method: "GET" | "POST";
  /** Below /api/v1, with the query string. */
  path: string;
  token?: string;
  body?: unknown;
}

export interface HubAnswer {
  status: number;
  body: unknown;
}

export interface PretendDevice {
  id: string;
  name: string;
  token: string;
  scopes: string[];
  channelIds: string[];
}

const reasons: Record<number, string> = {
  200: "OK",
  201: "Created",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
};
export const statusLine = (status: number) =>
  `${status} ${reasons[status] ?? ""}`.trim();

/** Looks like the hub's ids, but the same ones on every visit. */
const id = (kind: number, n: number) =>
  `${kind}f0a7c${(n + 16).toString(16)}-5d2e-4c81-9b36-a1e47d0c5${(n + 256).toString(16)}`;

const failures = {
  shape: [400, "bad_request", "Bad request."],
  token: [401, "unauthorized", "Authentication required."],
  scope: [403, "forbidden", "The credential lacks the required scope."],
  channel: [404, "not_found", "Channel not found."],
  route: [404, "not_found", "Route not found."],
  chat: [400, "bad_request", 'A chat message must be exactly {"text": "..."}.'],
  text: [
    400,
    "bad_request",
    "Chat text must contain 1 to 2000 characters without control characters.",
  ],
  limit: [400, "bad_request", "Limit must be a whole number from 1 to 100."],
  both: [400, "bad_request", "Use either before or after, not both."],
  replyTo: [400, "bad_request", "replyTo must be a message in this channel."],
} as const;

class Refused extends Error {
  constructor(readonly why: keyof typeof failures) {
    super(why);
  }
}

export class PretendHub {
  readonly channel: ChannelDto;
  readonly agent: PretendDevice;
  readonly phone: PretendDevice;
  /** Oldest first, as they were stored. */
  readonly stored: MessageDto[] = [];
  private cursor = 2059; // the first message gets 2060, as in the examples
  private requests = 0;

  constructor(private readonly now: () => Date = () => new Date()) {
    this.channel = {
      id: id(2, 1),
      type: "chat",
      name: "backups",
      status: "active",
      retentionCount: 30,
      maxPayloadBytes: 65536,
      encrypted: false,
      keyId: null,
      createdAt: this.now().toISOString(),
    };
    const device = (n: number, name: string): PretendDevice => ({
      id: id(1, n),
      name,
      token: `hubt_pretend_${name}`,
      scopes: ["channel:read", "channel:publish"],
      channelIds: [this.channel.id],
    });
    this.agent = device(1, "backup-agent");
    this.phone = device(2, "phone");
  }

  /** Puts backup-agent into the channel or takes it out. */
  assignAgent(assigned: boolean) {
    this.agent.channelIds = assigned ? [this.channel.id] : [];
  }

  /** Gives backup-agent the permission to send or takes it away. */
  allowAgent(maySend: boolean) {
    this.agent.scopes = maySend
      ? ["channel:read", "channel:publish"]
      : ["channel:read"];
  }

  request(request: HubRequest): HubAnswer {
    this.requests += 1;
    try {
      return this.answer(request);
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      const [status, code, message] = failures[error.why];
      const body: ErrorResponse = {
        error: {
          code,
          message,
          requestId: `req-${this.requests.toString(36)}`,
        },
      };
      return { status, body };
    }
  }

  private answer({ method, path, token, body }: HubRequest): HubAnswer {
    const url = new URL(path, "http://pretend.invalid");
    const list = /^\/channels\/([^/]+)\/messages$/.exec(url.pathname);
    if (method === "POST" && list) {
      return this.publish(list[1]!, token, body);
    }
    if (method === "GET" && list) {
      return this.read(list[1]!, token, url.searchParams);
    }
    if (method === "GET" && url.pathname === "/devices/me/channels") {
      const device = this.device(token, "channel:read");
      const session: DeviceSessionResponse = {
        device: {
          id: device.id,
          name: device.name,
          status: "active",
          createdAt: this.channel.createdAt,
        },
        scopes: device.scopes,
        expiresAt: new Date(
          this.now().getTime() + 30 * 86_400_000,
        ).toISOString(),
        channels: device.channelIds.includes(this.channel.id)
          ? [{ ...this.channel, readOnly: false }]
          : [],
      };
      return { status: 200, body: session };
    }
    if (method === "GET" && url.pathname === "/devices/me/changes") {
      const device = this.device(token, "channel:read");
      const after = url.searchParams.get("after");
      const may = device.channelIds.includes(this.channel.id);
      const newest = may ? this.stored.at(-1) : undefined;
      const changed =
        newest && (after === null || Number(newest.cursor) > Number(after));
      const changes: ChannelChangesResponse = {
        cursor: changed ? newest.cursor : after,
        channels: changed
          ? [
              {
                channelId: this.channel.id,
                latestCursor: newest.cursor,
                latestAt: newest.createdAt,
              },
            ]
          : [],
        channelIds: [...device.channelIds],
      };
      return { status: 200, body: changes };
    }
    throw new Refused("route");
  }

  private device(token: string | undefined, scope: string): PretendDevice {
    const device = [this.agent, this.phone].find((d) => d.token === token);
    if (!device) throw new Refused("token");
    if (!device.scopes.includes(scope)) throw new Refused("scope");
    return device;
  }

  private publish(
    channelId: string,
    token: string | undefined,
    body: unknown,
  ): HubAnswer {
    const sent = asObject(body);
    if (
      !sent ||
      !("payload" in sent) ||
      Object.keys(sent).some((key) => key !== "payload" && key !== "replyTo")
    )
      throw new Refused("shape");
    const device = this.device(token, "channel:publish");
    if (!device.channelIds.includes(channelId)) throw new Refused("channel");
    const payload = asObject(sent.payload);
    if (
      !payload ||
      Object.keys(payload).join() !== "text" ||
      typeof payload.text !== "string"
    )
      throw new Refused("chat");
    const text = payload.text.trim();
    if (
      !text ||
      Array.from(text).length > 2000 ||
      /\p{Cc}/u.test(text.replace(/[\n\t]/g, ""))
    )
      throw new Refused("text");
    const replyTo = (sent.replyTo as string | undefined) ?? null;
    if (replyTo && !this.stored.some((m) => m.id === replyTo))
      throw new Refused("replyTo");
    this.cursor += 1;
    const message: MessageDto = {
      id: id(3, this.cursor - 2059),
      channelId,
      senderDeviceId: device.id,
      type: "chat.message",
      payload: { text },
      createdAt: this.now().toISOString(),
      cursor: String(this.cursor),
      replyTo,
    };
    this.stored.push(message);
    if (this.stored.length > this.channel.retentionCount) this.stored.shift();
    return { status: 201, body: message };
  }

  private read(
    channelId: string,
    token: string | undefined,
    query: URLSearchParams,
  ): HubAnswer {
    const device = this.device(token, "channel:read");
    if (!device.channelIds.includes(channelId)) throw new Refused("channel");
    const limit = Number(query.get("limit") ?? 30);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100)
      throw new Refused("limit");
    const before = query.get("before");
    const after = query.get("after");
    if (before !== null && after !== null) throw new Refused("both");
    // Like the real one: `after` takes the OLDEST new ones, and every page is
    // listed newest first, without a nextCursor for `after`.
    let page: MessageDto[];
    let nextCursor: string | null = null;
    if (after !== null) {
      page = this.stored
        .filter((m) => Number(m.cursor) > Number(after))
        .slice(0, limit)
        .reverse();
    } else {
      const older = this.stored.filter(
        (m) => before === null || Number(m.cursor) < Number(before),
      );
      page = older.slice(-limit).reverse();
      if (older.length > limit) nextCursor = page.at(-1)!.cursor;
    }
    const list: MessageListResponse = {
      messages: page,
      nextCursor,
      readers: [],
      devices: [this.agent, this.phone].map(({ id, name }) => ({ id, name })),
    };
    return { status: 200, body: list };
  }
}

function asObject(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
