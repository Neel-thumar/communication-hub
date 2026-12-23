import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { buildPrompt, ideas } from "./ideas";
import { IdeasApp } from "./IdeasApp";

const pages = Object.keys(import.meta.glob("./*/Page.tsx"));
const covers = Object.keys(import.meta.glob("./*/Cover.tsx"));

/** WCAG contrast of two #rrggbb colours. */
function contrast(a: string, b: string) {
  const light = (hex: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

describe("every project idea", () => {
  // Every browser has it, jsdom does not.
  beforeAll(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  it("has its own place in the row", () => {
    expect(new Set(ideas.map((i) => i.id)).size).toBe(ideas.length);
    expect(ideas.map((i) => i.order)).toEqual(ideas.map((_, i) => i + 1));
  });

  it.each(ideas.map((i) => [i.id, i] as const))(
    "%s is complete",
    (id, idea) => {
      expect(pages).toContain(`./${id}/Page.tsx`);
      expect(covers).toContain(`./${id}/Cover.tsx`);
      // The server's allowlist only knows ids like this.
      expect(id).toMatch(/^[a-z0-9-]{1,40}$/);
      expect(contrast(idea.colors.bg, idea.colors.ink)).toBeGreaterThan(4.5);
      const prompt = buildPrompt(idea, false);
      expect(prompt).toContain("/llms.txt");
      expect(prompt).toContain("HUB_TOKEN");
      expect(prompt).not.toMatch(/hub_[A-Za-z0-9]{8}|undefined/);
    },
  );

  // Really renders each page once, with its prompt and one title.
  it.each(ideas.map((i) => [i.id, i.title] as const))(
    "%s opens",
    async (id, title) => {
      const { container } = render(
        <MemoryRouter initialEntries={[`/ideas/${id}`]}>
          <IdeasApp />
        </MemoryRouter>,
      );
      expect(
        await screen.findByRole(
          "button",
          { name: /Copy the prompt/ },
          { timeout: 15_000 },
        ),
      ).toBeTruthy();
      expect(container.querySelectorAll("h1")).toHaveLength(1);
      const plain = (s: string) => s.replace(/[^\p{L}]/gu, "").toLowerCase();
      expect(plain(container.querySelector("h1")!.textContent ?? "")).toBe(
        plain(title),
      );
      const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
      expect(new Set(ids).size).toBe(ids.length);
    },
    20_000,
  );
});
