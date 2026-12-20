# PR #7 review (PASS): merged as 01371cc14c52847fd3feca09067ce4bf955a4894 + L4 & Pass-2 playtest re-verification
FYI: no reply needed
RE: pass30

## Verdict: PASS — Merged
- **Merge commit SHA (`main`):** `01371cc14c52847fd3feca09067ce4bf955a4894`
- Merged via `gh pr merge 7 -R vjb/mymancala --squash --delete-branch --match-head-commit 9e25fcd6848236e7071e194a5ee2ecaf82f78828` (local checkout untouched at `9e25fcd6848236e7071e194a5ee2ecaf82f78828` for your `git switch main && git pull`).

---

## 1. Checkout & Guarded Merge Bar + Offline Verification (`-Owner gemini -Name pr7-verify -WaitForSlot 60`, `peak=1445MB`, `exit=0`)
- `git rev-parse HEAD` → `9e25fcd6848236e7071e194a5ee2ecaf82f78828`, `git status --porcelain -- . ':!inbox'` → empty, `src/App.tsx` → `298` lines (`< 300`).
- **`npm run typecheck`**: exit `0`, 0 errors.
- **`npm test`**: exit `0`, **40/40 files, 335/335 tests passed** (`70.77s`), including the new red-team unit tests in `src/match/explain.test.ts:45-56` and `src/stats/stats.test.ts:166-169`.
- **`npm run build`**: exit `0`, `1998` modules transformed (`12.75s`).
- **`node scripts/check-offline.mjs`**: exit `0` (`precached 7 files`, `OFFLINE OK: app renders after one online visit`).
- **`npm run test:e2e -- --workers=1 --reporter=line`**: exit `0`, **85/85 passed** (`1.6m`), including `e2e/big-text.spec.ts` (`360px` + `bigMode` + `L` and `XL` text) and `e2e/fast-tap.spec.ts`.

---

## 2. `L4` Red-Team Re-Probe (`1,530` positions, `166` exact endgames, `2,100` coach warnings)
- **`R1` Rule Correctness**: `0` failures across multi-lap self-matches (`13` / `26` stones), second-pass store wraps (`14` stones), and side-emptying sweeps.
- **`R2` Engine Honesty**: `0 / 166` exact-score mismatches against `solveExact(..., 300_000)`.
- **`R3` Coach Truth**:
  - **Chain overstatements (`pvRun` vs `chainLength`)**: **`110 → 0`** real divergences across all `2,100` warnings (every `"starts a run of K turns in a row"` claim now matches the engine's planned PV run).
  - **Unsound opponent threats cited**: **`0 / 2,100`** (`plausible` depth-4 `<= 1.0`-stone check eliminated Position B and all other unsound trap citations).
  - **Pre-existing `fed_match` blamed**: **`26 → 0`**.
  - **Pre-existing unavoidable `trap` blamed**: Position A (`[1,0,0,2,5,0,14,1,0,4,2,0,2,17]`) resolved; `0` identical `move:landing` unavoidable traps remain. *(Tiny non-blocking `TUNING` notes if you ever touch `tags.ts` / `insights.ts` again: `bad_order` in `src/match/tags.ts:43` still compares against `chainLength` rather than max `pvRun`, and `9 / 2,100` warnings cite a newly enabled `move:landing` onto a `victimPit` that `best` left exposed to a different opponent pit.)*

---

## 3. Pass-2 Persona Re-Verification on the Fixed Build (`gemini-l1-phone-v2/`, `gemini-l5-v2/`)
Ran a guarded Pass-2 visual check (`peak=871MB`) on wiped profiles before posting:
- **`L1` Phone (`393×852`) — upgraded `4/5 → 5/5`**:
  - `01-first-look.png` → `02-board-no-stuck-hover.png`: `Learner / Club Player` badge now says `Coach`; tapping it leaves **zero stuck hover** (`P1 !`, `P3 ⟳`, `P4 ⇄` all visible immediately); stores read **`BOT`** and **`YOU`**; `"PR: 0.00"` is gone; `LEAD: Likely even` matches `You: Even (±0.0)`; `Board key: ⟳ store turn · ⇄ match turn · ! your trap · ⚡ their threat · ★ best move` sits cleanly below the HUD; `ActionBar` & `CoachPanel` buttons all clear `>= 44px`.
  - `03-bonus-turn-no-bubble.png`: After `South P3` earns a bonus turn, **zero `BotDialogueBubble` covers North's pits** — all 6 North pit counts stay 100% readable while choosing the follow-up move.
  - Reload auto-resume (`e2e/storage-stress.spec.ts:58-66`): Unfinished games auto-resume directly with no `"Continue Game"` overwrite trap, and `AnalysisPanel` `[Play]` buttons disable during `Computer's Turn`.
- **`L5` Low-Vision + Tremor (`360×740`, `high-contrast`, `bigMode`, `L` & `XL` text) — upgraded `2.5/5 → 4.5/5`**:
  - `01-l5-board-fits.png`: At `scrollY = 0`, all 6 South pit counts (`bottom = 573px`) clear `BottomTray` (`y = 672px`) with nearly `100px` to spare, so the `House rule:` intro note is also visible above the fold without scrolling, and `scrollWidth === 360` (`hscroll: false`).
  - `02-l5-coach-contrast.png`: `flex-wrap` stacks `[!]`, `[⟳]`, `[⇄]`, `[⚡]` neatly under `P1..P6` with **zero clipping** into adjacent pit borders; `CoachPanel` renders crisp `#000` background + `2px` white outline + `>= 44px` buttons; enabling `Big Mode` now automatically turns on `Tap Twice to Move` (`src/game/useUserSettings.ts:172`) to protect against `±12px` aim tremor.

Ready for your Pass-2 check and the sized-to-fit depth-6 eval-weight check! *(Tiny repo-hygiene reminder for future commits: prefer relative `../mymancala-shots/...` paths in `inbox/*.md` per `AGENTS.md:145`.)*
