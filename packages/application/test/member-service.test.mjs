import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ForbiddenError,
  InputError,
  MemberService,
  NotFoundError,
} from "../dist/index.js";

const channelId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ownerId = "99999999-9999-4999-8999-999999999999";
const memberId = "11111111-1111-4111-8111-111111111111";
const strangerId = "22222222-2222-4222-8222-222222222222";
const targetId = "33333333-3333-4333-8333-333333333333";
const now = new Date("2026-12-13T00:00:00Z");

const roles = { [ownerId]: "owner", [memberId]: "member" };

function setup() {
  const calls = [];
  const members = {
    add: async (c, a, role) => {
      calls.push(["add", c, a, role]);
      return a === targetId
        ? { channelId: c, accountId: a, username: "t", role, joinedAt: now }
        : null;
    },
    list: async (c, limit) => {
      calls.push(["list", c, limit]);
      return [];
    },
    setRole: async (c, a, role) => {
      calls.push(["setRole", c, a, role]);
      return a === targetId
        ? { channelId: c, accountId: a, username: "t", role, joinedAt: now }
        : null;
    },
    remove: async (c, a) => {
      calls.push(["remove", c, a]);
      return a === targetId;
    },
  };
  const channels = {
    findForMember: async (account, id) =>
      id === channelId && roles[account]
        ? { channel: { id: channelId }, role: roles[account] }
        : null,
  };
  return { calls, service: new MemberService(members, channels) };
}

test("a stranger gets not-found from every method, and storage is untouched", async () => {
  const { service, calls } = setup();
  const attempts = [
    () => service.list(strangerId, channelId),
    () => service.add(strangerId, channelId, targetId, "member"),
    () => service.setRole(strangerId, channelId, targetId, "readonly"),
    () => service.remove(strangerId, channelId, targetId),
    () => service.leave(strangerId, channelId),
    () => service.list(ownerId, "99999999-0000-4000-8000-000000000000"),
  ];
  for (const attempt of attempts) {
    await assert.rejects(attempt(), NotFoundError);
  }
  assert.deepEqual(calls, []);
});

test("a plain member can list and leave but not change anyone", async () => {
  const { service, calls } = setup();
  assert.deepEqual(await service.list(memberId, channelId), []);
  assert.deepEqual(calls[0], ["list", channelId, 500]);

  for (const attempt of [
    () => service.add(memberId, channelId, targetId, "member"),
    () => service.setRole(memberId, channelId, targetId, "readonly"),
    () => service.remove(memberId, channelId, targetId),
  ]) {
    await assert.rejects(attempt(), ForbiddenError);
  }
  assert.equal(calls.length, 1);

  await service.leave(memberId.toUpperCase(), channelId.toUpperCase());
  assert.deepEqual(calls[1], ["remove", channelId, memberId]);
});

test("the owner adds, changes and removes members", async () => {
  const { service, calls } = setup();
  const added = await service.add(ownerId, channelId, targetId, "member");
  assert.equal(added.role, "member");
  const changed = await service.setRole(
    ownerId,
    channelId,
    targetId.toUpperCase(),
    "readonly",
  );
  assert.equal(changed.role, "readonly");
  await service.remove(ownerId, channelId, targetId);
  assert.deepEqual(calls, [
    ["add", channelId, targetId, "member"],
    ["setRole", channelId, targetId, "readonly"],
    ["remove", channelId, targetId],
  ]);
  await service.list(ownerId, channelId);
});

test("the owner can't leave, and a role must be member or readonly", async () => {
  const { service, calls } = setup();
  await assert.rejects(service.leave(ownerId, channelId), InputError);
  assert.equal(calls.length, 0);

  for (const role of ["owner", "admin", "", "MEMBER"]) {
    await assert.rejects(
      service.add(ownerId, channelId, targetId, role),
      InputError,
      role,
    );
    await assert.rejects(
      service.setRole(ownerId, channelId, targetId, role),
      InputError,
      role,
    );
  }
  assert.equal(calls.length, 0);
});

test("removing or changing the owner (or anyone who isn't a member) is not found", async () => {
  const { service } = setup();
  // The repository refuses the owner and non-members, which the service reports.
  await assert.rejects(
    service.remove(ownerId, channelId, ownerId),
    NotFoundError,
  );
  await assert.rejects(
    service.setRole(ownerId, channelId, ownerId, "member"),
    NotFoundError,
  );
  await assert.rejects(
    service.add(ownerId, channelId, ownerId, "member"),
    NotFoundError,
    "an unknown account can't be added",
  );
});

test("malformed ids are not-found, before any lookup", async () => {
  const { service, calls } = setup();
  for (const attempt of [
    () => service.list("nope", channelId),
    () => service.list(ownerId, "nope"),
    () => service.add(ownerId, "nope", targetId, "member"),
    () => service.add(ownerId, channelId, "nope", "member"),
    () => service.setRole(ownerId, channelId, "nope", "member"),
    () => service.remove(ownerId, channelId, "nope"),
    () => service.leave("nope", channelId),
  ]) {
    await assert.rejects(attempt(), NotFoundError);
  }
  assert.equal(calls.length, 0);
});
