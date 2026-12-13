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
    ["/docs", "Communication Hub documentation"],
    ["/docs/guide", "User guide"],
    ["/docs/api", "API reference"],
    ["/docs/agents", "For AI agents and chat bots"],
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
