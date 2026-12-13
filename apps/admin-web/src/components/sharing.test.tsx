import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { ChannelDto, HubApi, MemberRole } from "../api/client";
import { ChannelsPage } from "../pages/ChannelsPage";
import { AuthProvider } from "../lib/auth";
import { ToastProvider } from "../lib/toast";
import { fakeApi } from "../test/fakeApi";

const base: ChannelDto = {
  id: "c1",
  type: "chat",
  name: "General",
  status: "active",
  retentionCount: 30,
  maxPayloadBytes: 65536,
  encrypted: false,
  createdAt: "2026-01-01T00:00:00Z",
};
const future = new Date(Date.now() + 86_400_000 * 3).toISOString();
const invite = {
  id: "i1",
  label: "Friends",
  createdBy: "a1",
  audience: "anyone" as const,
  role: "member" as const,
  maxUses: null,
  useCount: 2,
  requireApproval: false,
  history: "from_join" as const,
  createdAt: "2026-01-01T00:00:00Z",
  expiresAt: future,
  revokedAt: null,
};

function setup(role: MemberRole, overrides: Partial<HubApi> = {}) {
  const api = fakeApi({
    me: vi.fn(() =>
      Promise.resolve({
        account: { id: "a1", username: "neel", role: "user" as const },
        csrfToken: "c",
      }),
    ),
    listChannels: vi.fn(() => Promise.resolve([{ ...base, role }])),
    listMembers: vi.fn(() =>
      Promise.resolve([
        {
          accountId: "a9",
          username: "owen",
          role: "owner" as const,
          joinedAt: "2026-01-01T00:00:00Z",
        },
        {
          accountId: "a2",
          username: "mia",
          role: "member" as const,
          joinedAt: "2026-01-02T00:00:00Z",
        },
      ]),
    ),
    listInvites: vi.fn(() => Promise.resolve([invite])),
    listJoinRequests: vi.fn(() =>
      Promise.resolve([
        {
          id: "r1",
          kind: "guest" as const,
          displayName: "Zed",
          createdAt: "2026-01-03T00:00:00Z",
        },
      ]),
    ),
    listGuests: vi.fn(() =>
      Promise.resolve([
        {
          id: "g1",
          displayName: "Gus",
          role: "member" as const,
          createdAt: "2026-01-03T00:00:00Z",
        },
      ]),
    ),
    listBlocks: vi.fn(() =>
      Promise.resolve([
        { accountId: "a3", username: "ben", blockedAt: "2026-01-03T00:00:00Z" },
      ]),
    ),
    ...overrides,
  });
  render(
    <MemoryRouter>
      <AuthProvider api={api}>
        <ToastProvider>
          <ChannelsPage />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
  return api;
}

async function openSharing(name: string) {
  await userEvent.click(await screen.findByRole("button", { name }));
  await userEvent.click(
    await screen.findByRole("tab", { name: "Sharing and members" }),
  );
}

describe("channel roles on the Channels page", () => {
  it("shows a role badge and Manage for owners, Members for others", async () => {
    setup("owner");
    const row = (await screen.findByText("General")).closest("tr")!;
    expect(within(row).getByText("Owner")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Manage General" }),
    ).toBeInTheDocument();
  });

  it("does not offer owner edits to a member", async () => {
    setup("member");
    const row = (await screen.findByText("General")).closest("tr")!;
    expect(within(row).getByText("Member")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Manage General" })).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "Members of General" }),
    );
    expect(
      await screen.findByRole("tab", { name: "Sharing and members" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Disable channel" }),
    ).toBeNull();
  });
});

describe("sharing for the owner", () => {
  it("shows everything the owner manages", async () => {
    setup("owner");
    await openSharing("Manage General");
    expect(await screen.findByLabelText("Role of mia")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Remove mia" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Block mia" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Friends")).toBeInTheDocument();
    expect(screen.getByText(/used 2\/∞/)).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Approve Zed" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Deny Zed" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Remove guest Gus" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Unblock ben" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Leave channel" })).toBeNull();
  });

  it("shows a new invitation link once and builds the join URL", async () => {
    const api = setup("owner", {
      createInvite: vi.fn(() => Promise.resolve({ invite, token: "tok123" })),
    });
    await openSharing("Manage General");
    await userEvent.selectOptions(
      await screen.findByLabelText("Who can use the link"),
      "anyone",
    );
    await userEvent.click(screen.getByLabelText("Unlimited uses"));
    await userEvent.click(
      screen.getByLabelText("Owner must approve each person"),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Create invitation link" }),
    );
    expect(api.createInvite).toHaveBeenCalledWith("c1", {
      audience: "anyone",
      role: "member",
      ttlDays: 7,
      maxUses: null,
      requireApproval: true,
      history: "from_join",
    });
    const box = await screen.findByLabelText("Invitation link");
    expect(box).toHaveValue(`${window.location.origin}/join#tok123`);
    expect(screen.getByText(/Copy this link now/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByLabelText("Invitation link")).toBeNull();
  });

  it("asks before revoking, removing and blocking", async () => {
    const api = setup("owner", {
      revokeInvite: vi.fn(() => Promise.resolve()),
      removeMember: vi.fn(() => Promise.resolve()),
      blockMember: vi.fn(() => Promise.resolve()),
    });
    await openSharing("Manage General");

    await userEvent.click(
      await screen.findByRole("button", { name: /Revoke invitation Friends/ }),
    );
    expect(api.revokeInvite).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Revoke invitation" }),
    );
    await waitFor(() =>
      expect(api.revokeInvite).toHaveBeenCalledWith("c1", "i1"),
    );

    await userEvent.click(screen.getByRole("button", { name: "Remove mia" }));
    expect(api.removeMember).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Remove member" }),
    );
    await waitFor(() =>
      expect(api.removeMember).toHaveBeenCalledWith("c1", "a2"),
    );

    await userEvent.click(screen.getByRole("button", { name: "Block mia" }));
    expect(api.blockMember).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Block person" }));
    await waitFor(() =>
      expect(api.blockMember).toHaveBeenCalledWith("c1", "a2"),
    );
  });

  it("approves a request and changes a role", async () => {
    const api = setup("owner", {
      decideJoinRequest: vi.fn(() => Promise.resolve()),
      setMemberRole: vi.fn(() =>
        Promise.resolve({
          accountId: "a2",
          username: "mia",
          role: "readonly" as const,
          joinedAt: "",
        }),
      ),
    });
    await openSharing("Manage General");
    await userEvent.click(
      await screen.findByRole("button", { name: "Approve Zed" }),
    );
    expect(api.decideJoinRequest).toHaveBeenCalledWith("c1", "r1", "approve");
    await userEvent.selectOptions(
      screen.getByLabelText("Role of mia"),
      "readonly",
    );
    expect(api.setMemberRole).toHaveBeenCalledWith("c1", "a2", "readonly");
  });
});

describe("sharing for members", () => {
  it("lets a member invite, see their invites and leave, but not manage people", async () => {
    const api = setup("member", {
      leaveChannel: vi.fn(() => Promise.resolve()),
    });
    await openSharing("Members of General");
    expect(await screen.findByText("mia")).toBeInTheDocument();
    expect(screen.queryByLabelText("Role of mia")).toBeNull();
    expect(screen.queryByRole("button", { name: "Block mia" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Create invitation link" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: /Revoke invitation Friends/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Pending requests")).toBeNull();
    expect(screen.queryByText("Guests")).toBeNull();
    expect(api.listJoinRequests).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole("button", { name: "Leave channel" }),
    );
    expect(api.leaveChannel).not.toHaveBeenCalled();
    const confirm = screen
      .getAllByRole("button", { name: "Leave channel" })
      .at(-1)!;
    await userEvent.click(confirm);
    await waitFor(() => expect(api.leaveChannel).toHaveBeenCalledWith("c1"));
  });

  it("gives a read-only member nothing to create", async () => {
    const api = setup("readonly");
    await openSharing("Members of General");
    expect(await screen.findByText("mia")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Create invitation link" }),
    ).toBeNull();
    expect(screen.getByText(/can't invite people/)).toBeInTheDocument();
    expect(api.listInvites).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Leave channel" }),
    ).toBeInTheDocument();
  });
});
