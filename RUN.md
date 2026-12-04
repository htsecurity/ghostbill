# Run

Node 22.13 or newer to run (OpenCode support needs `node:sqlite`), 22.18 or newer for `pnpm dev` (it runs the TypeScript sources directly). pnpm 10.

## First time

```bash
pnpm install
pnpm build
```

No `.env` and no API keys: ghostbill reads local log files only.

## Start

| What | Command | URL |
|---|---|---|
| Dashboard with your real usage | `pnpm start` (same as `node dist/cli.js`) | http://127.0.0.1:4317 |
| Dashboard with synthetic data | `pnpm demo` (same as `node dist/cli.js --demo`) | http://127.0.0.1:4317 |
| Dev mode, hot reload | `pnpm dev` | http://localhost:5173 (UI), API on 4317 |
| One-off summary, no server | `node dist/cli.js --json` | — |

If 4317 is taken, the CLI picks the next free port and prints it. Pick one yourself with `--port 4318`.
Add `--no-open` to skip opening the browser, `--offline` to skip the price download, `--fresh` to re-read every log.

In this workspace, `.claude/launch.json` (one folder up) has `ghostbill` on 4317 and `ghostbill-demo` on 4318.

## Test logins

None. The dashboard has no accounts and only answers on 127.0.0.1.

## Checks

```bash
pnpm build && pnpm check   # typecheck + eslint + vitest (the bundle test needs dist/)
```

## Files it writes

- Scan cache and prices: `~/.cache/ghostbill/` (override with `GHOSTBILL_CACHE_DIR`)
- Plan settings: `~/.config/ghostbill/config.json` (override with `GHOSTBILL_CONFIG_DIR`)

Delete either folder to start clean. `--demo` never writes the config.

## Stop

Ctrl+C in the terminal running it.
