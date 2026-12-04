# Contributing to ghostbill

Thanks for helping. Bug reports, new tools and translations are all welcome.

## Setup

```bash
pnpm install
pnpm build
pnpm check   # typecheck, eslint and vitest; run it before every pull request
pnpm dev     # API on :4317, UI with hot reload on http://localhost:5173
```

Node 22.18 or newer (`pnpm dev` runs the TypeScript sources directly), pnpm 10. The code is TypeScript in strict mode: no `any`; validate anything read from disk or the network before trusting it.

## The one rule about data

**Never commit real logs, real session ids, real project paths or screenshots of your own usage.** Tests build synthetic log lines inline. README screenshots come from `ghostbill --demo` only.

## Adding a tool

1. Add its id to `SourceId` in `src/core/report-types.ts`.
2. Tell `defaultRoots` in `src/core/scan/discover.ts` where the tool keeps its logs, honouring the tool's own environment variables (as `CODEX_HOME` is).
3. Write a parser in `src/core/sources/` that turns one log line or row into usage events: model, timestamp, token counts by class, and a recorded cost if the tool logs one. Read only usage fields; never keep prompt or reply text.
4. Give each event a stable id so resumed sessions don't count twice.
5. Add a test in `tests/` with a few synthetic lines, including a malformed one.
6. In the UI: a colour in `web/src/styles.css` and `web/src/lib/colors.ts`, and its name in both languages in `web/src/lib/i18n.tsx`. Check the colour against the others with a colour-blindness simulator.
7. Add it to the table in both READMEs.

If the tool keeps no token counts on disk, say so in the "What it can't measure" section instead.

## Pull requests

- Small and focused, with a [Conventional Commit](https://www.conventionalcommits.org/) title: `feat(sources): read Gemini CLI logs`.
- UI changes: include a before and after screenshot from `--demo`, at phone width and at desktop width.
- User-facing text goes in both `es` and `en` in `web/src/lib/i18n.tsx`.
- Non-obvious decisions get one line in `docs/decisions.md`.

## Prices

Prices come from LiteLLM's public list. If a model is priced wrong, the fix usually belongs in [LiteLLM](https://github.com/BerriAI/litellm). To refresh the bundled snapshot, run `node scripts/update-prices.mjs`.
