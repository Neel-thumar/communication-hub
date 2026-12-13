import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { ApiError, type HubApi } from "../api/client";
import { AuthProvider } from "../lib/auth";
import { ToastProvider } from "../lib/toast";
import { fakeApi } from "../test/fakeApi";
import { AccessPage } from "./AccessPage";
import { ChannelsPage } from "./ChannelsPage";
import { CredentialsPage } from "./CredentialsPage";
import { DevicesPage } from "./DevicesPage";

const now = Date.now();
const iso = (days: number) => new Date(now + days * 86_400_000).toISOString();

const laptop = {
  id: "d1",
  name: "Laptop",
  status: "active" as const,
  createdAt: iso(-10),
};
const phone = {
  id: "d2",
  name: "Old phone",
  status: "disabled" as const,
  createdAt: iso(-10),
};
const general = {
  id: "c1",
  type: "chat" as const,
  name: "General",
  status: "active" as const,
  retentionCount: 30,
  maxPayloadBytes: 65536,
  encrypted: false,
  createdAt: iso(-10),
};
const alerts = { ...general, id: "c2", name: "Alerts", type: "json" as const };
const token = {
  id: "t1",
  deviceId: "d1",
  scopes: ["channel:read"],
  allowedChannelIds: [],
  label: "Kitchen Pi",
  createdAt: iso(-5),
  expiresAt: iso(60),
  revokedAt: null,
  lastUsedAt: null,
};

function setup(overrides: Partial<HubApi> = {}) {
  const api = fakeApi({
    listDevices: vi.fn(() => Promise.resolve([laptop, phone])),
    listChannels: vi.fn(() => Promise.resolve([general, alerts])),
    listCredentials: vi.fn(() => Promise.resolve([token])),
    listAssignments: vi.fn(() =>
      Promise.resolve([{ deviceId: "d1", channelId: "c1", assignedAt: "" }]),
    ),
    ...overrides,
  });
  return api;
}

function renderPage(page: React.ReactNode, api: HubApi) {
  return render(
    <MemoryRouter>
      <AuthProvider api={api}>
        <ToastProvider>{page}</ToastProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("Access matrix", () => {
  it("shows current assignments and toggles one optimistically", async () => {
    const assignChannel = vi.fn(() => Promise.resolve());
    const unassignChannel = vi.fn(() => Promise.resolve());
    renderPage(<AccessPage />, setup({ assignChannel, unassignChannel }));

    const has = await screen.findByRole("checkbox", {
      name: "Laptop can use General",
    });
    expect(has).toBeChecked();
    const none = screen.getByRole("checkbox", {
      name: "Laptop can use Alerts",
    });
    expect(none).not.toBeChecked();

    await userEvent.click(none);
    expect(none).toBeChecked();
    expect(assignChannel).toHaveBeenCalledWith("d1", "c2");
    expect(await screen.findByText(/can now use “Alerts”/)).toBeVisible();

    await userEvent.click(has);
    expect(unassignChannel).toHaveBeenCalledWith("d1", "c1");
    expect(has).not.toBeChecked();
  });

  it("rolls a cell back and says why when the server refuses", async () => {
    const assignChannel = vi.fn(() =>
      Promise.reject(new ApiError(404, "Device or channel not found.")),
    );
    renderPage(<AccessPage />, setup({ assignChannel }));
    const cell = await screen.findByRole("checkbox", {
      name: "Laptop can use Alerts",
    });
    await userEvent.click(cell);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Device or channel not found.",
    );
    await waitFor(() => expect(cell).not.toBeChecked());
  });

  it("filters rows and columns by name", async () => {
    renderPage(<AccessPage />, setup());
    await screen.findByRole("checkbox", { name: "Laptop can use General" });
    await userEvent.type(
      screen.getByLabelText("Filter devices and channels"),
      "alerts",
    );
    expect(
      screen.queryByRole("checkbox", { name: /can use General/ }),
    ).toBeNull();
    expect(
      screen.getByRole("checkbox", { name: "Laptop can use Alerts" }),
    ).toBeVisible();
  });
});

describe("Devices", () => {
  it("renames, disables, and edits a device's channels from its panel", async () => {
    const updateDevice = vi.fn((_id: string, change: object) =>
      Promise.resolve({ ...laptop, ...change }),
    );
    const assignChannel = vi.fn(() => Promise.resolve());
    const unassignChannel = vi.fn(() => Promise.resolve());
    renderPage(
      <DevicesPage />,
      setup({ updateDevice, assignChannel, unassignChannel }),
    );

    await userEvent.click(
      await screen.findByRole("button", { name: "Manage Laptop" }),
    );
    const panel = within(await screen.findByRole("dialog"));

    const name = panel.getByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "Work laptop");
    await userEvent.click(panel.getByRole("button", { name: "Save name" }));
    expect(updateDevice).toHaveBeenCalledWith("d1", { name: "Work laptop" });

    await userEvent.click(
      panel.getByRole("button", { name: "Disable device" }),
    );
    expect(updateDevice).toHaveBeenCalledWith("d1", { status: "disabled" });

    await userEvent.selectOptions(panel.getByLabelText("Add channel"), "c2");
    expect(assignChannel).toHaveBeenCalledWith("d1", "c2");
    await userEvent.click(
      panel.getByRole("button", { name: "Remove General" }),
    );
    expect(unassignChannel).toHaveBeenCalledWith("d1", "c1");

    expect(panel.getByText("Kitchen Pi")).toBeVisible();
    expect(panel.getByText(/All the device's channels \(1\)/)).toBeVisible();
  });

  it("can re-enable a disabled device and filters by search", async () => {
    const updateDevice = vi.fn((_id: string, change: object) =>
      Promise.resolve({ ...phone, ...change }),
    );
    renderPage(<DevicesPage />, setup({ updateDevice }));
    await screen.findByText("Laptop");
    await userEvent.type(screen.getByLabelText("Search devices"), "phone");
    expect(screen.queryByText("Laptop")).toBeNull();

    await userEvent.click(
      screen.getByRole("button", { name: "Manage Old phone" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Enable device" }),
    );
    expect(updateDevice).toHaveBeenCalledWith("d2", { status: "active" });
  });
});

describe("Channels", () => {
  it("edits settings and members from the channel panel", async () => {
    const updateChannel = vi.fn((_id: string, change: object) =>
      Promise.resolve({ ...general, ...change }),
    );
    const assignChannel = vi.fn(() => Promise.resolve());
    const unassignChannel = vi.fn(() => Promise.resolve());
    renderPage(
      <ChannelsPage />,
      setup({ updateChannel, assignChannel, unassignChannel }),
    );

    await userEvent.click(
      await screen.findByRole("button", { name: "Manage General" }),
    );
    const panel = within(await screen.findByRole("dialog"));
    expect(panel.getByText(/Chat \(fixed\)/)).toBeVisible();

    const keep = panel.getByLabelText(/Messages to keep/);
    await userEvent.clear(keep);
    await userEvent.type(keep, "50");
    await userEvent.click(panel.getByRole("button", { name: "Save changes" }));
    expect(updateChannel).toHaveBeenCalledWith("c1", { retentionCount: 50 });

    await userEvent.click(
      panel.getByRole("button", { name: "Disable channel" }),
    );
    expect(updateChannel).toHaveBeenCalledWith("c1", { status: "disabled" });

    await userEvent.click(panel.getByRole("button", { name: "Remove Laptop" }));
    expect(unassignChannel).toHaveBeenCalledWith("d1", "c1");
    // The only other device is disabled, so nothing is offered to add.
    expect(panel.queryByLabelText("Add device")).toBeNull();
  });
});

describe("Credentials", () => {
  it("edits only what changed: label, permissions, narrowing and renewal", async () => {
    const updateCredential = vi.fn(() => Promise.resolve(token));
    renderPage(<CredentialsPage />, setup({ updateCredential }));

    expect(await screen.findByText("Kitchen Pi")).toBeVisible();
    expect(screen.getByText(/All the device's channels \(1\)/)).toBeVisible();
    await userEvent.click(
      screen.getByRole("button", { name: "Edit credential for Laptop" }),
    );

    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("button", { name: "Save changes" })).toBeDisabled();

    const label = dialog.getByLabelText("Label");
    await userEvent.clear(label);
    await userEvent.type(label, "Garage Pi");
    await userEvent.click(dialog.getByLabelText(/Publish messages/));
    await userEvent.click(dialog.getByLabelText(/Only some of them/));
    await userEvent.click(dialog.getByLabelText("General"));
    await userEvent.selectOptions(
      dialog.getByLabelText("Renew lifetime"),
      "30",
    );
    await userEvent.click(dialog.getByRole("button", { name: "Save changes" }));

    expect(updateCredential).toHaveBeenCalledWith("t1", {
      label: "Garage Pi",
      scopes: ["channel:read", "channel:publish"],
      allowedChannelIds: ["c1"],
      ttlDays: 30,
    });
  });

  it("clears a label with null and offers only the device's assigned channels", async () => {
    const updateCredential = vi.fn(() => Promise.resolve(token));
    renderPage(<CredentialsPage />, setup({ updateCredential }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Edit credential for Laptop" }),
    );
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(dialog.getByLabelText(/Only some of them/));
    expect(dialog.queryByLabelText("Alerts")).toBeNull();
    await userEvent.click(dialog.getByLabelText(/All the device's channels/));
    await userEvent.clear(dialog.getByLabelText("Label"));
    await userEvent.click(dialog.getByRole("button", { name: "Save changes" }));
    expect(updateCredential).toHaveBeenCalledWith("t1", { label: null });
  });
});
