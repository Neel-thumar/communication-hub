import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { DocsApp } from "./DocsApp";

function at(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <DocsApp />
    </MemoryRouter>,
  );
}

describe("public docs", () => {
  it.each([
    ["/docs", "Linkwell documentation"],
    ["/docs/guide", "User guide"],
    ["/docs/api", "API reference"],
    ["/docs/agents", "For AI agents and chat bots"],
    ["/docs/ideas", "Project ideas"],
  ])("renders %s without an admin session", (path, heading) => {
    at(path);
    expect(
      screen.getByRole("heading", { level: 1, name: heading }),
    ).toBeTruthy();
  });

  it("sends unknown docs paths to the overview", () => {
    at("/docs/nope");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(
      /documentation/,
    );
  });
});

describe("project ideas", () => {
  it("filters cards and opens one with its prompt", async () => {
    at("/docs/ideas");
    const cards = () =>
      screen.getAllByRole("button", { name: /Get the prompt/ });
    const all = cards().length;
    fireEvent.click(screen.getByRole("button", { name: /Can encrypt/ }));
    expect(cards().length).toBeLessThan(all);
    fireEvent.change(screen.getByLabelText("Search ideas"), {
      target: { value: "zzz-nothing" },
    });
    expect(screen.getByText("No idea matches that yet.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(cards().length).toBe(all);

    fireEvent.click(screen.getByRole("button", { name: /Approval inbox/ }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Project: Approval inbox for agents/)).toBeTruthy();
    expect(window.location.hash).toBe("#idea-approval-inbox");
    fireEvent.click(screen.getByRole("button", { name: /Next idea/ }));
    expect(screen.getByText(/Project: Home control/)).toBeTruthy();
  });

  it("adds the encryption paragraph only when switched on", () => {
    window.location.hash = "#idea-private-messenger";
    at("/docs/ideas");
    expect(screen.queryByText(/I want end-to-end encryption/)).toBeNull();
    fireEvent.click(
      screen.getByRole("switch", { name: "Add end-to-end encryption" }),
    );
    expect(screen.getByText(/I want end-to-end encryption/)).toBeTruthy();
    window.location.hash = "";
  });
});

describe("landing page", () => {
  it("renders the public home page with links to docs and the console", async () => {
    const { LandingPage } = await import("../site/LandingPage");
    render(<LandingPage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(
      /AI agents/,
    );
    expect(
      screen
        .getAllByRole("link", { name: /Admin console/ })[0]
        ?.getAttribute("href"),
    ).toBe("/overview");
    expect(
      screen.getAllByRole("link", { name: /llms\.txt/ }).length,
    ).toBeGreaterThan(0);
  });
});

describe("use-case card stack", () => {
  it("rotates to the next example on click and jumps with the dots", async () => {
    const { LiveDemo } = await import("../site/LiveDemo");
    render(<LiveDemo />);
    const stack = screen.getByRole("button", { name: /Example: Data centre/ });
    fireEvent.click(stack);
    expect(
      screen.getByRole("button", { name: /Example: Healthcare/ }),
    ).toBeTruthy();
    // A click during the 0.9s rotation is ignored on purpose; wait it out.
    fireEvent.click(
      screen.getByRole("button", { name: "Show Agriculture example" }),
    );
    expect(
      screen.queryByRole("button", { name: /Example: Agriculture/ }),
    ).toBeNull();
    await waitFor(
      () => {
        fireEvent.click(
          screen.getByRole("button", { name: "Show Agriculture example" }),
        );
        expect(
          screen.getByRole("button", { name: /Example: Agriculture/ }),
        ).toBeTruthy();
      },
      { timeout: 2500 },
    );
  });
});
