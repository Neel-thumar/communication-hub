import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { MessageDto } from "@hub/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatApp } from "./ChatApp";
import { ChatApiError, type ChatApi } from "./chatApi";
import { encryptText, generateKey } from "../lib/crypto";
import { forgetKey, setKey } from "../lib/keystore";

const channelId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const other = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const me = "11111111-1111-4111-8111-111111111111";
const them = "22222222-2222-4222-8222-222222222222";

const message = (cursor: string, sender: string, text: string): MessageDto => ({
  id: `m${cursor}`,
  channelId,
  senderDeviceId: sender,
  type: "chat.message",
  payload: { text },
  createdAt: new Date().toISOString(),
  cursor,
  replyTo: null,
});

function fakeApi(overrides: Partial<ChatApi> = {}): ChatApi {
  return {
    list: vi.fn(async () => ({
      messages: [message("2", me, "mine"), message("1", them, "hi there")],
      nextCursor: null,
      readers: [
        {
          deviceId: them,
          lastReadCursor: "2",
          lastReadAt: new Date().toISOString(),
        },
      ],
      devices: [
        { id: me, name: "My phone" },
        { id: them, name: "Sensor" },
      ],
    })),
    send: vi.fn(async (_t, _c, text) => message("3", me, text)),
    me: vi.fn(async () => ({
      device: { id: me, name: "My phone", status: "active", createdAt: "" },
      credential: { scopes: ["channel:read", "channel:publish"] },
    })) as unknown as ChatApi["me"],
    deviceLogin: vi.fn(async () => session()),
    channels: vi.fn(async () => session()),
    pair: vi.fn(async () => ({
      deviceName: "My phone",
      token: "hubt_paired.secret",
      scopes: ["channel:read", "channel:publish"],
      expiresAt: "2099-01-01T00:00:00Z",
    })),
    members: vi.fn(async () => ({
      members: [
        {
          accountId: "a1",
          username: "owen",
          role: "owner" as const,
          joinedAt: "",
        },
        {
          accountId: "a2",
          username: "mia",
          role: "readonly" as const,
          joinedAt: "",
        },
      ],
    })),
    renameDevice: vi.fn(async (_t, name) => ({
      id: me,
      name,
      status: "active" as const,
      createdAt: "",
    })),
    ...overrides,
  };
}

const channelDto = (id: string, name: string) => ({
  id,
  type: "chat" as const,
  name,
  status: "active" as const,
  retentionCount: 30,
  maxPayloadBytes: 65536,
  encrypted: false,
  createdAt: "",
});

function session(
  channels = [channelDto(channelId, "Garage"), channelDto(other, "Kitchen")],
  scopes = ["channel:read", "channel:publish", "device:write"],
) {
  return {
    device: {
      id: me,
      name: "My phone",
      status: "active" as const,
      createdAt: "",
    },
    scopes,
    expiresAt: new Date(Date.now() + 40 * 86_400_000).toISOString(),
    channels,
  };
}

describe("Linkwell Chat", () => {
  beforeEach(() => localStorage.clear());

  async function addChat(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("button", { name: "Start a chat" }));
    await user.type(screen.getByLabelText(/^Token/), "hubt_abc.def");
    await user.type(screen.getByLabelText("Chat ID"), channelId);
    await user.type(screen.getByLabelText(/Name/), "Home");
    await user.click(screen.getByRole("button", { name: "Start chatting" }));
  }

  it("adds a chat, shows messages with read receipts, and sends", async () => {
    const api = fakeApi();
    const user = userEvent.setup();
    render(<ChatApp api={api} />);
    await addChat(user);

    expect(await screen.findByText("hi there")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Read" })).toBeInTheDocument();
    expect(screen.getAllByText("Sensor").length).toBeGreaterThan(0);

    await user.type(screen.getByLabelText("Message"), "hello{Enter}");
    await waitFor(() =>
      expect(api.send).toHaveBeenCalledWith(
        "hubt_abc.def",
        channelId,
        "hello",
        undefined,
      ),
    );
    expect(await screen.findByText("hello")).toBeInTheDocument();
    expect(
      JSON.parse(localStorage.getItem("commut-chat:v1")!).chats[0].name,
    ).toBe("Home");
  });

  it("shows why a bad token is rejected and saves nothing", async () => {
    const api = fakeApi({
      list: vi.fn(async () => {
        throw new ChatApiError(
          "auth",
          "This token isn't valid, has expired or was revoked.",
        );
      }),
    });
    const user = userEvent.setup();
    render(<ChatApp api={api} />);
    await addChat(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(/isn't valid/);
    expect(
      JSON.parse(localStorage.getItem("commut-chat:v1") ?? '{"chats":[]}')
        .chats,
    ).toHaveLength(0);
  });

  it("renames a chat locally and a device with a nickname", async () => {
    const user = userEvent.setup();
    render(<ChatApp api={fakeApi()} />);
    await addChat(user);
    await screen.findByText("hi there");
    await user.click(
      screen.getAllByRole("button", { name: "Customize chat" })[0]!,
    );
    const name = screen.getByLabelText(/^Chat name/);
    await user.clear(name);
    await user.type(name, "Garage");
    await user.type(screen.getByLabelText("Nickname for Sensor"), "Thermo");
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect((await screen.findAllByText("Garage")).length).toBeGreaterThan(0);
    expect(await screen.findByText("Thermo")).toBeInTheDocument();
  });
});

describe("Linkwell Chat device sign-in", () => {
  beforeEach(() => localStorage.clear());

  async function signIn(
    user: ReturnType<typeof userEvent.setup>,
    name = "my phone",
  ) {
    await user.type(screen.getByLabelText("Device name"), name);
    await user.type(screen.getByLabelText("Device token"), "hubt_abc.def");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
  }

  it("signs in and lists every channel the device is assigned", async () => {
    const api = fakeApi();
    const user = userEvent.setup();
    render(<ChatApp api={api} mode="device" />);
    await signIn(user);
    expect(await screen.findByText("Garage")).toBeInTheDocument();
    expect(screen.getByText("Kitchen")).toBeInTheDocument();
    expect(screen.getByText("Signed in as My phone")).toBeInTheDocument();
    expect(api.deviceLogin).toHaveBeenCalledWith("my phone", "hubt_abc.def");
    expect(screen.queryByRole("button", { name: "New chat" })).toBeNull();
  });

  it("explains a rejected sign-in without saying which half was wrong", async () => {
    const api = fakeApi({
      deviceLogin: vi.fn(async () => {
        throw new ChatApiError("auth", "x");
      }),
    });
    const user = userEvent.setup();
    render(<ChatApp api={api} mode="device" />);
    await signIn(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That device name and token don't match.",
    );
    expect(screen.queryByText("Garage")).toBeNull();
  });

  it("keeps local names, drops chats that lost access, and picks up new ones", async () => {
    let channels = [
      channelDto(channelId, "Garage"),
      channelDto(other, "Kitchen"),
    ];
    const api = fakeApi({
      deviceLogin: vi.fn(async () => session(channels)),
      channels: vi.fn(async () => session(channels)),
    });
    const user = userEvent.setup();
    const first = render(<ChatApp api={api} mode="device" />);
    await signIn(user);
    await screen.findByText("Garage");
    await user.click(screen.getByRole("button", { name: /Garage/ }));
    await user.click(
      (await screen.findAllByRole("button", { name: "Customize chat" }))[0]!,
    );
    const name = screen.getByLabelText(/^Chat name/);
    await user.clear(name);
    await user.type(name, "My garage");
    await user.click(screen.getByRole("button", { name: "Done" }));
    first.unmount();

    channels = [
      channelDto(channelId, "Garage"),
      channelDto("cccccccc-cccc-4ccc-8ccc-cccccccccccc", "Attic"),
    ];
    render(<ChatApp api={api} mode="device" />);
    expect((await screen.findAllByText("My garage")).length).toBeGreaterThan(0);
    expect(await screen.findByText("Attic")).toBeInTheDocument();
    expect(screen.queryByText("Kitchen")).toBeNull();
  });

  it("signs out when the token stops working, with a reason", async () => {
    const api = fakeApi();
    const user = userEvent.setup();
    render(<ChatApp api={api} mode="device" />);
    await signIn(user);
    await screen.findByText("Garage");
    vi.mocked(api.channels).mockRejectedValue(new ChatApiError("auth", "x"));
    await user.click(screen.getByRole("button", { name: "Your device" }));
    await user.click(screen.getByRole("button", { name: "Refresh chats now" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/signed out/i);
    expect(screen.getByLabelText("Device name")).toBeInTheDocument();
  });

  it("renames the device only when the token allows it", async () => {
    const api = fakeApi();
    const user = userEvent.setup();
    render(<ChatApp api={api} mode="device" />);
    await signIn(user);
    await screen.findByText("Garage");
    await user.click(screen.getByRole("button", { name: "Your device" }));
    const field = screen.getByLabelText(/^Device name/);
    await user.clear(field);
    await user.type(field, "Phone 2");
    await user.click(screen.getByRole("button", { name: "Rename device" }));
    expect(api.renameDevice).toHaveBeenCalledWith("hubt_abc.def", "Phone 2");
  });

  it("searches loaded messages", async () => {
    const user = userEvent.setup();
    render(<ChatApp api={fakeApi()} mode="device" />);
    await signIn(user);
    await user.click(await screen.findByRole("button", { name: /Garage/ }));
    await screen.findByText("hi there");
    await user.click(screen.getByRole("button", { name: "Search in chat" }));
    await user.type(screen.getByLabelText("Search messages"), "hi");
    expect(screen.getByText("1 match")).toBeInTheDocument();
    expect(screen.queryByText("mine")).toBeNull();
  });
});

describe("Linkwell Chat replies and encryption", () => {
  beforeEach(() => {
    localStorage.clear();
    forgetKey(channelId);
  });

  async function openChat(
    user: ReturnType<typeof userEvent.setup>,
    api: ChatApi,
  ) {
    render(<ChatApp api={api} />);
    await user.click(screen.getByRole("button", { name: "Start a chat" }));
    await user.type(screen.getByLabelText(/^Token/), "hubt_abc.def");
    await user.type(screen.getByLabelText("Chat ID"), channelId);
    await user.click(screen.getByRole("button", { name: "Start chatting" }));
  }

  it("quotes the original, sends replyTo, and says when the original is gone", async () => {
    const reply = { ...message("3", them, "answer"), replyTo: "m1" };
    const orphan = { ...message("4", them, "late"), replyTo: "gone-id" };
    const api = fakeApi({
      list: vi.fn(async () => ({
        messages: [orphan, reply, message("1", me, "question")],
        nextCursor: null,
      })),
    });
    const user = userEvent.setup();
    await openChat(user, api);

    expect(
      await screen.findByRole("button", {
        name: "Jump to the original message",
      }),
    ).toHaveTextContent("question");
    expect(screen.getByText("Original message removed")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Reply" })[0]!);
    expect(screen.getByText(/Replying to/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Message"), "thanks{Enter}");
    await waitFor(() =>
      expect(api.send).toHaveBeenCalledWith(
        "hubt_abc.def",
        channelId,
        "thanks",
        "m1",
      ),
    );
  });

  it("shows a placeholder without the key, then decrypts after Add key", async () => {
    const key = generateKey();
    const sealed = await encryptText(key, "the secret plan");
    const api = fakeApi({
      list: vi.fn(async () => ({
        messages: [message("1", them, sealed)],
        nextCursor: null,
      })),
    });
    const user = userEvent.setup();
    await openChat(user, api);

    expect(await screen.findByText("Encrypted message")).toBeInTheDocument();
    expect(screen.queryByText("the secret plan")).toBeNull();
    // A saved preview must never hold plaintext or ciphertext.
    expect(localStorage.getItem("commut-chat:v1")).not.toContain("enc1.");

    await user.click(screen.getAllByRole("button", { name: "Add key" })[0]!);
    await user.type(screen.getByLabelText("Paste the chat key"), key);
    await user.click(screen.getByRole("button", { name: "Use this key" }));
    expect(await screen.findByText("the secret plan")).toBeInTheDocument();
  });

  it("encrypts what you send in an encrypted chat", async () => {
    const key = generateKey();
    setKey(channelId, key, false);
    const sealed = await encryptText(key, "earlier");
    const api = fakeApi({
      list: vi.fn(async () => ({
        messages: [message("1", them, sealed)],
        nextCursor: null,
      })),
    });
    const user = userEvent.setup();
    await openChat(user, api);
    expect(await screen.findByText("earlier")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Message"), "top secret{Enter}");
    await waitFor(() => expect(api.send).toHaveBeenCalled());
    const sent = vi.mocked(api.send).mock.calls[0]![2];
    expect(sent).toMatch(/^enc1\.[0-9a-f]{8}\.[A-Za-z0-9_-]+$/);
    expect(sent).not.toContain("top secret");
  });

  it("wrong key shows a notice, not garbage", async () => {
    const sealed = await encryptText(generateKey(), "hidden");
    setKey(channelId, generateKey(), false);
    const api = fakeApi({
      list: vi.fn(async () => ({
        messages: [message("1", them, sealed)],
        nextCursor: null,
      })),
    });
    const user = userEvent.setup();
    await openChat(user, api);
    expect(
      await screen.findByText("Can't decrypt with this key"),
    ).toBeInTheDocument();
  });
});

describe("Linkwell Chat members", () => {
  beforeEach(() => localStorage.clear());

  it("lists who is in the chat with their roles", async () => {
    const api = fakeApi();
    const user = userEvent.setup();
    render(<ChatApp api={api} />);
    await user.click(screen.getByRole("button", { name: "Start a chat" }));
    await user.type(screen.getByLabelText(/^Token/), "hubt_abc.def");
    await user.type(screen.getByLabelText("Chat ID"), channelId);
    await user.click(screen.getByRole("button", { name: "Start chatting" }));
    await user.click(await screen.findByRole("button", { name: "Members" }));
    expect(await screen.findByText("owen")).toBeInTheDocument();
    expect(screen.getByText("Read-only")).toBeInTheDocument();
    expect(api.members).toHaveBeenCalledWith("hubt_abc.def", channelId);
  });
});

describe("Linkwell Chat guest handoff", () => {
  beforeEach(() => localStorage.clear());

  it("prefills the sign-in from the URL fragment and clears it", async () => {
    window.history.replaceState(
      null,
      "",
      "/linkwell-chat#name=Bo&token=tok123",
    );
    render(<ChatApp api={fakeApi()} mode="device" />);
    expect(await screen.findByLabelText(/Device name/i)).toHaveValue("Bo");
    expect(window.location.hash).toBe("");
    window.history.replaceState(null, "", "/");
  });
});
