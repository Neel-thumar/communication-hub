import { describe, expect, it } from "vitest";
import type { AuditEventDto } from "../api/client";
import { auditActor, auditSubject, describeAuditEvent } from "./audit";

const event = (overrides: Partial<AuditEventDto> = {}): AuditEventDto => ({
  id: "e1",
  cursor: "1",
  occurredAt: "2026-12-01T00:00:00.000Z",
  action: "account.login.failed",
  actorType: "anonymous",
  actorId: null,
  actorLabel: null,
  targetType: null,
  targetId: null,
  targetLabel: null,
  ip: null,
  details: {},
  ...overrides,
});

describe("audit descriptions", () => {
  it("names known actions and falls back to the raw action for new ones", () => {
    expect(describeAuditEvent(event())).toEqual({
      title: "Sign-in failed",
      tone: "red",
    });
    for (const action of [
      "device.enabled",
      "device.renamed",
      "device.channel_assigned",
      "device.channel_unassigned",
      "credential.updated",
      "channel.updated",
      "channel.enabled",
    ]) {
      expect(describeAuditEvent(event({ action })).title).not.toBe(action);
    }
    expect(describeAuditEvent(event({ action: "future.thing" }))).toEqual({
      title: "future.thing",
      tone: "slate",
    });
  });

  it("says who acted, without inventing a name for operators or strangers", () => {
    expect(auditActor(event({ actorType: "operator" }))).toBe(
      "Operator (command line)",
    );
    expect(auditActor(event())).toBe("Unknown");
    expect(
      auditActor(event({ actorType: "account", actorLabel: "neel" })),
    ).toBe("neel");
  });

  it("combines the target, a readable failure reason and granted scopes", () => {
    expect(auditSubject(event({ details: { reason: "bad_password" } }))).toBe(
      "wrong password",
    );
    expect(
      auditSubject(
        event({
          action: "credential.issued",
          targetId: "12345678-aaaa",
          details: { scopes: ["channel:read", "channel:publish"] },
        }),
      ),
    ).toBe("12345678 · channel:read, channel:publish");
    expect(auditSubject(event({ targetLabel: "Laptop" }))).toBe("Laptop");
    expect(auditSubject(event())).toBe("");
  });
});
