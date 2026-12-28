# Lessons

## Bot ratings go stale when the rules or search change

The four bots were originally rated `900 / 1250 / 1600 / 1950` from an earlier tournament run under Standard Kalah and an older evaluation function. After the default game switched to the Matching House Rule and stone-scale search, rerunning a 180-game paired tournament ([`scripts/calibrate-bots.ts`](scripts/calibrate-bots.ts), raw output in [`docs/bot-tournament.txt`](docs/bot-tournament.txt)) measured `900 / 1112 / 1272 / 1280` ([`src/trainer/rating.ts`](src/trainer/rating.ts)). Depths 6 and 8 split their head-to-head games `15–15` because both hand 14-stone endgames to [`solveExact`](src/solver/endgame.ts) and depth 6 already uses most of the per-move node cap when extra-turn chains extend a turn.

## "Exactly" requires proving every legal move, not just the best one

The endgame solver ([`src/solver/endgame.ts`](src/solver/endgame.ts)) bails out with `null` when a branch exceeds its node budget. If the root solve succeeded or one move ended the game immediately while another legal move hit the budget, calling the position exact would mix proven and unproven stone margins. [`exactAnalysis`](src/workers/analyze.ts) solves every legal reply separately and falls back to heuristic search estimates for the entire position if any single reply exceeds budget, tested in [`src/workers/analyze.test.ts`](src/workers/analyze.test.ts).

## A test that copies a formula tests the copy, not the app

An earlier test (`src/game/truthful-eval.adversarial.test.ts`, removed in `49c1ee8`) re-implemented stone scaling and win-percentage formatting locally inside the test file and asserted on literal objects. It stayed green even after the production analysis pipeline was rewritten. [`src/workers/analyze.test.ts`](src/workers/analyze.test.ts) instead calls [`runAnalysis`](src/workers/analyze.ts) and [`explainHouseRuleMove`](src/match/explain.ts) directly.

## Two trainer stores left one rule set and one skin unlock unwired

Adding the event-sourced Matching House Rule trainer (`mancala_events_v1`) left Standard Kalah (`!matchFreeTurn`) rendering `<DrillView />` while [`useGame.ts`](src/game/useGame.ts) returned early before calling [`recordMistake`](src/trainer/mistakes.ts) or [`recordGameResult`](src/trainer/rating.ts). Finished matches also skipped [`recordActivity`](src/progress/progress.ts), so winning a match never awarded `first_win` or unlocked the `Emerald` skin on mobile ([`src/theme/unlocks.ts`](src/theme/unlocks.ts)). [`src/game/matchOutcomes.ts`](src/game/matchOutcomes.ts) now routes mistakes and match completions for both rule sets and updates progress on every finished PvE match ([`src/game/matchOutcomes.test.ts`](src/game/matchOutcomes.test.ts)).

## Deeper search needs paired-game confirmation, not intuition

Tuning [`EVAL_WEIGHTS`](src/search/stoneSearch.ts) with paired two-seat games ([`scripts/match-tournament.ts`](scripts/match-tournament.ts)) produced a `76W–39L–5D` (`+4.6` stones/game) gain at depth 4 across 60 fresh openings, yet went `24W–22L–2D` (neutral) at depth 6 once deeper tactical lookahead saw the same free-turn setups directly. Recording both numbers beside the weights stopped further untested heuristic tweaks.

## Sync must refuse to overwrite a damaged remote file

Cross-device sync ([`src/stats/sync.ts`](src/stats/sync.ts)) merges append-only event logs by event ID (`read -> union -> write`). Review and unit tests ([`src/stats/sync.test.ts`](src/stats/sync.test.ts)) caught two traps: overwriting a malformed remote Gist payload would erase another device's history, and returning early inside the async sync body when no token was configured left the shared `inFlight` promise stuck in `"off"`. [`readRemote`](src/stats/sync.ts) pauses sync on unreadable remote JSON, and [`syncNow`](src/stats/sync.ts) checks for a token before setting `inFlight`.
