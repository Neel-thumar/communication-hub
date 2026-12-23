import { describe, expect, it } from "vitest";
import { callGroups } from ".";
import { routeSource as routes, serverSays } from "./serverSource";
import { pathsOf } from "./types";

/** `GET /channels/{}/messages` for every route the server registers. */
function served(): string[] {
  const found: string[] = [];
  const route =
    /(?:server|scope)(?:\.(get|post|put|patch|delete)|\[method\])(?:<[\s\S]*?>)?\(\s*(["`])\/api\/v1(\/[^"`]+)\2/g;
  for (const [, verb, , path] of routes.matchAll(route)) {
    const choices = /\$\{(\w+)\}/.exec(path!)?.[1];
    // Routes registered in a loop: `for (const action of [...] as const)`.
    const values = choices
      ? new RegExp(`const ${choices} of \\[([^\\]]+)\\]`)
          .exec(routes)![1]!
          .match(/\w+/g)!
      : [""];
    for (const value of values) {
      const plain = path!.replace(/\$\{\w+\}/, value).replace(/:\w+/g, "{}");
      for (const v of verb ? [verb] : ["put", "delete"])
        found.push(`${v.toUpperCase()} ${plain}`);
    }
  }
  return [...new Set(found)].sort();
}

const documented = callGroups
  .flatMap((group) => group.calls)
  .flatMap((call) =>
    pathsOf(call).map(
      (path) => `${call.method} ${path.replace(/\{\w+\}/g, "{}")}`,
    ),
  )
  .sort();

describe("the reference", () => {
  it("lists exactly the calls the server has", () => {
    expect(served().length).toBeGreaterThan(80);
    expect(documented).toEqual(served());
  });

  it("has unique anchors in each group", () => {
    for (const { slug, calls } of callGroups) {
      const ids = calls.map((call) => call.id);
      expect(new Set(ids).size, slug).toBe(ids.length);
    }
  });

  it("quotes error texts the server really sends", () => {
    const wrong = callGroups
      .flatMap((group) => group.calls)
      .flatMap((call) => call.errors ?? [])
      .map(([, text]) => text)
      .filter((text) => !serverSays(text));
    expect(wrong).toEqual([]);
    expect(serverSays("Nobody ever wrote this.")).toBe(false);
  });
});
