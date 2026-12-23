import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { DocsApp } from "./DocsApp";
import { errorGroups, slugOf } from "./errors";
import { find } from "./find";
import { newAddress } from "./moved";
import { pages } from "./pages";

/** Like App: DocsApp only gets the /docs addresses. */
function Site() {
  const { pathname, hash } = useLocation();
  return (
    <>
      <output data-testid="where">{pathname + hash}</output>
      {pathname.startsWith("/docs") && <DocsApp />}
    </>
  );
}

function at(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Site />
    </MemoryRouter>,
  );
}
const where = () => screen.getByTestId("where").textContent;

describe("public docs", () => {
  it.each(pages.filter((p) => p.sections.length > 0))(
    "$path has the title and the sections of the map",
    ({ path, title, sections }) => {
      const { container } = at(path);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
      const found = Array.from(
        container.querySelectorAll("main section[id]"),
        (el) => [el.id, el.querySelector("h2")?.textContent],
      );
      expect(found).toEqual(sections.map(([id, name]) => [id, name]));
      expect(document.title).toBe(`${title} · Linkwell docs`);
    },
  );

  it("sends unknown docs paths to the first page", () => {
    at("/docs/nope");
    expect(where()).toBe("/docs");
  });

  it.each([
    ["/docs/ideas", "/ideas"],
    ["/docs/ideas#idea-home-control", "/ideas/home-control"],
    ["/docs/ideas#idea-<b>", "/ideas"],
    ["/docs/ideas#encrypt", "/ideas/handoff"],
  ])("sends the old address %s to %s", (from, to) => {
    at(from);
    expect(where()).toBe(to);
  });

  it.each([
    ["/docs#step-3", "step-3"],
    ["/docs#quickstart", "steps"],
  ])("scrolls to the section of the fresh link %s", (path, id) => {
    const seen: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(this.id);
    };
    at(path);
    expect(seen).toContain(id);
  });
});

/** Every #anchor a docs page has, errors included. */
const anchors = new Map(
  pages.map((page) => [
    page.path,
    new Set([
      ...page.sections.map(([id]) => id as string),
      ...(page.path === "/docs/errors"
        ? errorGroups.flatMap((g) =>
            g.entries.map((e) => slugOf(g.status, e.text)),
          )
        : []),
    ]),
  ]),
);
function leadsSomewhere(link: string): boolean {
  const [path = "", hash = ""] = link.split("#");
  const next = newAddress(path, hash && `#${hash}`);
  if (next?.startsWith("/ideas")) return true;
  if (next) return leadsSomewhere(next);
  const page = anchors.get(path);
  return !!page && (!hash || page.has(hash));
}

describe("links", () => {
  it("lead from every page to a page and section that exist, without the network", () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const broken: string[] = [];
    for (const { path } of pages) {
      const { container, unmount } = at(path);
      for (const a of container.querySelectorAll("a[href]")) {
        const href = a.getAttribute("href")!;
        if (href === "#docs-main" || !/^(\/docs|#)/.test(href)) continue;
        const full = href.startsWith("#") ? path + href : href;
        if (!leadsSomewhere(full)) broken.push(`${path}: ${href}`);
      }
      const ids = Array.from(container.querySelectorAll("[id]"), (el) => el.id);
      expect(ids.length, path).toBe(new Set(ids).size);
      unmount();
    }
    expect(broken).toEqual([]);
    expect(fetched).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("from the rest of the project still work", () => {
    const files = import.meta.glob(
      [
        "../**/*.{ts,tsx}",
        "!./**",
        "../../public/llms.txt",
        "../../../../README.md",
        "../../../api/src/http/**/*.ts",
      ],
      { query: "?raw", import: "default", eager: true },
    ) as Record<string, string>;
    const links = Object.entries(files).flatMap(([file, text]) =>
      [
        ...text.matchAll(
          /(?<![\w.@-])\/docs(?:\/[a-z-]+)*(?:#[a-z0-9-]+)?(?![\w./-]*\.\w)/g,
        ),
      ]
        .map((m) => m[0])
        .filter((link) => !leadsSomewhere(link))
        .map((link) => `${file}: ${link}`),
    );
    expect(links).toEqual([]);
  });

  it.each([
    ["/docs#concepts", "/docs/access#words"],
    ["/docs#quickstart", "/docs#steps"],
    ["/docs/api#auth", "/docs/access#tokens"],
    ["/docs/api#encryption", "/docs/encryption"],
    ["/docs/api#device", "/docs/api/me"],
    ["/docs/api#messages", "/docs/api#messages"],
    ["/docs/agents#loop", "/docs/read#loop"],
    ["/docs/agents#connect", "/docs/agents#connect"],
    ["/docs/guide#troubleshooting", "/docs/errors"],
    ["/docs/api/no-such-group", "/docs/api"],
  ])("sends the old address %s to %s", (from, to) => {
    at(from);
    expect(where()).toBe(to);
  });
});

describe("the pretend hub on the first page", () => {
  it("delivers a message, refuses it without access, and never uses the network", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const user = userEvent.setup();
    const { container } = at("/docs");
    const phone = container.querySelector<HTMLElement>(".d-phone")!;
    const said = () =>
      container.querySelector(".d-try [role=status]")!.textContent;
    const field = screen.getByLabelText("Message from backup-agent");
    expect(screen.queryByRole("button", { name: /access/ })).toBeNull();

    await user.clear(field);
    await user.type(field, "It's done{Enter}");
    expect(within(phone).getByText("It's done")).toBeTruthy();
    expect(said()).toMatch(/^201 Created/);
    expect(container.querySelector(".d-try-request")!.textContent).toContain(
      `'{"payload":{"text":"It'\\''s done"}}'`,
    );

    await user.click(screen.getByRole("button", { name: /take away/ }));
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(said()).toMatch(/^404 Not Found/);
    expect(container.querySelector(".d-try-answer")!.textContent).toContain(
      "Channel not found.",
    );
    expect(phone.querySelectorAll(".d-bubble")).toHaveLength(1);
    expect(fetched).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("examples and Find", () => {
  it("keeps one language for all examples", async () => {
    const user = userEvent.setup();
    at("/docs");
    await user.click(screen.getAllByRole("tab", { name: "Python" })[0]!);
    for (const tab of screen.getAllByRole("tab", { name: "Python" })) {
      expect(tab.getAttribute("aria-selected")).toBe("true");
    }
    expect(localStorage.getItem("linkwell-docs-lang")).toBe("Python");
  });

  it("opens with a slash and goes to a section", async () => {
    const user = userEvent.setup();
    at("/docs");
    fireEvent.keyDown(document.body, { key: "/" });
    const field = screen.getByRole("searchbox", { name: "Find" });
    await user.type(field, "pairing code{Enter}");
    expect(where()).toBe("/docs#step-1");
  });
});

describe("looking up", () => {
  it("narrows the list of calls", async () => {
    const user = userEvent.setup();
    const { container } = at("/docs/api");
    await user.type(screen.getByLabelText("Narrow this list"), "post pair");
    const shown = Array.from(
      container.querySelectorAll(".d-index:not([hidden]) li code"),
      (el) => el.textContent,
    );
    expect(shown).toContain("/pair");
    expect(shown).not.toContain("/devices/me/peers");
  });

  it.each([
    ["Channel not found.", "/docs/errors#channel-not-found"],
    ["429", "/docs/errors"],
    ["/devices/me/changes", "/docs/api/me#changes"],
    ["renew", "/docs/access#tokens"],
    [
      '{"error":{"code":"not_found","message":"Channel not found.","requestId":"req-9"}}',
      "/docs/errors#channel-not-found",
    ],
    [
      "Payload is 81234 bytes; this channel allows 4096.",
      "/docs/errors#payload-is",
    ],
    [
      "You have reached your limit of 80 devices. Ask an admin to raise it.",
      "/docs/errors#you-have-reached",
    ],
    ["max length", "/docs/errors#limits"],
    ["authentification", "/docs/access"],
    ["webhook", "/docs/live#when"],
    ["websocket", "/docs/live"],
  ])("finds %s", (query, to) => {
    expect(find(query)[0]?.to).toContain(to);
  });
});

describe("the other demos", () => {
  it("moves the bookmark to the newest message", async () => {
    const user = userEvent.setup();
    const { container } = at("/docs/read");
    await user.click(screen.getByRole("button", { name: /Ask for new/ }));
    const answers = container.querySelectorAll(".d-read-answer li");
    expect(answers).toHaveLength(2);
    expect(answers[0]!.textContent).toContain("2062");
    expect(screen.getByText("Bookmark: 2062")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Ask for new/ }));
    expect(
      container.querySelector(".d-toy [role=status]")!.textContent,
    ).toMatch(/^Nothing new/);
  });

  it("answers with the first check that fails", async () => {
    const user = userEvent.setup();
    const { container } = at("/docs/access");
    const said = () =>
      container.querySelector(".d-toy [role=status]")!.textContent;
    expect(said()).toContain("201 Created");
    await user.click(screen.getByRole("button", { name: /Break check 4/ }));
    expect(said()).toContain("400 Bad Request");
    await user.click(screen.getByRole("button", { name: /Break check 2/ }));
    expect(said()).toContain("403 Forbidden");
    await user.click(screen.getByRole("button", { name: /Break check 1/ }));
    expect(said()).toContain("401 Unauthorized");
  });
});
