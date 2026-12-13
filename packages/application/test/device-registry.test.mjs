import assert from "node:assert/strict";
import { test } from "node:test";
import { DeviceInputError, DeviceRegistry } from "../dist/index.js";

test("registration normalizes a valid name and rejects invalid input before storing", async (t) => {
  const create = t.mock.fn(async (name) => ({ name, status: "active" }));
  const registry = new DeviceRegistry({ create });

  for (const name of ["   ", "one\n two", "a".repeat(101)]) {
    await assert.rejects(registry.register(name), DeviceInputError);
  }

  const longestName = "😀".repeat(100);
  assert.deepEqual(await registry.register(` ${longestName} `), {
    name: longestName,
    status: "active",
  });
  assert.equal(create.mock.callCount(), 1);
});

test("get and disable reject malformed IDs without touching storage", async (t) => {
  const findById = t.mock.fn(async () => null);
  const disable = t.mock.fn(async () => null);
  const registry = new DeviceRegistry({ findById, disable });

  await assert.rejects(registry.get("not-a-uuid"), DeviceInputError);
  await assert.rejects(registry.disable("not-a-uuid"), DeviceInputError);
  assert.equal(findById.mock.callCount(), 0);
  assert.equal(disable.mock.callCount(), 0);

  const id = "87654321-4321-4321-a123-0123456789ab";
  assert.equal(await registry.get(id.toUpperCase()), null);
  assert.equal(await registry.disable(id.toUpperCase()), null);
  assert.deepEqual(findById.mock.calls[0].arguments, [id]);
  assert.deepEqual(disable.mock.calls[0].arguments, [id]);
});

test("update validates the name and status and needs something to change", async (t) => {
  const update = t.mock.fn(async (id, patch) => ({ id, ...patch }));
  const registry = new DeviceRegistry({ update });
  const id = "87654321-4321-4321-a123-0123456789ab";

  for (const patch of [{}, { name: "  " }, { status: "gone" }]) {
    await assert.rejects(registry.update(id, patch), DeviceInputError);
  }
  await assert.rejects(
    registry.update("nope", { name: "x" }),
    DeviceInputError,
  );
  assert.equal(update.mock.callCount(), 0);

  assert.deepEqual(
    await registry.update(id, { name: " Pi ", status: "active" }),
    {
      id,
      name: "Pi",
      status: "active",
    },
  );
});
