import type {
  AdminSessionResponse,
  AssignmentDto,
  AssignmentListResponse,
  AuditEventListResponse,
  ChannelDto,
  ChannelListResponse,
  CredentialDto,
  CredentialListResponse,
  DeviceDto,
  DeviceListResponse,
  ErrorResponse,
  IssueCredentialResponse,
  MessageListResponse,
  OperationsResponse,
} from "@hub/contracts";

export type {
  AdminSessionResponse,
  AssignmentDto,
  AuditEventDto,
  AuditEventListResponse,
  ChannelDto,
  CredentialDto,
  DeviceDto,
  IssueCredentialResponse,
  MessageDto,
  MessageListResponse,
  OperationsResponse,
} from "@hub/contracts";

/** A failed request. `status` 0 means the server couldn't be reached. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly requestId: string | undefined;

  constructor(
    status: number,
    message: string,
    code?: string,
    requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

export interface IssueCredentialRequest {
  deviceId: string;
  scopes: string[];
  allowedChannelIds: string[];
  ttlDays: number;
  label?: string;
}

/** Only the fields present are changed. `label: null` clears it. */
export interface UpdateCredentialRequest {
  scopes?: string[];
  allowedChannelIds?: string[];
  label?: string | null;
  /** Restarts the lifetime: expires this many days from now. */
  ttlDays?: number;
}

export interface UpdateDeviceRequest {
  name?: string;
  status?: "active" | "disabled";
}

/** The channel type can't be changed once created. */
export interface UpdateChannelRequest {
  name?: string;
  retentionCount?: number;
  maxPayloadBytes?: number;
  status?: "active" | "disabled";
}

export interface CreateChannelRequest {
  type: "chat" | "json";
  name: string;
  retentionCount: number;
  maxPayloadBytes: number;
}

export interface AuditQuery {
  limit?: number;
  before?: string;
  action?: string;
  prefix?: string;
}

export interface ServiceStatus {
  live: boolean;
  ready: boolean;
}

/** Everything the console can ask of the hub. Pages depend on this, not on fetch. */
export interface HubApi {
  setCsrfToken(token: string | null): void;
  /** Called when an established session is rejected (not for login attempts). */
  onUnauthorized(listener: () => void): () => void;

  login(username: string, password: string): Promise<AdminSessionResponse>;
  me(): Promise<AdminSessionResponse>;
  logout(): Promise<void>;
  status(): Promise<ServiceStatus>;
  operations(): Promise<OperationsResponse>;

  listDevices(): Promise<DeviceDto[]>;
  createDevice(name: string): Promise<DeviceDto>;
  disableDevice(id: string): Promise<DeviceDto>;
  updateDevice(id: string, request: UpdateDeviceRequest): Promise<DeviceDto>;

  /** Which device may use which channel (all pairs). */
  listAssignments(): Promise<AssignmentDto[]>;
  assignChannel(deviceId: string, channelId: string): Promise<void>;
  unassignChannel(deviceId: string, channelId: string): Promise<void>;

  listCredentials(): Promise<CredentialDto[]>;
  issueCredential(
    request: IssueCredentialRequest,
  ): Promise<IssueCredentialResponse>;
  revokeCredential(id: string): Promise<void>;
  updateCredential(
    id: string,
    request: UpdateCredentialRequest,
  ): Promise<CredentialDto>;

  listChannels(): Promise<ChannelDto[]>;
  createChannel(request: CreateChannelRequest): Promise<ChannelDto>;
  disableChannel(id: string): Promise<ChannelDto>;
  updateChannel(id: string, request: UpdateChannelRequest): Promise<ChannelDto>;

  listMessages(
    channelId: string,
    options?: { limit?: number; before?: string },
  ): Promise<MessageListResponse>;

  listAuditEvents(query?: AuditQuery): Promise<AuditEventListResponse>;
}

export function createHttpApi(
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): HubApi {
  let csrfToken: string | null = null;
  const listeners = new Set<() => void>();

  async function request<T>(
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    path: string,
    body?: unknown,
    { session = true }: { session?: boolean } = {},
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET" && csrfToken) headers["X-CSRF-Token"] = csrfToken;

    let response: Response;
    try {
      response = await fetchImpl(path, {
        method,
        headers,
        credentials: "same-origin",
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
    } catch {
      throw new ApiError(
        0,
        "Can't reach the server. Check that the API is running.",
      );
    }

    if (response.status === 204) return undefined as T;
    const text = await response.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      data = undefined;
    }

    if (!response.ok) {
      const error = (data as ErrorResponse | undefined)?.error;
      if (response.status === 401 && session) {
        for (const listener of listeners) listener();
      }
      throw new ApiError(
        response.status,
        error?.message ?? `The request failed (HTTP ${response.status}).`,
        error?.code,
        error?.requestId,
      );
    }
    return data as T;
  }

  async function probe(path: string): Promise<boolean> {
    try {
      return (await fetchImpl(path, { credentials: "same-origin" })).ok;
    } catch {
      return false;
    }
  }

  return {
    setCsrfToken: (token) => {
      csrfToken = token;
    },
    onUnauthorized: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    login: (username, password) =>
      request<AdminSessionResponse>(
        "POST",
        "/api/v1/admin/login",
        { username, password },
        { session: false },
      ),
    me: () =>
      request<AdminSessionResponse>("GET", "/api/v1/admin/me", undefined, {
        session: false,
      }),
    logout: () => request<void>("POST", "/api/v1/admin/logout"),
    operations: () =>
      request<OperationsResponse>("GET", "/api/v1/admin/operations"),
    status: async () => {
      const [live, ready] = await Promise.all([
        probe("/api/v1/health"),
        probe("/api/v1/ready"),
      ]);
      return { live, ready };
    },

    listDevices: async () =>
      (await request<DeviceListResponse>("GET", "/api/v1/devices?limit=100"))
        .devices,
    createDevice: (name) =>
      request<DeviceDto>("POST", "/api/v1/devices", { name }),
    disableDevice: (id) =>
      request<DeviceDto>("POST", `/api/v1/devices/${id}/disable`),

    updateDevice: (id, body) =>
      request<DeviceDto>("PATCH", `/api/v1/devices/${id}`, body),

    listAssignments: async () =>
      (await request<AssignmentListResponse>("GET", "/api/v1/assignments"))
        .assignments,
    assignChannel: (deviceId, channelId) =>
      request<void>("PUT", `/api/v1/devices/${deviceId}/channels/${channelId}`),
    unassignChannel: (deviceId, channelId) =>
      request<void>(
        "DELETE",
        `/api/v1/devices/${deviceId}/channels/${channelId}`,
      ),

    listCredentials: async () =>
      (
        await request<CredentialListResponse>(
          "GET",
          "/api/v1/credentials?limit=200",
        )
      ).credentials,
    issueCredential: (body) =>
      request<IssueCredentialResponse>("POST", "/api/v1/credentials", body),
    revokeCredential: (id) =>
      request<void>("DELETE", `/api/v1/credentials/${id}`),

    updateCredential: (id, body) =>
      request<CredentialDto>("PATCH", `/api/v1/credentials/${id}`, body),

    listChannels: async () =>
      (await request<ChannelListResponse>("GET", "/api/v1/channels?limit=100"))
        .channels,
    createChannel: (body) =>
      request<ChannelDto>("POST", "/api/v1/channels", body),
    disableChannel: (id) =>
      request<ChannelDto>("POST", `/api/v1/channels/${id}/disable`),

    updateChannel: (id, body) =>
      request<ChannelDto>("PATCH", `/api/v1/channels/${id}`, body),

    listMessages: (channelId, { limit, before } = {}) => {
      const query = new URLSearchParams();
      if (limit !== undefined) query.set("limit", String(limit));
      if (before !== undefined) query.set("before", before);
      const suffix = query.size > 0 ? `?${query}` : "";
      return request<MessageListResponse>(
        "GET",
        `/api/v1/channels/${channelId}/messages${suffix}`,
      );
    },

    listAuditEvents: (query = {}) => {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) params.set(key, String(value));
      }
      const suffix = params.size > 0 ? `?${params}` : "";
      return request<AuditEventListResponse>(
        "GET",
        `/api/v1/audit-events${suffix}`,
      );
    },
  };
}

export const listLimits = { devices: 100, channels: 100, credentials: 200 };
