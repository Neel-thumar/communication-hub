import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { HomePage } from "./HomePage";
import {
  play,
  start as toy,
  type Action,
  type Deed,
} from "./scenes/features-state";
import { start as story, tell } from "./scenes/finale-state";
import { risky, start as quiet, step, WORD_MS } from "./scenes/call-state";
import { MobileScene } from "./scenes/Mobile";
import { terminalApp } from "../terminalApp";
import { TerminalScene } from "./scenes/Terminal";

describe("home page", () => {
  it("says what it is and links to sign-in, the docs and llms.txt", () => {
    const { container } = render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(
      /AI agents/,
    );
    const href = (name: RegExp) =>
      screen.getAllByRole("link", { name })[0]?.getAttribute("href");
    expect(href(/Sign in/)).toBe("/login");
    expect(href(/llms\.txt/)).toBe("/llms.txt");
    for (const path of ["guide", "api", "agents"])
      expect(container.querySelector(`a[href="/docs/${path}"]`)).toBeTruthy();

    // Old links to these places are out there, and the page links to itself.
    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [
      "agent-connect",
      "how",
      "mobile-app",
      "call",
      "terminal",
      "security",
    ])
      expect(ids).toContain(id);
    for (const a of container.querySelectorAll('a[href^="#"], a[href^="/#"]'))
      expect(ids).toContain(a.getAttribute("href")!.split("#")[1]);
  });
});

describe("mobile scene", () => {
  it("shows a coming-soon slot while no APK is published", () => {
    render(
      <MobileScene
        release={{
          apkUrl: null,
          version: null,
          sizeMb: null,
          minAndroid: "8.0",
          sha256: null,
          releasedOn: null,
        }}
      />,
    );
    expect(screen.getByText("Android app · coming soon")).toBeTruthy();
    expect(screen.getByText("Coming soon")).toBeTruthy();
    expect(
      screen.queryByRole("link", { name: /Download for Android/ }),
    ).toBeNull();
    expect(
      screen
        .getByRole("link", { name: /open the web chat/ })
        .getAttribute("href"),
    ).toBe("/linkwell-chat");
  });

  it("turns into a download with a QR code once a release is set", () => {
    render(
      <MobileScene
        release={{
          apkUrl: "/downloads/linkwell.apk",
          version: "1.0.0",
          sizeMb: 12.4,
          minAndroid: "8.0",
          sha256: "ab".repeat(32),
          releasedOn: "2027-01-10",
        }}
      />,
    );
    const link = screen.getByRole("link", { name: /Download for Android/ });
    expect(link.getAttribute("href")).toBe("/downloads/linkwell.apk");
    expect(link.hasAttribute("download")).toBe(true);
    expect(screen.getByText("Android app · v1.0.0")).toBeTruthy();
    expect(
      screen.getByText(/Version 1\.0\.0 · 12\.4 MB · Android 8\.0\+/),
    ).toBeTruthy();
    expect(
      screen.getByRole("img", { name: "QR code to download the app" }),
    ).toBeTruthy();
    expect(screen.queryByText("Coming soon")).toBeNull();
  });
});

describe("terminal scene", () => {
  it("is coming soon until the program is published", () => {
    render(
      <TerminalScene release={{ ...terminalApp, installCommand: null }} />,
    );
    expect(screen.getByText("Coming soon")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "See how it will work" })
        .getAttribute("href"),
    ).toBe("/terminal");
  });

  it("offers the program once it is there", () => {
    render(
      <TerminalScene
        release={{
          installCommand: "curl example.test | sh",
          version: "1.0.0",
          sizeMb: 9,
          sha256: [],
          sourceUrl: null,
          systems: ["Linux"],
          minAppVersion: "1.6.0",
        }}
      />,
    );
    expect(screen.queryByText("Coming soon")).toBeNull();
    expect(screen.getByRole("link", { name: "Get the terminal" })).toBeTruthy();
  });

  it("moves the cat, and lets it come back", () => {
    render(<TerminalScene />);
    fireEvent.click(screen.getByRole("button", { name: "play dog.mp3" }));
    expect(screen.getByText("The keyboard is free.")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "play tin-opener.mp3" }),
    );
    expect(screen.getByRole("button", { name: "play dog.mp3" })).toBeTruthy();
  });
});

describe("call your computer", () => {
  const talking = step(step(quiet, { type: "call", now: 0 }), {
    type: "pickup",
    now: 0,
  });

  it("stops mid-sentence when you speak, and sends helpers side by side", () => {
    let call = step(talking, { type: "ask", job: "test", now: WORD_MS * 2 });
    expect(call.lines[0]!.text).toBe("Hello, your—");
    call = step(call, { type: "ask", job: "disk", now: WORD_MS * 99 });
    expect(call.lines[2]!.text).not.toContain("—");
    expect([call.jobs.test, call.jobs.disk]).toEqual(["out", "out"]);
    expect(step(call, { type: "ask", job: "disk", now: 1 })).toBe(call);
  });

  it("never deletes on a spoken word or without the phone's lock", () => {
    const asked = step(talking, { type: "risky", now: 9999 });
    expect(asked.lines.at(-1)!.text).toBe(risky.answer);
    expect(step(asked, { type: "card", now: 9999 }).card).toBe("locked");
  });

  it("still brings the result after you hang up", () => {
    const out = step(talking, { type: "ask", job: "file", now: 9999 });
    const over = step(out, { type: "hangup", now: 99999 });
    expect(over.lines.at(-1)!.text).toMatch(/write you the rest/);
    const done = step(over, { type: "done", job: "file", now: 999999 });
    expect(done.lines.at(-1)!.text).toMatch(/four/);
    expect(step(done, { type: "call", now: 0 }).lines).toEqual([]);
  });
});

describe("pull the plug", () => {
  const all = (...actions: Action[]) => actions.reduce(play, toy);
  const now = (type: Deed): Action => ({ type, now: true });

  it("keeps five messages, and a reader who was away gets those", () => {
    const flooded = all(now("drawer"), now("ring"));
    expect(flooded.shelf).toHaveLength(5);
    expect(flooded.cursor).toBe(toy.cursor);
    const back = play(flooded, now("drawer"));
    expect(back.cursor).toBe(back.shelf.at(-1)?.id);
  });

  it("lets nothing through from an unplugged or fired sender", () => {
    expect(all(now("plug-plant"), now("water")).shelf).toEqual(toy.shelf);
    let t = all(now("fire"));
    for (let i = 0; i < 12; i++) t = play(t, { type: "step" });
    expect(t.shelf.at(-1)!.id).toBeGreaterThan(toy.shelf.at(-1)!.id);
    expect(t.shelf.filter((m) => m.id > 5 && m.from === "toast")).toEqual([]);
  });

  it("can be put back after anything", () => {
    const t = all(now("plug-bell"), now("fire"), now("drawer"), {
      type: "reset",
    });
    expect(t.plugged).toEqual(toy.plugged);
    expect([t.fired, t.away]).toEqual([false, false]);
    expect(t.shelf).toEqual(toy.shelf);
  });
});

describe("the last answer", () => {
  it("drops the old backups only for the one right reply", () => {
    for (const reply of ["all", "wait"] as const)
      expect(tell(story, { type: "reply", reply, now: true }).phase).toBe(
        "asking",
      );
    const done = tell(story, { type: "reply", reply: "keep", now: true });
    expect([done.phase, done.says]).toEqual(["done", "Done. 35 deleted."]);
    expect(tell(done, { type: "night" }).phase).toBe("asking");
  });

  it("answers in the page", () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete all 40." }));
    expect(
      screen.getAllByText(/Number 38 is from this week/).length,
    ).toBeGreaterThan(0);
  });
});
