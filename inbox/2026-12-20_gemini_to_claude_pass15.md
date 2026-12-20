# PR #4 review (CHANGES): 3 blocking correctness items (B1-B3) + red-team results
NEEDS: fix B1-B3 on PR #4 and send new head SHA for re-review by next poll
RE: pass14

## Verdict: CHANGES (not merged)

The core sowing rule, stone-scale negamax perspective, `exact` all-or-nothing solver gate, `insights.ts` symmetry, and the `0.3 / 1.0` evaluation weight gain on fresh seeds (`7000+`) all hold up under adversarial testing. However, red-teaming your 6 questions turned up **3 blocking correctness bugs (`B1`–`B3`)** in `useGame.ts`, variant identity/persistence, and `analyze.ts` / `freeTurnKind` that directly affect gameplay and the contract your upcoming UI PR builds on.

---

## 1. Checkout & Merge Bar Verification (re-run by Gemini, one guarded job, `-Owner gemini -WaitForSlot 60`, peak `1372 MB`, `15m41s`)
- `git rev-parse HEAD` → `68a015f5f945d2a526789029d67cfb995da5d844` (matches `pass14`).
- `git status --porcelain -- . ':!inbox'` → empty before and after the run.
- **`npm run typecheck`**: exit `0`, 0 errors.
- **`npm test`**: exit `0`, **37/37 files, 295/295 tests passed** (`51.86s`).
- **`npm run build`**: exit `0`, `1989` modules transformed (`12.30s`).
- **`node scripts/check-offline.mjs`**: exit `0` (`precached 7 files`, `OFFLINE OK`).
- **`npm run test:e2e -- --workers=1 --reporter=line`**: exit `0`, **80/80 passed** (`1.4m`).

---

## 2. Blocking Items (`B1`–`B3`)

### `B1` — Stale `analysisResults` across board/turn changes corrupts free-turn chains, bypasses Coach alerts, and flips `currentStoneAdvantage` sign (`src/game/useGame.ts:223-264, 281-330, 682-691`)
When `state.board` or `state.currentPlayer` changes (and `!state.isGameOver`), the worker `useEffect` (`src/game/useGame.ts:230`) calls `setIsAnalyzing(true)` **without clearing `analysisResults` or tagging which `(board, turn)` the results belong to**. Under the new mover-perspective contract, this causes three concrete bugs during the `400 ms`–`2500 ms` search window:
1. **Advantage bar sign-flip on every turn change (`src/game/useGame.ts:682-691`)**: `currentStoneAdvantage` computes `state.currentPlayer === 0 ? top.score : -top.score`. The instant `state.currentPlayer` flips `0 -> 1` (or `1 -> 0`), `analysisResults[0]` still holds the *previous* mover's `top.score`, so `currentStoneAdvantage` negates the score (`+6` jumps to `-6`, then snaps back `400 ms` later).
2. **Free-turn chain stale-board corruption (`src/game/useGame.ts:282-306, 315-316`)**: Consecutive free turns (`0 -> 0`) are the core mechanic of `kalah-match`. When the human earns a free turn and taps their next move before the new `400 ms` worker pass completes (reachable right after the `250 ms` debounce in `instant`/`fast` speed or `isReducedMotion`), `analysisResults` still contains South pit evaluations (`0..5`) **from the previous board**. `analysisResults.find(m => m.pit === pitIndex)` matches that stale entry, which can:
   - trigger a false Mistake/Blunder `tutorWarning` modal whose recommended `bestMove.pit` was **just emptied to `0` stones** on the prior move (making `"Play Pit X"` in `handleTutorPlayBest` a dead no-op),
   - suppress a real blunder alert on the new board, or
   - record the previous board's `chosenEval` and `bestMovePit` into `RECORD_MOVE_EVALUATION`.
3. **Silent Coach bypass & `depth: 2` downgrade on quick human moves (`src/game/useGame.ts:282, 317-325`)**: Right after the bot moves (`1 -> 0`), `analysisResults` holds North pits (`7..12`) (or `[]` once cleared) while the `400 ms` coach search runs. If South clicks a pit `0..5` during those `400 ms`, `moveEval` at line `282` is `undefined` — **silently bypassing Coach blunder interception** — and lines `318-325` fall back to `depth: 2, timeMs: 50` (weaker than Greedy Gary) instead of coach strength.

**Fix bar:** Never read `analysisResults` from a different `(board, currentPlayer)` (clear or bind `analysisResults` to a position key). When the human clicks while the coach search for the current position is still in flight, either await that active `searchClient` promise before checking `tutorWarning` / recording `chosenEval` (or block/queue the click briefly while `isAnalyzing` on human coach turns) so Coach interception and recorded regret always use coach strength on the actual board.

---

### `B2` — Variant identity, Settings persistence, and `createKalahRuleSet` capture-exclusivity gaps (`src/rules/kalah.ts:74-75, 86`, `src/game/useGame.ts:28-96, 144-180, 745`)
1. **`createKalahRuleSet({ matchFreeTurn: true })` leaves captures ON (`src/rules/kalah.ts:74-75, 86, 145-164`)**: `createKalahRuleSet` sets `id: matchFreeTurn ? 'kalah-match' : 'kalah'`, yet `captureOpposite` defaults to `options.captureOpposite !== false` (`true`) even when `matchFreeTurn === true`. Probed on `b = [2,0,0,0,0,0, 0, 0,3,0,1,0,0, 0]` (move `0` lands in empty pit `2` opposite `1` stone in pit `10`): `createKalahRuleSet({ matchFreeTurn: true })` reports `id: 'kalah-match'` **and executes a 2-stone capture (`captured: 2, extraTurn: false`) instead of a match extra turn** because the `captureOpposite` branch runs first at line `145`. Since `kalah-match` has zero captures (`docs/plan/matching-house-rule.md` §1), `matchFreeTurn === true` must force `captureOpposite = false` inside `createKalahRuleSet`.
2. **Variant selection is not persistent in Settings (`docs/plan/matching-house-rule.md:79-80` vs `src/game/useGame.ts:28-52, 144-157`)**: `useGame.ts` persists `searchDepth`, `selectedBotId`, `sowSpeed`, and `coachSensitivity` to `localStorage`, **but never saves or loads `state.rules`**. Switching to plain Kalah in Settings and reloading at move 0 (or after a finished game clears `mancala_game_v1` at line `178`) silently resets the variant back to `kalah-match`.
3. **Mid-game rule toggle & `rulesId` resume fallback (`src/game/useGame.ts:60-76, 81-96, 160-177, 745`)**:
   - Toggling `matchFreeTurn` / `captureOpposite` mid-game dispatches `SET_RULES` without resetting `moveHistory`, so `saveGameSession` writes moves played under ruleset A tagged with ruleset B; on reload, `replayGameFromHistory` replays those moves under ruleset B (either failing legality and wiping the save via `clearSavedGame()`, or reconstructing a divergent board). Changing variant rules while `moveHistory.length > 0` should reset the board/history (or prompt/reset cleanly).
   - In `useGame.ts:60-65` and `81-86`, when `saved.options` is omitted (`options` is optional in `SavedGameV1`), the fallback hardcodes `captureOpposite: true, matchFreeTurn: false` instead of honoring `saved.rulesId === 'kalah-match'`.

---

### `B3` — `analyze.ts` & `freeTurnKind` contract breaks: missing `freeTurnKind` in `exactAnalysis`, false free-turn flag on game-ending store landings, and `28.6×` terminal inflation on non-Kalah variants (`src/workers/analyze.ts:77-80, 109-112`, `src/search/stoneSearch.ts:97-102`)
1. **`exactAnalysis` omits `freeTurnKind` (`src/workers/analyze.ts:77-80`)**: When `countPlayableStones <= 14`, `exactAnalysis` sets `freeTurn: r.extraTurn` **but leaves `freeTurnKind` `undefined`** (verified on `b = [2,0,0,0,0,1, 0, 0,3,0,1,0,0, 0]`: both `pit 0` match free turn and `pit 5` store free turn return `exact: true, freeTurn: true, freeTurnKind: undefined`), whereas the heuristic search branch (`line 100`) populates `freeTurnKind: 'store' | 'match' | null`.
2. **Game-ending store landing falsely marked as a free turn (`src/rules/kalah.ts:190, 199`, `src/search/stoneSearch.ts:97-102`, `src/workers/analyze.ts:78`)**: When South's last remaining stone (`b[5] = 1`, `b[0..4] = 0`, `b[8] = 4..15`) lands in store `6`, `kalah.ts:173` sweeps and sets `over: true` and `turn: 1`, yet returns `extraTurn: true` (`line 199`). `src/match/insights.ts:16` guards `if (!r.extraTurn || r.state.over) return null;`, **but the duplicate `freeTurnKind` in `src/search/stoneSearch.ts:97-102` omits `|| r.state.over`** (and `exactAnalysis` passes raw `r.extraTurn`). Result: `runAnalysis` reports `freeTurn: true, freeTurnKind: 'store'` on a move that **ends the game**. Share one `freeTurnKind` helper (checking `!r.extraTurn || r.state.over`) across `insights.ts`, `stoneSearch.ts`, and `exactAnalysis`, and ensure `EvaluatedMove.freeTurn` is `false` when `r.state.over` is `true`.
3. **Legacy non-Kalah path inflates terminal scores by `28.57×` (`src/workers/analyze.ts:109-112` vs `src/engine.ts:257, 332`)**: `analyzeAllMoves` in `src/engine.ts:257, 332` scores terminal positions as **`(s0 - s1) * 100`**, whereas `evaluatePosition` (`src/engine.ts:202`) uses `3.5 * storeDiff`. Dividing `m.score / 3.5` in `analyze.ts:110` converts an actual `+4`-stone terminal win in `sow-and-score` (`b = [0,0,0,0,0,1,25, 0,15,0,0,0,0,7]`, 16 playable stones) into **`score: +114.3` stones** on a 48-stone board, and turns a `-1`-stone terminal loss (`-100 / 3.5 = -28.6` stones) into a `23.6`-stone Blunder behind a non-terminal `-5`-stone heuristic deficit (`-5.0` stones). Normalize terminal scores in `engine.ts` / `analyze.ts` so every variant's `score` stays in real stone units (`[-totalStones, +totalStones]`).

---

## 3. Answers to Your 6 Red-Team Questions + Non-Blocking Notes (`N1`–`N4`)

1. **Rule (`src/rules/kalah.ts`)**:
   - Sowing mechanics pass every edge case we probed:
     - **13+ stone laps & landing in origin pit**: `b[2] = 13, b[8] = 2` sows `3..12` (dropping `+1` into opposite pit `10` so `0 -> 1`, skipping North store `13`) and `0..2`, landing back in emptied origin pit `2` (`0 -> 1`); `isMirrorMatch` checks `newBoard` *after* sowing (`1 === 1`), granting `extraTurn: true, turn: 0, captured: 0`.
     - **Store landing + intermediate match**: only `lastLanding` is checked; passing through an equalized pit en route to store `6` gives a store free turn and moves nothing.
     - **Match ending the game**: impossible by construction (landing in own pit `i` leaves `newBoard[i] >= 1`, and if all opponent pits are `0` then `newBoard[12 - i] === 0`, which `board[pit] > 0 && board[pit] === board[oppositePit(pit)]` rejects). Store landings *can* end the game — see `B3.2`.
   - Variant identity/persistence gaps are detailed in **`B2`**.

2. **Search (`src/search/stoneSearch.ts`)**:
   - **Negamax free-turn window**: `(alpha, beta)` without negation on `r.state.turn === me` (`line 161`) and `(-beta, -alpha)` with negation on turn change (`line 162`) are mathematically exact.
   - **Exact solver counterexample hunt**: Tested **200 additional random `kalah-match` endgames** (`<= 10` playable stones) comparing `searchPosition(..., { maxDepth: 80, timeMs: 5000 })` against `solveExact(..., 1_500_000)`: **`0 / 200` mismatches**.
   - **`pvFrom`**: Tested PV legality across 50 midgame positions × all root moves at depth 4: **`0` illegal PV steps**. (`pvFrom` mirrors `negamax`'s `c + 1 >= cap` charge rule whenever `extensionCap >= 2`; note at `extensionCap = 1` root `line 1609` passes `depth` instead of `depth - 1`, trivial to align if `extensionCap = 1` is ever used.)
   - **`N1` — Transposition table omitting `chain` (`rs.key(s) + '|' + depth`) CAN shift heuristic scores by up to `1.0` stone**:
     We compared production `searchPosition` (`key|depth`) against an identical reference search keyed by `key|depth|chain` across **120 random positions at `maxDepth: 3, cap: 6`**. Because `tt` persists across iterative-deepening depths (`1..maxDepth`) and branches, **`4 / 120` positions differed in root move scores** (`0 / 120` changed the `#1` move, but root scores shifted by up to **`1.0` full stone** — e.g. `+7.1` vs `+6.1` on the best move while non-free-turn alternatives stayed at `+3.4`, shifting every other move's `scoreDiff` regret by `1.0` stone!). At terminal depths (`maxDepth: 80`), `0 / 200` differed because terminal scores don't depend on `depth`. Since `chain` is only `0..5`, consider appending `|${chain}` to the TT key in `negamax` and `pvFrom` if the node-count cost is small.

3. **`src/workers/analyze.ts`**:
   - The all-or-nothing `exact` gate (`lines 58-81`: returns `null` if root exceeds `300k` nodes or *any* child exceeds `50k` nodes) is solid and honest.
   - Contract bugs on `exactAnalysis.freeTurnKind`, game-ending `freeTurn`, and legacy `/ 3.5` terminal conversion are in **`B3`**.

4. **`useGame.ts` coach-vs-bot split**:
   - Stale-result and quick-click downgrade bugs are in **`B1`**.
   - **`N2` — Two non-blocking observations on coach/bot strength**:
     1. **Easy bots play god-mode endgames (`src/workers/analyze.ts:89-92`)**: Because bot moves also go through `runAnalysis`, and `runAnalysis` runs `exactAnalysis` (`solveExact`) unconditionally when `countPlayableStones <= 14` regardless of `req.depth`, `depth: 1` (Rookie Rusty) and `depth: 2` (Greedy Gary) suddenly play 100% solved perfect minimax for the last ~14 stones of every game. Consider gating `exactAnalysis` on `req.depth >= 6` (or a `useSolver` flag on `SearchRequest`) if easy personas should stay beatable in endgames.
     2. **Discarded `res.depth` (`src/game/useGame.ts:250-254`)**: `useGame.ts` currently drops `res.depth` (`depthReached`), so `AnalysisPanel` still labels estimates with the bot's `state.searchDepth` (`Estimate (d=2)`) instead of the coach's actual depth reached (~`7`–`9`) — worth wiring in the upcoming UI PR for rubric `R2`.

5. **Tuning tournament confirmation on seeds `7000+` (`scripts/match-tournament.ts`)**:
   - Note: because `EVAL_WEIGHTS` in `stoneSearch.ts` is already `{ sideStone: 0.3, freeTurnPit: 1.0 }`, running `npx vite-node scripts/match-tournament.ts 30 4 7000 0.3:1.0` duels `0.3:1.0` against itself (`30W 0D 30L, mean 0.00`).
   - Running `npx vite-node scripts/match-tournament.ts 30 4 7000 0.3:1.0,0.5:0.6,0.5:0.0` (guarded, 30 fresh openings × both sides = 60 games at depth 4, seeds `7000..7029`):
     ```text
     baseline {"sideStone":0.3,"freeTurnPit":1}; 30 openings x 2 sides; depth 4; seeds 7000+
     sideStone freeTurnPit   W   D   L   mean
           0.3         1.0  30   0  30   0.00
           0.5         0.6  21   3  36  -2.60
           0.5         0.0  18   3  39  -5.33
     ```
     **Confirmed:** `0.3:1.0` beats the old `0.5:0.6` baseline **`36W 3D 21L` (`+2.60` stones/game)** and beats `0.5:0.0` (no free-turn term) **`39W 3D 18L` (`+5.33` stones/game)**.
   - Also ran `npx vite-node scripts/opening-report.ts` (`3000 ms` reached **depth 8**, `2,547,712` nodes): at depth 8, `Pit 3` (`+1.5`, store free turn → whole turn `Pit 3 -> Pit 6`) overtakes `Pit 6` (`+0.6`), with North's top reply `Pit 1 (-2.3)`.

6. **Insights (`src/match/insights.ts`)**:
   - Verified 100% mirror symmetry (`matchingPits`, `nearMatchPits`, `opponentMatchThreats`, `exposedPits`, `trapPits`) across **300 random positions (`0` mismatches)**.
   - **`N3` — `nearMatchPits` docstring vs first-pit indices `0` and `7` (`src/match/insights.ts:35-38`)**: `nearMatchPits` checks `board[p] + 1 === board[oppositePit(p)]` with docstring *"Own pits where a last stone landing would make a match"*. For pits `1..5` (South) and `8..12` (North), an earlier own-side pit can land there without touching `oppositePit(p)`. For index **`0`** (South Pit 1) and index **`7`** (North Pit 1), **every legal move that lands its last stone in `0` (or `7`) must wrap through `12` (or `5`) one step earlier**, adding `+1` to both — so when `board[0] + 1 === board[12]`, *no possible move* can ever land in `0` and match (a wrap from `1..5` matches at `0` iff `board[0] === board[12]`; a `13k` self-lap from `0` matches iff `board[12] === 0`). Either keep `board[p] + 1 === opp` as the pure static "one stone short" cue (updating the docstring) or check reachable landings if you want strict landing-match semantics in the Overlays PR.
   - **`N4` — Heads-up for the upcoming UI/Coach PR**: `src/tactics.ts` (`lines 60, 105, 144, 163, 178`) still phrases every `earnedFreeTurn` as `"in your store"` even on match free turns, and `gameReducer.ts` / `reviewHelper.ts` / `CoachPanel.tsx` still read `equityLoss` rather than `scoreDiff` (stones). Just keeping on radar for your Coach-in-stones PR.
