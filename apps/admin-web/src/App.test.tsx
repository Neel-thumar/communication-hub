import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api/client";
import { App } from "./App";
import { fakeApi } from "./test/fakeApi";

const session = {
  account: { id: "a1", username: "neel", role: "admin" as const },
  csrfToken: "csrf-1",
};

beforeEach(() => {
  window.history.pushState({}, "", "/overview");
});

describe("signing in", () => {
  it("shows the sign-in page when there is no session and welcomes the person after login", async () => {
    const api = fakeApi({
      me: vi.fn(() =>
        Promise.reject(new ApiError(401, "Authentication required.")),
      ),
      login: vi.fn(() => Promise.resolve(session)),
    });
    render(<App api={api} />);

    await screen.findByRole("heading", { name: "Linkwell" });
    await userEvent.type(screen.getByLabelText("Username"), "neel");
    await userEvent.type(screen.getByLabelText("Password"), "a long password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await screen.findByRole("heading", { name: /Welcome back, neel/ });
    expect(api.login).toHaveBeenCalledWith("neel", "a long password");
    expect(api.setCsrfToken).toHaveBeenCalledWith("csrf-1");
  });

  it("explains a failed login, clears the password, and stays on the form", async () => {
    const api = fakeApi({
      me: vi.fn(() =>
        Promise.reject(new ApiError(401, "Authentication required.")),
      ),
      login: vi.fn(() =>
        Promise.reject(new ApiError(401, "Invalid username or password.")),
      ),
    });
    render(<App api={api} />);

    await userEvent.type(await screen.findByLabelText("Username"), "neel");
    await userEvent.type(screen.getByLabelText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Invalid username or password/,
    );
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(screen.getByLabelText("Username")).toHaveValue("neel");
    expect(api.setCsrfToken).not.toHaveBeenCalledWith("csrf-1");
  });

  it("restores an existing session without asking for credentials", async () => {
    const api = fakeApi({ me: vi.fn(() => Promise.resolve(session)) });
    render(<App api={api} />);
    await screen.findByRole("heading", { name: /Welcome back, neel/ });
    expect(screen.queryByLabelText("Password")).toBeNull();
    expect(api.setCsrfToken).toHaveBeenCalledWith("csrf-1");
  });

  it("offers a retry when the server can't be reached", async () => {
    const me = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(0, "Can't reach the server."))
      .mockResolvedValueOnce(session);
    render(<App api={fakeApi({ me })} />);

    await screen.findByText("Can't reach the hub");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: /Welcome back/ });
    expect(me).toHaveBeenCalledTimes(2);
  });
});

describe("while signed in", () => {
  it("shows operational data and refreshes it only on request", async () => {
    window.history.pushState({}, "", "/operations");
    const snapshot = {
      liveEnabled: true,
      live: {
        connectionLimit: 1000,
        subscriptions: 3,
        devices: [
          { id: "abc", name: "Sensor", connections: 2, subscriptions: 3 },
        ],
      },
      storage: {
        messagesBytes: 8192,
        auditBytes: 4096,
        auditRetentionDays: 30,
        moreChannels: false,
        channels: [
          {
            id: "1",
            owner: "alice",
            status: "active" as const,
            retentionCount: 30,
            retainedMessages: 18,
            maxPayloadBytes: 65536,
          },
        ],
      },
    };
    const operations = vi
      .fn()
      .mockResolvedValueOnce(snapshot)
      .mockResolvedValueOnce({
        ...snapshot,
        live: { ...snapshot.live, subscriptions: 0, devices: [] },
      })
      .mockResolvedValueOnce({
        ...snapshot,
        liveEnabled: false,
        live: { ...snapshot.live, subscriptions: 0, devices: [] },
      });
    render(
      <App
        api={fakeApi({ me: vi.fn().mockResolvedValue(session), operations })}
      />,
    );
    expect(await screen.findByText("Sensor")).toBeVisible();
    expect(screen.getByText("owner: alice")).toBeVisible();
    expect(screen.getByText("18 / 30")).toBeVisible();
    expect(screen.getByText("30 days")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("No devices connected")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("WebSocket delivery is off")).toBeVisible();
    expect(operations).toHaveBeenCalledTimes(3);
  });
  it("returns to sign-in with a notice when the server ends the session", async () => {
    const api = fakeApi({ me: vi.fn(() => Promise.resolve(session)) });
    render(<App api={api} />);
    await screen.findByRole("heading", { name: /Welcome back/ });

    api.unauthorized();

    expect(
      await screen.findByText("Your session has ended. Please sign in again."),
    ).toBeVisible();
    expect(api.setCsrfToken).toHaveBeenLastCalledWith(null);
    expect(screen.getByLabelText("Password")).toBeVisible();
  });

  it("signs out locally even if the server can't be reached", async () => {
    const api = fakeApi({
      me: vi.fn(() => Promise.resolve(session)),
      logout: vi.fn(() => Promise.reject(new ApiError(0, "down"))),
    });
    render(<App api={api} />);
    await screen.findByRole("heading", { name: /Welcome back/ });

    await userEvent.click(
      screen.getAllByRole("button", { name: "Sign out" })[0]!,
    );

    await screen.findByLabelText("Password");
    expect(api.setCsrfToken).toHaveBeenLastCalledWith(null);
  });

  it("shows service degradation on the overview", async () => {
    const api = fakeApi({
      me: vi.fn(() => Promise.resolve(session)),
      status: vi.fn(() => Promise.resolve({ live: true, ready: false })),
    });
    render(<App api={api} />);
    expect(await screen.findByText("Degraded")).toBeVisible();
  });

  it("never shows one channel's messages under another channel", async () => {
    const channel = (id: string, name: string) => ({
      id,
      type: "chat" as const,
      name,
      status: "active" as const,
      retentionCount: 30,
      maxPayloadBytes: 65536,
      encrypted: false,
      createdAt: "2026-12-01T00:00:00Z",
    });
    const message = (id: string, text: string) => ({
      id,
      channelId: "x",
      senderDeviceId: "d",
      type: "chat.message",
      payload: { text },
      createdAt: "2026-12-12T10:00:00Z",
      cursor: id,
      replyTo: null,
    });
    let releaseB: (value: {
      messages: ReturnType<typeof message>[];
      nextCursor: null;
    }) => void = () => {};
    const listMessages = vi.fn((id: string) =>
      id === "a"
        ? Promise.resolve({
            messages: [message("1", "from channel A")],
            nextCursor: null,
          })
        : new Promise<{
            messages: ReturnType<typeof message>[];
            nextCursor: null;
          }>((resolve) => {
            releaseB = resolve;
          }),
    );
    const api = fakeApi({
      me: vi.fn(() => Promise.resolve(session)),
      listChannels: vi.fn(() =>
        Promise.resolve([channel("a", "Alpha"), channel("b", "Beta")]),
      ),
      listMessages,
    });
    window.history.pushState({}, "", "/messages?channel=a");
    render(<App api={api} />);

    await screen.findByText("from channel A");
    await userEvent.selectOptions(screen.getByLabelText("Channel"), "b");

    await waitFor(() =>
      expect(listMessages).toHaveBeenCalledWith("b", { limit: 30 }),
    );
    expect(screen.queryByText("from channel A")).toBeNull();

    releaseB({ messages: [message("2", "from channel B")], nextCursor: null });
    await screen.findByText("from channel B");
  });

  it("refreshes messages manually by default and polls only if opted in and visible", async () => {
    const listMessages = vi.fn().mockResolvedValue({
      messages: [],
      nextCursor: null,
    });
    const api = fakeApi({
      me: vi.fn().mockResolvedValue(session),
      listChannels: vi.fn().mockResolvedValue([
        {
          id: "a",
          name: "Alpha",
          type: "chat",
          status: "active",
          retentionCount: 30,
          maxPayloadBytes: 65536,
          encrypted: false,
          createdAt: "2026-12-01T00:00:00Z",
        },
      ]),
      listMessages,
    });
    window.history.pushState({}, "", "/messages?channel=a");
    render(<App api={api} />);
    await screen.findByText("No messages");

    vi.useFakeTimers();
    const visibility = vi.spyOn(document, "visibilityState", "get");
    try {
      visibility.mockReturnValue("visible");
      const advance = () => act(() => vi.advanceTimersByTimeAsync(5000));
      const autoRefresh = screen.getByRole("checkbox", {
        name: /auto-refresh/i,
      });
      expect(autoRefresh).not.toBeChecked();
      await advance();
      expect(listMessages).toHaveBeenCalledTimes(1);

      visibility.mockReturnValue("hidden");
      fireEvent.click(autoRefresh);
      await advance();
      expect(listMessages).toHaveBeenCalledTimes(1);

      visibility.mockReturnValue("visible");
      await advance();
      expect(listMessages).toHaveBeenCalledTimes(2);

      fireEvent.click(autoRefresh);
      await advance();
      expect(listMessages).toHaveBeenCalledTimes(2);
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
      });
      expect(listMessages).toHaveBeenCalledTimes(3);
    } finally {
      visibility.mockRestore();
      vi.useRealTimers();
    }
  });

  it("lists security events, filters them and pages back through older ones", async () => {
    const audit = (id: string, action: string, ip: string) => ({
      id,
      cursor: id,
      replyTo: null,
      occurredAt: "2026-12-12T10:00:00Z",
      action,
      actorType: "anonymous" as const,
      actorId: null,
      actorLabel: null,
      targetType: null,
      targetId: null,
      targetLabel: null,
      ip,
      details: { reason: "bad_password" },
    });
    const listAuditEvents = vi.fn(
      (query?: { before?: string; action?: string }) =>
        Promise.resolve(
          query?.before
            ? {
                events: [audit("1", "account.login.failed", "10.0.0.2")],
                nextCursor: null,
              }
            : {
                events: [audit("2", "account.login.failed", "10.0.0.1")],
                nextCursor: "2",
              },
        ),
    );
    const api = fakeApi({
      me: vi.fn(() => Promise.resolve(session)),
      listAuditEvents,
    });
    window.history.pushState({}, "", "/security");
    render(<App api={api} />);

    expect(await screen.findByText("10.0.0.1")).toBeVisible();
    expect(screen.getByText("Sign-in failed")).toBeVisible();
    expect(screen.getByText("wrong password")).toBeVisible();

    await userEvent.click(
      screen.getByRole("button", { name: "Load older events" }),
    );
    expect(await screen.findByText("10.0.0.2")).toBeVisible();
    expect(screen.getByText("10.0.0.1")).toBeVisible();
    expect(listAuditEvents).toHaveBeenLastCalledWith({
      limit: 50,
      before: "2",
    });

    await userEvent.selectOptions(screen.getByLabelText("Show"), "failed");
    await waitFor(() =>
      expect(listAuditEvents).toHaveBeenLastCalledWith({
        action: "account.login.failed",
        limit: 50,
      }),
    );
  });

  it("flags recent failed sign-ins on the overview but not old ones", async () => {
    const failure = (occurredAt: string) => ({
      id: occurredAt,
      cursor: "1",
      occurredAt,
      action: "account.login.failed",
      actorType: "anonymous" as const,
      actorId: null,
      actorLabel: null,
      targetType: null,
      targetId: null,
      targetLabel: null,
      ip: null,
      details: {},
    });
    const recent = new Date(Date.now() - 3_600_000).toISOString();
    const api = fakeApi({
      me: vi.fn(() => Promise.resolve(session)),
      listAuditEvents: vi.fn(() =>
        Promise.resolve({
          events: [failure(recent), failure("2020-01-01T00:00:00Z")],
          nextCursor: null,
        }),
      ),
    });
    render(<App api={api} />);

    const card = (await screen.findByText("Failed sign-ins")).closest(
      "div",
    )!.parentElement!;
    expect(card).toHaveTextContent("1 in the last 24 hours");
    expect(screen.getByRole("link", { name: "Review" })).toHaveAttribute(
      "href",
      "/security?filter=failed",
    );
  });
});
