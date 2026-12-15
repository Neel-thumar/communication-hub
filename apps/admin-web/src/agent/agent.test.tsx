import type { AgentRoomDto, CreateAgentRoomResponse } from "@hub/contracts";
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

const later = (min: number) =>
  new Date(Date.now() + min * 60_000).toISOString();

function room(overrides: Partial<AgentRoomDto> = {}): AgentRoomDto {
  return {
    status: "waiting",
    purpose: "Fix the deploy",
    createdAt: new Date().toISOString(),
    claimExpiresAt: later(30),
    expiresAt: later(240),
    closedAt: null,
    messageCount: 0,
    bytesUsed: 0,
    maxMessageBytes: 262_144,
    maxRoomBytes: 10_485_760,
    slots: [
      { slot: "a", name: null, claimed: false, claimedAt: null },
      { slot: "b", name: null, claimed: false, claimedAt: null },
    ],
    ...overrides,
  };
}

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
    ...overrides,
  };
}

beforeEach(() => sessionStorage.clear());
afterEach(() => window.history.pushState({}, "", "/"));

describe("AgentConnectPage", () => {
  it("creates a room and shows only one agent's link at a time", async () => {
    const api = fakeAgentApi();
    render(<AgentConnectPage api={api} />);
    await userEvent.type(
      screen.getByLabelText(/what should they work on/i),
      "Fix the deploy",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Create agent links" }),
    );
    expect(api.createRoom).toHaveBeenCalledWith("Fix the deploy");

    const linkA = await screen.findByText(/\/agent-connect\/c\/lwl_AAA$/);
    const linkB = screen.getByText(/\/agent-connect\/c\/lwl_BBB$/);
    // A is readable, B is blurred and hidden from assistive tech.
    expect(linkA.parentElement).toHaveAttribute("aria-hidden", "false");
    expect(linkB.parentElement).toHaveAttribute("aria-hidden", "true");
    expect(linkB.parentElement?.className).toContain("blur-md");

    await userEvent.click(
      screen.getByRole("button", { name: "Show Agent B's link" }),
    );
    expect(linkB.parentElement).toHaveAttribute("aria-hidden", "false");
    expect(linkA.parentElement).toHaveAttribute("aria-hidden", "true");
    expect(
      screen.getByRole("button", { name: "Show Agent A's link" }),
    ).toBeInTheDocument();

    // Kept for a reload of this tab, cleared by "New room".
    expect(sessionStorage.getItem("linkwell.agentRoom")).toContain("lwl_AAA");
    await userEvent.click(screen.getByRole("button", { name: "New room" }));
    expect(sessionStorage.getItem("linkwell.agentRoom")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Create agent links" }),
    ).toBeInTheDocument();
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
      screen.getByRole("button", { name: "Create agent links" }),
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
            slots: [
              {
                slot: "a",
                name: "prod",
                claimed: true,
                claimedAt: new Date().toISOString(),
              },
              {
                slot: "b",
                name: null,
                claimed: true,
                claimedAt: new Date().toISOString(),
              },
            ],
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

    await userEvent.click(screen.getByRole("button", { name: "End room" }));
    await waitFor(() => expect(api.close).toHaveBeenCalledWith("lww_WWW"));
  });

  it("says so when the room is gone", async () => {
    window.history.pushState({}, "", "/agent-connect/watch#lww_GONE");
    const api = fakeAgentApi({
      watch: vi.fn(() => Promise.reject(new AgentApiError(401, "gone"))),
    });
    render(<AgentWatchPage api={api} />);
    expect(
      await screen.findByText("This room isn't available"),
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
