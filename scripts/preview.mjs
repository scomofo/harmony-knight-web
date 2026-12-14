#!/usr/bin/env node
/**
 * Owns :8081, the built-output QA preview.
 *
 * `vite preview` is strictPort, so a preview left over from an earlier turn
 * both fails the next start and keeps serving the previous build's output.
 * Stop only this checkout's preview. A foreign listener makes restart fail.
 * Process and socket identity come from /proc inside the Linux sandbox.
 *
 *   node scripts/preview.mjs stop|restart
 */
import { spawn } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PREVIEW_PORT = 8081;
const PREVIEW_URL = `http://127.0.0.1:${PREVIEW_PORT}/`;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PID_FILE = join(ROOT, ".grok/preview.pid");
const LOG_FILE = join(ROOT, ".grok/preview.log");
const READY_TIMEOUT_MS = Number(process.env.PREVIEW_READY_TIMEOUT_MS || 60000);
const GRACE_MS = 3000;
const POLL_MS = 100;

export function parsePreviewArgs(argv) {
  const [action, ...rest] = argv;
  if (!action) return { error: "usage: node scripts/preview.mjs stop|restart" };
  if (rest.length > 0) return { error: `unexpected argument: ${rest[0]}` };
  if (!["stop", "restart"].includes(action)) {
    return { error: `unknown action: ${action} (expected stop or restart)` };
  }
  return { action };
}

export function parsePid(text) {
  const value = String(text ?? "").trim();
  if (!/^\d+$/.test(value)) return null;
  const pid = Number(value);
  // pid 1 is the sandbox init — never the preview, and dangerous to signal.
  return Number.isSafeInteger(pid) && pid > 1 ? pid : null;
}

/** Kernel start time (field 22), used to detect PID reuse between signals. */
export function processStart(stat) {
  const line = String(stat ?? "");
  // comm may contain spaces and parentheses. The first field after it is #3.
  const end = line.lastIndexOf(") ");
  if (end === -1) return null;
  const start = line.slice(end + 2).split(/\s+/)[19];
  return start && /^\d+$/.test(start) ? start : null;
}

const TCP_LISTEN = "0A";

/** Socket inodes of the LISTEN sockets on `port` in a /proc/net/tcp{,6} dump. */
export function parseListenerInodes(procNetTcp, port) {
  const wanted = `:${port.toString(16).toUpperCase().padStart(4, "0")}`;
  const inodes = [];
  for (const line of String(procNetTcp ?? "").split("\n")) {
    const cols = line.trim().split(/\s+/);
    if (cols.length < 10 || cols[3] !== TCP_LISTEN || !cols[1].endsWith(wanted)) continue;
    if (/^\d+$/.test(cols[9])) inodes.push(cols[9]);
  }
  return inodes;
}

export function isCheckoutPreview(info, root) {
  if (!info?.start || info.cwd !== root) return false;
  const [node, script, ...args] = info.argv;
  if (!node || !script || !["node", "nodejs"].includes(basename(node))) return false;
  const vite = join(root, "node_modules/vite/bin/vite.js");
  const entry = resolve(root, script);
  if (entry === join(root, "scripts/with-app-env.mjs")) {
    return args.length === 3 && args[0] === node && args[1] === vite && args[2] === "preview";
  }
  return (
    (entry === vite || entry === join(root, "node_modules/.bin/vite")) && args[0] === "preview"
  );
}

/** A listener must match the current checkout. An unbound startup also needs its saved start time. */
export function previewOwners({ portPids, saved, processOf, root }) {
  const owners = new Map();
  for (const pid of new Set([...portPids, ...(saved ? [saved.pid] : [])])) {
    const info = processOf(pid);
    if (isCheckoutPreview(info, root) && (portPids.includes(pid) || info.start === saved?.start)) {
      owners.set(pid, info.start);
    }
  }
  return owners;
}

async function waitForExit(pids, { isAlive, sleep, timeoutMs, pollMs }) {
  let remaining = pids.filter((pid) => isAlive(pid));
  for (let waited = 0; remaining.length > 0 && waited < timeoutMs; waited += pollMs) {
    await sleep(pollMs);
    remaining = remaining.filter((pid) => isAlive(pid));
  }
  return remaining;
}

/**
 * SIGTERM every live pid, then SIGKILL whatever outlives the grace period.
 * Returns `{ signalled, killed, stubborn }` — `stubborn` is still alive after
 * the SIGKILL wait, which means the port is not reliably free.
 */
export async function terminatePids(
  pids,
  { kill, isAlive, sleep, graceMs = GRACE_MS, pollMs = POLL_MS },
) {
  const signalled = pids.filter((pid) => isAlive(pid));
  for (const pid of signalled) kill(pid, "SIGTERM");
  const killed = await waitForExit(signalled, { isAlive, sleep, timeoutMs: graceMs, pollMs });
  for (const pid of killed) kill(pid, "SIGKILL");
  const stubborn = await waitForExit(killed, { isAlive, sleep, timeoutMs: graceMs, pollMs });
  return { signalled, killed, stubborn };
}

/**
 * What `stop` reports. `after` is the post-kill port check: `unattributed: true`
 * means a listener exists whose pid could not be resolved, so it may not claim
 * the port is free.
 */
export function stopOutcome({ signalled, stubborn, after }) {
  const held = [...new Set([...stubborn, ...after.pids])];
  if (held.length > 0) {
    return { ok: false, error: `port ${PREVIEW_PORT} is still held by pid(s) ${held.join(", ")}` };
  }
  if (after.unattributed) {
    return {
      ok: false,
      error: `port ${PREVIEW_PORT} is held by a process this script cannot see`,
    };
  }
  const message =
    signalled.length > 0
      ? `stopped pid(s) ${signalled.join(", ")} — port ${PREVIEW_PORT} is free`
      : `nothing was listening on ${PREVIEW_PORT}`;
  return { ok: true, message };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function processOf(pid) {
  try {
    const dir = `/proc/${pid}`;
    return {
      start: processStart(readFileSync(join(dir, "stat"), "utf8")),
      cwd: readlinkSync(join(dir, "cwd")),
      argv: readFileSync(join(dir, "cmdline"), "utf8").split("\0").filter(Boolean),
    };
  } catch {
    return null;
  }
}

function readPidFile() {
  try {
    const saved = JSON.parse(readFileSync(PID_FILE, "utf8"));
    // Old numeric pidfiles lack a birth time. Their listening Vite process is
    // still discoverable independently through its socket.
    return saved?.pid === parsePid(saved?.pid) && typeof saved?.start === "string" ? saved : null;
  } catch {
    return null;
  }
}

function pidsForSocketInodes(inodes) {
  const targets = new Set([...inodes].map((inode) => `socket:[${inode}]`));
  const found = new Set();
  const pids = new Set();
  for (const entry of readdirSync("/proc")) {
    const pid = parsePid(entry);
    if (pid === null || pid === process.pid) continue;
    let fds;
    try {
      fds = readdirSync(`/proc/${pid}/fd`);
    } catch {
      // Exited mid-scan, or owned by another user.
      continue;
    }
    for (const fd of fds) {
      try {
        const socket = readlinkSync(`/proc/${pid}/fd/${fd}`);
        if (targets.has(socket)) {
          pids.add(pid);
          found.add(socket);
        }
      } catch {
        // fd closed mid-scan.
      }
    }
  }
  return { pids: [...pids], unattributed: found.size !== targets.size };
}

/**
 * `{ pids, unattributed }` — `unattributed: true` when the port has a listener
 * whose owning pid could not be resolved (an fd dir we may not read).
 */
function portOwners() {
  const inodes = new Set();
  for (const file of ["/proc/net/tcp", "/proc/net/tcp6"]) {
    let dump;
    try {
      dump = readFileSync(file, "utf8");
    } catch (error) {
      if (file.endsWith("tcp6") && error.code === "ENOENT") continue;
      throw error;
    }
    for (const inode of parseListenerInodes(dump, PREVIEW_PORT)) inodes.add(inode);
  }
  return inodes.size > 0 ? pidsForSocketInodes(inodes) : { pids: [], unattributed: false };
}

async function stop(announce = true) {
  const before = portOwners();
  const owners = previewOwners({
    portPids: before.pids,
    saved: readPidFile(),
    processOf,
    root: ROOT,
  });
  if (before.unattributed || before.pids.some((pid) => !owners.has(pid))) {
    console.error(
      `[preview] port ${PREVIEW_PORT} has a listener that is not verified as this checkout's preview`,
    );
    return false;
  }
  const isAlive = (pid) => {
    const info = processOf(pid);
    return isCheckoutPreview(info, ROOT) && info.start === owners.get(pid);
  };
  const kill = (pid, signal) => {
    if (!isAlive(pid)) return;
    try {
      process.kill(pid, signal);
    } catch (error) {
      if (error.code !== "ESRCH") throw error;
    }
  };
  const { signalled, stubborn } = await terminatePids([...owners.keys()], { kill, isAlive, sleep });

  const outcome = stopOutcome({ signalled, stubborn, after: portOwners() });
  if (!outcome.ok) {
    // Keep the pidfile: a survivor the port scan cannot attribute leaves it as
    // the only record a retry could use.
    console.error(`[preview] ${outcome.error}`);
    return false;
  }
  rmSync(PID_FILE, { force: true });
  if (announce) console.log(`[preview] ${outcome.message}`);
  return true;
}

async function waitForReady(failure) {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline && failure() === null) {
    try {
      // Any HTTP response means the server is bound; a 404 is still ready.
      await fetch(PREVIEW_URL, { signal: AbortSignal.timeout(2000) });
      const { pids, unattributed } = portOwners();
      if (
        !unattributed &&
        pids.length &&
        pids.every((pid) => isCheckoutPreview(processOf(pid), ROOT))
      )
        return true;
      await sleep(250);
    } catch {
      await sleep(250);
    }
  }
  return false;
}

async function restart() {
  if (!(await stop())) return 1;

  mkdirSync(dirname(LOG_FILE), { recursive: true });
  const log = openSync(LOG_FILE, "a");
  const child = spawn(
    process.execPath,
    [
      join(ROOT, "scripts/with-app-env.mjs"),
      process.execPath,
      join(ROOT, "node_modules/vite/bin/vite.js"),
      "preview",
    ],
    {
      cwd: ROOT,
      detached: true,
      stdio: ["ignore", log, log],
    },
  );
  closeSync(log);
  child.unref();
  const start = child.pid && processOf(child.pid)?.start;
  if (start) writeFileSync(PID_FILE, JSON.stringify({ pid: child.pid, start }));

  let failure = null;
  child.on("error", (err) => {
    failure = `preview could not be spawned: ${err.message}`;
  });
  child.on("exit", (code, signal) => {
    failure = `preview exited early (${signal ?? `code ${code}`})`;
  });

  if (!(await waitForReady(() => failure))) {
    const secs = Math.round(READY_TIMEOUT_MS / 1000);
    const why =
      failure ??
      `nothing answered on ${PREVIEW_URL} within ${secs}s — check that vite.config.ts ` +
        `still sets preview.port ${PREVIEW_PORT}`;
    console.error(`[preview] ${why} — see ${LOG_FILE}`);
    // A server that binds a few seconds later would serve a build the agent has
    // already been told to distrust.
    await stop(false);
    return 1;
  }
  console.log(`[preview] serving ${PREVIEW_URL} (pid ${child.pid}, log ${LOG_FILE})`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = parsePreviewArgs(process.argv.slice(2));
  if (args.error) {
    console.error(`[preview] ${args.error}`);
    process.exit(1);
  }
  if (!existsSync("/proc/self")) {
    console.error("[preview] no /proc — this script only runs inside the sandbox");
    process.exit(1);
  }
  process.exitCode = args.action === "stop" ? ((await stop()) ? 0 : 1) : await restart();
}
