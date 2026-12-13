import { render, screen } from "@testing-library/react";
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
