import { describe, expect, it } from "vitest";
import {
  credentialStatus,
  expiresSoon,
  formatBytes,
  formatRelative,
  scopeShortLabel,
} from "./format";

const now = new Date("2026-12-12T12:00:00Z");
const iso = (ms: number) => new Date(now.getTime() + ms).toISOString();
const day = 86_400_000;

describe("credentialStatus", () => {
  it("treats the exact expiry instant as expired, as the server does", () => {
    expect(credentialStatus({ expiresAt: iso(1), revokedAt: null }, now)).toBe(
      "active",
    );
    expect(credentialStatus({ expiresAt: iso(0), revokedAt: null }, now)).toBe(
      "expired",
    );
    expect(
      credentialStatus({ expiresAt: iso(-day), revokedAt: null }, now),
    ).toBe("expired");
  });

  it("lets revocation win over expiry", () => {
    expect(
      credentialStatus({ expiresAt: iso(-day), revokedAt: iso(-2 * day) }, now),
    ).toBe("revoked");
    expect(
      credentialStatus({ expiresAt: iso(day), revokedAt: iso(-1000) }, now),
    ).toBe("revoked");
  });
});

describe("expiresSoon", () => {
  it("flags only active credentials within 14 days", () => {
    expect(
      expiresSoon({ expiresAt: iso(14 * day), revokedAt: null }, now),
    ).toBe(true);
    expect(
      expiresSoon({ expiresAt: iso(14 * day + 1), revokedAt: null }, now),
    ).toBe(false);
    expect(expiresSoon({ expiresAt: iso(-1), revokedAt: null }, now)).toBe(
      false,
    );
    expect(
      expiresSoon({ expiresAt: iso(day), revokedAt: iso(-1000) }, now),
    ).toBe(false);
  });
});

describe("formatRelative", () => {
  it("picks the largest sensible unit in both directions", () => {
    expect(formatRelative(iso(3 * day + 5000), now)).toMatch(/3 days/);
    expect(formatRelative(iso(-2 * 3_600_000), now)).toMatch(/2 hours ago/);
    expect(formatRelative(iso(-5 * 60_000), now)).toMatch(/5 minutes ago/);
    expect(formatRelative(iso(20_000), now)).toBe("just now");
  });
});

describe("labels", () => {
  it("knows the scopes and passes unknown ones through unchanged", () => {
    expect(scopeShortLabel("channel:publish")).toBe("Publish");
    expect(scopeShortLabel("something:new")).toBe("something:new");
  });

  it("formats sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(8192)).toBe("8 KiB");
  });
});
