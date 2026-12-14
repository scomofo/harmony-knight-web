# Development launcher

Development prefers port 8086; it is a default, not a required port.
`startup.sh` resolves its own repository directory and starts `npm run dev`
in the background. On Windows, use `node scripts/dev-server.mjs` for the same
background startup, or `npm run dev` for a foreground server. The environment
wrapper uses `cross-spawn` to launch native executables and Windows npm and
Vite `.cmd` shims with their argument boundaries intact.

Port selection is shared by startup and direct `npm run dev`:

1. Explicit `PORT`, then CLI `--port`, then `DEV_PORT`. Overrides must contain
   digits representing an integer from 1 to 65535. An occupied explicit port
   fails clearly; it never silently moves to another port.
2. Without an override, reuse a healthy saved server belonging to this project,
   then a healthy project server on the preferred port.
3. Otherwise, scan TCP availability from the preferred port through 50 ports
   above it. Non-HTTP listeners also count as occupied.

The dev-only identity endpoint verifies a token tied to the real repository
path. A generic HTTP 200 or stale PID is insufficient for reuse. Runtime state
is gitignored under `.grok/`. `.grok/dev-port` is written only after Vite binds,
or after verified reuse. Reuse refreshes stale saved-port data.

Vite receives `--strictPort` after selection, so a bind race produces an error
instead of silently changing the serving port. Inspect `.grok/dev.log` if a
background child fails to initialize. Ordinary build and preview commands
continue through the existing auth-environment wrapper.

On Linux, `npm run preview:restart` starts a built-output preview on port 8081.
`npm run preview:stop` checks the listener's working directory and Vite command.
A different checkout or an unidentified listener causes either command to stop
with an error. The managed preview also records its PID and kernel start time.

## Focused verification

```sh
npm ci
npm run test:template
```

The script test runner discovers `*.test.mjs` recursively under `scripts/`
and fails if it finds no files. Launcher tests exercise real TCP/HTTP
listeners, npm and the environment wrapper with a small server standing in
for Vite. The `Dev launcher` workflow runs the suite on Linux and native
Windows, including a real `.cmd` fixture and a checkout path containing spaces.
