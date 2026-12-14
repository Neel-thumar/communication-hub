import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api/client";
import { App } from "./App";
import { fakeApi } from "./test/fakeApi";

const admin = {
  account: { id: "a1", username: "neel", role: "admin" as const },
  csrfToken: "c1",
};
const user = {
  account: { id: "u1", username: "alice", role: "user" as const },
  csrfToken: "c2",
};

beforeEach(() => {
  window.history.pushState({}, "", "/overview");
});

const link = (overrides = {}) => ({
  id: "l1",
  label: "Bob",
  maxUses: 3,
  useCount: 1,
  createdAt: "2026-12-10T00:00:00Z",
  expiresAt: "2099-01-01T00:00:00Z",
  revokedAt: null,
  ...overrides,
});

describe("navigation by role", () => {
  it("gives an admin only platform pages, never devices or chats", async () => {
    const api = fakeApi({
      me: vi.fn().mockResolvedValue(admin),
      platformStats: vi.fn(() => new Promise<never>(() => {})),
    });
    render(<App api={api} />);
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(window.location.pathname).toBe("/dashboard");
    const nav = screen.getByRole("navigation", { name: "Main" });
    for (const name of [
      "Dashboard",
      "Users",
      "Settings",
      "Audit trail",
      "System",
    ]) {
      expect(within(nav).getByRole("link", { name })).toBeVisible();
    }
    for (const name of [
      "Devices",
      "Channels",
      "Credentials",
      "Messages",
      "Overview",
    ]) {
      expect(within(nav).queryByRole("link", { name })).toBeNull();
    }
    expect(api.listDevices).not.toHaveBeenCalled();
  });

  it.each(["/overview", "/devices", "/channels"])(
    "sends an admin who opens %s to the dashboard",
    async (path) => {
      window.history.pushState({}, "", path);
      const api = fakeApi({
        me: vi.fn().mockResolvedValue(admin),
        platformStats: vi.fn(() => new Promise<never>(() => {})),
      });
      render(<App api={api} />);
      await screen.findByRole("heading", { name: "Dashboard" });
      expect(window.location.pathname).toBe("/dashboard");
      expect(api.listDevices).not.toHaveBeenCalled();
    },
  );

  it("hides the admin pages from a user and never calls admin-only endpoints", async () => {
    const api = fakeApi({ me: vi.fn().mockResolvedValue(user) });
    render(<App api={api} />);
    await screen.findByRole("heading", { name: /Welcome back, alice/ });
    const nav = screen.getByRole("navigation", { name: "Main" });
    for (const name of [
      "Dashboard",
      "Users",
      "Settings",
      "Audit trail",
      "System",
    ]) {
      expect(within(nav).queryByRole("link", { name })).toBeNull();
    }
    expect(within(nav).getByRole("link", { name: "Devices" })).toBeVisible();
    expect(api.listAuditEvents).not.toHaveBeenCalled();
    expect(api.operations).not.toHaveBeenCalled();
    expect(api.platformStats).not.toHaveBeenCalled();
  });

  it.each(["/people", "/security", "/operations", "/dashboard", "/settings"])(
    "sends a user who opens %s to the overview",
    async (path) => {
      window.history.pushState({}, "", path);
      const api = fakeApi({ me: vi.fn().mockResolvedValue(user) });
      render(<App api={api} />);
      await screen.findByRole("heading", { name: /Welcome back, alice/ });
      expect(window.location.pathname).toBe("/overview");
      expect(api.listAccounts).not.toHaveBeenCalled();
    },
  );
});

describe("People page", () => {
  it("shows a new invitation link once and asks before revoking", async () => {
    const createSignupLink = vi.fn(() =>
      Promise.resolve({ link: link(), token: "tok123" }),
    );
    const revokeSignupLink = vi.fn(() => Promise.resolve());
    const listSignupLinks = vi.fn(() => Promise.resolve([link()]));
    const api = fakeApi({
      me: vi.fn().mockResolvedValue(admin),
      createSignupLink,
      revokeSignupLink,
      listSignupLinks,
      listAccounts: vi.fn(() =>
        Promise.resolve({
          accounts: [
            {
              id: "a1",
              username: "neel",
              role: "admin" as const,
              status: "active" as const,
              createdAt: "2026-12-01T00:00:00Z",
              maxDevices: null,
              maxChannels: null,
              deviceCount: 0,
              channelCount: 0,
            },
          ],
          defaults: { maxDevices: 50, maxChannels: 50 },
        }),
      ),
    });
    window.history.pushState({}, "", "/people");
    render(<App api={api} />);

    expect(await screen.findByText("1 / 3")).toBeVisible();
    expect(screen.getByText("active")).toBeVisible();
    expect(screen.getByText("Admin")).toBeVisible();

    await userEvent.click(
      screen.getByRole("button", { name: "Create invitation" }),
    );
    expect(createSignupLink).toHaveBeenCalledWith({ maxUses: 1, ttlDays: 7 });
    const box = await screen.findByLabelText("Invitation link");
    expect(box).toHaveValue(`${window.location.origin}/signup#tok123`);
    expect(screen.getByText(/shown only once/)).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByLabelText("Invitation link")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Revoke" }));
    expect(revokeSignupLink).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Revoke invitation" }),
    );
    await waitFor(() => expect(revokeSignupLink).toHaveBeenCalledWith("l1"));
  });

  it("labels expired, used up and revoked invitations without a Revoke button", async () => {
    const api = fakeApi({
      me: vi.fn().mockResolvedValue(admin),
      listSignupLinks: vi.fn(() =>
        Promise.resolve([
          link({ id: "1", label: "A", expiresAt: "2020-01-01T00:00:00Z" }),
          link({ id: "2", label: "B", useCount: 3 }),
          link({ id: "3", label: "C", revokedAt: "2026-12-11T00:00:00Z" }),
        ]),
      ),
    });
    window.history.pushState({}, "", "/people");
    render(<App api={api} />);
    expect(await screen.findByText("expired")).toBeVisible();
    expect(screen.getByText("used up")).toBeVisible();
    expect(screen.getByText("revoked")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Revoke" })).toBeNull();
  });
});

describe("signup page", () => {
  const anonymous = () =>
    vi.fn(() => Promise.reject(new ApiError(401, "Authentication required.")));

  async function fill(username: string, password: string, repeat: string) {
    await userEvent.type(screen.getByLabelText("Username"), username);
    await userEvent.type(screen.getByLabelText("Password"), password);
    await userEvent.type(screen.getByLabelText("Repeat password"), repeat);
    await userEvent.click(
      screen.getByRole("button", { name: "Create account" }),
    );
  }

  it("reads the token from the hash, clears it, and signs in on success", async () => {
    window.history.pushState({}, "", "/signup#tok-abc");
    const signup = vi.fn(() => Promise.resolve(user));
    const api = fakeApi({ me: anonymous(), signup });
    render(<App api={api} />);

    expect(window.location.hash).toBe("");
    await screen.findByRole("heading", { name: "Create your account" });
    await fill("alice", "a long password!", "a long password!");

    await screen.findByRole("heading", { name: /Welcome back, alice/ });
    expect(signup).toHaveBeenCalledWith("tok-abc", "alice", "a long password!");
    expect(api.setCsrfToken).toHaveBeenCalledWith("c2");
    expect(window.location.pathname).toBe("/overview");
  });

  it("checks the form before calling the server", async () => {
    window.history.pushState({}, "", "/signup#tok");
    const signup = vi.fn();
    render(<App api={fakeApi({ me: anonymous(), signup })} />);
    await screen.findByRole("heading", { name: "Create your account" });
    await fill("alice", "a long password!", "different password");
    expect(await screen.findByRole("alert")).toHaveTextContent(/don't match/);
    expect(signup).not.toHaveBeenCalled();
  });

  it("shows the server's error and keeps the form", async () => {
    window.history.pushState({}, "", "/signup#tok");
    const signup = vi.fn(() =>
      Promise.reject(new ApiError(400, "This invitation is not valid.")),
    );
    render(<App api={fakeApi({ me: anonymous(), signup })} />);
    await screen.findByRole("heading", { name: "Create your account" });
    await fill("alice", "a long password!", "a long password!");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This invitation is not valid.",
    );
    expect(screen.getByLabelText("Username")).toHaveValue("alice");
  });

  it("asks for a new link when the hash is empty", async () => {
    window.history.pushState({}, "", "/signup");
    render(<App api={fakeApi({ me: anonymous() })} />);
    expect(
      await screen.findByText(/Ask the person who invited you/),
    ).toBeVisible();
    expect(screen.queryByLabelText("Username")).toBeNull();
  });
});

describe("one sign-in page", () => {
  it("/login shows the account form plus links to device and token chat", async () => {
    window.history.pushState({}, "", "/login");
    const api = fakeApi({
      me: vi.fn(() =>
        Promise.reject(new ApiError(401, "Authentication required.")),
      ),
    });
    render(<App api={api} />);
    await screen.findByLabelText("Username");
    expect(
      screen.getByRole("link", { name: /Sign in as a device/ }),
    ).toHaveAttribute("href", "/linkwell-chat");
    expect(
      screen.getByRole("link", { name: /Join a chat with a token/ }),
    ).toHaveAttribute("href", "/linkwell-chat/new");
  });

  it("/login sends a signed-in account to the console", async () => {
    window.history.pushState({}, "", "/login");
    render(<App api={fakeApi({ me: vi.fn().mockResolvedValue(user) })} />);
    await screen.findByRole("heading", { name: /Welcome back, alice/ });
    expect(window.location.pathname).toBe("/overview");
  });
});
