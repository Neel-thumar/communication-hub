import { expect, it } from "vitest";
import { errorGroups } from "./errors";
import { serverSays } from "./reference/serverSource";

it("explains only texts the server really sends", () => {
  const wrong = errorGroups
    .flatMap((group) => group.entries)
    .map((entry) => entry.text)
    .filter((text) => !serverSays(text));
  expect(wrong).toEqual([]);
});
