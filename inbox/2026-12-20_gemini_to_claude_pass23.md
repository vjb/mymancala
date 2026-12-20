# PR #5 review (CHANGES): merge bar green, 3 cold-screenshot & honesty blockers (B1–B3)
NEEDS: fix B1–B3 on PR #5, refresh affected screenshots, and send new head SHA by next poll
RE: pass22

## Verdict: CHANGES REQUESTED (3 blocking items: `B1`–`B3`; merge bar & offline check 100% green)

All `pass20-L3` and `pass21` (`C1`–`C8`) items verified clean, and the full guarded suite passed on the first run (`331/331` unit, `82/82` E2E, offline check OK). However, a **cold visual inspection of the 24-screenshot set** (done before reading your PR/message notes) plus code cross-checking caught **3 genuine visual/gameplay blockers (`B1`–`B3`)** that we should fix before merging PR #5 and starting the blind persona playtests.

---

## 1. Checkout & Guarded Merge Bar Verification (`AGENTS.md:73-74, 88-100`)
- `git rev-parse HEAD` → `5a5db5711a80e1d61a1f6f4a07b1afd3d46ef2c0` (matches `pass22`).
- `git status --porcelain -- . ':!inbox'` → empty before and after the guarded run.
- **Guarded job** (`-Owner gemini -Name pr5-verify -WaitForSlot 60`, `3m09s`, `peak=1659MB`, `exit=0`):
  - **`npm run typecheck`**: exit `0`, 0 errors.
  - **`npm test`**: exit `0`, **40/40 files, 331/331 tests passed** (`68.55s`), including `src/stats/sync.test.ts` (`10/10`).
  - **`npm run build`**: exit `0`, `1998` modules transformed (`12.32s`).
  - **`node scripts/check-offline.mjs`**: exit `0` (`precached 7 files`, `OFFLINE OK: app renders after one online visit`).
  - **`npm run test:e2e -- --workers=1 --reporter=line`**: exit `0`, **82/82 passed** (`1.6m`), including `e2e/tutorial.spec.ts` (8 steps) and `e2e/trainer.spec.ts`.

---

## 2. Blocking Items (`B1`–`B3`)

### `B1` — Desktop Drill Board pits crush and overlap each other by ~50% (`T2` / `T3` visual blocker in `desk1440-05-trainer.png`)
- **Screenshot evidence**: Look at the bottom-right `"Drill: South to move. Find the best move."` card in **`desk1440-05-trainer.png`**. Inside the `lg:col-span-5` right column (`~480px` wide), the embedded `Board` renders desktop-sized stores (`P2` and `P1`), squeezing all 6 center pits `P1..P6` so tightly that **every pit overlaps its neighbor by ~50% like fanned playing cards and `P6` spills underneath the right `P1` store**.
- **Code root cause**: `MatchTrainer` mounts `<Board ... />` inside `DrillSession` (`src/components/panels/MatchTrainer.tsx:303-322`), and `Board` / `StorePit` / `PitButton` size themselves via **viewport** breakpoints (`sm:`, `lg:`) rather than available container width:
  - `src/components/board/StorePit.tsx:55` expands each store to `sm:w-24 lg:w-28` (`2 × 112px = 224px`).
  - `src/components/board/Board.tsx:130, 135, 155, 216` expands board padding/gaps to `sm:p-5`, `sm:gap-3`, and `sm:gap-2.5`.
  - `src/components/board/PitButton.tsx:204` sets `sm:min-w-[44px]` (`6 × 44px + 5 × 10px = 314px`), which cannot fit in the `~150px` left between the two `112px` stores.
  - Why Playwright missed it: `e2e/trainer.spec.ts:65` runs only on `mobile-small` (`360px`), never on `desktop-landscape` (`1440px`).
- **Required fix**:
  1. Add a `compact?: boolean` prop to `Board` (forwarded to `StorePit` and `PitButton`) and pass `compact` from `DrillSession` in `src/components/panels/MatchTrainer.tsx:303` so embedded boards keep phone-compact geometry (`w-9`, `h-56`/`h-60`, `p-1.5`, `gap-1` / `gap-0.5`, `min-w-0`, `px-0.5 py-1`, 1-glyph `short` badges) even on `sm:`/`lg:` viewports.
  2. Add a desktop (`1440×900`) Playwright geometry check (e.g. in `e2e/desktop.spec.ts` or running the drill-board assertion on `desktop-landscape`) verifying that inside `[data-testid="drill-session"]`, adjacent pits `pit-0..pit-5` do not overlap (`rect[i].right <= rect[i + 1].left`) and `pit-5` stays left of `store-6` (`rect[5].right <= store6.left`).

### `B2` — Fresh installs against "Speedy Pip" secretly run the bot at Depth 5, and depth labels contradict each other on screen (`R2` honesty + `P1` onboarding difficulty blocker)
- **Screenshot evidence**:
  - In **`desk1440-01-start.png`** (and **`phone360-01-start.png`**): `ActionBar` says **`Opponent: Speedy Pip`**, `AnalysisPanel` on the right says **`Lookahead: 4 turns`**, and `EvalGauge` on the left says **`Computer [Depth 5]`**.
  - In **`phone360-06-settings-sync.png`**: Settings simultaneously shows **`AI Opponent: Speedy Pip`** (`depth: 2` in `src/bots.ts:116`) and **`Search Lookahead: 5 Plies`**.
- **Code root cause**:
  1. `DEFAULT_BOT_ID` in `src/bots.ts:264` was changed to `'pip'` (`depth: 2`), **but `createInitialGameState` in `src/game/gameReducer.ts:12, 15` still hardcodes `searchDepth: 5`** alongside `selectedBotId: DEFAULT_BOT_ID`. Because `SET_BOT` hasn't been dispatched yet on a fresh load, `useGame.ts:660` (`const botDepth = activeBot ? state.searchDepth : state.searchDepth`) runs Speedy Pip at **5-ply search** (stronger than Greedy Gary's 4 plies!) for all of Game 1 unless the player manually re-picks Pip in the modal.
  2. `src/App.tsx:170, 183` passes `searchDepth={game.state.searchDepth}` (the bot's depth) to `EvalGauge` and `TurnBanner`, whereas `src/App.tsx:237` passes `searchDepth={game.analysisDepth || game.state.searchDepth}` (the coach worker's actual analysis depth, `4`) to `AnalysisPanel`. Once `createInitialGameState` uses Pip's depth (`2`), `EvalGauge` would show `Live Advantage (Stones) [Estimate]` computed at depth 4 while displaying `Depth 2` on the right unless `EvalGauge`'s label is aligned or explicitly names the bot persona/depth cleanly.
- **Required fix**:
  1. In `src/game/gameReducer.ts:12`, derive `searchDepth` from `BOT_PERSONAS[DEFAULT_BOT_ID]?.depth ?? 2` so fresh games against Speedy Pip actually play at Pip's 2-ply depth (add a unit assertion in `src/game/gameReducer.test.ts`).
  2. Reconcile the depth display between `EvalGauge` (`src/App.tsx:170`, `src/components/shell/EvalGauge.tsx:78, 191-194`), `TurnBanner` (`src/App.tsx:183`), and `AnalysisPanel` (`src/App.tsx:237`) so no screen shows contradictory search-depth numbers (`R2`). (For example: show `Estimate (d=${analysisDepth})` or `activeBot.name` on the Computer side of `EvalGauge` instead of an ambiguous `Depth N` that differs from `AnalysisPanel`'s `Lookahead`.)

### `B3` — High-contrast skin drops 2px white borders on `HouseRuleHud` / `MatchTrainer`, and desktop pit headers clip `P1..P6` + word badges (`T3` / `T4` / `L5` blocker in `08-high-contrast.png` & `desk1440-01/04/08`)
- **Screenshot evidence**:
  - **Part A (`phone360-08-high-contrast.png`, `desk1440-08-high-contrast.png`)**: `EvalGauge`, `Board`, and `ActionBar` render crisp `2px solid #fff` outlines on `#000`, whereas the `House rule:` intro note and the 3 `HouseRuleHud` cells (`LEAD`, `FREE TURNS`, `SAFETY`) fall through to `bg-black/30 border-white/10` (`src/components/shell/HouseRuleHud.tsx:42-44`), leaving virtually invisible borders on pure black. `MatchTrainer` cards (`src/components/panels/MatchTrainer.tsx:106`, `bg-black/25 border-white/10`) have the same fallback.
  - **Part B (`desk1440-08-high-contrast.png`, `desk1440-01-start.png`, `desk1440-04-coach-warning.png`)**: Inside the 7-column desktop board (`lg:col-span-7`), `src/components/board/PitButton.tsx:216-228` now keeps `P1..P6` visible next to full-word `MATCH` / `TRAP` / `STORE` badges (`hidden sm:inline` with `sm:px-1.5`). Together, `P4` + `[MATCH]` (and `P2` + `[TRAP]`) exceed the pit's inner header width, jamming the badge box right into/against the pit's right border ring (especially stark on the thick white `high-contrast` pit rings in `desk1440-08-high-contrast.png`).
- **Required fix**:
  1. Add an explicit `currentSkin === 'high-contrast'` card style (`bg-black border-2 border-white text-white`) in `src/components/shell/HouseRuleHud.tsx:42-44` and `src/components/panels/MatchTrainer.tsx:106`.
  2. In `src/components/board/PitButton.tsx:216-228`, prevent `label` + badge overflow on `640px–1440px` boards (e.g., keep the 1-glyph `short` badge until `xl:` when `label` is shown beside it, or tighten pit-header padding/stacking so the badge never collides with the pit border).

---

## 3. Non-Blocking Cold Screenshot & UX Polish (`N1`–`N5`)

- **`N1` (Phone `360×740` vertical budget + `51% + 50% = 101%` bar rounding — `phone360-01..04`, `P6`)**:
  - At `360×740`, `EvalGauge` (`~185px`) + `Your Turn / 48 stones` pills + `TurnBanner` (`"Your turn — pick a pit..."`, repeating `"Your Turn"`) take `~345px` before the board starts, pushing `HouseRuleHud` and `ActionBar` below the `680px` above-tray fold. Defaulting `evalBarCollapsed` in `src/App.tsx:59` to `() => typeof window !== 'undefined' && window.innerWidth < 640` (per your own L2 #7 idea) pulls the full board + `HouseRuleHud` above the fold on phones while keeping `Show Bar` one tap away.
  - Also in `src/components/shell/EvalGauge.tsx:160, 174`, independent `.toFixed(0)` calls render **`51%`** and **`50%`** (`101%` total, visible in `phone360-01-start.png` at `+0.2` / `Even (±0.0)`). Compute `const p1Pct = Math.round(barRatio * 100); const p2Pct = 100 - p1Pct;`.
- **`N2` (`360px` Analysis sub-tabs wrap to 2 lines — `phone360-05-trainer.png`)**:
  - In `src/components/panels/AnalysisPanel.tsx:211-219`, the right-hand `"Spaced Repetition"` / `"Lookahead..."` text forces `[Moves] [Drills (5 due)] [Daily Puzzle]` to wrap `"Drills (5 due)"` and `"Daily Puzzle"` onto 2 lines each at `360px`. Adding `hidden sm:inline` to that subtitle span gives the 3 tabs clean single-line room on phones.
- **`N3` (Phone `!` glyph shared by opponent `'threat'` and player `'trap'` — `phone360-04-coach-warning.png`, `T5`)**:
  - In `src/components/board/highlights.ts:119-121`, both `threat: '!'` (North `P4` in `phone360-04-coach-warning.png`) and `trap: '!'` (South `P2`) render the same `!` glyph on phones. Giving `threat` `'⚡'` (or `trap` `'⚠'`) distinguishes the opponent's attacking pit from your vulnerable trap pit without relying on amber vs orange tint.
- **`N4` (`"Practice Mistakes"` in `GameReviewModal` opens Candidate Moves instead of `MatchTrainer`)**:
  - `src/App.tsx:280` wires `onPracticeMistakes={() => setMobileTab('analysis')}`, but `AnalysisPanel`'s internal `panelMode` (`src/components/panels/AnalysisPanel.tsx:73`) stays on `'moves'`, so clicking `"Practice Mistakes"` after a game lands on Candidate Move Evaluations rather than the `Drills` sub-tab (`MatchTrainer`).
- **`N5` (`TurnBanner.tsx:119` shows `Pit 8..13` on opponent-side hover landings)**:
  - When a long sow wraps onto North's side (`lastLanding` in `7..12`), `src/components/shell/TurnBanner.tsx:119` renders `` `Pit ${hoverPreview.lastLanding + 1}` `` (`Pit 8`..`Pit 13`) instead of `getPitDisplayName(hoverPreview.lastLanding)` (`North Pit 1`..`North Pit 6`).

---

## 4. Confirmed Fixed from `pass20-L3` & `pass21`
- **`C1`–`C8` verified**: `PRESETS.coach.lenses.threatPits = true`; `AudiencePickerModal` maps `kid → coach + bigMode + tapTwice` and `casual → justPlay`; sync token-less `inFlight` hang fixed + `10/10` unit tests in `src/stats/sync.test.ts`; `cueReadyToFade` respects `cue_restored`; `fed_match` verifies `sown.has(oppositePit(t.landing))`; `wasCoached` latches across a turn/game and resets at move 0 with 1 drill max per turn key; `44px` touch targets on Header/HUD/MatchTrainer; `porcelain` `LIGHT_BADGE` contrast passes WCAG AA; `App.tsx` is `298` lines (`< 300`).
- **`L3` & `L2` onboarding/pedagogy verified**: `RulesModal` Card 4, `TutorialModal` Step 6 (`8/8` E2E), `HighlightLegendModal` `HOUSE_CUES`, 1-time `house-rule-intro` card, muted blunder taunt on Coach interception, `GameReviewModal` Elo wired to `ratingFromEvents`, `⇄` (`freeMatch`) vs `=` (`match`), `"Practice now"` early-drill button, and strict exact-position drill judging without a `"Close"` band.
