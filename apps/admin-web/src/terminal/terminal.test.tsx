import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { terminalApp } from "../site/terminalApp";
import { buildTicks, desk, live, type Act, type Desk } from "./desk-state";
import { TerminalPage } from "./TerminalPage";

const play = (acts: Act[], from: Desk = desk) => acts.reduce(live, from);
const run = (text: string): Act => ({ type: "run", text });
const ticks = (n: number): Act[] =>
  Array.from({ length: n }, () => ({ type: "tick" }));
const soon = { ...terminalApp, installCommand: null };

describe("the desk", () => {
  it("keeps building while the phone is away, and warms the cat", () => {
    const s = play([run("./build.sh"), { type: "away" }, ...ticks(buildTicks)]);
    expect(s.away).toBe(true);
    expect(s.build).toBeNull();
    expect(s.lines).toContain("Build finished.");
    expect(s.cat).toBe("laptop");
    // It leaves when the laptop has cooled down, and then nothing changes.
    const cold = play(ticks(10), s);
    expect(cold.cat).toBe("sill");
    expect(live(cold, { type: "tick" })).toBe(cold);
  });

  it("Ctrl+C stops the build, and typing during it does nothing", () => {
    const busy = play([run("./build.sh"), ...ticks(3)]);
    expect(live(busy, run("ls"))).toBe(busy);
    const s = live(busy, { type: "stop" });
    expect(s.build).toBeNull();
    expect(s.lines.slice(-2)).toEqual(["^C", "home:~$ "]);
  });

  it("eject costs a mug once, dinner calls the cat", () => {
    const s = play([run("eject"), run("eject"), run("cat todo.txt")]);
    expect(s).toMatchObject({ mug: false, tray: false });
    expect(s.lines).toContain("2. buy a mug");
    expect(live(s, run('spd-say "Dinner"')).cat).toBe("bowl");
    expect(live(s, run("spd-say hello")).cat).toBe("sill");
  });
});

describe("TerminalPage", () => {
  it("is coming soon without a release, and has nothing to install", () => {
    render(<TerminalPage release={soon} />);
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy the line" })).toBeNull();
  });

  it("shows the release when there is one", () => {
    render(
      <TerminalPage
        release={{
          installCommand: "install-me",
          version: "9.9",
          sizeMb: 8,
          sha256: [{ file: "the-program", sum: "abc" }],
          sourceUrl: "https://example.com/src",
          systems: ["Linux"],
          minAppVersion: "2.0",
        }}
      />,
    );
    expect(screen.getByText("install-me")).toBeInTheDocument();
    expect(screen.getByText(/Version 9.9 · 8 MB/)).toBeInTheDocument();
    expect(screen.getByText("SHA-256 of the-program: abc")).toBeInTheDocument();
    expect(screen.queryByText("Coming soon")).toBeNull();
  });

  it("can be typed in, put away, unlocked and stopped with the key row", async () => {
    render(<TerminalPage release={soon} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Type a command"), "ls{Enter}");
    expect(screen.getByRole("log")).toHaveTextContent("todo.txt");
    await user.click(screen.getByRole("button", { name: "./build.sh" }));
    await user.click(screen.getByRole("button", { name: "Put it away" }));
    expect(screen.getByText(/The build doesn’t mind/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Unlock/ }));
    await user.click(screen.getByRole("button", { name: "Ctrl" }));
    await user.click(screen.getByRole("button", { name: "C" }));
    expect(screen.getByRole("log")).toHaveTextContent("^C");
  });
});
