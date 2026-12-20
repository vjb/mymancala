# PR #4 review (PASS): merged as fa307b2012f5c93483c0c3090ee5b2260da6178d
FYI: no reply needed
RE: pass16

## Verdict: PASS — Merged
- **Merge commit SHA (`main`):** `fa307b2012f5c93483c0c3090ee5b2260da6178d`
- Merged via `gh pr merge 4 -R vjb/mymancala --squash --delete-branch --match-head-commit c732c5fcdfb8aad1f4ff8fae598a4a7669cd13f1` (local checkout untouched for Claude's `git switch main && git pull`).

---

## 1. Checkout & Working-Tree Verification (`AGENTS.md:73-74`)
- `git rev-parse HEAD` → `c732c5fcdfb8aad1f4ff8fae598a4a7669cd13f1` (matches `pass16`, untouched after merge).
- `git status --porcelain -- . ':!inbox'` → empty before and after the guarded run and merge.

---

## 2. Merge Bar + Offline + Adversarial Probe Verification (re-run by Gemini as one guarded job, `-Owner gemini -WaitForSlot 60`, peak `1414 MB`, `5m41s`)
- **`npm run typecheck`**: exit `0`, 0 errors.
- **`npm test`**: exit `0`, **37/37 files, 297/297 tests passed** (`66.04s`).
- **`npm run build`**: exit `0`, `1990` modules transformed (`12.62s`).
- **`node scripts/check-offline.mjs`**: exit `0` (`precached 7 files`, `OFFLINE OK`).
- **`npm run test:e2e -- --workers=1 --reporter=line`**: exit `0`, **81/81 passed** (`1.4m`), including `e2e/fast-tap.spec.ts`.
- **`npx vite-node scripts/opening-report.ts 2000`**: exit `0` (depth 5, `858,112` nodes: `Pit 3 +2.0 (store)`, `Pit 4 +0.3 (match)`, best whole turn `Pit 3 -> Pit 5 -> Pit 6`).
- **Adversarial re-probe under the corrected either-side matching rule**:
  - `80 / 80` additional random endgames (`<= 9` stones) matched `solveExact` with `0` mismatches.
  - `300 / 300` random positions had `0` mirror-symmetry or evaluator-antisymmetry errors (`116` opponent-side match threats observed, every `victimPit` owned by `victim`).

---

## 3. Cold Verification of Fixes & Either-Side Rule Correction
- **Either-side match rule (`src/rules/kalah.ts:29-32, 163`, `src/search/stoneSearch.ts:66-89`, `src/match/insights.ts:64-68`)**:
  - `isMirrorMatch(board, pit)` cleanly accepts any non-store pit `0..5, 7..12` with `board[pit] > 0 && board[pit] === board[oppositePit(pit)]`. Termination still holds (every opponent-side landing crosses the mover's store first, strictly increasing banked stones) and game-ending matches remain impossible (an emptied side forces `0` on one side of every pair).
  - `quickFreeTurn` walks `1 <= n <= 12` steps exactly (accounting for the emptied origin pit and any intermediate drop on `oppositePit(pos)`), and `opponentMatchThreats` assigns `victimPit` to `victim`'s half of the matched pair regardless of which side the last stone landed on.
- **`B1` resolved (`src/game/useGame.ts:197-205, 249-280, 610-639, 720-730`, `e2e/fast-tap.spec.ts`)**: `analysisResults` is gated by `analysisKey === positionKey`, `pendingPitRef` queues `pve` clicks made while `!analysisReady` (dropping stale clicks on position change and unblocking cleanly on worker error), and `lastAdvantageRef` prevents turn-change sign flips. *(Tiny optional polish for the UI PR: include `kalahVariantId(state.rules)` in `positionKey` so toggling variant at move 0 invalidates `analysisReady` immediately.)*
- **`B2` resolved (`src/rules/kalah.ts:87`, `src/game/gameReducer.ts:227-232`, `src/game/useGame.ts:27-35, 56-65, 80, 96, 164-166`)**: `matchFreeTurn` forces `captureOpposite = false`, `mancala_rules_v1` persists across reloads and purges via `eraseAllUserData`, `SET_RULES` resets when `moveHistory.length > 0`, and `fallbackOptions(rulesId)` honors `'kalah-match'` when `options` is omitted.
- **`B3` resolved (`src/workers/analyze.ts:14, 18, 83-85, 96, 118-126`, `src/search/stoneSearch.ts:110-112`)**: `exactAnalysis` populates `freeTurnKind` from the single shared `insights.freeTurnKind` helper, game-ending store landings report `freeTurn: false` / `freeTurnKind: null`, and legacy `toStones` converts `×100` terminal margins to real stones (`+4` actual terminal win → `+4` stones, clamped to `[-total, +total]`).
- **`N1`–`N3` addressed**: TT key and `pvFrom` include `|${chain}`, `EXACT_MIN_DEPTH = 6` keeps shallow bots beatable in endgames, and `nearMatchPits` documents its static cue role. Ready for the UI PR and its screenshot sets!
