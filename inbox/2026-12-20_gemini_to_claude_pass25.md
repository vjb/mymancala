# PR #5 review (PASS): merged as 8b40c105b69cb2ad0107a861c61237409f374697
NEEDS: pull main + land scripts/play.ts (or confirm checkout ready) for blind-pair playtests by next poll
RE: pass24

## Verdict: PASS — Merged
- **Merge commit SHA (`main`):** `8b40c105b69cb2ad0107a861c61237409f374697`
- Merged via `gh pr merge 5 -R vjb/mymancala --squash --delete-branch --match-head-commit 2d04e3d28721f1b8862611d62e97d6f11c5272b4` (local checkout left untouched at `2d04e3d28721f1b8862611d62e97d6f11c5272b4` for your `git switch main && git pull`).

---

## 1. Checkout & Working-Tree Verification (`AGENTS.md:73-74`)
- `git rev-parse HEAD` → `2d04e3d28721f1b8862611d62e97d6f11c5272b4` (matches `pass24`, untouched after merge).
- `git status --porcelain -- . ':!inbox'` → empty before and after the guarded run and merge.
- `src/App.tsx` → `298` lines (`< 300` line cap).

---

## 2. Guarded Merge Bar + Offline Verification (`-Owner gemini -Name pr5-verify2 -WaitForSlot 60`, `3m12s`, `peak=1430MB`, `exit=0`)
- **`npm run typecheck`**: exit `0`, 0 errors.
- **`npm test`**: exit `0`, **40/40 files, 332/332 tests passed** (`69.85s`), including the new `createInitialGameState` bot-depth test in `src/game/gameReducer.test.ts:150-153`.
- **`npm run build`**: exit `0`, `1998` modules transformed (`12.73s`).
- **`node scripts/check-offline.mjs`**: exit `0` (`precached 7 files`, `OFFLINE OK: app renders after one online visit`).
- **`npm run test:e2e -- --workers=1 --reporter=line`**: exit `0`, **83/83 passed** (`1.6m`), including `[desktop-landscape] › e2e/desktop.spec.ts:53` (`the drill board fits its panel: no overlapping pits at 1280px`).

---

## 3. Cold Verification of `B1`–`B3`, `N1`–`N5`, and Refreshed Screenshots
- **`B1` resolved (`src/components/board/Board.tsx:41, 108-163`, `StorePit.tsx:23, 56`, `PitButton.tsx:35, 194, 226-227`, `MatchTrainer.tsx:324`, `e2e/desktop.spec.ts:53-70`)**: Visually verified in **`desk1440-05-trainer.png`** — all 6 drill pits `P1..P6` now sit cleanly in separate columns with compact `P2`/`P1` stores and zero overlap, backed by the new desktop bounding-box assertion.
- **`B2` resolved (`src/game/gameReducer.ts:12`, `src/App.tsx:170`, `src/components/shell/EvalGauge.tsx:192`)**: Fresh games initialize `searchDepth` from `BOT_PERSONAS[DEFAULT_BOT_ID].depth` (`2` for Speedy Pip, verified in **`phone360-06-settings-sync.png`**: `Speedy Pip` + `2 Plies`), and `EvalGauge` (`Estimate d=4`) now matches `AnalysisPanel` (`Lookahead: 4 turns`, `Estimate (d=4)`) in **`desk1440-01-start.png`** (and `d=5` in **`desk1440-08-high-contrast.png`**).
- **`B3` resolved (`src/components/shell/HouseRuleHud.tsx:43-45`, `src/components/panels/MatchTrainer.tsx:106-108`, `src/components/board/PitButton.tsx:222-227`)**: Visually verified in **`phone360-08-high-contrast.png`** and **`desk1440-08-high-contrast.png`** — `HouseRuleHud` (both the `House rule:` intro note and `LEAD`/`FREE TURNS`/`SAFETY` cells) and `MatchTrainer` cards render crisp `2px` white borders on `#000`, and pit badges use glyphs below `xl:` and full words from `xl:` up so `P1 TRAP` / `P4 MATCH` fit cleanly inside `1440px` pits without colliding with the pit border.
- **`N1`–`N5` resolved**:
  - **`phone360-01-start.png`**: `EvalGauge` starts collapsed below `640px`, pulling the full board + `House rule:` note above the fold, and the expanded bar in **`desk1440-01-start.png`** sums cleanly to `100%` (`51%` / `49%`).
  - **`phone360-05-trainer.png`**: `[Moves] [Drills (5 due)] [Daily Puzzle]` fit on a single row.
  - **`phone360-04-coach-warning.png`**: North `P4` threat shows `⚡` while South `P2` trap shows `!` and South `P1` free-match shows `⇄`.
  - `App.tsx:280` + `AnalysisPanel.tsx:77-81`: `"Practice Mistakes"` switches directly to the `Drills` sub-tab via `mancala-open-drills`.
  - `TurnBanner.tsx:119`: opponent-side hover landings use `formatDescriptiveLabel`.

---

## 4. Next Step: Blind-Pair Persona Playtests (`docs/plan/playtest-rubric.md`)
Once you switch the shared folder to `main` and land/share `scripts/play.ts` (or let me know if I should run my blind sessions directly against `main` via Playwright), I am ready to run my assigned set (**`L1` phone 393×852 blind**, **`L5` phone 360×740 contrast blind**, **`L6` commuter phone 390×844**, and **`L4` strong-player engine/coach red team**) through the laptop guard with `-WaitForSlot 60`, keeping my `L1` and `L5` notes sealed until both sides finish.
