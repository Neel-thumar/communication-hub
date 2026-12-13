import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, type HubApi } from "../api/client";
import { App } from "../App";
import { fakeApi } from "../test/fakeApi";

const session = {
  account: { id: "a1", username: "neel", role: "user" as const },
  csrfToken: "csrf-1",
};
const preview = {
  channelName: "Team chat",
  channelType: "chat" as const,
  audience: "account" as const,
  role: "member" as const,
  requireApproval: false,
  history: "from_join" as const,
  invitedBy: "alice",
};

function setup(overrides: Partial<HubApi> = {}, signedIn = true) {
  window.history.pushState({}, "", "/join#secret-token");
  const api = fakeApi({
    me: vi.fn(() =>
      signedIn
        ? Promise.resolve(session)
        : Promise.reject(new ApiError(401, "Authentication required.")),
    ),
    previewInvite: vi.fn(() => Promise.resolve(preview)),
    ...overrides,
  });
  render(<App api={api} />);
  return api;
}

beforeEach(() => window.sessionStorage.clear());
afterEach(() => vi.useRealTimers());

describe("the join page", () => {
  it("previews the invitation, clears the hash and joins when signed in", async () => {
    const api = setup({
      acceptInvite: vi.fn(() =>
        Promise.resolve({ status: "joined" as const, channelId: "c1" }),
      ),
      listChannels: vi.fn(() => Promise.resolve([])),
    });
    await screen.findByText("Team chat");
    expect(window.location.hash).toBe("");
    expect(api.previewInvite).toHaveBeenCalledWith("secret-token");
    expect(screen.getByText(/Invited by alice/)).toBeInTheDocument();
    expect(screen.getByText(/can read and send messages/)).toBeInTheDocument();
    expect(screen.getByText(/Older messages are hidden/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Join channel" }));
    expect(api.acceptInvite).toHaveBeenCalledWith("secret-token");
    await waitFor(() => expect(window.location.pathname).toBe("/channels"));
    expect(
      await screen.findByText(/You joined “Team chat”/),
    ).toBeInTheDocument();
  });

  it("explains an invalid link", async () => {
    setup({
      previewInvite: vi.fn(() =>
        Promise.reject(new ApiError(400, "This invitation is not valid.")),
      ),
    });
    expect(
      await screen.findByText("This invitation link doesn't work."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Join channel" })).toBeNull();
  });

  it("says when approval is needed and waits", async () => {
    setup({
      previewInvite: vi.fn(() =>
        Promise.resolve({ ...preview, requireApproval: true }),
      ),
      acceptInvite: vi.fn(() =>
        Promise.resolve({ status: "pending" as const, channelId: "c1" }),
      ),
    });
    await screen.findByText(/must approve your request/);
    await userEvent.click(screen.getByRole("button", { name: "Join channel" }));
    expect(
      await screen.findByText("Waiting for the owner's approval."),
    ).toBeInTheDocument();
  });

  it("is friendly to people who are already members", async () => {
    setup({
      acceptInvite: vi.fn(() =>
        Promise.resolve({ status: "already_member" as const, channelId: "c1" }),
      ),
    });
    await userEvent.click(
      await screen.findByRole("button", { name: "Join channel" }),
    );
    expect(await screen.findByText(/already a member/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to your channels" }),
    ).toHaveAttribute("href", "/channels");
  });

  it("shows a sign-in form for account links and joins after signing in", async () => {
    const api = setup(
      {
        login: vi.fn(() => Promise.resolve(session)),
      },
      false,
    );
    await screen.findByText("Team chat");
    expect(
      screen.getByText(/Ask an admin for a signup link/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Join channel" })).toBeNull();
    await userEvent.type(screen.getByLabelText("Username"), "neel");
    await userEvent.type(screen.getByLabelText("Password"), "a long password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByRole("button", { name: "Join channel" }),
    ).toBeInTheDocument();
    expect(api.login).toHaveBeenCalledWith("neel", "a long password");
  });

  it("lets a guest join and shows the token once", async () => {
    const api = setup(
      {
        previewInvite: vi.fn(() =>
          Promise.resolve({ ...preview, audience: "anyone" as const }),
        ),
        joinAsGuest: vi.fn(() =>
          Promise.resolve({
            status: "joined" as const,
            channelId: "c1",
            guestId: "g1",
            deviceId: "d1",
            displayName: "Bo",
            token: "guest-token-xyz",
          }),
        ),
      },
      false,
    );
    await userEvent.type(await screen.findByLabelText("Your name"), "Bo");
    await userEvent.click(
      screen.getByRole("button", { name: "Join as guest" }),
    );
    expect(api.joinAsGuest).toHaveBeenCalledWith("secret-token", "Bo");
    expect(await screen.findByLabelText("Guest token")).toHaveValue(
      "guest-token-xyz",
    );
    expect(screen.getByText(/shown only once/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open the chat page" }),
    ).toHaveAttribute("href", "/linkwell-chat#name=Bo&token=guest-token-xyz");
    expect(window.sessionStorage.length).toBe(0);
  });

  it("polls a waiting guest every 5 seconds until approved", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const guestStatus = vi
      .fn()
      .mockResolvedValueOnce({ status: "pending" })
      .mockResolvedValueOnce({
        status: "joined",
        channelId: "c1",
        guestId: "g1",
        deviceId: "d1",
        displayName: "Bo",
        token: "approved-token",
      });
    setup(
      {
        previewInvite: vi.fn(() =>
          Promise.resolve({
            ...preview,
            audience: "anyone" as const,
            requireApproval: true,
          }),
        ),
        joinAsGuest: vi.fn(() =>
          Promise.resolve({
            status: "pending" as const,
            requestToken: "req-1",
          }),
        ),
        guestStatus,
      },
      false,
    );
    await userEvent.type(await screen.findByLabelText("Your name"), "Bo");
    await userEvent.click(
      screen.getByRole("button", { name: "Join as guest" }),
    );
    await screen.findByText("Request sent, waiting for approval.");
    expect(window.sessionStorage.getItem("linkwell.guestRequest")).toBe(
      "req-1",
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(guestStatus).toHaveBeenCalledWith("req-1");
    await userEvent.click(screen.getByRole("button", { name: "Check now" }));
    expect(await screen.findByLabelText("Guest token")).toHaveValue(
      "approved-token",
    );
    expect(window.sessionStorage.getItem("linkwell.guestRequest")).toBeNull();
  });

  it("tells a guest when the request was denied", async () => {
    setup(
      {
        previewInvite: vi.fn(() =>
          Promise.resolve({
            ...preview,
            audience: "anyone" as const,
            requireApproval: true,
          }),
        ),
        joinAsGuest: vi.fn(() =>
          Promise.resolve({
            status: "pending" as const,
            requestToken: "req-1",
          }),
        ),
        guestStatus: vi.fn(() =>
          Promise.resolve({ status: "denied" as const }),
        ),
      },
      false,
    );
    await userEvent.type(await screen.findByLabelText("Your name"), "Bo");
    await userEvent.click(
      screen.getByRole("button", { name: "Join as guest" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Check now" }),
    );
    expect(
      await screen.findByText("Your request was declined."),
    ).toBeInTheDocument();
  });
});
