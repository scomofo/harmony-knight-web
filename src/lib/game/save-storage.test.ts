import assert from "node:assert/strict";
import test from "node:test";
import { createGameStorage } from "./save-storage.ts";

test("hydration starts fresh and offers the exact broken JSON for recovery", () => {
  const items = new Map([["harmony-knight-save", '{"state":']]);
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
  } as unknown as Storage;
  const saves = createGameStorage(() => storage);
  assert.equal(saves.getItem("harmony-knight-save"), null);
  assert.equal(items.get("harmony-knight-unreadable-save"), '{"state":');
  assert.equal(saves.recovery(), '{"state":');
});

test("full storage retains the unreadable original and keeps new progress in memory", () => {
  const storage = { getItem: () => "{", setItem() { throw Error("quota"); } } as unknown as Storage;
  const saves = createGameStorage(() => storage);
  assert.equal(saves.getItem("harmony-knight-save"), null);
  saves.setItem("harmony-knight-save", "{}");
  assert.equal(saves.getItem("harmony-knight-save"), "{}");
  assert.equal(saves.recovery(), "{");
  assert.equal(storage.getItem("harmony-knight-save"), "{");
});
