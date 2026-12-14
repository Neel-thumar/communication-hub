import assert from "node:assert/strict";
import { test } from "node:test";
import { InputError, PlatformService, SettingsService } from "@hub/application";

const at = new Date("2026-12-01T00:00:00Z");
const actor = "11111111-1111-4111-8111-111111111111";

function repoWith(initial = {}) {
  const rows = new Map(
    Object.entries(initial).map(([k, value]) => [
      k,
      { value, updatedAt: at, updatedByName: null },
    ]),
  );
  return {
    rows,
    failing: false,
    loadAll: async function () {
      if (this.failing) throw new Error("db down");
      return new Map(rows);
    },
    saveMany: async (entries) => {
      for (const { key, value } of entries)
        rows.set(key, { value, updatedAt: at, updatedByName: "root" });
    },
  };
}

test("a missing row reads as the default; an invalid stored value does too", async () => {
  const settings = new SettingsService(
    repoWith({ "limits.default_devices": "lots" }),
  );
  assert.equal(await settings.get("signup.enabled"), true);
  assert.equal(await settings.get("limits.default_devices"), 50);
  await assert.rejects(() => settings.get("nope"), /Unknown setting/);
});

test("update validates the whole batch first and returns only real changes", async () => {
  const repo = repoWith();
  const settings = new SettingsService(repo, () => at);
  await assert.rejects(
    () =>
      settings.update(actor, {
        "signup.enabled": false,
        "limits.default_devices": 99999,
      }),
    InputError,
  );
  assert.equal(repo.rows.size, 0);
  assert.deepEqual(
    await settings.update(actor, { "signup.enabled": true }),
    [],
  );
  const changes = await settings.update(actor, {
    "signup.enabled": false,
    "maintenance.message": "  Hi  ",
  });
  assert.deepEqual(changes, [
    { key: "signup.enabled", from: true, to: false },
    { key: "maintenance.message", from: "", to: "Hi" },
  ]);
  assert.equal(
    await settings.get("signup.enabled"),
    false,
    "the change is visible at once",
  );
  await assert.rejects(
    () => settings.update(actor, { "maintenance.message": "a\nb" }),
    InputError,
  );
});

test("an unreadable database keeps the last known value instead of failing callers", async () => {
  const repo = repoWith({ "signup.enabled": false });
  let now = 0;
  const settings = new SettingsService(
    repo,
    () => at,
    () => now,
  );
  assert.equal(await settings.get("signup.enabled"), false);
  repo.failing = true;
  now = 60_000; // cache expired, reload fails
  assert.equal(await settings.get("signup.enabled"), false);
});

test("quota checks use the default limits from settings", async () => {
  const settings = new SettingsService(
    repoWith({ "limits.default_devices": 2 }),
  );
  const repo = {
    usage: async () => ({
      maxDevices: null,
      maxChannels: 7,
      deviceCount: 2,
      channelCount: 6,
    }),
  };
  const platform = new PlatformService(repo, () => at, settings);
  await assert.rejects(
    () => platform.assertRoom(actor, "devices"),
    /limit of 2 devices/,
  );
  await platform.assertRoom(actor, "channels"); // 6 of a personal limit of 7
});
