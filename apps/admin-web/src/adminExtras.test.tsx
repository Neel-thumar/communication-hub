import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminAccountDto, ReportDto } from "./api/client";
import { App } from "./App";
import { fakeApi } from "./test/fakeApi";

const admin = {
  account: { id: "a1", username: "neel", role: "admin" as const },
  csrfToken: "c1",
};
const person = (extra: Partial<AdminAccountDto> = {}): AdminAccountDto => ({
  id: "u1",
  username: "alice",
  role: "user",
  status: "active",
  createdAt: "2026-12-01T00:00:00Z",
  maxDevices: null,
  maxChannels: 5,
  deviceCount: 3,
  channelCount: 2,
  ...extra,
});
const defaults = { maxDevices: 50, maxChannels: 50 };
const adminRow = person({
  id: "a1",
  username: "neel",
  role: "admin",
  deviceCount: 0,
  channelCount: 0,
  maxChannels: null,
});

beforeEach(() => window.history.pushState({}, "", "/people"));

function setup(overrides: Parameters<typeof fakeApi>[0] = {}, row = person()) {
  const api = fakeApi({
    me: vi.fn().mockResolvedValue(admin),
    listSignupLinks: vi.fn(() => Promise.resolve([])),
    listAccounts: vi.fn(() =>
      Promise.resolve({ accounts: [row, adminRow], defaults }),
    ),
    ...overrides,
  });
  render(<App api={api} />);
  return api;
}

describe("account management", () => {
  it("shows usage against limits and leaves admins to the command line", async () => {
    setup();
    const row = (await screen.findByText("alice")).closest("tr")!;
    expect(within(row).getByText("3 / 50")).toBeVisible();
    expect(within(row).getByText("2 / 5 (custom)")).toBeVisible();
    // The admin row (the signed-in person) has no actions at all.
    expect(screen.getAllByText("Command line only")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Delete" })).toHaveLength(1);
  });

  it("saves limits, with an empty box meaning the default", async () => {
    const updateAccount = vi.fn(() => Promise.resolve(person()));
    setup({ updateAccount });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Limits" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText("Devices"), "7");
    await user.clear(dialog.getByLabelText("Channels"));
    await user.click(dialog.getByRole("button", { name: "Save limits" }));
    await waitFor(() =>
      expect(updateAccount).toHaveBeenCalledWith("u1", {
        maxDevices: 7,
        maxChannels: null,
      }),
    );
  });

  it("suspends only after confirmation and reactivates in one click", async () => {
    const updateAccount = vi.fn(() => Promise.resolve(person()));
    setup({ updateAccount });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Suspend" }));
    expect(updateAccount).not.toHaveBeenCalled();
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Suspend",
      }),
    );
    await waitFor(() =>
      expect(updateAccount).toHaveBeenCalledWith("u1", { status: "disabled" }),
    );
  });

  it("offers Reactivate for a suspended account", async () => {
    const updateAccount = vi.fn(() => Promise.resolve(person()));
    setup({ updateAccount }, person({ status: "disabled" }));
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Reactivate" }));
    await waitFor(() =>
      expect(updateAccount).toHaveBeenCalledWith("u1", { status: "active" }),
    );
  });

  it("deleting needs the username typed exactly", async () => {
    const deleteAccount = vi.fn(() => Promise.resolve());
    setup({ deleteAccount });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText(/3\s+devices/)).toBeVisible();
    await user.type(dialog.getByLabelText(/Type alice/), "alic");
    await user.click(dialog.getByRole("button", { name: "Delete account" }));
    expect(await dialog.findByText(/Type the username exactly/)).toBeVisible();
    expect(deleteAccount).not.toHaveBeenCalled();
    await user.type(dialog.getByLabelText(/Type alice/), "e");
    await user.click(dialog.getByRole("button", { name: "Delete account" }));
    await waitFor(() => expect(deleteAccount).toHaveBeenCalledWith("u1"));
  });

  it("shows a reset link once", async () => {
    const createResetLink = vi.fn(() =>
      Promise.resolve({
        token: "hubr_abc.def",
        expiresAt: "2099-01-01T00:00:00Z",
        username: "alice",
      }),
    );
    setup({ createResetLink });
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Reset password" }),
    );
    await user.click(screen.getByRole("button", { name: "Create reset link" }));
    const input = await screen.findByLabelText("Password reset link");
    expect(input).toHaveValue(`${window.location.origin}/reset#hubr_abc.def`);
    expect(screen.getByText(/shown only once/)).toBeVisible();
  });
});

describe("channel reports", () => {
  const report = (extra: Partial<ReportDto> = {}): ReportDto => ({
    id: "r1",
    channelId: "c0ffee00-0000-4000-8000-000000000000",
    ownerUsername: "alice",
    memberCount: 3,
    messageCount: 40,
    reporterUsername: "bob",
    reason: "spam links",
    status: "open",
    createdAt: "2026-12-12T00:00:00Z",
    resolvedAt: null,
    ...extra,
  });

  it("lists metadata and resolves with a channel disable", async () => {
    const resolveReport = vi.fn(() => Promise.resolve(report()));
    setup({
      listReports: vi.fn(() => Promise.resolve([report()])),
      resolveReport,
    });
    expect(await screen.findByText("spam links")).toBeVisible();
    expect(screen.getByText(/40 stored messages/)).toBeVisible();
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Disable the channel" }),
    );
    await waitFor(() =>
      expect(resolveReport).toHaveBeenCalledWith("r1", "disable_channel"),
    );
  });

  it("closed reports have no actions", async () => {
    setup({
      listReports: vi.fn(() =>
        Promise.resolve([report({ status: "dismissed" })]),
      ),
    });
    expect(await screen.findByText("spam links")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
  });
});

describe("admin dashboard", () => {
  it("shows platform-wide counts, the 14-day chart and recent events", async () => {
    window.history.pushState({}, "", "/dashboard");
    const api = fakeApi({
      me: vi.fn().mockResolvedValue(admin),
      platformStats: vi.fn(() =>
        Promise.resolve({
          accounts: {
            total: 4,
            active: 3,
            suspended: 1,
            admins: 1,
            signupsLast7Days: 2,
            signupsLast30Days: 3,
            activeLast7Days: 2,
          },
          devices: { total: 9, active: 8 },
          channels: { total: 5, active: 5, encrypted: 2, chat: 4, json: 1 },
          guests: 1,
          messages: 123,
          messagesLast24h: 7,
          openReports: 1,
          openInvitations: 2,
          daily: [
            { date: "2026-12-13", signups: 1, messages: 4, signIns: 2 },
            { date: "2026-12-14", signups: 0, messages: 3, signIns: 1 },
          ],
          events24h: [{ action: "account.suspended", count: 2 }],
        }),
      ),
    });
    render(<App api={api} />);
    expect(await screen.findByText("123 stored in total")).toBeVisible();
    expect(screen.getByText(/1 suspended account/)).toBeVisible();
    expect(screen.getByText(/2 encrypted/)).toBeVisible();
    expect(screen.getByText("Account suspended")).toBeVisible();
    // The chart switches metric and keeps a table for screen readers.
    await userEvent.click(screen.getByRole("button", { name: "New accounts" }));
    expect(screen.getByText("1 in total (UTC days)")).toBeVisible();
  });
});

describe("settings page", () => {
  const setting = (over: object) => ({
    key: "signup.enabled",
    group: "access" as const,
    label: "Allow sign-ups",
    description: "Invitation links work.",
    type: "boolean" as const,
    value: true,
    default: true,
    isDefault: true,
    updatedAt: null,
    updatedBy: null,
    ...over,
  });

  it("saves only what changed and shows the stored result", async () => {
    window.history.pushState({}, "", "/settings");
    const updateSettings = vi.fn(() =>
      Promise.resolve([
        setting({
          value: false,
          isDefault: false,
          updatedAt: new Date().toISOString(),
          updatedBy: "neel",
        }),
        setting({
          key: "limits.default_devices",
          group: "limits" as const,
          label: "Default device limit",
          type: "integer" as const,
          value: 50,
          default: 50,
          min: 0,
          max: 10000,
        }),
      ]),
    );
    const api = fakeApi({
      me: vi.fn().mockResolvedValue(admin),
      listSettings: vi.fn(() =>
        Promise.resolve([
          setting({}),
          setting({
            key: "limits.default_devices",
            group: "limits" as const,
            label: "Default device limit",
            type: "integer" as const,
            value: 50,
            default: 50,
            min: 0,
            max: 10000,
          }),
        ]),
      ),
      updateSettings,
    });
    render(<App api={api} />);
    const save = await screen.findByRole("button", { name: "Save" });
    expect(save).toBeDisabled();

    await userEvent.click(
      screen.getByRole("switch", { name: "Allow sign-ups" }),
    );
    expect(screen.getByText("Unsaved")).toBeVisible();
    await userEvent.click(
      screen.getByRole("button", { name: "Save 1 change" }),
    );

    expect(updateSettings).toHaveBeenCalledWith({ "signup.enabled": false });
    expect(await screen.findByText("Changed")).toBeVisible();
    expect(
      screen.getByRole("switch", { name: "Allow sign-ups" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("blocks an out-of-range number before it reaches the server", async () => {
    window.history.pushState({}, "", "/settings");
    const api = fakeApi({
      me: vi.fn().mockResolvedValue(admin),
      listSettings: vi.fn(() =>
        Promise.resolve([
          setting({
            key: "limits.default_devices",
            group: "limits" as const,
            label: "Default device limit",
            type: "integer" as const,
            value: 50,
            default: 50,
            min: 0,
            max: 10000,
          }),
        ]),
      ),
    });
    render(<App api={api} />);
    const input = await screen.findByLabelText("Default device limit");
    await userEvent.clear(input);
    await userEvent.type(input, "99999");
    expect(
      screen.getByRole("button", { name: "Save 1 change" }),
    ).toBeDisabled();
  });
});

describe("reset page", () => {
  it("sets a new password from the one-time link and clears the address", async () => {
    window.history.pushState({}, "", "/reset#hubr_tok.secret");
    const resetPassword = vi.fn(() => Promise.resolve());
    const api = fakeApi({ resetPassword });
    render(<App api={api} />);
    const user = userEvent.setup();
    await user.type(
      await screen.findByLabelText("New password"),
      "a-long-enough-pw",
    );
    await user.type(
      screen.getByLabelText("Repeat password"),
      "a-long-enough-pw",
    );
    await user.click(screen.getByRole("button", { name: "Change password" }));
    await waitFor(() =>
      expect(resetPassword).toHaveBeenCalledWith(
        "hubr_tok.secret",
        "a-long-enough-pw",
      ),
    );
    expect(await screen.findByText("Password changed.")).toBeVisible();
    expect(window.location.hash).toBe("");
  });

  it("refuses mismatched or short passwords before calling the server", async () => {
    window.history.pushState({}, "", "/reset#hubr_tok.secret");
    const resetPassword = vi.fn(() => Promise.resolve());
    render(<App api={fakeApi({ resetPassword })} />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("New password"), "short");
    await user.type(screen.getByLabelText("Repeat password"), "short");
    await user.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/12 to 128/);
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it("explains a link without a code", async () => {
    window.history.pushState({}, "", "/reset");
    render(<App api={fakeApi()} />);
    expect(await screen.findByText(/missing its reset code/)).toBeVisible();
  });
});
