---
name: calibrate-bots
description: Re-run the deterministic paired Mancala bot tournament and update BOT_RATINGS whenever rules, heuristic search weights, endgame solver thresholds, or bot depths change.
---

# Calibrate Bots (`BOT_RATINGS`)

Use this procedure whenever a change affects bot playing strength under the default Matching House Rule (`src/rules/kalah.ts`, `src/search/stoneSearch.ts`, `src/solver/endgame.ts`, `src/workers/analyze.ts`, or `src/bots.ts`).

## Steps

1. Run the deterministic paired tournament from the repository root and write the raw stdout directly to `docs/bot-tournament.txt` (do not edit the saved output):
   ```sh
   node scripts/calibrate-bots.mjs 15 20261227 --out docs/bot-tournament.txt
   ```
   - Plays `15` seeded 2–3 ply openings × `2` sides (South and North) × `6` bot pairings = `180` games using `kalahMatchRuleSet`, `searchPosition` (capped deterministically at `35 × 1024`-node ticks per move), and `solveExact` (`<= 14` stones for `depth >= 6`).
   - Fits whole-tournament Maximum Likelihood (Bradley-Terry logistic) Elo ratings anchored at `pip = 900` and prints the exact `BOT_RATINGS` JSON literal at section 4.

2. Copy the measured ratings from section 4 of `docs/bot-tournament.txt` into `BOT_RATINGS` in `src/trainer/rating.ts`.

3. Check `suggestOpponent` thresholds in `src/stats/stats.test.ts` (since `suggestOpponent` picks the bot whose expected score `1 / (1 + 10^((R_bot - R_player) / 400))` is closest to `0.45`), then run:
   ```sh
   npm run typecheck && npm test
   ```
