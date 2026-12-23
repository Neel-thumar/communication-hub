import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { Gallery } from "./Gallery";
import {
  choose,
  halves,
  haves,
  ownIdea,
  quilt,
  readWish,
  times,
  type Have,
} from "./gallery-plan";
import { buildPrompt, ideas } from "./ideas";
import type { Tier } from "./types";

const show = (path = "/ideas") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Gallery />
    </MemoryRouter>,
  );
const list = () =>
  [...document.querySelectorAll("#ideas li a")].map((a) =>
    a.getAttribute("href"),
  );
const pages = Object.keys(import.meta.glob("./*/Page.tsx"));
const every = ideas
  .filter((i) => pages.includes(`./${i.id}/Page.tsx`))
  .map((i) => `/ideas/${i.id}`)
  .sort();

describe("the ideas page", () => {
  it("links to every idea exactly once, whatever you wish for", () => {
    for (const path of [
      "/ideas",
      "/ideas?time=quick",
      "/ideas?have=website&time=quick",
      "/ideas?have=nonsense&time=__proto__",
    ]) {
      const { unmount } = show(path);
      expect(list().sort()).toEqual(every);
      unmount();
    }
  });

  it("puts what suits you first", () => {
    show();
    fireEvent.change(screen.getByLabelText("How much time you have"), {
      target: { value: "quick" },
    });
    const worlds = [...document.querySelectorAll(".gy-quilt a")];
    expect(worlds.length).toBeGreaterThan(0);
    expect(worlds.length).toBeLessThan(every.length);
    for (const w of worlds) expect(w.textContent).toContain("10 minutes");
  });

  it("turns the pages and hands the mix to the prompt", () => {
    show();
    const before = document.querySelector(".gy-sentence")!.textContent!;
    fireEvent.click(screen.getByRole("button", { name: /left page/ }));
    const after = document.querySelector(".gy-sentence")!.textContent!;
    expect(after).not.toBe(before);
    const prompt = () => screen.getByLabelText("The prompt").textContent!;
    expect(prompt()).toContain(after.replace(/\.$/, ""));
    fireEvent.change(screen.getByRole("textbox", { name: "When" }), {
      target: { value: "the cat is hungry" },
    });
    expect(prompt()).toContain("When the cat is hungry, ");
  });

  it("has one main heading and a link home", () => {
    show();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      within(screen.getByRole("banner")).getByText("Linkwell"),
    ).toHaveAttribute("href", "/");
  });
});

describe("the plan behind it", () => {
  it("never shows nothing", () => {
    for (const time of [null, ...Object.keys(times)] as (Tier | null)[])
      for (const have of [null, ...Object.keys(haves)] as (Have | null)[]) {
        const { fit, rest } = choose(ideas, { time, have });
        expect(fit.length).toBeGreaterThan(0);
        expect(fit.length + rest.length).toBe(ideas.length);
      }
  });

  it("knows both halves of every idea", () => {
    for (const i of ideas) expect(halves[i.id], i.id).toBeDefined();
    for (const h of Object.values(halves)) {
      expect(h.when + h.then).not.toMatch(/[.,]$/);
      expect(h.have.length).toBeGreaterThan(0);
    }
  });

  it("fills every row for any count", () => {
    for (let n = 0; n <= 40; n++) {
      const spans = quilt(n);
      expect(spans).toHaveLength(n);
      let row = 0;
      for (const s of spans) {
        row += s;
        expect(row).toBeLessThanOrEqual(12);
        if (row === 12) row = 0;
      }
      expect(row).toBe(0);
    }
  });

  it("reads only wishes it knows", () => {
    const wish = (q: string) => readWish(new URLSearchParams(q));
    expect(wish("time=quick&have=pi")).toEqual({ time: "quick", have: "pi" });
    expect(wish("time=toString&have=")).toEqual({ time: null, have: null });
  });

  it("makes a prompt from any two halves, even empty ones", () => {
    const colors = { bg: "#000", ink: "#fff", accent: "#888" };
    expect(ownIdea(" it  rains, ", "the cat knows.", colors).title).toBe(
      "When it rains, the cat knows",
    );
    expect(buildPrompt(ownIdea("", "", colors))).toContain(
      "When something happens here, something happens there.",
    );
  });
});
