# Decisions

Non-obvious calls made while building ghostbill, one line each.

- 2026-12-04 · Name **ghostbill**: `tokenburn` is taken by 5 GitHub repos (one is a direct competitor); `ghostbill` is free on npm with no related GitHub project. Concept: the API bill your subscription hides.
- 2026-12-04 · Stack departs from the Next.js default: an `npx` CLI with a Node `http` server + a Vite/React SPA ships as one small package, starts instantly and keeps all data on localhost.
- 2026-12-04 · Zero runtime dependencies: everything (zod included) is bundled by tsup; OpenCode is read with built-in `node:sqlite` (no native module, so `npx` installs never compile anything).
- 2026-12-04 · zod validates every boundary that is not a hot loop (settings API, config file, downloaded prices). Log lines use hand-written guards (`num`, `obj`, `str`) because there are ~1.4M lines per scan.
- 2026-12-04 · Prices come from LiteLLM's public list (matches Anthropic's official table for Opus 5.5/Fable 5.2/Sonnet 5.5/Haiku 5.5), cached 24 h, with a bundled snapshot for `--offline`.
- 2026-12-04 · Claude Code: dedupe by `message.id:requestId` across all files (313k records → 145k requests); when duplicates differ only `output_tokens` grows, so merges keep the max per field. `usage.iterations` is never added.
- 2026-12-04 · Claude Cowork: read the per-session `.claude/projects/*.jsonl` transcript, not `audit.jsonl` (its assistant records carry partial streaming output counts). Transcripts match the `result` totals exactly for completed sessions.
- 2026-12-04 · Codex: count `token_usage_record` (one per response) when present; it includes compaction requests the cumulative `token_count` total leaves out (e.g. one 450k-token request). Older files fall back to `last_token_usage` deltas.
- 2026-12-04 · OpenCode: `tokens.output` excludes reasoning; verified by reproducing a recorded OpenRouter cost to the cent. We count assistant messages (matches their cost sum exactly); `session_v2.cost` is ~0.4% higher because it includes auxiliary calls without a stored message.
- 2026-12-04 · Billing buckets: Claude Code/Cowork → Claude plan, Codex → ChatGPT plan, OpenCode → real recorded spend (or free / plan when cost is 0). Without a detected plan a source is treated as per-token API spend.
- 2026-12-04 · Plan detection reads only plan fields from `~/.claude.json` (never email/name) and the `plan_type` Codex writes into its session logs; `~/.codex/auth.json` is never opened.
- 2026-12-04 · ChatGPT `plan_type: "pro"` maps to $200 although a $100 Pro tier exists; the value is editable in the dashboard.
- 2026-12-04 · Fast mode priced at 2× standard (Anthropic's published fast rates for Opus 5.5 and Fable 5.2); web search at $10 per 1,000.
- 2026-12-04 · Dashboard uses a CSS-only receipt print and a 30-line rAF count-up instead of the `motion` library (one less dependency, same effect); recharts keeps its built-in chart animations. All motion stops under prefers-reduced-motion.
- 2026-12-04 · Cost per token class (`Fact.k`) is computed at pricing time so the token mix can show tokens vs cost. A recorded cost we cannot re-price (OpenCode) is split by rough class weights; only the split is estimated, the total stays the recorded one.
- 2026-12-04 · Plan cost is prorated from the first day each subscription's tools were used, and only for tools left switched on. Hiding Claude Code keeps the Anthropic plan if Cowork is still shown, so the receipt can honestly say "check your plan".
- 2026-12-04 · The browser checks the report's shape by hand (version, arrays) instead of shipping zod to the client: the payload comes from our own local server and zod would add ~50 KB to the page.
- 2026-12-04 · `--demo` keeps plan edits in memory and never writes the real config file.
- 2026-12-04 · OpenCode's database is opened with `process.getBuiltinModule('node:sqlite')` because esbuild rewrote `import('node:sqlite')` to a non-existent `sqlite` package in the bundle. `tests/bundle.test.ts` runs the built CLI against a fake home to catch this class of bug.
- 2026-12-04 · Spanish compact numbers above 10^9 are written "8,4 mil M" (Intl stops at "8424 M").
- 2026-12-07 · The share image is drawn on a canvas (`web/src/lib/share-card.ts`) instead of screenshotting the DOM with html-to-image: no new dependency, a fixed 1280×640 layout at 2× that looks the same on every screen, and it can never pick up project names from the page. Colours come from the theme's CSS variables.
- 2026-12-07 · The receipt's lines, payments and stamp live in `receipt-model.ts`, shared by the on-screen receipt and the image, so the two cannot drift apart.
- 2026-12-07 · CSP `img-src` now allows `blob:` so the dialog can show and download the PNG from an object URL. Scripts and connections stay `'self'` only.
- 2026-12-07 · "Hide projects" is the URL flag `?private=1` (bookmarkable, like the other filters). Aliases are numbered by all-time API cost, not by the current range, so "Project 1" stays the same project when the range changes.
- 2026-12-07 · The README hero is a GIF recorded frame by frame: Playwright's fake clock drives the rAF count-ups and every CSS animation is paused and set to the same `currentTime`, so frames are evenly spaced and the number and the receipt stay in sync. 25 fps, 3 s hold on the last frame, ~600 KB.
- 2026-12-07 · The repo's social preview is the share card itself (demo data, English), so it shows what the tool makes.
- 2026-12-07 · `prepublishOnly` runs `pnpm build && pnpm check`, so a stale or failing build cannot reach npm.
- 2026-12-07 · The README switch to `npx ghostbill` is pushed only after the package is live on npm, so the repo never tells people to run a command that 404s.
- 2026-12-07 · Share card layout adapts instead of assuming one bill shape: the price-source footer wraps inside the paper, the barcode narrows when the stamp is long ("CHECK YOUR PLAN"), and the receipt is centred and scaled down if it would not fit in 640 px. Checked for covered/overpaid/no-plan, 30 days and all time, ES and EN.
- 2026-12-07 · The share dialog numbers each render and drops a result that arrives after the dialog was closed or reopened, so a slow render can never show a stale bill.
- 2026-12-07 · Message dictionaries moved from `i18n.tsx` to `messages.ts` (plain data plus `translator()`), so code outside React and the node-side tests can use them without JSX. `i18n.tsx` keeps only the provider and re-exports the types.
- 2026-12-07 · The promo video is in both READMEs as a GitHub user-attachment (720p, 30 fps, 9.1 MB, under the 10 MB free-plan video limit), not a file in the repo, so git history and the npm package stay small and the video can be swapped or removed without rewriting history. It sits under the hero GIF, which stays because it autoplays and the video does not.
