import assert from "node:assert/strict";
import { test } from "node:test";
import { DeviceInputError, DeviceRegistry } from "../dist/index.js";

const ownerId = "12345678-1234-4234-8234-123456789abc";
const id = "87654321-4321-4321-a123-0123456789ab";

test("registration normalizes a valid name and rejects invalid input before storing", async (t) => {
  const create = t.mock.fn(async (owner, name) => ({
    ownerId: owner,
    name,
    status: "active",
  }));
  const registry = new DeviceRegistry({ create });

  for (const name of ["   ", "one\n two", "a".repeat(101)]) {
    await assert.rejects(registry.register(ownerId, name), DeviceInputError);
  }

  const longestName = "😀".repeat(100);
  assert.deepEqual(await registry.register(ownerId, ` ${longestName} `), {
    ownerId,
    name: longestName,
    status: "active",
  });
  assert.equal(create.mock.callCount(), 1);
});

test("get and disable reject malformed IDs without touching storage", async (t) => {
  const findOwned = t.mock.fn(async () => null);
  const disable = t.mock.fn(async () => null);
  const registry = new DeviceRegistry({ findOwned, disable });

  await assert.rejects(registry.get(ownerId, "not-a-uuid"), DeviceInputError);
  await assert.rejects(
    registry.disable(ownerId, "not-a-uuid"),
    DeviceInputError,
  );
  assert.equal(findOwned.mock.callCount(), 0);
  assert.equal(disable.mock.callCount(), 0);

  assert.equal(
    await registry.get(ownerId.toUpperCase(), id.toUpperCase()),
    null,
  );
  assert.equal(
    await registry.disable(ownerId.toUpperCase(), id.toUpperCase()),
    null,
  );
  assert.deepEqual(findOwned.mock.calls[0].arguments, [ownerId, id]);
  assert.deepEqual(disable.mock.calls[0].arguments, [ownerId, id]);
});

test("update validates the name and status and needs something to change", async (t) => {
  const update = t.mock.fn(async (_owner, deviceId, patch) => ({
    id: deviceId,
    ...patch,
  }));
  const registry = new DeviceRegistry({ update });

  for (const patch of [{}, { name: "  " }, { status: "gone" }]) {
    await assert.rejects(registry.update(ownerId, id, patch), DeviceInputError);
  }
  await assert.rejects(
    registry.update(ownerId, "nope", { name: "x" }),
    DeviceInputError,
  );
  assert.equal(update.mock.callCount(), 0);

  assert.deepEqual(
    await registry.update(ownerId, id, { name: " Pi ", status: "active" }),
    {
      id,
      name: "Pi",
      status: "active",
    },
  );
  assert.deepEqual(update.mock.calls[0].arguments[0], ownerId);
});

test("every owner-scoped method rejects a non-UUID owner and forwards a valid one", async (t) => {
  const create = t.mock.fn(async () => ({}));
  const list = t.mock.fn(async () => []);
  const findOwned = t.mock.fn(async () => null);
  const disable = t.mock.fn(async () => null);
  const update = t.mock.fn(async () => null);
  const registry = new DeviceRegistry({
    create,
    list,
    findOwned,
    disable,
    update,
  });
  const calls = {
    register: (o) => registry.register(o, "Pi"),
    list: (o) => registry.list(o),
    get: (o) => registry.get(o, id),
    disable: (o) => registry.disable(o, id),
    update: (o) => registry.update(o, id, { name: "x" }),
  };
  for (const [name, call] of Object.entries(calls)) {
    for (const bad of ["", "nope", "12345678"]) {
      await assert.rejects(call(bad), DeviceInputError, `${name} ${bad}`);
    }
  }
  for (const fn of [create, list, findOwned, disable, update]) {
    assert.equal(fn.mock.callCount(), 0);
  }
  for (const call of Object.values(calls)) await call(ownerId.toUpperCase());
  for (const fn of [create, list, findOwned, disable, update]) {
    assert.equal(fn.mock.callCount(), 1);
    assert.equal(fn.mock.calls[0].arguments[0], ownerId);
  }
});

test("turning a disabled device back on must fit under the device limit", async (t) => {
  const stored = { id, ownerId, name: "Phone", status: "disabled" };
  const findOwned = t.mock.fn(async () => stored);
  const update = t.mock.fn(async (_o, _i, patch) => ({ ...stored, ...patch }));
  let full = true;
  const assertRoom = t.mock.fn(async () => {
    if (full) throw new Error("limit reached");
  });
  const registry = new DeviceRegistry({ findOwned, update }, { assertRoom });

  await assert.rejects(
    registry.update(ownerId, id, { status: "active" }),
    /limit reached/,
  );
  assert.equal(update.mock.callCount(), 0);
  assert.deepEqual(assertRoom.mock.calls[0].arguments, [ownerId, "devices"]);

  full = false;
  assert.equal(
    (await registry.update(ownerId, id, { status: "active" })).status,
    "active",
  );

  // Renaming, disabling, or "enabling" an active device needs no room.
  stored.status = "active";
  full = true;
  await registry.update(ownerId, id, { status: "active" });
  await registry.update(ownerId, id, { status: "disabled" });
  await registry.update(ownerId, id, { name: "New" });
  assert.equal(assertRoom.mock.callCount(), 2);
});
