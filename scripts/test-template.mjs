import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scripts = dirname(fileURLToPath(import.meta.url));
const files = globSync("**/*.test.mjs", { cwd: scripts }).sort();
if (files.length === 0) {
  console.error("No script tests found under", scripts);
  process.exitCode = 1;
} else {
  const result = spawnSync(
    process.execPath,
    ["--test", ...files.map((file) => join(scripts, file))],
    {
      stdio: "inherit",
    },
  );
  if (result.error) console.error(result.error.message);
  process.exitCode = result.status ?? 1;
}
