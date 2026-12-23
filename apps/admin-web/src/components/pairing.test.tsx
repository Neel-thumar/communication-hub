import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { devicePresets } from "../lib/presets";
import { PairingBox } from "./PairingBox";

vi.mock("../lib/auth", () => ({
  useApi: () => ({
    createPairingCode: () =>
      Promise.resolve({
        code: "ABCD-EFGH",
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
      }),
  }),
}));

describe("PairingBox", () => {
  // Opening the chat page spends the code, and then a script has none left.
  it.each(devicePresets)("tells a $id what to do with the code", async (p) => {
    render(<PairingBox deviceId="d1" preset={p} />);
    fireEvent.click(screen.getByRole("button", { name: "Make a code" }));
    expect(await screen.findByText("ABCD-EFGH")).toBeTruthy();
    const program = p.id === "script" || p.id === "server";
    expect(screen.queryByText(/No key to copy/) === null).toBe(program);
    expect(
      screen.queryByRole("link", { name: "see how" })?.getAttribute("href"),
    ).toBe(program ? "/docs#step-2" : undefined);
  });
});
