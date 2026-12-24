import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, type HubApi } from "../api/client";
import { App } from "../App";
import { fakeApi } from "../test/fakeApi";

const session = {
  account: { id: "a1", username: "jo.doe", role: "user" as const },
  csrfToken: "csrf-1",
};

function setup(path: string, overrides: Partial<HubApi> = {}, signup = true) {
  window.history.pushState({}, "", path);
  const api = fakeApi({
    me: vi.fn(() =>
      Promise.reject(new ApiError(401, "Authentication required.")),
    ),
    publicConfig: vi.fn(() =>
      Promise.resolve({
        signupEnabled: true,
        readOnly: false,
        notice: "",
        googleSignIn: true,
        googleSignup: signup,
      }),
    ),
    ...overrides,
  });
  render(<App api={api} />);
  return api;
}
const button = () =>
  screen.findByRole("link", { name: "Continue with Google" });

beforeEach(() => window.sessionStorage.clear());

describe("the Google button", () => {
  it("is on the sign-in page and leads to the server", async () => {
    setup("/login");
    expect(await button()).toHaveAttribute("href", "/api/v1/auth/google/start");
    expect(screen.getByText(/New here\? Continue with Google/)).toBeVisible();
  });

  it("stays for members when new people need an invitation", async () => {
    setup("/login", {}, false);
    await button();
    expect(screen.queryByText(/New here/)).toBeNull();
  });

  it("is absent when the server has no Google sign-in", async () => {
    const api = setup("/login", {
      publicConfig: fakeApi().publicConfig,
    });
    await screen.findByRole("button", { name: "Sign in" });
    await waitFor(() => expect(api.publicConfig).toHaveBeenCalled());
    expect(screen.queryByRole("link", { name: /Google/ })).toBeNull();
  });

  it("offers a way on when a sign-up link has no invitation", async () => {
    setup("/signup");
    expect(await button()).toBeVisible();
  });

  it("says once why Google sent the person back", async () => {
    setup("/login?google=cancelled");
    expect(await screen.findByRole("alert")).toHaveTextContent(/cancelled/);
    // An effect cleans the address, a moment after the text is there.
    await waitFor(() => expect(window.location.search).toBe(""));
  });

  it("keeps a channel invitation for the way back", async () => {
    const previewInvite = vi.fn(() =>
      Promise.resolve({
        channelName: "Team chat",
        channelType: "chat" as const,
        audience: "account" as const,
        role: "member" as const,
        requireApproval: false,
        history: "all" as const,
        invitedBy: "alice",
      }),
    );
    setup("/join#secret-token", { previewInvite });
    const link = await button();
    expect(link).toHaveAttribute("href", "/api/v1/auth/google/start?next=join");
    // jsdom can't leave the page; only the click matters here.
    link.addEventListener("click", (event) => event.preventDefault());
    await userEvent.click(link);
    document.body.innerHTML = "";

    setup("/join", { previewInvite, me: vi.fn().mockResolvedValue(session) });
    await screen.findByRole("button", { name: "Join channel" });
    expect(previewInvite).toHaveBeenLastCalledWith("secret-token");
    expect(window.sessionStorage.getItem("linkwell.joinInvite")).toBeNull();
  });
});

describe("picking a username after Google", () => {
  const info = (name: string) =>
    vi.fn(() => Promise.resolve({ suggestedUsername: name }));

  it("suggests one, shows a refusal, then signs in", async () => {
    const googleSignup = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(400, "Username is already taken."))
      .mockResolvedValue(session);
    const api = setup("/signup/google", {
      googleSignupInfo: info("jo"),
      googleSignup,
    });
    const field = await screen.findByLabelText("Username");
    expect(field).toHaveValue("jo");
    const create = screen.getByRole("button", { name: "Create account" });
    await userEvent.click(create);
    expect(await screen.findByRole("alert")).toHaveTextContent(/taken/);

    await userEvent.type(field, ".doe");
    await userEvent.click(create);
    await waitFor(() => expect(window.location.pathname).toBe("/overview"));
    expect(googleSignup).toHaveBeenLastCalledWith("jo.doe");
    expect(api.setCsrfToken).toHaveBeenCalledWith("csrf-1");
  });

  it("starts over when the sign-up has expired", async () => {
    setup("/signup/google?next=join", {
      googleSignupInfo: vi.fn(() =>
        Promise.reject(new ApiError(400, "expired")),
      ),
    });
    await screen.findByRole("heading", { name: "Start again" });
    expect(await button()).toHaveAttribute(
      "href",
      "/api/v1/auth/google/start?next=join",
    );
  });
});
