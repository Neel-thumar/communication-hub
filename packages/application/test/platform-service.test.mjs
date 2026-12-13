import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import {
  AccountService,
  ChannelService,
  DeviceRegistry,
  defaultMaxChannels,
  defaultMaxDevices,
  ForbiddenError,
  InputError,
  NotFoundError,
  PlatformService,
} from "../dist/index.js";

const adminId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const userId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const otherAdminId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const now = new Date("2026-12-13T00:00:00Z");
const acct = (id, role, status = "active") => ({
  id,
  username: role + id.slice(0, 2),
  role,
  status,
  createdAt: now,
});
const overview = (account, extra = {}) => ({
  account,
  maxDevices: null,
  maxChannels: null,
  deviceCount: 0,
  channelCount: 0,
  ...extra,
});

function platformSetup(accounts) {
  const calls = [];
  const byId = new Map(accounts.map((o) => [o.account.id, o]));
  const repo = {
    listAccounts: async () => [...byId.values()],
    findOverview: async (id) => byId.get(id) ?? null,
    setStatus: async (id, status) => {
      calls.push(["setStatus", id, status]);
      return byId.get(id).account;
    },
    setQuotas: async (id, q) => {
      calls.push(["setQuotas", id, q]);
      return byId.get(id);
    },
    deleteAccount: async (id) => {
      calls.push(["deleteAccount", id]);
      return { channelIds: ["ch1"] };
    },
    usage: async (id) => byId.get(id) ?? null,
    stats: async () => ({}),
    createReport: async (input) => {
      calls.push(["createReport", input]);
      return calls.result ?? "ok";
    },
    listReports: async () => [],
    resolveReport: async (id, admin, status) => {
      calls.push(["resolveReport", id, status]);
      return { id, channelId: "11111111-1111-4111-8111-111111111111", status };
    },
    disableChannel: async (id) => {
      calls.push(["disableChannel", id]);
      return true;
    },
  };
  return { service: new PlatformService(repo, () => now), calls };
}

test("admins can suspend users, but not themselves or other admins", async () => {
  const { service, calls } = platformSetup([
    overview(acct(adminId, "admin")),
    overview(acct(userId, "user")),
    overview(acct(otherAdminId, "admin")),
  ]);
  await service.setStatus(adminId, userId, "disabled");
  assert.deepEqual(calls[0], ["setStatus", userId, "disabled"]);
  await assert.rejects(
    service.setStatus(adminId, adminId, "disabled"),
    ForbiddenError,
  );
  await assert.rejects(
    service.setStatus(adminId, otherAdminId, "disabled"),
    ForbiddenError,
  );
  await assert.rejects(
    service.setStatus(adminId, userId, "banned"),
    InputError,
  );
  await assert.rejects(
    service.setStatus(adminId, "nope", "active"),
    NotFoundError,
  );
  assert.equal(calls.length, 1);
});

test("deleting needs a user other than yourself; admins stay out of reach", async () => {
  const { service, calls } = platformSetup([
    overview(acct(adminId, "admin")),
    overview(acct(userId, "user")),
  ]);
  const result = await service.deleteAccount(adminId, userId);
  assert.deepEqual(result.channelIds, ["ch1"]);
  await assert.rejects(service.deleteAccount(adminId, adminId), ForbiddenError);
  assert.deepEqual(
    calls.map((c) => c[0]),
    ["deleteAccount"],
  );
});

test("limits are validated; null restores the default; undefined leaves one alone", async () => {
  const { service, calls } = platformSetup([overview(acct(userId, "user"))]);
  await service.setQuotas(userId, { maxDevices: 3, maxChannels: null });
  assert.deepEqual(calls[0][2], { maxDevices: 3, maxChannels: null });
  for (const bad of [-1, 1.5, 10_001, "5"]) {
    await assert.rejects(
      service.setQuotas(userId, { maxDevices: bad }),
      InputError,
    );
  }
  await assert.rejects(service.setQuotas(userId, {}), InputError);
});

test("assertRoom enforces the default or the account's own limit", async () => {
  const full = (extra) =>
    platformSetup([overview(acct(userId, "user"), extra)]).service;
  await full({ deviceCount: defaultMaxDevices - 1 }).assertRoom(
    userId,
    "devices",
  );
  await assert.rejects(
    full({ deviceCount: defaultMaxDevices }).assertRoom(userId, "devices"),
    ForbiddenError,
  );
  await assert.rejects(
    full({ channelCount: defaultMaxChannels }).assertRoom(userId, "channels"),
    /limit of 50 channels/,
  );
  // An own limit beats the default in both directions.
  await full({ maxDevices: 200, deviceCount: 100 }).assertRoom(
    userId,
    "devices",
  );
  await assert.rejects(
    full({ maxChannels: 0 }).assertRoom(userId, "channels"),
    ForbiddenError,
  );
});

test("device and channel creation stop at the quota before touching storage", async () => {
  const { service } = platformSetup([
    overview(acct(userId, "user"), { maxDevices: 0, maxChannels: 0 }),
  ]);
  let created = 0;
  const devices = new DeviceRegistry(
    { create: async () => void (created += 1) },
    service,
  );
  await assert.rejects(devices.register(userId, "phone"), ForbiddenError);
  const channels = new ChannelService(
    { create: async () => void (created += 1) },
    service,
  );
  await assert.rejects(
    channels.create(userId, { type: "chat", name: "general" }),
    ForbiddenError,
  );
  assert.equal(created, 0);
});

test("reports: a reason is required and bounded; duplicates and strangers are refused", async () => {
  const { service, calls } = platformSetup([overview(acct(userId, "user"))]);
  const channel = "11111111-1111-4111-8111-111111111111";
  for (const reason of ["", "   ", "x".repeat(501), "bell\u0007"]) {
    await assert.rejects(service.report(userId, channel, reason), InputError);
  }
  await service.report(userId, channel, "  spam  ");
  assert.equal(calls.at(-1)[1].reason, "spam");
  calls.result = "duplicate";
  await assert.rejects(service.report(userId, channel, "again"), InputError);
  calls.result = "not_member";
  await assert.rejects(service.report(userId, channel, "hm"), NotFoundError);
});

test("resolving a report can switch the channel off", async () => {
  const { service, calls } = platformSetup([]);
  const id = "99999999-9999-4999-8999-999999999999";
  const dismissed = await service.resolveReport(adminId, id, "dismiss");
  assert.equal(dismissed.disabledChannelId, null);
  const actioned = await service.resolveReport(adminId, id, "disable_channel");
  assert.equal(
    actioned.disabledChannelId,
    "11111111-1111-4111-8111-111111111111",
  );
  assert.deepEqual(
    calls.map((c) => c[0]),
    ["resolveReport", "resolveReport", "disableChannel"],
  );
  await assert.rejects(service.resolveReport(adminId, id, "ban"), InputError);
});

// ---- admin-issued password reset links ----

function resetSetup() {
  const state = { links: new Map(), password: null, used: 0, audit: [] };
  const target = acct(userId, "user");
  const repo = {
    findById: async (id) =>
      id === userId ? target : id === adminId ? acct(adminId, "admin") : null,
    createResetLink: async (input) => {
      const id = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
      state.links.set(id, {
        id,
        accountId: input.accountId,
        verifier: input.verifier,
        expiresAt: input.expiresAt,
        usedAt: null,
      });
      return { id, expiresAt: input.expiresAt };
    },
    findResetLink: async (id) => state.links.get(id) ?? null,
    useResetLink: async ({ linkId, passwordHash, at }) => {
      const link = state.links.get(linkId);
      if (!link || link.usedAt || link.expiresAt <= at) return null;
      link.usedAt = at;
      state.password = passwordHash;
      state.used += 1;
      return target;
    },
  };
  let clock = now;
  const service = new AccountService(
    repo,
    { hash: async (p) => `hash:${p}`, verify: async () => true },
    {
      generateSecret: () => "s".repeat(43),
      createVerifier: (s) => Buffer.from(`v:${s}`),
      verify: (s, v) => Buffer.from(`v:${s}`).equals(Buffer.from(v)),
    },
    () => clock,
    { record: async (e) => void state.audit.push(e) },
  );
  return { service, state, setClock: (d) => (clock = d) };
}

test("a reset link works once, expires after a day, and rejects bad tokens alike", async () => {
  const { service, state, setClock } = resetSetup();
  const made = await service.createResetLink(adminId, userId);
  assert.match(made.token, /^hubr_[0-9a-f]{32}\.[A-Za-z0-9_-]{43}$/);
  assert.equal(made.expiresAt.getTime(), now.getTime() + 24 * 3_600_000);

  await assert.rejects(service.resetPassword(made.token, "short"), InputError);
  assert.equal(state.used, 0, "a weak password does not spend the link");

  for (const bad of [
    "",
    "hubr_x",
    made.token.slice(0, -1) + "Z",
    made.token.replace("hubr_", "hubi_"),
  ]) {
    assert.equal(
      await service.resetPassword(bad, "a-long-enough-password"),
      null,
    );
  }
  const account = await service.resetPassword(
    made.token,
    "a-long-enough-password",
    { ip: "1.2.3.4" },
  );
  assert.equal(account.username, "user" + userId.slice(0, 2));
  assert.equal(state.password, "hash:a-long-enough-password");
  assert.equal(state.audit.at(-1).action, "account.password_reset");
  assert.equal(JSON.stringify(state.audit).includes(made.token), false);
  assert.equal(
    await service.resetPassword(made.token, "another-long-password"),
    null,
    "single use",
  );

  const second = await service.createResetLink(adminId, userId);
  setClock(new Date(now.getTime() + 25 * 3_600_000));
  assert.equal(
    await service.resetPassword(second.token, "a-long-enough-password"),
    null,
    "expired",
  );
});

test("reset links are for users only; admins go through the command line", async () => {
  const { service } = resetSetup();
  await assert.rejects(
    service.createResetLink(adminId, adminId),
    /command line/,
  );
  await assert.rejects(
    service.createResetLink(adminId, "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"),
    /not found/,
  );
});
