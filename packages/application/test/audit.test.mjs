import assert from "node:assert/strict";
import { test } from "node:test";
import { AuditService, InputError, sanitizeDetails } from "../dist/index.js";

function setup({ failRecord = false, rows = [] } = {}) {
  const state = { recorded: [], deleted: [], warnings: [], listArgs: null };
  const repository = {
    record: async (event) => {
      if (failRecord) throw new Error("db down");
      state.recorded.push(event);
    },
    list: async (filter, limit, before) => {
      state.listArgs = [filter, limit, before];
      return rows.slice(0, limit);
    },
    deleteOlderThan: async (cutoff, batch) => {
      state.deleted.push([cutoff, batch]);
      return state.deleteResults?.shift() ?? 0;
    },
  };
  const service = new AuditService(
    repository,
    { warn: (details, text) => state.warnings.push([details, text]) },
    () => new Date("2026-12-12T00:00:00Z"),
  );
  return { service, state };
}

test("secret-looking keys are dropped at any depth, text is clipped, and non-JSON is ignored", () => {
  const cleaned = sanitizeDetails({
    reason: "bad_password",
    password: "hunter2",
    newPassword: "x",
    token: "hubt_abc",
    Authorization: "Bearer x",
    csrfToken: "c",
    cookie: "session=1",
    credentialPepper: "p",
    apiKey: "k",
    verifier: "v",
    scopes: ["device:read"],
    nested: { ok: 1, secret: "s", deeper: { tooDeep: true } },
    long: "é".repeat(500),
    fn: () => 1,
    undef: undefined,
    big: 10n,
  });

  assert.deepEqual(Object.keys(cleaned).sort(), [
    "long",
    "nested",
    "reason",
    "scopes",
  ]);
  assert.equal(cleaned.reason, "bad_password");
  assert.deepEqual(cleaned.scopes, ["device:read"]);
  assert.deepEqual(cleaned.nested, { ok: 1 });
  assert.equal(Array.from(cleaned.long).length, 200);
  assert.equal(JSON.stringify(cleaned).includes("hunter2"), false);
});

test("details are bounded: too many keys, long lists, and oversize payloads", () => {
  const many = sanitizeDetails(
    Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`k${i}`, i])),
  );
  assert.equal(Object.keys(many).length, 20);
  assert.equal(
    sanitizeDetails({ list: Array.from({ length: 100 }, (_, i) => i) }).list
      .length,
    20,
  );

  const huge = Object.fromEntries(
    Array.from({ length: 20 }, (_, i) => [`k${i}`, "x".repeat(200)]),
  );
  assert.deepEqual(sanitizeDetails(huge), { truncated: true });
  assert.deepEqual(sanitizeDetails(undefined), {});
});

test("recording fills every field, clips labels, and sanitizes details", async () => {
  const { service, state } = setup();
  await service.record({
    action: "credential.issued",
    actorType: "account",
    actorId: "a1",
    actorLabel: "n".repeat(300),
    targetType: "credential",
    targetId: "c1",
    ip: "1".repeat(100),
    details: { scopes: ["x"], token: "hubt_secret" },
  });
  const [event] = state.recorded;
  assert.equal(event.actorLabel.length, 100);
  assert.equal(event.ip.length, 64);
  assert.equal(event.targetLabel, null);
  assert.deepEqual(event.details, { scopes: ["x"] });

  await service.record({ action: "account.logout", actorType: "operator" });
  assert.deepEqual(state.recorded[1], {
    action: "account.logout",
    actorType: "operator",
    actorId: null,
    actorLabel: null,
    targetType: null,
    targetId: null,
    targetLabel: null,
    ip: null,
    details: {},
  });
});

test("recording never throws: a failed write or an unknown action is only logged", async () => {
  const down = setup({ failRecord: true });
  await assert.doesNotReject(
    down.service.record({ action: "account.logout", actorType: "account" }),
  );
  assert.equal(down.state.warnings.length, 1);
  assert.equal(down.state.warnings[0][0].action, "account.logout");

  const unknown = setup();
  await assert.doesNotReject(
    unknown.service.record({ action: "made.up", actorType: "account" }),
  );
  assert.equal(unknown.state.recorded.length, 0);
  assert.equal(unknown.state.warnings.length, 1);
});

test("listing validates its inputs and reports the next cursor exactly", async () => {
  const rows = Array.from({ length: 5 }, (_, i) => ({
    id: `e${i}`,
    cursor: String(50 - i),
  }));
  const { service, state } = setup({ rows });

  for (const options of [
    { limit: 0 },
    { limit: 201 },
    { limit: 1.5 },
    { before: "abc" },
    { before: "1".repeat(19) },
    { filter: { action: "nope" } },
  ]) {
    await assert.rejects(
      service.list(options),
      InputError,
      JSON.stringify(options),
    );
  }

  const page = await service.list({
    limit: 2,
    before: "99",
    filter: { actionPrefix: "account.login" },
  });
  assert.deepEqual(
    page.events.map((e) => e.cursor),
    ["50", "49"],
  );
  assert.equal(page.nextCursor, "49");
  assert.deepEqual(state.listArgs, [
    { actionPrefix: "account.login" },
    3,
    "99",
  ]);

  const last = await service.list({ limit: 10 });
  assert.equal(last.nextCursor, null);
  assert.equal(state.listArgs[1], 11);
});

test("purge deletes in batches until done and rejects a nonsensical retention", async () => {
  const { service, state } = setup();
  state.deleteResults = [1000, 1000, 37];
  assert.equal(await service.purge(30), 2037);
  assert.equal(state.deleted.length, 3);
  assert.equal(state.deleted[0][0].toISOString(), "2026-11-12T00:00:00.000Z");
  assert.equal(state.deleted[0][1], 1000);

  state.deleted.length = 0;
  assert.equal(await service.purge(), 0, "nothing old: one cheap query");
  assert.equal(
    state.deleted[0][0].toISOString(),
    "2026-09-13T00:00:00.000Z",
    "defaults to 90 days",
  );
  for (const days of [0, -1, 1.5]) {
    await assert.rejects(service.purge(days), InputError);
  }
});
