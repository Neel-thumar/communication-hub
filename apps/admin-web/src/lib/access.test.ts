import { describe, expect, it } from "vitest";
import {
  channelIdsOf,
  deviceIdsOf,
  effectiveChannelIds,
  pairKey,
} from "./access";

const assignments = [
  { deviceId: "d1", channelId: "a", assignedAt: "" },
  { deviceId: "d1", channelId: "b", assignedAt: "" },
  { deviceId: "d2", channelId: "a", assignedAt: "" },
];

describe("access helpers", () => {
  it("reads both sides of the assignment relation", () => {
    expect(channelIdsOf(assignments, "d1")).toEqual(["a", "b"]);
    expect(deviceIdsOf(assignments, "a")).toEqual(["d1", "d2"]);
    expect(pairKey("d1", "a")).toBe("d1:a");
  });

  it("narrows a device's channels by the token's list; empty means all", () => {
    expect(effectiveChannelIds({ allowedChannelIds: [] }, ["a", "b"])).toEqual([
      "a",
      "b",
    ]);
    expect(
      effectiveChannelIds({ allowedChannelIds: ["b", "z"] }, ["a", "b"]),
    ).toEqual(["b"]);
    expect(effectiveChannelIds({ allowedChannelIds: ["z"] }, ["a"])).toEqual(
      [],
    );
  });
});
