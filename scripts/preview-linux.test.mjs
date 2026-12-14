import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);
const source = dirname(fileURLToPath(import.meta.url));

test(
  "Linux stop and restart preserve foreign listeners and manage this checkout's preview",
  {
    skip: process.platform !== "linux",
    timeout: 35000,
  },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), "preview checkout "));
    const foreign = createServer((_req, res) => res.end("other application"));
    foreign.listen(0, "127.0.0.1");
    await once(foreign, "listening");
    const port = foreign.address().port;
    const url = `http://127.0.0.1:${port}`;
    t.after(async () => {
      if (foreign.listening) {
        foreign.close();
        foreign.closeAllConnections();
      } else {
        await fetch(url, {
          headers: { "x-test-stop": root },
          signal: AbortSignal.timeout(500),
        }).catch(() => {});
      }
      rmSync(root, { recursive: true, force: true });
    });
    const cli = join(root, "scripts/preview.mjs");
    mkdirSync(dirname(cli), { recursive: true });
    writeFileSync(
      cli,
      readFileSync(join(source, "preview.mjs"), "utf8").replace(
        "const PREVIEW_PORT = 8081;",
        `const PREVIEW_PORT = ${port};`,
      ),
    );
    for (const script of ["dev-ports.mjs", "with-app-env.mjs"]) {
      copyFileSync(join(source, script), join(root, "scripts", script));
    }
    const vite = join(root, "node_modules/vite/bin/vite.js");
    mkdirSync(dirname(vite), { recursive: true });
    symlinkSync(
      join(source, "../node_modules/cross-spawn"),
      join(root, "node_modules/cross-spawn"),
    );
    writeFileSync(
      vite,
      `const http = require("node:http");
const server = http.createServer((req, res) => {
  res.end(String(process.pid));
  if (req.headers["x-test-stop"] === process.cwd()) server.close(() => process.exit(0));
});
server.listen(${port}, "127.0.0.1");`,
    );
    const run = (action) =>
      exec(process.execPath, [cli, action], {
        cwd: tmpdir(),
        env: { ...process.env, PREVIEW_READY_TIMEOUT_MS: "5000" },
        timeout: 10000,
      });
    for (const action of ["stop", "restart"]) {
      await assert.rejects(run(action), /not verified as this checkout/);
      assert.equal(await (await fetch(url)).text(), "other application");
    }
    await new Promise((resolve) => {
      foreign.close(resolve);
      foreign.closeAllConnections();
    });
    await run("restart");
    const firstPid = await (await fetch(url)).text();
    await run("restart");
    const secondPid = await (await fetch(url)).text();
    assert.notEqual(firstPid, secondPid);
    await run("stop");
    await assert.rejects(fetch(url));
  },
);
