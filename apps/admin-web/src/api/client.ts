import type {
  AccountListResponse,
  AccountSessionResponse,
  AdminAccountDto,
  CreateSignupLinkResponse,
  PairingCodeResponse,
  PlatformStatsResponse,
  GoogleSignupResponse,
  PublicConfigResponse,
  SettingDto,
  SettingsResponse,
  ReportDto,
  ReportListResponse,
  ResetLinkResponse,
  SignupLinkDto,
  SignupLinkListResponse,
  AssignmentDto,
  AcceptInviteResponse,
  AssignmentListResponse,
  AuditEventListResponse,
  BlockDto,
  BlockListResponse,
  CreateInviteResponse,
  GuestDto,
  GuestJoinResponse,
  GuestListResponse,
  InviteDto,
  InviteListResponse,
  InvitePreviewResponse,
  JoinRequestDto,
  JoinRequestListResponse,
  MemberDto,
  MemberListResponse,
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
  AccountListResponse,
  AdminAccountDto,
  PairingCodeResponse,
  PlatformStatsResponse,
  PublicConfigResponse,
  SettingDto,
  ReportDto,
  ResetLinkResponse,
  AcceptInviteResponse,
  BlockDto,
  CreateInviteResponse,
  GuestDto,
  GuestJoinResponse,
  HistoryMode,
  InviteAudience,
  InviteDto,
  InvitePreviewResponse,
  JoinRequestDto,
  MemberDto,
  MemberRole,
  AccountDto,
  AccountRole,
  AccountSessionResponse,
  CreateSignupLinkResponse,
  SignupLinkDto,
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
  encrypted?: boolean;
}

export interface CreateChannelRequest {
  type: "chat" | "json";
  name: string;
  /** Omitted: the server's defaults (30 messages, 64 KiB). */
  retentionCount?: number;
  maxPayloadBytes?: number;
}

export interface AuditQuery {
  limit?: number;
  before?: string;
  action?: string;
  prefix?: string;
}

export interface CreateSignupLinkRequest {
  label?: string;
  maxUses?: number;
  ttlDays?: number;
}

export interface CreateInviteRequest {
  audience: "account" | "anyone";
  role: "member" | "readonly";
  ttlDays: number;
  /** Null means unlimited. */
  maxUses: number | null;
  requireApproval: boolean;
  history: "all" | "from_join";
  label?: string;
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

  login(username: string, password: string): Promise<AccountSessionResponse>;
  /** Public: the invitation token comes from the signup link. */
  signup(
    invite: string,
    username: string,
    password: string,
  ): Promise<AccountSessionResponse>;
  /** Public: a new person is back from Google; 400 when that has expired. */
  googleSignupInfo(): Promise<GoogleSignupResponse>;
  /** Public: makes the account of that person and signs them in. */
  googleSignup(username: string): Promise<AccountSessionResponse>;
  /** Public: an admin-issued one-time link lets a person choose a password. */
  resetPassword(token: string, password: string): Promise<void>;
  me(): Promise<AccountSessionResponse>;
  logout(): Promise<void>;
  status(): Promise<ServiceStatus>;
  /** Admin only. */
  operations(): Promise<OperationsResponse>;

  /** Admin only: people and invitations. */
  listAccounts(): Promise<AccountListResponse>;
  /** Suspend or reactivate, and/or set limits (`null` = platform default). */
  updateAccount(
    id: string,
    patch: {
      status?: "active" | "disabled";
      maxDevices?: number | null;
      maxChannels?: number | null;
    },
  ): Promise<AdminAccountDto>;
  /** Removes the account and everything it owns. */
  deleteAccount(id: string): Promise<void>;
  createResetLink(id: string): Promise<ResetLinkResponse>;
  platformStats(): Promise<PlatformStatsResponse>;
  /** Public: sign-up open? read-only? notice. No session needed. */
  publicConfig(): Promise<PublicConfigResponse>;
  listSettings(): Promise<SettingDto[]>;
  /** Saves only the given keys; returns every setting afterwards. */
  updateSettings(
    changes: Record<string, boolean | number | string>,
  ): Promise<SettingDto[]>;
  listReports(): Promise<ReportDto[]>;
  resolveReport(
    id: string,
    action: "dismiss" | "disable_channel",
  ): Promise<ReportDto>;
  /** Any member: tell the admins something is wrong with a channel. */
  reportChannel(id: string, reason: string): Promise<void>;
  listSignupLinks(): Promise<SignupLinkDto[]>;
  createSignupLink(
    request?: CreateSignupLinkRequest,
  ): Promise<CreateSignupLinkResponse>;
  revokeSignupLink(id: string): Promise<void>;

  listDevices(): Promise<DeviceDto[]>;
  createDevice(name: string): Promise<DeviceDto>;
  /** A short one-time code that connects the device without pasting a token. */
  createPairingCode(
    deviceId: string,
    options?: { scopes?: string[]; ttlDays?: number },
  ): Promise<PairingCodeResponse>;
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

  /** Members of a channel (any member may list). */
  listMembers(channelId: string): Promise<MemberDto[]>;
  /** Owner only. */
  setMemberRole(
    channelId: string,
    accountId: string,
    role: "member" | "readonly",
  ): Promise<MemberDto>;
  /** Owner only. */
  removeMember(channelId: string, accountId: string): Promise<void>;
  leaveChannel(channelId: string): Promise<void>;

  /** Members create invitation links; the token is returned once. */
  createInvite(
    channelId: string,
    request: CreateInviteRequest,
  ): Promise<CreateInviteResponse>;
  listInvites(channelId: string): Promise<InviteDto[]>;
  revokeInvite(channelId: string, inviteId: string): Promise<void>;
  /** Public: no session needed. */
  previewInvite(token: string): Promise<InvitePreviewResponse>;
  acceptInvite(token: string): Promise<AcceptInviteResponse>;
  /** Public: no session needed. */
  joinAsGuest(token: string, displayName: string): Promise<GuestJoinResponse>;
  /** Public: polls a waiting guest request. */
  guestStatus(requestToken: string): Promise<GuestJoinResponse>;

  /** Owner only. */
  listJoinRequests(channelId: string): Promise<JoinRequestDto[]>;
  decideJoinRequest(
    channelId: string,
    requestId: string,
    decision: "approve" | "deny",
  ): Promise<void>;
  listGuests(channelId: string): Promise<GuestDto[]>;
  removeGuest(channelId: string, guestId: string): Promise<void>;
  listBlocks(channelId: string): Promise<BlockDto[]>;
  blockMember(channelId: string, accountId: string): Promise<void>;
  unblockMember(channelId: string, accountId: string): Promise<void>;

  /** Admin only. */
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
      request<AccountSessionResponse>(
        "POST",
        "/api/v1/auth/login",
        { username, password },
        { session: false },
      ),
    signup: (invite, username, password) =>
      request<AccountSessionResponse>(
        "POST",
        "/api/v1/auth/signup",
        { invite, username, password },
        { session: false },
      ),
    googleSignupInfo: () =>
      request<GoogleSignupResponse>(
        "GET",
        "/api/v1/auth/google/signup",
        undefined,
        { session: false },
      ),
    googleSignup: (username) =>
      request<AccountSessionResponse>(
        "POST",
        "/api/v1/auth/google/signup",
        { username },
        { session: false },
      ),
    me: () =>
      request<AccountSessionResponse>("GET", "/api/v1/auth/me", undefined, {
        session: false,
      }),
    logout: () => request<void>("POST", "/api/v1/auth/logout"),
    resetPassword: (token, password) =>
      request<void>(
        "POST",
        "/api/v1/auth/reset",
        { token, password },
        { session: false },
      ),
    listAccounts: () =>
      request<AccountListResponse>("GET", "/api/v1/admin/accounts"),
    updateAccount: (id, body) =>
      request<AdminAccountDto>("PATCH", `/api/v1/admin/accounts/${id}`, body),
    deleteAccount: (id) =>
      request<void>("DELETE", `/api/v1/admin/accounts/${id}`),
    createResetLink: (id) =>
      request<ResetLinkResponse>(
        "POST",
        `/api/v1/admin/accounts/${id}/reset-link`,
        {},
      ),
    platformStats: () =>
      request<PlatformStatsResponse>("GET", "/api/v1/admin/stats"),
    publicConfig: () =>
      request<PublicConfigResponse>("GET", "/api/v1/public-config"),
    listSettings: async () =>
      (await request<SettingsResponse>("GET", "/api/v1/admin/settings"))
        .settings,
    updateSettings: async (changes) =>
      (
        await request<SettingsResponse>("PATCH", "/api/v1/admin/settings", {
          changes,
        })
      ).settings,
    listReports: async () =>
      (await request<ReportListResponse>("GET", "/api/v1/admin/reports"))
        .reports,
    resolveReport: (id, action) =>
      request<ReportDto>("POST", `/api/v1/admin/reports/${id}/resolve`, {
        action,
      }),
    reportChannel: (id, reason) =>
      request<void>("POST", `/api/v1/channels/${id}/report`, { reason }),
    listSignupLinks: async () =>
      (
        await request<SignupLinkListResponse>(
          "GET",
          "/api/v1/admin/signup-links",
        )
      ).links,
    createSignupLink: (body = {}) =>
      request<CreateSignupLinkResponse>(
        "POST",
        "/api/v1/admin/signup-links",
        body,
      ),
    revokeSignupLink: (id) =>
      request<void>("DELETE", `/api/v1/admin/signup-links/${id}`),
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
    createPairingCode: (id, body = {}) =>
      request<PairingCodeResponse>(
        "POST",
        `/api/v1/devices/${id}/pairing-code`,
        body,
      ),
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

    listMembers: async (channelId) =>
      (
        await request<MemberListResponse>(
          "GET",
          `/api/v1/channels/${channelId}/members`,
        )
      ).members,
    setMemberRole: (channelId, accountId, role) =>
      request<MemberDto>(
        "PATCH",
        `/api/v1/channels/${channelId}/members/${accountId}`,
        { role },
      ),
    removeMember: (channelId, accountId) =>
      request<void>(
        "DELETE",
        `/api/v1/channels/${channelId}/members/${accountId}`,
      ),
    leaveChannel: (channelId) =>
      request<void>("POST", `/api/v1/channels/${channelId}/leave`),

    createInvite: (channelId, body) =>
      request<CreateInviteResponse>(
        "POST",
        `/api/v1/channels/${channelId}/invites`,
        body,
      ),
    listInvites: async (channelId) =>
      (
        await request<InviteListResponse>(
          "GET",
          `/api/v1/channels/${channelId}/invites`,
        )
      ).invites,
    revokeInvite: (channelId, inviteId) =>
      request<void>(
        "DELETE",
        `/api/v1/channels/${channelId}/invites/${inviteId}`,
      ),
    previewInvite: (token) =>
      request<InvitePreviewResponse>(
        "POST",
        "/api/v1/invites/preview",
        { token },
        { session: false },
      ),
    acceptInvite: (token) =>
      request<AcceptInviteResponse>("POST", "/api/v1/invites/accept", {
        token,
      }),
    joinAsGuest: (token, displayName) =>
      request<GuestJoinResponse>(
        "POST",
        "/api/v1/invites/guest",
        { token, displayName },
        { session: false },
      ),
    guestStatus: (requestToken) =>
      request<GuestJoinResponse>(
        "POST",
        "/api/v1/invites/guest/status",
        { requestToken },
        { session: false },
      ),

    listJoinRequests: async (channelId) =>
      (
        await request<JoinRequestListResponse>(
          "GET",
          `/api/v1/channels/${channelId}/requests`,
        )
      ).requests,
    decideJoinRequest: (channelId, requestId, decision) =>
      request<void>(
        "POST",
        `/api/v1/channels/${channelId}/requests/${requestId}/${decision}`,
      ),
    listGuests: async (channelId) =>
      (
        await request<GuestListResponse>(
          "GET",
          `/api/v1/channels/${channelId}/guests`,
        )
      ).guests,
    removeGuest: (channelId, guestId) =>
      request<void>(
        "DELETE",
        `/api/v1/channels/${channelId}/guests/${guestId}`,
      ),
    listBlocks: async (channelId) =>
      (
        await request<BlockListResponse>(
          "GET",
          `/api/v1/channels/${channelId}/blocks`,
        )
      ).blocks,
    blockMember: (channelId, accountId) =>
      request<void>("POST", `/api/v1/channels/${channelId}/blocks`, {
        accountId,
      }),
    unblockMember: (channelId, accountId) =>
      request<void>(
        "DELETE",
        `/api/v1/channels/${channelId}/blocks/${accountId}`,
      ),

    listAuditEvents: (query = {}) => {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) params.set(key, String(value));
      }
      const suffix = params.size > 0 ? `?${params}` : "";
      return request<AuditEventListResponse>(
        "GET",
        `/api/v1/admin/audit-events${suffix}`,
      );
    },
  };
}

export const listLimits = { devices: 100, channels: 100, credentials: 200 };
