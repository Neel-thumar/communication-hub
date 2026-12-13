import { describe, expect, it, vi } from "vitest";
import { ApiError, createHttpApi } from "./client";

function respond(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function setup(...responses: Response[]) {
  const queue = [...responses];
  const fetchMock = vi.fn<typeof fetch>(() => {
    const next = queue.shift();
    return next ? Promise.resolve(next) : Promise.reject(new TypeError("down"));
  });
  const api = createHttpApi(fetchMock);
  const lastInit = () => fetchMock.mock.calls.at(-1)![1] as RequestInit;
  const headers = () => lastInit().headers as Record<string, string>;
  return { api, fetchMock, lastInit, headers };
}

describe("request headers", () => {
  it("sends the CSRF token on state-changing requests only, and never in a GET", async () => {
    const { api, headers, lastInit } = setup(
      respond(200, { devices: [] }),
      respond(201, { id: "d", name: "x" }),
    );
    api.setCsrfToken("csrf-123");

    await api.listDevices();
    expect(lastInit().method).toBe("GET");
    expect(headers()["X-CSRF-Token"]).toBeUndefined();

    await api.createDevice("x");
    expect(lastInit().method).toBe("POST");
    expect(headers()["X-CSRF-Token"]).toBe("csrf-123");
    expect(headers()["Content-Type"]).toBe("application/json");
    expect(lastInit().body).toBe(JSON.stringify({ name: "x" }));
    expect(lastInit().credentials).toBe("same-origin");
  });

  it("stops sending the token once it is cleared", async () => {
    const { api, headers } = setup(respond(204));
    api.setCsrfToken("csrf-123");
    api.setCsrfToken(null);
    await api.logout();
    expect(headers()["X-CSRF-Token"]).toBeUndefined();
  });
});

describe("responses and errors", () => {
  it("returns undefined for 204 and parses JSON otherwise", async () => {
    const { api } = setup(
      respond(204),
      respond(200, { devices: [{ id: "1" }] }),
    );
    await expect(api.revokeCredential("c")).resolves.toBeUndefined();
    await expect(api.listDevices()).resolves.toEqual([{ id: "1" }]);
  });

  it("turns the server's error body into an ApiError", async () => {
    const { api } = setup(
      respond(400, {
        error: {
          code: "bad_request",
          message: "Name too long.",
          requestId: "r1",
        },
      }),
    );
    const error = await api.createDevice("x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      message: "Name too long.",
      code: "bad_request",
      requestId: "r1",
    });
  });

  it("falls back to a generic message for non-JSON failures", async () => {
    const { api } = setup(new Response("<html>oops</html>", { status: 502 }));
    await expect(api.listChannels()).rejects.toMatchObject({
      status: 502,
      message: "The request failed (HTTP 502).",
    });
  });

  it("reports an unreachable server as status 0", async () => {
    const { api } = setup();
    await expect(api.listDevices()).rejects.toMatchObject({ status: 0 });
  });
});

describe("session expiry", () => {
  it("notifies listeners on a 401 for an established session", async () => {
    const { api } = setup(
      respond(401, {
        error: {
          code: "unauthorized",
          message: "Authentication required.",
          requestId: "r",
        },
      }),
    );
    const listener = vi.fn();
    api.onUnauthorized(listener);
    await expect(api.listDevices()).rejects.toMatchObject({ status: 401 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not treat a wrong password or a missing session at startup as expiry", async () => {
    const unauthorized = () =>
      respond(401, {
        error: { code: "unauthorized", message: "Nope.", requestId: "r" },
      });
    const { api } = setup(unauthorized(), unauthorized(), unauthorized());
    const listener = vi.fn();
    api.onUnauthorized(listener);
    await expect(api.login("a", "b")).rejects.toMatchObject({ status: 401 });
    await expect(api.me()).rejects.toMatchObject({ status: 401 });
    await expect(api.signup("t", "a", "b")).rejects.toMatchObject({
      status: 401,
    });
    expect(listener).not.toHaveBeenCalled();
  });

  it("stops notifying after unsubscribing", async () => {
    const { api } = setup(respond(401, {}));
    const listener = vi.fn();
    api.onUnauthorized(listener)();
    await api.listDevices().catch(() => {});
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("endpoints", () => {
  it("builds the message query string and path", async () => {
    const { api, fetchMock } = setup(
      respond(200, { messages: [], nextCursor: null }),
      respond(200, { messages: [], nextCursor: null }),
    );
    await api.listMessages("chan", { limit: 30, before: "42" });
    expect(fetchMock.mock.calls[0]![0]).toBe(
      "/api/v1/channels/chan/messages?limit=30&before=42",
    );
    await api.listMessages("chan");
    expect(fetchMock.mock.calls[1]![0]).toBe("/api/v1/channels/chan/messages");
  });

  it("sends only the audit filters that were given", async () => {
    const empty = { events: [], nextCursor: null };
    const { api, fetchMock } = setup(respond(200, empty), respond(200, empty));
    await api.listAuditEvents({ prefix: "device.", limit: 50 });
    expect(fetchMock.mock.calls[0]![0]).toBe(
      "/api/v1/admin/audit-events?prefix=device.&limit=50",
    );
    await api.listAuditEvents();
    expect(fetchMock.mock.calls[1]![0]).toBe("/api/v1/admin/audit-events");
  });

  it("reports liveness and readiness independently", async () => {
    const { api } = setup(respond(200, {}), respond(503, {}));
    await expect(api.status()).resolves.toEqual({ live: true, ready: false });
  });

  it("reports an unreachable API as not live and not ready", async () => {
    const { api } = setup();
    await expect(api.status()).resolves.toEqual({ live: false, ready: false });
  });
});

describe("accounts and invitations", () => {
  const session = {
    account: { id: "a", username: "alice", role: "user" },
    csrfToken: "c",
  };

  it("uses the auth paths for login, signup, me and logout", async () => {
    const { api, fetchMock, lastInit } = setup(
      respond(200, session),
      respond(201, session),
      respond(200, session),
      respond(204),
    );
    await api.login("alice", "pw");
    expect(fetchMock.mock.calls.at(-1)![0]).toBe("/api/v1/auth/login");
    await api.signup("tok", "alice", "a long password");
    expect(fetchMock.mock.calls.at(-1)![0]).toBe("/api/v1/auth/signup");
    expect(lastInit().body).toBe(
      JSON.stringify({
        invite: "tok",
        username: "alice",
        password: "a long password",
      }),
    );
    await api.me();
    expect(fetchMock.mock.calls.at(-1)![0]).toBe("/api/v1/auth/me");
    await api.logout();
    expect(fetchMock.mock.calls.at(-1)![0]).toBe("/api/v1/auth/logout");
  });

  it("reads accounts and invitations and creates and revokes invitations", async () => {
    const link = {
      id: "l1",
      label: null,
      maxUses: 1,
      useCount: 0,
      createdAt: "2026-12-01T00:00:00Z",
      expiresAt: "2026-12-08T00:00:00Z",
      revokedAt: null,
    };
    const { api, fetchMock, lastInit } = setup(
      respond(200, { accounts: [{ id: "a" }] }),
      respond(200, { links: [link] }),
      respond(201, { link, token: "secret" }),
      respond(204),
    );
    expect((await api.listAccounts()).accounts).toEqual([{ id: "a" }]);
    expect(fetchMock.mock.calls.at(-1)![0]).toBe("/api/v1/admin/accounts");
    expect(await api.listSignupLinks()).toEqual([link]);
    expect(fetchMock.mock.calls.at(-1)![0]).toBe("/api/v1/admin/signup-links");
    const created = await api.createSignupLink({ maxUses: 2, ttlDays: 3 });
    expect(created.token).toBe("secret");
    expect(lastInit().method).toBe("POST");
    expect(lastInit().body).toBe(JSON.stringify({ maxUses: 2, ttlDays: 3 }));
    await api.revokeSignupLink("l1");
    expect(fetchMock.mock.calls.at(-1)![0]).toBe(
      "/api/v1/admin/signup-links/l1",
    );
    expect(lastInit().method).toBe("DELETE");
  });
});

describe("sharing and joining", () => {
  it("uses the member and invitation paths with the right methods and bodies", async () => {
    const { api, fetchMock, lastInit } = setup(
      respond(200, { members: [] }),
      respond(200, { accountId: "a", username: "u", role: "readonly" }),
      respond(204),
      respond(201, { invite: { id: "i" }, token: "tok" }),
      respond(204),
      respond(204),
    );
    api.setCsrfToken("csrf");
    await api.listMembers("c1");
    expect(fetchMock.mock.calls.at(-1)![0]).toBe("/api/v1/channels/c1/members");
    await api.setMemberRole("c1", "a", "readonly");
    expect(lastInit().method).toBe("PATCH");
    expect(lastInit().body).toBe(JSON.stringify({ role: "readonly" }));
    await api.removeMember("c1", "a");
    expect(fetchMock.mock.calls.at(-1)![0]).toBe(
      "/api/v1/channels/c1/members/a",
    );
    const request = {
      audience: "anyone" as const,
      role: "member" as const,
      ttlDays: 7,
      maxUses: null,
      requireApproval: false,
      history: "from_join" as const,
    };
    await api.createInvite("c1", request);
    expect(fetchMock.mock.calls.at(-1)![0]).toBe("/api/v1/channels/c1/invites");
    expect(lastInit().body).toBe(JSON.stringify(request));
    await api.revokeInvite("c1", "i1");
    expect(lastInit().method).toBe("DELETE");
    await api.decideJoinRequest("c1", "r1", "deny");
    expect(fetchMock.mock.calls.at(-1)![0]).toBe(
      "/api/v1/channels/c1/requests/r1/deny",
    );
  });

  it("does not report session expiry for the public join calls, but does for accept", async () => {
    const { api } = setup(
      respond(401, { error: { code: "x", message: "no" } }),
      respond(401, { error: { code: "x", message: "no" } }),
      respond(401, { error: { code: "x", message: "no" } }),
      respond(401, { error: { code: "x", message: "no" } }),
    );
    const listener = vi.fn();
    api.onUnauthorized(listener);
    await expect(api.previewInvite("t")).rejects.toBeInstanceOf(ApiError);
    await expect(api.joinAsGuest("t", "Bo")).rejects.toBeInstanceOf(ApiError);
    await expect(api.guestStatus("r")).rejects.toBeInstanceOf(ApiError);
    expect(listener).not.toHaveBeenCalled();
    await expect(api.acceptInvite("t")).rejects.toBeInstanceOf(ApiError);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
