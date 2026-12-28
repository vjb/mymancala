# Guide for coding agents

Mancala Coach is a client-side browser Mancala game and tactical trainer powered by alpha-beta search, a 14-stone exact endgame solver, and an event-sourced drill log. Read [README.md](README.md) first.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/rules/` | Pure `RuleSet` implementations; 14-pit geometry and the Matching House Rule live in `kalah.ts` |
| `src/search/stoneSearch.ts` | Stone-scale negamax alpha-beta search with transposition table and free-turn extension cap |
| `src/solver/endgame.ts` | Full-depth negamax exact endgame solver (`<= 14` playable stones, node-budgeted) |
| `src/workers/` | Web Worker analysis routine (`analyze.ts`, `search.worker.ts`) and main-thread fallback (`searchClient.ts`) |
| `src/match/` | Shared board cues (`insights.ts`), leak tags (`tags.ts`), and truth-gated coach text (`explain.ts`) |
| `src/stats/` | Append-only event log (`events.ts`), derived drills/leaks/ratings (`derive.ts`), and Gist sync (`sync.ts`) |
| `src/trainer/`, `src/progress/` | Standard Kalah Leitner drills/ratings and daily streak/badge unlock state |
| `src/game/`, `src/components/` | Pure reducer, `useGame` hook, outcome router (`matchOutcomes.ts`), and React UI |
| `scripts/`, `e2e/` | Bot calibration (`calibrate-bots.mjs`), offline SW check (`check-offline.mjs`), screenshots, and Playwright + axe tests |

## Commands

```sh
npm ci
npm run typecheck
npm test
npm run build && node scripts/check-offline.mjs
npm run test:e2e -- --workers=1
```

## Rules that must not be broken

- Never emit `"exactly"` or `exact: true` unless `solveExact` proves **every** legal move within its node budget (`src/workers/analyze.ts`).
- Keep board geometry (`6`, `13`, `12 - i`) inside `src/rules/kalah.ts`; UI and search consume `RuleSet`.
- Never overwrite a remote sync file that failed to parse: sync is `read -> union by id -> write`, and malformed remote JSON must pause sync (`src/stats/sync.ts`).
- Keep zero horizontal scroll (`scrollWidth <= innerWidth`) down to `360px` width across English, Arabic (`dir="rtl"` chrome with unmirrored `dir="ltr"` board), and Spanish, with a `12px` minimum font size.
- Never hand-edit `docs/bot-tournament.txt` or `docs/results/`; re-run the command that produced them.

## Making a change

1. Put rules, search, solver, and trainer decisions in pure TypeScript modules and add a Vitest test that fails without the change.
2. If rules, search weights, or bot depths change, follow [`.claude/skills/calibrate-bots/SKILL.md`](.claude/skills/calibrate-bots/SKILL.md) to re-measure `BOT_RATINGS`.
3. Run `typecheck`, `test`, `build`, `check-offline.mjs`, and `test:e2e -- --workers=1` before opening a pull request.
