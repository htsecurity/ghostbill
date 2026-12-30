# ghostbill

**The API bill your AI subscription is hiding.**

ghostbill reads the logs your AI coding tools already keep on your machine, counts every token, and prices each request at public API rates. You see what the same work would cost per token, what you actually pay for it, and where the tokens go, in an animated dashboard that runs on localhost. Nothing leaves your computer.

[Leer en español](README.es.md)

![The ghostbill dashboard counting up to $2,407 at API prices while a receipt prints line by line and gets stamped COVERED: you paid $220](docs/media/hero-en.gif)

The 77-second promo (unmute it for the music):

https://github.com/user-attachments/assets/54d0a5d6-b6d8-42b2-b279-6b8aa6248dc7

Also on YouTube: [watch the promo](https://www.youtube.com/watch?v=aDFvKjmByiI) · [htsecurity channel](https://www.youtube.com/@htsecuritygithub)

<sub>Screenshots and the video use `--demo` synthetic data.</sub>

## Quick start

```bash
npx ghostbill
```

It scans your logs (a few seconds the first time, then only new lines) and opens http://127.0.0.1:4317.

Want to look before it reads anything? `npx ghostbill --demo` shows synthetic data.

Needs Node 22.13 or newer. To run it from source instead:

```bash
git clone https://github.com/htsecurity/ghostbill.git
cd ghostbill
pnpm install
pnpm build
node dist/cli.js
```

## What you get

- **The ghost bill.** A receipt that prints each tool's total at API prices, your subscription cost for the period, and what you saved or overpaid.
- **API price vs what you pay.** Both as running totals over the period you pick (7 days to all time).
- **Daily cost by tool.** Stacked bars, or a table if you prefer numbers.
- **Where the tokens go.** Input, output, cache reads and cache writes, by token count and by cost, plus how much caching saved and how many output tokens were reasoning.
- **Models and projects**, ranked by API price.
- **When you work.** A weekday × hour heatmap with your busiest hour, weekend share and night share, and a 12-month calendar.
- **Most expensive sessions**, with project, model, duration and tokens.
- **Your subscriptions.** Detected from Claude Code and Codex, editable in the dashboard.
- **Share the bill.** Turns the receipt into a 2:1 image (a 2560×1280 PNG) to download or copy. It shows totals only, never projects or sessions.
- **Hide projects.** The eye button in the header swaps project names for "Project 1, 2…" everywhere, so you can screenshot the dashboard safely.
- **Live.** Refreshes every minute while the tab is open. Filters live in the URL, so a view can be bookmarked.
- English and Spanish. Respects reduced motion.

![Running totals of API price vs subscription, daily cost by tool, and the token mix](docs/media/charts-en.png)

![Models, projects, the weekday-by-hour heatmap and the 12-month calendar](docs/media/patterns-en.png)

## Supported tools

| Tool | What ghostbill reads |
|---|---|
| Claude Code | `~/.claude/projects/**/*.jsonl` (also `$CLAUDE_CONFIG_DIR` and `~/.config/claude`) |
| Claude Cowork (desktop agent mode) | `~/Library/Application Support/Claude/local-agent-mode-sessions` on macOS, `%APPDATA%\Claude\…` on Windows |
| Codex CLI | `$CODEX_HOME/sessions` and `archived_sessions` (default `~/.codex`) |
| OpenCode | `~/.local/share/opencode/opencode.db`, and the older JSON storage |

**What it can't measure:** chats on claude.ai and ChatGPT and their desktop chat apps don't keep token counts on your machine, so they are not counted. Cursor, Gemini CLI and GitHub Copilot aren't supported yet. Pull requests are welcome.

## How the numbers are made

- **Prices** come from [LiteLLM's public price list](https://github.com/BerriAI/litellm) (MIT). It is downloaded at most once a day and cached. A snapshot ships with the package for `--offline` use or when the download fails. The footer says which one you are looking at.
- **Each request** is priced by token class (input, output, cache read, cache write), with long-context price tiers where they apply, Claude fast mode at 2× and web searches at $10 per 1,000.
- **Recorded costs win.** When a tool logs what a request cost (OpenCode does), that figure is used. ghostbill only estimates how it splits across token classes.
- **Duplicates are dropped.** Resumed sessions and sub-agents log the same message more than once, so requests are de-duplicated by message and request id.
- **Subscriptions are prorated by day** (monthly price × days ÷ 30.44), starting from the first day you used that provider's tools in the period. Hide a tool and its plan only counts if another visible tool still uses it.
- **Plans are detected** from the plan fields in `~/.claude.json` and from the plan type Codex writes into its own session logs. Defaults are list prices (Claude Pro $20, Max $100 or $200; ChatGPT Plus $20, Pro $200). Business and Enterprise have no default price: enter what you pay.

"API price" is an estimate of what the same tokens would cost at list prices. It is not what any provider charged you.

## Privacy

- Everything runs on your machine. The server listens on 127.0.0.1 only and refuses any request whose `Host` or `Origin` is not localhost, which blocks DNS-rebinding and cross-site requests.
- The only network request is the public LiteLLM price list. `--offline` skips it.
- ghostbill never opens `~/.codex/auth.json` or any other credential file. From `~/.claude.json` it reads plan fields only; your email address is never read into the report.
- No prompts, replies or code are shown or stored: only token counts, model names, session ids, project paths and timestamps.
- Files it writes: a scan cache and the price list in `~/.cache/ghostbill/`, and your plan settings in `~/.config/ghostbill/config.json` (`%LOCALAPPDATA%` and `%APPDATA%` on Windows; override with `GHOSTBILL_CACHE_DIR` and `GHOSTBILL_CONFIG_DIR`).

## Command line

```
ghostbill [options]

  -p, --port <n>   Port for the local dashboard (default 4317, next free one if taken)
      --no-open    Do not open the browser
      --json       Print a JSON summary and exit (no server)
      --offline    Do not download current prices; use the bundled snapshot
      --fresh      Ignore the scan cache and re-read every log
      --demo       Show synthetic data (safe for screenshots)
  -v, --version    Print the version
  -h, --help       Show this help
```

`--json` prints all-time totals per tool, the detected plans and any models it could not price. Shortened output of `ghostbill --demo --json`:

```json
{
  "plans": [{ "provider": "anthropic", "active": true, "name": "Ultra", "monthlyUsd": 200, "detected": true }],
  "total": { "requests": 71680, "tokens": 26637028050, "cost": 9104.03 },
  "sources": { "claude-code": { "requests": 58401, "tokens": 24336960272, "cost": 8341.57 } },
  "unpriced": []
}
```

## Development

```bash
pnpm install
pnpm dev      # API on :4317 with --watch, UI with hot reload on http://localhost:5173
pnpm build    # web/ → dist/web, CLI → dist/cli.js
pnpm check    # typecheck, eslint and vitest (run pnpm build first: one test runs the built CLI)
node scripts/update-prices.mjs   # refresh the bundled price snapshot
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for adding a tool.

Made by [htsecurity](https://github.com/htsecurity). You'll find my other apps at [htsecurity.github.io](https://htsecurity.github.io/en/).

## License

[MIT](LICENSE). Prices from LiteLLM (MIT). Fonts: Bricolage Grotesque and Martian Mono (SIL Open Font License 1.1).

ghostbill is not affiliated with Anthropic, OpenAI or the OpenCode project. Product names belong to their owners.
