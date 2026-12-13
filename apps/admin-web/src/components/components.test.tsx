import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import { AuthProvider } from "../lib/auth";
import { fakeApi } from "../test/fakeApi";
import { ConfirmDialog } from "./dialogs";
import { IssueCredentialModal } from "./IssueCredentialModal";

const device = (
  id: string,
  name: string,
  status: "active" | "disabled" = "active",
) => ({
  id,
  name,
  status,
  createdAt: "2026-12-01T00:00:00Z",
});
const channel = (
  id: string,
  name: string,
  status: "active" | "disabled" = "active",
) => ({
  id,
  type: "chat" as const,
  name,
  status,
  retentionCount: 30,
  maxPayloadBytes: 65536,
  encrypted: false,
  createdAt: "2026-12-01T00:00:00Z",
});

const issued = {
  token: "hubt_" + "a".repeat(32) + "." + "B".repeat(43),
  credential: {
    id: "c1",
    deviceId: "d1",
    scopes: ["device:read"],
    allowedChannelIds: [],
    label: null,
    createdAt: "2026-12-12T00:00:00Z",
    expiresAt: "2027-03-12T00:00:00Z",
    revokedAt: null,
    lastUsedAt: null,
  },
};

function renderModal(
  api = fakeApi(),
  props: Partial<ComponentProps<typeof IssueCredentialModal>> = {},
) {
  const onClose = vi.fn();
  const onIssued = vi.fn();
  render(
    <AuthProvider api={api}>
      <IssueCredentialModal
        devices={[
          device("d1", "Laptop"),
          device("d2", "Old phone", "disabled"),
        ]}
        channels={[
          channel("c-a", "General"),
          channel("c-b", "Retired", "disabled"),
          channel("c-c", "Unassigned"),
        ]}
        assignments={[
          { deviceId: "d1", channelId: "c-a", assignedAt: "" },
          { deviceId: "d1", channelId: "c-b", assignedAt: "" },
        ]}
        onClose={onClose}
        onIssued={onIssued}
        {...props}
      />
    </AuthProvider>,
  );
  return { api, onClose, onIssued };
}

describe("IssueCredentialModal", () => {
  it("offers only active devices, defaults to all assigned channels, and lists only assigned active ones when restricting", async () => {
    renderModal();
    expect(screen.getByRole("option", { name: "Laptop" })).toBeVisible();
    expect(screen.queryByRole("option", { name: "Old phone" })).toBeNull();
    expect(screen.getByLabelText(/All channels assigned/)).toBeChecked();
    expect(screen.queryByLabelText(/General/)).toBeNull();
    await userEvent.click(screen.getByLabelText(/Only specific channels/));
    expect(screen.getByLabelText(/General/)).toBeVisible();
    expect(screen.queryByLabelText(/Retired/)).toBeNull();
    expect(screen.queryByLabelText(/Unassigned/)).toBeNull();
    expect(screen.getByLabelText(/Read own device/)).toBeChecked();
    expect(screen.getByLabelText(/Read messages/)).not.toBeChecked();
    expect(screen.getByLabelText(/Publish messages/)).not.toBeChecked();
    expect(screen.getByLabelText("Lifetime")).toHaveValue("90");
  });

  it("warns when a device with no channels gets channel permissions, and blocks an empty permission set or empty restriction", async () => {
    renderModal(fakeApi(), { assignments: [] });
    expect(
      screen.queryByText(/won't be able to read or publish anywhere/),
    ).toBeNull();

    await userEvent.click(screen.getByLabelText(/Publish messages/));
    expect(
      screen.getByText(/won't be able to read or publish anywhere/),
    ).toBeVisible();
    await userEvent.click(screen.getByLabelText(/Only specific channels/));
    expect(
      screen.getByRole("button", { name: "Issue credential" }),
    ).toBeDisabled();
    await userEvent.click(screen.getByLabelText(/All channels assigned/));

    await userEvent.click(screen.getByLabelText(/Read own device/));
    await userEvent.click(screen.getByLabelText(/Publish messages/));
    expect(
      screen.getByRole("button", { name: "Issue credential" }),
    ).toBeDisabled();
  });

  it("sends exactly what was chosen, then reveals the token only until it is acknowledged", async () => {
    const issueCredential = vi.fn(() => Promise.resolve(issued));
    const { onClose, onIssued } = renderModal(fakeApi({ issueCredential }));

    await userEvent.click(screen.getByLabelText(/Read messages/));
    await userEvent.type(screen.getByLabelText(/Label/), "Kitchen Pi");
    await userEvent.click(screen.getByLabelText(/Only specific channels/));
    await userEvent.click(screen.getByLabelText(/General/));
    await userEvent.selectOptions(screen.getByLabelText("Lifetime"), "30");
    await userEvent.click(
      screen.getByRole("button", { name: "Issue credential" }),
    );

    expect(issueCredential).toHaveBeenCalledWith({
      deviceId: "d1",
      scopes: ["device:read", "channel:read"],
      allowedChannelIds: ["c-a"],
      ttlDays: 30,
      label: "Kitchen Pi",
    });
    expect(onIssued).toHaveBeenCalledTimes(1);

    expect(await screen.findByTestId("issued-token")).toHaveTextContent(
      issued.token,
    );
    expect(
      screen.getByText("This is the only time it is shown."),
    ).toBeVisible();

    const done = screen.getByRole("button", { name: "Done" });
    expect(done).toBeDisabled();
    await userEvent.click(done);
    expect(onClose).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByLabelText(/I have copied and stored this token/),
    );
    await userEvent.click(done);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("can't be dismissed with Escape while the token is showing", async () => {
    const { onClose } = renderModal(
      fakeApi({ issueCredential: vi.fn(() => Promise.resolve(issued)) }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Issue credential" }),
    );
    await screen.findByTestId("issued-token");

    await userEvent.keyboard("{Escape}");
    screen
      .getByRole("dialog", { hidden: true })
      .dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("issued-token")).toBeVisible();
  });

  it("shows the server's reason and keeps the form when issuing fails", async () => {
    const issueCredential = vi.fn(() =>
      Promise.reject(new ApiError(400, "Device not found or not active.")),
    );
    const { onIssued } = renderModal(fakeApi({ issueCredential }));

    await userEvent.click(
      screen.getByRole("button", { name: "Issue credential" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Device not found or not active.",
    );
    expect(
      screen.getByRole("button", { name: "Issue credential" }),
    ).toBeEnabled();
    expect(onIssued).not.toHaveBeenCalled();
    expect(screen.queryByTestId("issued-token")).toBeNull();
  });
});

describe("ConfirmDialog", () => {
  it("runs the action, and reports a failure without closing", async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(404, "Credential not found."))
      .mockResolvedValueOnce(undefined);
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        title="Revoke this credential?"
        message="It stops working immediately."
        confirmLabel="Revoke credential"
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Revoke credential" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Credential not found.",
    );
    expect(onClose).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole("button", { name: "Revoke credential" }),
    );
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(2));
  });

  it("hides internal details for unexpected errors", async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValue(new TypeError("secret internal detail"));
    render(
      <ConfirmDialog
        title="Sure?"
        message="x"
        confirmLabel="Do it"
        onConfirm={onConfirm}
        onClose={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Do it" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong. Please try again.");
    expect(alert).not.toHaveTextContent("secret internal detail");
  });
});
