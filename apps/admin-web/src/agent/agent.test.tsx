import type {
  AgentRoomDto,
  AgentSlotDto,
  CreateAgentRoomResponse,
} from "@hub/contracts";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AgentApiError,
  agentPrompt,
  formatRemaining,
  type AgentApi,
} from "./agentApi";
import { AgentConnectPage } from "./AgentConnectPage";
import { AgentWatchPage } from "./AgentWatchPage";

// Counted from one moment, so equal times are equal.
const start = Date.now();
const later = (min: number) => new Date(start + min * 60_000).toISOString();

function slot(
  name: "a" | "b",
  overrides: Partial<AgentSlotDto> = {},
): AgentSlotDto {
  return {
    slot: name,
    kind: "agent",
    name: null,
    claimed: false,
    claimedAt: null,
    claimExpiresAt: later(30),
    ...overrides,
  };
}

const joined = (name: "a" | "b", agent: string | null = null) =>
  slot(name, {
    name: agent,
    claimed: true,
    claimedAt: new Date().toISOString(),
  });

function room(overrides: Partial<AgentRoomDto> = {}): AgentRoomDto {
  return {
    status: "waiting",
    purpose: "Fix the deploy",
    createdAt: new Date().toISOString(),
    expiresAt: later(240),
    expiresInSeconds: 240 * 60,
    now: new Date().toISOString(),
    closedAt: null,
    messageCount: 0,
    bytesUsed: 0,
    maxMessageBytes: 262_144,
    maxRoomBytes: 10_485_760,
    extendable: false,
    slots: [slot("a"), slot("b")],
    ...overrides,
  };
}

const inviteFor = (name: "a" | "b") => ({
  slot: name,
  kind: "agent" as const,
  link: "lwl_NEW",
  url: "http://localhost:3000/agent-connect/c/lwl_NEW",
  expiresAt: later(30),
  message: "Join me: http://localhost:3000/agent-connect/c/lwl_NEW",
  room: room(),
});

const created: CreateAgentRoomResponse = {
  room: room(),
  links: { a: "lwl_AAA", b: "lwl_BBB" },
  watch: "lww_WWW",
};

function fakeAgentApi(overrides: Partial<AgentApi> = {}): AgentApi {
  return {
    config: vi.fn(() =>
      Promise.resolve({
        enabled: true,
        claimMinutes: 30,
        lifetimeMinutes: 240,
        phoneLifetimeMinutes: 1440,
        maxMessageBytes: 262_144,
        maxRoomBytes: 10_485_760,
      }),
    ),
    createRoom: vi.fn(() => Promise.resolve(created)),
    // First call answers at once; later long-polls never resolve in tests.
    watch: vi
      .fn()
      .mockResolvedValueOnce({
        messages: [],
        nextCursor: null,
        more: false,
        room: room(),
      })
      .mockReturnValue(new Promise(() => {})),
    close: vi.fn(() => Promise.resolve({ closed: true })),
    invite: vi.fn((_secret, name) => Promise.resolve(inviteFor(name))),
    extend: vi.fn(() =>
      Promise.resolve({ expiresAt: later(1440), room: room() }),
    ),
    claim: vi.fn(() =>
      Promise.resolve({
        token: "lwa_PHONE",
        you: "b" as const,
        kind: "phone" as const,
        peer: "a" as const,
        room: room(),
        sessionUrl: "",
        instructions: "",
      }),
    ),
    send: vi.fn(() =>
      Promise.resolve({
        id: "m1",
        cursor: "1",
        from: "b" as const,
        text: "hi",
        sentAt: new Date().toISOString(),
        duplicate: false,
        room: room(),
      }),
    ),
    ...overrides,
  };
}

/** The first watch answers with this room; later long-polls never resolve. */
const watchOnce = (r: AgentRoomDto, messages: object[] = []) =>
  vi
    .fn()
    .mockResolvedValueOnce({ messages, nextCursor: null, more: false, room: r })
    .mockReturnValue(new Promise(() => {}));

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(() => window.history.pushState({}, "", "/"));

describe("AgentConnectPage", () => {
  it("creates a room and has only one agent's link in the page at a time", async () => {
    const api = fakeAgentApi();
    render(<AgentConnectPage api={api} />);
    await userEvent.type(
      screen.getByLabelText(/what should they work on/i),
      "Fix the deploy",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Open the room" }),
    );
    expect(api.createRoom).toHaveBeenCalledWith("Fix the deploy", undefined);

    expect(
      await screen.findByRole("heading", { name: "The room is open" }),
    ).toBeInTheDocument();
    expect(document.body.innerHTML).toContain("/agent-connect/c/lwl_AAA");
    expect(document.body.innerHTML).not.toContain("lwl_BBB");

    await userEvent.click(
      screen.getByRole("button", { name: "Show the link for Agent B" }),
    );
    expect(document.body.innerHTML).toContain("/agent-connect/c/lwl_BBB");
    expect(document.body.innerHTML).not.toContain("lwl_AAA");

    // Kept for a reload of this tab, cleared by "New room", which asks first.
    expect(sessionStorage.getItem("linkwell.agentRoom")).toContain("lwl_AAA");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await userEvent.click(screen.getByRole("button", { name: "New room" }));
    expect(sessionStorage.getItem("linkwell.agentRoom")).toContain("lwl_AAA");
    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole("button", { name: "New room" }));
    confirm.mockRestore();
    expect(sessionStorage.getItem("linkwell.agentRoom")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Open the room" }),
    ).toBeInTheDocument();
  });

  it("copies the whole message for an agent", async () => {
    sessionStorage.setItem("linkwell.agentRoom", JSON.stringify(created));
    const user = userEvent.setup();
    render(<AgentConnectPage api={fakeAgentApi()} />);
    await user.click(screen.getByRole("button", { name: "Copy for Agent A" }));
    expect(await navigator.clipboard.readText()).toBe(
      agentPrompt(
        `${window.location.origin}/agent-connect/c/lwl_AAA`,
        "Fix the deploy",
      ),
    );
  });

  it("says who is inside, and what a closed or expired room still offers", async () => {
    sessionStorage.setItem("linkwell.agentRoom", JSON.stringify(created));
    const show = (r: AgentRoomDto) =>
      render(<AgentConnectPage api={fakeAgentApi({ watch: watchOnce(r) })} />);

    let page = show(
      room({ status: "open", slots: [joined("a", "prod"), joined("b")] }),
    );
    await screen.findByRole("heading", { name: "They’re both inside" });
    expect(screen.getByText("Joined as prod")).toBeInTheDocument();
    page.unmount();

    page = show(room({ status: "closed" }));
    await screen.findByRole("heading", { name: "The room is closed" });
    expect(
      screen.getByRole("link", { name: "Read the conversation" }),
    ).toHaveAttribute("href", expect.stringContaining("watch#lww_WWW"));
    expect(document.body.innerHTML).not.toContain("lwl_AAA");
    page.unmount();

    show(room({ status: "expired" }));
    await screen.findByRole("heading", { name: "The room is gone" });
    expect(screen.queryByRole("link", { name: /conversation/ })).toBeNull();
  });

  it("answers a knock", async () => {
    render(<AgentConnectPage api={fakeAgentApi()} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Knock on the door of Agent A" }),
    );
    expect(screen.getByText(/No link, no entry/)).toBeInTheDocument();
  });

  it("shows the server's error and the switched-off state", async () => {
    const api = fakeAgentApi({
      createRoom: vi.fn(() =>
        Promise.reject(
          new AgentApiError(429, "Too many requests. Try again later."),
        ),
      ),
    });
    render(<AgentConnectPage api={api} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Open the room" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many requests",
    );

    const off = fakeAgentApi({
      config: vi.fn(() =>
        Promise.resolve({
          enabled: false,
          claimMinutes: 30,
          lifetimeMinutes: 240,
          phoneLifetimeMinutes: 1440,
          maxMessageBytes: 1,
          maxRoomBytes: 1,
        }),
      ),
    });
    render(<AgentConnectPage api={off} />);
    expect(await screen.findByText(/switched off/i)).toBeInTheDocument();
  });
});

describe("AgentWatchPage", () => {
  it("reads the secret from the fragment, shows messages as text and ends the room", async () => {
    window.history.pushState({}, "", "/agent-connect/watch#lww_WWW");
    const api = fakeAgentApi({
      watch: vi
        .fn()
        .mockResolvedValueOnce({
          messages: [
            {
              id: "1",
              cursor: "1",
              from: "a",
              text: "<b>hello</b>",
              sentAt: new Date().toISOString(),
            },
            {
              id: "2",
              cursor: "2",
              from: "b",
              text: "x".repeat(4000),
              sentAt: new Date().toISOString(),
            },
          ],
          nextCursor: "2",
          more: false,
          room: room({
            status: "open",
            messageCount: 2,
            slots: [joined("a", "prod"), joined("b")],
          }),
        })
        .mockReturnValue(new Promise(() => {})),
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<AgentWatchPage api={api} />);

    expect(await screen.findByText("<b>hello</b>")).toBeInTheDocument();
    expect(window.location.hash).toBe("");
    expect(api.watch).toHaveBeenCalledWith(
      "lww_WWW",
      expect.objectContaining({ wait: 0 }),
    );
    expect(screen.getAllByText("prod (A)").length).toBeGreaterThan(0);
    // Long messages start folded.
    await userEvent.click(screen.getByRole("button", { name: /show all/i }));
    expect(
      screen.getByRole("button", { name: "Show less" }),
    ).toBeInTheDocument();

    // Ending asks first.
    await userEvent.click(screen.getByRole("button", { name: "End room" }));
    expect(api.close).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Yes, end it" }));
    await waitFor(() => expect(api.close).toHaveBeenCalledWith("lww_WWW"));
  });

  it("follows a second watch link opened in the same tab", async () => {
    window.history.pushState({}, "", "/agent-connect/watch#lww_ONE");
    const api = fakeAgentApi({
      watch: vi.fn((secret: string) =>
        secret === "lww_ONE" || secret === "lww_TWO"
          ? Promise.resolve({
              messages: [],
              nextCursor: null,
              more: false,
              room: room({
                purpose: secret === "lww_ONE" ? "Room one" : "Room two",
              }),
            })
          : Promise.reject(new AgentApiError(401, "gone")),
      ),
    });
    render(<AgentWatchPage api={api} />);
    expect(await screen.findByText("Room one")).toBeInTheDocument();
    window.location.hash = "lww_TWO";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(await screen.findByText("Room two")).toBeInTheDocument();
  });

  it("says so when the room is gone", async () => {
    window.history.pushState({}, "", "/agent-connect/watch#lww_GONE");
    const api = fakeAgentApi({
      watch: vi.fn(() => Promise.reject(new AgentApiError(401, "gone"))),
    });
    render(<AgentWatchPage api={api} />);
    expect(
      await screen.findByText("There’s no room behind this link"),
    ).toBeInTheDocument();
  });
});

describe("watching", () => {
  const talk = [
    {
      id: "1",
      cursor: "1",
      from: "a" as const,
      text: "hi",
      sentAt: later(0.5),
    },
  ];
  const full = room({
    status: "open",
    messageCount: 1,
    slots: [joined("a", "prod"), joined("b", "dev")],
  });

  it("guests answer a tap with where the talk stands", async () => {
    window.history.pushState({}, "", "/agent-connect/watch#lww_WWW");
    render(
      <AgentWatchPage api={fakeAgentApi({ watch: watchOnce(full, talk) })} />,
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Tap prod (A)" }),
    );
    expect(
      screen.getByText("I wrote last. I’m waiting for dev (B)."),
    ).toBeInTheDocument();
  });

  it("does not put a new guest's name on what the one before it wrote", async () => {
    window.history.pushState({}, "", "/agent-connect/watch#lww_WWW");
    const swapped = {
      ...full,
      slots: [{ ...joined("a", "newbie"), claimedAt: later(1) }, joined("b")],
    };
    render(
      <AgentWatchPage
        api={fakeAgentApi({ watch: watchOnce(swapped, talk) })}
      />,
    );
    expect(await screen.findByText("An earlier Agent A")).toBeInTheDocument();
    expect(
      screen.getByText("The new one hasn’t written yet."),
    ).toBeInTheDocument();
  });

  it("a closed room can still be read, but not changed", async () => {
    window.history.pushState({}, "", "/agent-connect/watch#lww_WWW");
    const closed = { ...full, status: "closed" as const };
    render(
      <AgentWatchPage api={fakeAgentApi({ watch: watchOnce(closed, talk) })} />,
    );
    expect(await screen.findByText("The light is off")).toBeInTheDocument();
    expect(screen.getByText("hi")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Save a copy" }),
    ).toBeInTheDocument();
    for (const name of ["End room", "Replace", /^Tap/]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
  });

  it("keeps what was said on screen when the server deletes the room", async () => {
    window.history.pushState({}, "", "/agent-connect/watch#lww_WWW");
    const api = fakeAgentApi({
      watch: vi
        .fn()
        .mockResolvedValueOnce({
          messages: talk,
          nextCursor: "1",
          more: false,
          room: full,
        })
        .mockRejectedValue(new AgentApiError(401, "gone")),
    });
    render(<AgentWatchPage api={api} />);
    expect(await screen.findByText("The room is gone")).toBeInTheDocument();
    expect(screen.getByText("hi")).toBeInTheDocument();
  });
});

describe("renewing links", () => {
  it("the create page shows each link's time and makes a new link for an expired one", async () => {
    sessionStorage.setItem(
      "linkwell.agentRoom",
      JSON.stringify({
        ...created,
        room: room({
          slots: [
            joined("a", "laptop"),
            slot("b", { claimExpiresAt: later(-1) }),
          ],
        }),
      }),
    );
    const api = fakeAgentApi({
      watch: watchOnce(
        room({
          slots: [
            joined("a", "laptop"),
            slot("b", { claimExpiresAt: later(-1) }),
          ],
        }),
      ),
    });
    render(<AgentConnectPage api={api} />);
    expect(await screen.findByText("Joined as laptop")).toBeInTheDocument();
    expect(
      await screen.findByText("This link expired before anyone joined."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "New link" }));
    expect(api.invite).toHaveBeenCalledWith("lww_WWW", "b", false);
    // The stored link is the new one, and it is the one shown.
    await waitFor(() =>
      expect(sessionStorage.getItem("linkwell.agentRoom")).toContain("lwl_NEW"),
    );
    expect(
      screen.getByText(/\/agent-connect\/c\/lwl_NEW$/),
    ).toBeInTheDocument();
  });

  it("the create page knows when the watch page made a newer link", async () => {
    sessionStorage.setItem("linkwell.agentRoom", JSON.stringify(created));
    const newer = room({
      slots: [slot("a", { claimExpiresAt: later(45) }), slot("b")],
    });
    render(
      <AgentConnectPage api={fakeAgentApi({ watch: watchOnce(newer) })} />,
    );
    expect(await screen.findByText("Link replaced")).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain("lwl_AAA");
  });

  it("the watch page makes a new link for a side that hasn't joined", async () => {
    window.history.pushState({}, "", "/agent-connect/watch#lww_WWW");
    const api = fakeAgentApi({
      watch: watchOnce(room({ slots: [joined("a", "laptop"), slot("b")] })),
    });
    render(<AgentWatchPage api={api} />);
    await userEvent.click(
      await screen.findByRole("button", { name: "New link" }),
    );
    expect(api.invite).toHaveBeenCalledWith("lww_WWW", "b", false);
    expect(
      await screen.findByRole("dialog", { name: "New link for Agent B" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/\/agent-connect\/c\/lwl_NEW$/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(
      screen.queryByRole("dialog", { name: "New link for Agent B" }),
    ).toBeNull();
  });

  it("replacing a joined agent asks first", async () => {
    window.history.pushState({}, "", "/agent-connect/watch#lww_WWW");
    const api = fakeAgentApi({
      watch: watchOnce(
        room({
          status: "open",
          slots: [
            { ...joined("a"), claimExpiresAt: later(5) },
            joined("b", "dev"),
          ],
        }),
      ),
    });
    render(<AgentWatchPage api={api} />);
    const [replaceA] = await screen.findAllByRole("button", {
      name: "Replace",
    });
    await userEvent.click(replaceA!);
    await userEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.invite).not.toHaveBeenCalled();
    await userEvent.click(replaceA!);
    await userEvent.click(screen.getByRole("button", { name: "Yes, replace" }));
    expect(api.invite).toHaveBeenCalledWith("lww_WWW", "a", true);
    expect(
      await screen.findByRole(
        "dialog",
        { name: "New link for Agent A" },
        // The old guest leaves first.
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
  });

  it("suggests nudging an agent that has been quiet", async () => {
    window.history.pushState({}, "", "/agent-connect/watch#lww_WWW");
    const old = new Date(Date.now() - 5 * 60_000).toISOString();
    const api = fakeAgentApi({
      watch: watchOnce(
        room({ status: "open", slots: [joined("a"), joined("b", "dev")] }),
        [{ id: "1", cursor: "1", from: "a", text: "question?", sentAt: old }],
      ),
    });
    render(<AgentWatchPage api={api} />);
    expect(
      await screen.findByText(/dev \(B\) hasn’t replied yet/),
    ).toBeInTheDocument();
  });
});

describe("helpers", () => {
  it("formats the countdown and the agent prompt", () => {
    expect(formatRemaining(0)).toBe("0:00");
    expect(formatRemaining(65_000)).toBe("1:05");
    expect(formatRemaining(3_725_000)).toBe("1:02:05");
    expect(agentPrompt("https://x/agent-connect/c/lwl_1", null)).toContain(
      "Open this link and follow its instructions (it works once): https://x/agent-connect/c/lwl_1",
    );
  });
});

const phoneRoom = (overrides: Partial<AgentRoomDto> = {}) =>
  room({
    extendable: true,
    expiresAt: later(1440),
    slots: [slot("a"), slot("b", { kind: "phone" })],
    ...overrides,
  });

describe("agent + phone", () => {
  it("the create page makes an agent + phone room with a phone QR", async () => {
    const made: CreateAgentRoomResponse = { ...created, room: phoneRoom() };
    const api = fakeAgentApi({
      createRoom: vi.fn(() => Promise.resolve(made)),
      watch: watchOnce(phoneRoom()),
    });
    render(<AgentConnectPage api={api} />);
    await userEvent.click(screen.getByText("An agent and my phone"));
    await userEvent.click(
      screen.getByRole("button", { name: "Open the room" }),
    );
    expect(api.createRoom).toHaveBeenCalledWith("", { b: "phone" });
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Show the code for your phone",
      }),
    );
    expect(
      screen.getByText(/\/agent-connect\/phone#lwl_BBB$/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/scan this with your phone’s camera/i),
    ).toBeInTheDocument();
  });

  it("the watch page shows the phone QR from the fragment and can extend", async () => {
    const api = fakeAgentApi({ watch: watchOnce(phoneRoom()) });
    window.history.pushState({}, "", "/agent-connect/watch#lww_WWW&p=lwl_PPP");
    render(<AgentWatchPage api={api} />);
    expect(
      await screen.findByText(/\/agent-connect\/phone#lwl_PPP$/),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe("");
    expect(api.watch).toHaveBeenCalledWith("lww_WWW", expect.anything());
    await userEvent.click(screen.getByRole("button", { name: "Extend" }));
    expect(api.extend).toHaveBeenCalledWith("lww_WWW");
    // A new link for the phone takes the old code off the page.
    vi.mocked(api.invite).mockResolvedValueOnce({
      ...inviteFor("b"),
      kind: "phone",
    });
    await userEvent.click(
      screen.getAllByRole("button", { name: "New link" })[1]!,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Done" }));
    expect(
      screen.getByText(/\/agent-connect\/phone#lwl_NEW$/),
    ).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain("lwl_PPP");
  });

  it("the phone page joins, keeps the token, chats and controls the room", async () => {
    const open = phoneRoom({
      status: "open",
      slots: [joined("a", "ops"), { ...joined("b"), kind: "phone" }],
    });
    const api = fakeAgentApi({
      watch: watchOnce(open, [
        {
          id: "m0",
          cursor: "1",
          from: "a",
          text: "<b>ready</b>",
          sentAt: new Date().toISOString(),
        },
      ]),
    });
    window.history.pushState({}, "", "/agent-connect/phone#lwl_PHONE");
    const { AgentPhonePage } = await import("./AgentPhonePage");
    render(<AgentPhonePage api={api} />);
    expect(window.location.hash).toBe("");
    await userEvent.type(screen.getByLabelText(/your name/i), "Neel");
    await userEvent.click(screen.getByRole("button", { name: "Join chat" }));
    expect(api.claim).toHaveBeenCalledWith("lwl_PHONE", "Neel");
    expect(JSON.parse(localStorage.getItem("linkwell.agentPhone")!)).toEqual({
      token: "lwa_PHONE",
      slot: "b",
    });
    // Agent text is shown as text.
    expect(await screen.findByText("<b>ready</b>")).toBeInTheDocument();
    expect(api.watch).toHaveBeenCalledWith("lwa_PHONE", expect.anything());

    await userEvent.type(screen.getByLabelText("Message"), "deploy staging");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(api.send).toHaveBeenCalledWith(
      "lwa_PHONE",
      "deploy staging",
      expect.any(String),
    );
    await userEvent.click(screen.getByRole("button", { name: "Extend" }));
    expect(api.extend).toHaveBeenCalledWith("lwa_PHONE");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await userEvent.click(
      screen.getByRole("button", { name: "Replace agent" }),
    );
    expect(api.invite).toHaveBeenCalledWith("lwa_PHONE", "a", true);
    expect(
      await screen.findByText(/new link for your agent/i),
    ).toBeInTheDocument();
  });
});
