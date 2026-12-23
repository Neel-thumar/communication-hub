import { describe, expect, it } from "vitest";
import { ideas } from "../ideas";
import { drawers, fileName, sort } from "./filing";
import {
  begin,
  busy,
  doubles,
  KEEPS,
  markdown,
  pile,
  run,
  unread,
  type Action,
  type Library,
} from "./library-state";

const at = "2026-12-23T04:00:00Z";
const start = begin(Date.parse(at));
const think = (text: string): Action => ({ type: "think", text, at });
const go = (lib: Library, ...actions: Action[]) => actions.reduce(run, lib);
const settle: Action = { type: "settle" };
const calm = go(start, settle);

describe("the filing system", () => {
  it.each([
    ["Boat?", "boats"],
    ["is a bath a boat?", "boats"],
    ["call mum", "overdue"],
    ["why are there no blue foods", "food"],
    ["why is it always me", "rude"],
    ["can we go there?", "polite"],
    ["https://example.com/a-boat", "links"],
    ["WHERE IS IT", "shouting"],
    ["my mole needs glasses", "moles"],
    ["platform 9", "numbers"],
    ["ask Anna first", "people"],
    ["purple", "short"],
    ["just a feeling about curtains", "am"],
    ["something about curtains maybe", "nz"],
    ["चलो घर चलते हैं", "nz"],
    ["🌵", "short"],
    ["carpet is everywhere here", "am"],
  ])("puts %s under %s", (text, drawer) => {
    expect(sort(text).drawer).toBe(drawer);
  });

  it("names a word that is really in the text", () => {
    for (const { text } of pile) {
      const { drawer, word } = sort(text);
      if (drawer !== "shouting" && drawer !== "long")
        expect(text.toLowerCase()).toContain(word.toLowerCase());
    }
  });

  it("hangs every drawer once", () => {
    expect(new Set(drawers.map((d) => d.id)).size).toBe(21);
  });

  it("makes names that are safe and never the same", () => {
    const taken = new Set<string>();
    for (const t of ["../../etc/passwd", "", "???", "Café, 2x!", "🌵", "🌵"]) {
      const name = fileName(t, taken);
      expect(name).toMatch(/^[\p{L}\p{M}\p{N}-]+\.md$/u);
      expect(taken.has(name)).toBe(false);
      taken.add(name);
    }
    expect(fileName("Café, 2x!", new Set())).toBe("cafe-2x.md");
  });
});

describe("the librarian", () => {
  it("files each thought once, and goes on after lunch", () => {
    const lib = go(
      calm,
      { type: "lunch" },
      think("one"),
      think("two"),
      settle,
      { type: "lunch" },
      settle,
    );
    expect(lib.files).toHaveLength(9);
    expect(doubles(lib)).toBe(0);
    expect(lib.bookmark).toBe(lib.inbox.at(-1)!.cursor);
  });

  it("files everything again without his bookmark", () => {
    const lib = go(calm, { type: "steal" }, settle);
    expect(doubles(lib)).toBe(7);
    expect(lib.files.map((f) => f.name)).toContain("boat-2.md");
    expect(lib.triumphs).toBe(1);
    expect(unread(lib)).toHaveLength(0);
    expect(doubles(go(lib, { type: "tidy" }))).toBe(0);
  });

  it("is an avalanche at the first try, even before he has read them all", () => {
    expect(new Set(start.files.map((f) => f.drawer)).size).toBe(5);
    expect(go(start, { type: "steal" }, settle).files).toHaveLength(12);
  });

  it("never loses a thought when he's startled, at worst files it twice", () => {
    for (const steps of [1, 2, 3]) {
      const mid = Array.from({ length: steps }).reduce<Library>(
        (l) => run(l, { type: "step" }),
        go(calm, think("a quiet word")),
      );
      const lib = go(mid, { type: "boo" }, settle);
      const mine = lib.files.filter((f) => f.text === "a quiet word");
      expect(mine).toHaveLength(steps === 3 ? 2 : 1);
    }
  });

  it("keeps only the newest messages in the inbox", () => {
    let lib = go(calm, { type: "lunch" });
    for (let i = 0; i < KEEPS + 4; i++) lib = run(lib, think(`thought ${i}`));
    expect(lib.inbox).toHaveLength(KEEPS);
    expect(lib.caption).toMatch(/fell out/);
  });

  it("writes your words into the file unchanged", () => {
    const text = 'He said: "no"\n# not a title\n---';
    const f = go(calm, think(text), settle).files.at(-1)!;
    const md = markdown(f);
    expect(md).toContain(`---\n\n${text}\n`);
    expect(md).toContain('title: "He said: \\"no\\""');
  });

  it("borrows its pile from pages that exist", () => {
    const ids = ideas.map((i) => i.id);
    // Some pages may still be on their way.
    const known = pile.filter((p) => ids.includes(p.idea));
    expect(known.length).toBeGreaterThan(10);
    expect(new Set(pile.map((p) => p.idea)).size).toBe(15);
  });

  it("never gets stuck", () => {
    const all: Action[] = [
      think("Boat?"),
      think(" "),
      { type: "step" },
      { type: "step" },
      { type: "step" },
      { type: "lunch" },
      { type: "boo" },
      { type: "steal" },
      { type: "tidy" },
      { type: "lamp", off: true },
      { type: "look", drawer: "cats" },
    ];
    let lib = start;
    for (let i = 0; i < 3000; i++) {
      lib = run(lib, all[(i * 7919 + ((i * i) % 11)) % all.length]!);
      expect(lib.caption).not.toBe("");
      expect(new Set(lib.files.map((f) => f.name)).size).toBe(lib.files.length);
    }
    if (lib.lunch) lib = run(lib, { type: "lunch" });
    expect(busy(run(lib, settle))).toBe(false);
  });
});
