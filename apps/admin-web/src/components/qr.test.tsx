import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QrCode } from "./QrCode";

const rects = (el: HTMLElement) => el.querySelectorAll("rect").length;

describe("QrCode", () => {
  it("draws an accessible SVG with a quiet zone and no images", () => {
    const { container } = render(
      <QrCode value="https://x.test/a#pair=ABCD-EFGH" label="QR" />,
    );
    const svg = screen.getByRole("img", { name: "QR" });
    expect(svg.tagName.toLowerCase()).toBe("svg");
    const [, , w, h] = svg.getAttribute("viewBox")!.split(" ").map(Number);
    expect(w).toBe(h);
    expect(w! - 8).toBeGreaterThanOrEqual(21); // version 1 is 21 modules
    expect(container.querySelector("image, foreignObject")).toBeNull();
    expect(rects(container)).toBeGreaterThan(50);
  });

  it("is deterministic and different values give different codes", () => {
    const a = render(<QrCode value="one" label="a" />).container.innerHTML;
    const b = render(<QrCode value="one" label="a" />).container.innerHTML;
    const c = render(<QrCode value="two" label="a" />).container.innerHTML;
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});
