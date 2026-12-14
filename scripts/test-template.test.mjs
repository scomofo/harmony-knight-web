import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("script discovery fails on an empty suite and runs nested test files", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "script test discovery "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const runner = join(dir, "test-template.mjs");
  copyFileSync(new URL("./test-template.mjs", import.meta.url), runner);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const run = () => spawnSync(process.execPath, [runner], { encoding: "utf8", env });
  const empty = run();
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /No script tests found/);
  const nested = join(dir, "nested");
  mkdirSync(nested);
  const file = join(nested, "example.test.mjs");
  writeFileSync(file, 'import { test } from "node:test"; test("nested example", () => {});');
  assert.equal(run().status, 0);
  writeFileSync(file, 'throw new Error("nested failure");');
  assert.equal(run().status, 1);
});
