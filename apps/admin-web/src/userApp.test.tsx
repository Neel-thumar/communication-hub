import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChannelDto, DeviceDto, HubApi } from "./api/client";
import { App } from "./App";
import { ChatApp } from "./chat/ChatApp";
import type { ChatApi } from "./chat/chatApi";
import { fakeApi } from "./test/fakeApi";

const me = {
  account: { id: "u1", username: "alice", role: "user" as const },
  csrfToken: "c",
};
const laptop: DeviceDto = {
  id: "d1",
  name: "Kitchen Pi",
  status: "active",
  createdAt: "2026-12-01T00:00:00Z",
};
const general: ChannelDto = {
  id: "c1",
  type: "chat",
  name: "General",
  status: "active",
  retentionCount: 30,
  maxPayloadBytes: 65536,
  encrypted: false,
  createdAt: "2026-12-01T00:00:00Z",
  role: "owner",
};
const code = {
  code: "ABCD-EFGH",
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
};

function setup(path: string, overrides: Partial<HubApi> = {}) {
  window.history.pushState({}, "", path);
  const api = fakeApi({
    me: vi.fn().mockResolvedValue(me),
    listDevices: vi.fn(() => Promise.resolve([laptop])),
    listChannels: vi.fn(() => Promise.resolve([general])),
    listCredentials: vi.fn(() => Promise.resolve([])),
    listAssignments: vi.fn(() => Promise.resolve([])),
    ...overrides,
  });
  render(<App api={api} />);
  return api;
}

describe("connecting a device with a code", () => {
  it("Connect makes a code with the preset's permissions and shows it with a link", async () => {
    const createPairingCode = vi.fn(() => Promise.resolve(code));
    setup("/devices", { createPairingCode });
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Connect Kitchen Pi" }),
    );
    const dialog = within(screen.getByRole("dialog"));
    await user.click(dialog.getByRole("radio", { name: /Script or bot/ }));
    await user.click(dialog.getByRole("button", { name: "Make a code" }));
    expect(await dialog.findByLabelText("Pairing code")).toHaveTextContent(
      "ABCD-EFGH",
    );
    expect(createPairingCode).toHaveBeenCalledWith("d1", {
      scopes: ["channel:read", "channel:publish"],
      ttlDays: 30,
    });
    expect(dialog.getByLabelText("Link that uses the code")).toHaveValue(
      `${window.location.origin}/linkwell-chat#pair=ABCD-EFGH`,
    );
    expect(dialog.getByText(/within \d+ minutes?/)).toBeVisible();
    expect(
      dialog.getByRole("img", { name: /QR code that opens the pairing link/ }),
    ).toBeVisible();
  });

  it("raw tokens stay behind Advanced", async () => {
    setup("/devices", {
      createPairingCode: vi.fn(() => Promise.resolve(code)),
    });
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Connect Kitchen Pi" }),
    );
    await user.click(within(screen.getByRole("dialog")).getByText("Advanced"));
    await user.click(
      screen.getByRole("button", { name: "Issue a token instead" }),
    );
    expect(
      await screen.findByRole("dialog", { name: /credential|token/i }),
    ).toBeVisible();
  });

  it("registering offers device kinds, suggests a name, and goes on to Connect", async () => {
    const createDevice = vi.fn((name: string) =>
      Promise.resolve({ ...laptop, id: "d9", name }),
    );
    setup("/devices", { createDevice });
    const user = userEvent.setup();
    await user.click(
      (await screen.findAllByRole("button", { name: "Register device" }))[0]!,
    );
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByLabelText("Name")).toHaveValue("My phone");
    await user.click(dialog.getByRole("radio", { name: /Laptop/ }));
    expect(dialog.getByLabelText("Name")).toHaveValue("My laptop");
    await user.clear(dialog.getByLabelText("Name"));
    await user.type(dialog.getByLabelText("Name"), "Desk");
    await user.click(dialog.getByRole("radio", { name: /Tablet/ }));
    expect(dialog.getByLabelText("Name")).toHaveValue("Desk");
    await user.click(dialog.getByRole("button", { name: "Register device" }));
    await waitFor(() => expect(createDevice).toHaveBeenCalledWith("Desk"));
    expect(
      await screen.findByRole("dialog", { name: "Connect Desk" }),
    ).toBeVisible();
  });
});

describe("guided setup", () => {
  it("makes the device, a new chat and the link, then offers a code", async () => {
    const createDevice = vi.fn((name: string) =>
      Promise.resolve({ ...laptop, id: "d9", name }),
    );
    const createChannel = vi.fn(() =>
      Promise.resolve({ ...general, id: "c9", name: "Family" }),
    );
    const assignChannel = vi.fn(() => Promise.resolve());
    const createPairingCode = vi.fn(() => Promise.resolve(code));
    setup("/start", {
      listChannels: vi.fn(() => Promise.resolve([])),
      createDevice,
      createChannel,
      assignChannel,
      createPairingCode,
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("radio", { name: /Phone/ }));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.clear(screen.getByLabelText("Name of the new chat"));
    await user.type(screen.getByLabelText("Name of the new chat"), "Family");
    await user.click(screen.getByRole("button", { name: "Set it up" }));
    await waitFor(() => expect(assignChannel).toHaveBeenCalledWith("d9", "c9"));
    expect(createDevice).toHaveBeenCalledWith("My phone");
    expect(createChannel).toHaveBeenCalledWith({
      type: "chat",
      name: "Family",
    });
    await user.click(
      await screen.findByRole("button", { name: "Make a code" }),
    );
    expect(await screen.findByLabelText("Pairing code")).toHaveTextContent(
      "ABCD-EFGH",
    );
  });

  it("can use an existing chat and does not create duplicates when retried", async () => {
    const createDevice = vi.fn((name: string) =>
      Promise.resolve({ ...laptop, id: "d9", name }),
    );
    const assignChannel = vi
      .fn()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(undefined);
    const createChannel = vi.fn();
    setup("/start", { createDevice, assignChannel, createChannel });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Next" }));
    await user.selectOptions(screen.getByLabelText(/Which chat/), "c1");
    await user.click(screen.getByRole("button", { name: "Set it up" }));
    expect(await screen.findByRole("alert")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Set it up" }));
    await waitFor(() => expect(assignChannel).toHaveBeenCalledTimes(2));
    expect(createDevice).toHaveBeenCalledTimes(1);
    expect(createChannel).not.toHaveBeenCalled();
    expect(await screen.findByText(/is ready and can use/)).toBeVisible();
  });

  it("is offered from the overview", async () => {
    setup("/overview", {
      listDevices: vi.fn(() => Promise.resolve([])),
      listChannels: vi.fn(() => Promise.resolve([])),
    });
    expect(
      await screen.findByRole("link", { name: "Guided setup" }),
    ).toHaveAttribute("href", "/start");
  });
});

describe("drag a device onto a chat", () => {
  function drag(deviceName: string, channelName: string) {
    const device = screen.getByRole("rowheader", {
      name: new RegExp(deviceName),
    });
    const channel = screen.getByRole("columnheader", {
      name: new RegExp(channelName),
    });
    const data = new Map<string, string>();
    const dataTransfer = {
      setData: (k: string, v: string) => void data.set(k, v),
      getData: (k: string) => data.get(k) ?? "",
      effectAllowed: "",
    };
    fireEvent.dragStart(device, { dataTransfer });
    fireEvent.dragOver(channel, { dataTransfer });
    fireEvent.drop(channel, { dataTransfer });
  }

  it("assigns on drop, and does nothing if it is already there", async () => {
    const assignChannel = vi.fn(() => Promise.resolve());
    setup("/access", { assignChannel });
    await screen.findByRole("checkbox", { name: "Kitchen Pi can use General" });
    drag("Kitchen Pi", "General");
    await waitFor(() => expect(assignChannel).toHaveBeenCalledWith("d1", "c1"));
    expect(
      await screen.findByRole("checkbox", {
        name: "Kitchen Pi can use General",
        checked: true,
      }),
    ).toBeVisible();
    drag("Kitchen Pi", "General");
    expect(assignChannel).toHaveBeenCalledTimes(1);
  });

  it("disabled devices cannot be dragged", async () => {
    setup("/access", {
      listDevices: vi.fn(() =>
        Promise.resolve([{ ...laptop, status: "disabled" as const }]),
      ),
    });
    const head = await screen.findByRole("rowheader", { name: /Kitchen Pi/ });
    expect(head).not.toHaveAttribute("draggable", "true");
  });
});

describe("pairing in the chat page", () => {
  beforeEach(() => localStorage.clear());
  const session = (name: string) => ({
    device: { id: "dev", name, status: "active" as const, createdAt: "" },
    scopes: ["channel:read", "channel:publish"],
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    channels: [{ ...general, id: "c1", name: "Garage" }],
  });
  function chatApi(overrides: Partial<ChatApi> = {}): ChatApi {
    return {
      list: vi.fn(async () => ({ messages: [], nextCursor: null })),
      send: vi.fn(),
      me: vi.fn(async () => null),
      deviceLogin: vi.fn(async (name: string) => session(name)),
      channels: vi.fn(async () => session("My phone")),
      renameDevice: vi.fn(),
      members: vi.fn(async () => ({ members: [] })),
      pair: vi.fn(async () => ({
        deviceName: "My phone",
        token: "hubt_paired.secret",
        scopes: ["channel:read"],
        expiresAt: "2099-01-01T00:00:00Z",
      })),
      ...overrides,
    } as unknown as ChatApi;
  }

  it("a typed code signs the device in without a token ever being pasted", async () => {
    const api = chatApi();
    window.history.pushState({}, "", "/linkwell-chat");
    render(<ChatApp api={api} mode="device" />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Pairing code"), "abcd-efgh");
    await user.click(screen.getByRole("button", { name: "Connect with code" }));
    await waitFor(() => expect(api.pair).toHaveBeenCalledWith("abcd-efgh"));
    expect(api.deviceLogin).toHaveBeenCalledWith(
      "My phone",
      "hubt_paired.secret",
    );
    expect(await screen.findByText("Garage")).toBeVisible();
  });

  it("a link from the console connects at once and clears the address", async () => {
    const api = chatApi();
    window.history.pushState({}, "", "/linkwell-chat#pair=ABCD-EFGH");
    render(<ChatApp api={api} mode="device" />);
    expect(await screen.findByText("Garage")).toBeVisible();
    expect(api.pair).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe("");
  });

  it("a rejected code shows the server's words and lets you retry", async () => {
    const { ChatApiError } = await import("./chat/chatApi");
    const api = chatApi({
      pair: vi.fn(async () => {
        throw new ChatApiError(
          "invalid",
          "That code isn't valid or has expired.",
        );
      }),
    });
    window.history.pushState({}, "", "/linkwell-chat");
    render(<ChatApp api={api} mode="device" />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Pairing code"), "ZZZZ-ZZZZ");
    await user.click(screen.getByRole("button", { name: "Connect with code" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /isn't valid or has expired/,
    );
    expect(api.deviceLogin).not.toHaveBeenCalled();
  });
});

describe("open chat from a device", () => {
  it("makes a chat pairing code and opens the chat page with it", async () => {
    const tab = { location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    const createPairingCode = vi.fn(() =>
      Promise.resolve({ code: "ABCD-EFGH", expiresAt: "2099-01-01T00:00:00Z" }),
    );
    setup("/devices", {
      listDevices: vi.fn(() => Promise.resolve([laptop])),
      listCredentials: vi.fn(() => Promise.resolve([])),
      listChannels: vi.fn(() => Promise.resolve([general])),
      listAssignments: vi.fn(() => Promise.resolve([])),
      createPairingCode,
    });
    await userEvent.click(
      await screen.findByRole("button", { name: "Open chat for Kitchen Pi" }),
    );
    await waitFor(() =>
      expect(tab.location.href).toContain("/linkwell-chat#pair=ABCD-EFGH"),
    );
    expect(createPairingCode).toHaveBeenCalledWith(
      "d1",
      expect.objectContaining({
        scopes: expect.arrayContaining(["channel:publish"]),
      }),
    );
  });
});
