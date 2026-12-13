import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChannelDto } from "../api/client";
import { AuthProvider } from "../lib/auth";
import { getKey, forgetKey } from "../lib/keystore";
import { ToastProvider } from "../lib/toast";
import { fakeApi } from "../test/fakeApi";
import { ChannelEncryption } from "./ChannelEncryption";

const channel: ChannelDto = {
  id: "c-enc",
  type: "chat",
  name: "General",
  status: "active",
  retentionCount: 30,
  maxPayloadBytes: 65536,
  encrypted: false,
  createdAt: "2026-01-01T00:00:00Z",
};

function setup(isOwner: boolean, current = channel) {
  const api = fakeApi({
    updateChannel: vi.fn((_id, body) =>
      Promise.resolve({ ...current, ...body }),
    ),
  });
  const onChanged = vi.fn();
  render(
    <AuthProvider api={api}>
      <ToastProvider>
        <ChannelEncryption
          channel={current}
          isOwner={isOwner}
          onChanged={onChanged}
        />
      </ToastProvider>
    </AuthProvider>,
  );
  return { api, onChanged };
}

describe("ChannelEncryption", () => {
  beforeEach(() => {
    localStorage.clear();
    forgetKey(channel.id);
  });

  it("owner turns it on and gets a key made in this browser", async () => {
    const user = userEvent.setup();
    const { api, onChanged } = setup(true);
    await user.click(
      await screen.findByRole("button", { name: "Turn encryption on" }),
    );
    await waitFor(() =>
      expect(api.updateChannel).toHaveBeenCalledWith(channel.id, {
        encrypted: true,
      }),
    );
    expect(onChanged).toHaveBeenCalled();
    expect(getKey(channel.id)).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("a member cannot toggle but can add a key", async () => {
    const user = userEvent.setup();
    setup(false, { ...channel, encrypted: true });
    expect(
      screen.queryByRole("button", { name: /Turn encryption/ }),
    ).toBeNull();
    await user.type(
      screen.getByLabelText("Paste chat key"),
      "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8",
    );
    await user.click(screen.getByRole("button", { name: "Use this key" }));
    expect(getKey(channel.id)).toBe(
      "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8",
    );
  });
});
