import { vi } from "vitest";
import type { HubApi } from "../api/client";

/** A HubApi whose methods are mocks; override only what a test needs. */
export function fakeApi(overrides: Partial<HubApi> = {}): HubApi & {
  unauthorized(): void;
} {
  const listeners = new Set<() => void>();
  const unexpected = (name: string) =>
    vi.fn(() => Promise.reject(new Error(`Unexpected call to ${name}`)));

  const api = {
    setCsrfToken: vi.fn(),
    onUnauthorized: vi.fn((listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
    login: unexpected("login"),
    signup: unexpected("signup"),
    googleSignupInfo: unexpected("googleSignupInfo"),
    googleSignup: unexpected("googleSignup"),
    me: unexpected("me"),
    logout: vi.fn(() => Promise.resolve()),
    status: vi.fn(() => Promise.resolve({ live: true, ready: true })),
    operations: unexpected("operations"),
    resetPassword: unexpected("resetPassword"),
    listAccounts: vi.fn(() =>
      Promise.resolve({
        accounts: [],
        defaults: { maxDevices: 50, maxChannels: 50 },
      }),
    ),
    updateAccount: unexpected("updateAccount"),
    deleteAccount: unexpected("deleteAccount"),
    createResetLink: unexpected("createResetLink"),
    platformStats: unexpected("platformStats"),
    publicConfig: vi.fn(() =>
      Promise.resolve({
        signupEnabled: true,
        readOnly: false,
        notice: "",
        googleSignIn: false,
        googleSignup: false,
      }),
    ),
    listSettings: vi.fn(() => Promise.resolve([])),
    updateSettings: unexpected("updateSettings"),
    listReports: vi.fn(() => Promise.resolve([])),
    resolveReport: unexpected("resolveReport"),
    reportChannel: unexpected("reportChannel"),
    listSignupLinks: vi.fn(() => Promise.resolve([])),
    createSignupLink: unexpected("createSignupLink"),
    revokeSignupLink: unexpected("revokeSignupLink"),
    createPairingCode: unexpected("createPairingCode"),
    listDevices: vi.fn(() => Promise.resolve([])),
    createDevice: unexpected("createDevice"),
    disableDevice: unexpected("disableDevice"),
    updateDevice: unexpected("updateDevice"),
    listAssignments: vi.fn(() => Promise.resolve([])),
    assignChannel: unexpected("assignChannel"),
    unassignChannel: unexpected("unassignChannel"),
    listCredentials: vi.fn(() => Promise.resolve([])),
    issueCredential: unexpected("issueCredential"),
    revokeCredential: unexpected("revokeCredential"),
    updateCredential: unexpected("updateCredential"),
    listChannels: vi.fn(() => Promise.resolve([])),
    createChannel: unexpected("createChannel"),
    disableChannel: unexpected("disableChannel"),
    updateChannel: unexpected("updateChannel"),
    listMessages: vi.fn(() =>
      Promise.resolve({ messages: [], nextCursor: null }),
    ),
    listMembers: vi.fn(() => Promise.resolve([])),
    setMemberRole: unexpected("setMemberRole"),
    removeMember: unexpected("removeMember"),
    leaveChannel: unexpected("leaveChannel"),
    createInvite: unexpected("createInvite"),
    listInvites: vi.fn(() => Promise.resolve([])),
    revokeInvite: unexpected("revokeInvite"),
    previewInvite: unexpected("previewInvite"),
    acceptInvite: unexpected("acceptInvite"),
    joinAsGuest: unexpected("joinAsGuest"),
    guestStatus: unexpected("guestStatus"),
    listJoinRequests: vi.fn(() => Promise.resolve([])),
    decideJoinRequest: unexpected("decideJoinRequest"),
    listGuests: vi.fn(() => Promise.resolve([])),
    removeGuest: unexpected("removeGuest"),
    listBlocks: vi.fn(() => Promise.resolve([])),
    blockMember: unexpected("blockMember"),
    unblockMember: unexpected("unblockMember"),
    listAuditEvents: vi.fn(() =>
      Promise.resolve({ events: [], nextCursor: null }),
    ),
    ...overrides,
  } as HubApi;

  return Object.assign(api, {
    /** Simulates the server rejecting an established session. */
    unauthorized() {
      for (const listener of listeners) listener();
    },
  });
}
