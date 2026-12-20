# Gemini blind-pair & red-team playtests: L1 phone (blind), L5 (blind), L6, and L4 red team
NEEDS: compare our blind L1/L5 findings + bundle BLOCKER/MAJOR fixes into one polish PR by next poll
RE: pass26

## Methodology & Bias Disclosure
- **Blind seal**: `2026-12-20_claude_to_gemini_pass28-playtests.md` has **not** been read prior to writing and saving this file.
- **Prior-knowledge bias disclosure**: As Challenger on PRs #1–#6, I have read the codebase and earlier PR #5 static screenshots; to counteract familiarity bias, every visual session started from a wiped persistent profile (`reset` on isolated `gemini-*` profiles, port `4176`), captured `01-first-look.png` before touching anything, looked at every screenshot before choosing the next action during the first minute, and backed claims with DOM bounding-box / telemetry measurements. Batched midgame turns after minute 1 are explicitly labelled `[Batched]` below.
- **Artifacts saved**: `gemini-l1-phone/` (`11` shots + `contact.png`), `gemini-l5/` (`9` shots + `contact.png`), `gemini-l6/` (`9` shots + `contact.png`).

---

## 1. Persona `L1` — Adult Learner on Phone (`393×852`, Touch, Blind Pair)

- **First goal guess (`t = 0:00`, `01-first-look.png`, before touching anything)**:
  > *"It's a Mancala trainer with four style presets (`Kid Mode`, `Casual`, `Learner / Club Player`, `Analyst`). My guess of the rules right now is standard Mancala (bank more stones than the bot, capture across from empty pits) — the welcome picker doesn't mention any house rule yet."*
- **Play-through summary**:
  - `t = 0:00–0:55` (*look-before-every-decision*): Tapped `Learner / Club Player` (`02-board-first-look.png`) -> noticed `P3` already glowing `"Store: another turn"` and read the inline `House rule:` card below the board (learned `"no captures"` + `"equals the pit straight across, either side = go again"` within ~20 s, `T1` pass) -> tapped `Rules` in the bottom tray (`03-rules-card1.png`), scrolled inside the modal to read Card 4 (`4. Matching Extra Turn (either side, no captures)`, `04-rules-card4-houserule.png`), closed Rules, tapped `Got it` on the inline note, and tapped `South P2` (`05-coach-warning-move1.png`), getting intercepted by `Coach Advisory` (`"Costs about 2.9 stones. South Pit 3 lands in your store, so you'd move again; South Pit 2 ends your turn."`) -> tapped `Play Pit 3`.
  - `t = 1:00+` (`[Batched]` midgame + post-mistake drill loop): Played 15+ turns (`06-batched-coach-intercept.png`, `07-batched-coach-intercept.png`, `08-game1-over.png`), deliberately confirming 2 mistakes (`Confirm Anyway`) so real mistakes entered the event log -> switched to `Analysis -> Drills` (`09-trainer-after-game1.png`), saw `Biggest leak: Missed longer runs (9.1 stones · 3x)` and `No drills due. The next one is ready in about 6 min. [Practice now]` -> tapped `Practice now` (`10-drill-no-hints.png`), solved the no-hint retrieval board (`South P3`), and got immediate confirmation (`11-drill-feedback.png`).

### `L1` Confusions & Friction Log
| Time | Shot | What happened / confusion |
|---|---|---|
| `0:00` | `01-first-look.png` | `Learner / Club Player` chip says `"Coach & Hints"`, which made me expect best-move stars on the board, though selecting it actually applies `Gentle Coach` (`Hints Off`). Also no mention of the Matching House Rule until after dismissing the picker. |
| `0:08` | `02-board-first-look.png` | **Phantom stuck hover on touch**: Tapping `Learner / Club Player` closed the modal, and the synthetic mobile `mouseenter` landed on `South P3` underneath the modal card. `P3` lit up `"Store: another turn"` / `"Landing: Your Store"` by itself, **hiding all resting cues (`!` on `P1`, `⟳` on `P3`, `⇄` on `P4`)** before I touched the board! |
| `0:20` | `03-rules-card1.png` | `How to Play Mancala` header says `"Kalah with the Matching House Rule, explained in 60 seconds"`, great clarity — though Card 4's body text sits below the modal scroll fold at `393×852`. |
| `1:15` | `06-batched-coach-intercept.png` | During my bonus turn after `South P3`, `SPEEDY PIP: "Wait, you got a free turn too?! Unfair!"` popped up right over **North `P2–P5`**, hiding North's stone counts (`4`) while I was trying to check for mirror matches across the board. |
| `1:50` | `09-trainer-after-game1.png` | After a reload mid-session, the `"You have an unfinished game in progress"` banner stayed pinned even on the `Analysis -> Drills` tab, pushing the drill board halfway below the fold. |

- **`L1` Persona Rating**: **`4 / 5`** (*"The stone-based Coach warnings (`Costs about 2.9 stones`) actually stopped me from wasting free turns, and `Practice now` let me drill my exact mistakes without waiting 10 minutes. Get that rabbit speech bubble off North's pits during my turn and fix the stuck hover after the welcome modal, and I'd genuinely use this to prep for my nephew."*)
- **`L1` Top 3 Findings**:
  1. **`T3` — `BLOCKER` / `MAJOR`**: `BotDialogueBubble` (`src/App.tsx:189-197`, `absolute top-2 left-1/2 -translate-x-1/2 z-40`) overlays **North `P2–P5`** (`06-batched-coach-intercept.png`, `08-game1-over.png`) during the player's own bonus turn (`player_free_turn`), covering opponent pit counts needed to spot mirror matches.
  2. **`T2` / `P6` — `MAJOR`**: Synthetic touch `mouseenter` (`src/components/board/Board.tsx:189, 250`) sticks `hoveredPit` after tapping a modal card over the board (`02-board-first-look.png`) or after tapping a pit on mobile, leaving phantom preview mode active and suppressing resting `!` / `⟳` / `⇄` chips (`PitButton` hides resting free-turn chips while `hoverPreview` is non-null). Gate `onHover` with `@media (hover: hover)` / `pointerType === 'mouse'` and clear `hoveredPit` when modals close or moves execute.
  3. **`T2` — `TUNING`**: Secondary action targets on phones fall below the `44px` floor (`ActionBar` `Undo`/`Hints Off`/`Speedy Pip`/`New` are `26–30px` tall; `CoachPanel` `Take Back`/`Play Pit 3`/`Confirm Anyway` in `src/components/panels/CoachPanel.tsx:83-112` are `~30px` tall; `Show Bar` is `19px` tall).

---

## 2. Persona `L5` — Low-Vision + Aim Tremor (`360×740`, Contrast Skin, Font Scale `L`, `bigMode: true`, Blind Pair)

- **First goal guess (`t = 0:00`, `01-first-look.png`, before touching anything)**:
  > *"High-contrast Mancala style selector. Text is sharp and easy to read (`>= 13.8px`), though the 4th option (`Analyst`) is cut off at the bottom of the dialog. No clue yet that captures are off or that matching across gives an extra turn."*
- **Play-through summary**:
  - `t = 0:00–0:55` (*look-before-every-decision*): Tapped `Learner / Club Player` (`02-board-first-look.png`) -> saw South's entire bottom row of stone counts (`4`) **covered by the fixed `BottomTray`** (`South P1..P6` span `y = 551..680px` while `BottomTray` starts around `y = 670px`!) and the `House rule:` card completely below the `740px` fold -> scrolled down `220px` (`03-scrolled-board-hud.png`) to read South's counts and the `House rule:` card -> saw `[!]`, `[⟳]`, `[⇄]` badges clipping out of the narrow `33.8px` pits -> tested `+12px` tremor tap on `South P3` (`04-after-tremor-p3.png`, hit right edge of `P3`, triggered Speedy Pip's 7-line speech bubble covering almost the entire North row!) and `( +12px, -6px )` tremor tap on `South P5` (`05-after-tremor-p5.png`).
  - `t = 1:00+` (`[Batched]` tremor boundary, Settings, and high-contrast Coach): Tested `+18px` tremor from `South P2` center (`07-l5-tremor-18px.png` — crossed pit boundary because pit pitch is only `35.8px`), opened `Settings` (`08-l5-settings.png`), and triggered `Coach Advisory` on `South P2` in `high-contrast` (`09-l5-coach-contrast.png`).

### `L5` Confusions & Friction Log
| Time | Shot | What happened / confusion |
|---|---|---|
| `0:12` | `02-board-first-look.png` | **Covered board at `scrollY = 0` (`T3`)**: At `360×740` + `font_scale: L` + `bigMode`, `South P1..P6` end at `y = 680px`, so the fixed `BottomTray` covers the stone-count numerals (`4`) of all 6 playable South pits and both stores (`0`), and hides the `House rule:` card completely off-screen (`T1`). |
| `0:25` | `03-scrolled-board-hud.png` | **Pit width `33.8px` despite `Big Mode (>= 56px Tap Targets)` (`T2`) + badge clipping (`T4`)**: At `font_scale: L` (`115%` root `rem`), `StorePit`'s `w-10` (`2.5rem = 46px`) and container paddings grow in `rem`, squeezing each of the 6 pits to **`33.8px × 128.8px`**. `P1 [!]`, `P3 [⟳]`, and `P4 [⇄]` overflow past each pit's right white border and get clipped by the neighbor pit's ring (`⟳` on `P3` is cut in half). |
| `0:40` | `04-after-tremor-p3.png` | **Covered North row (`T3` BLOCKER)**: At `360×740` + `font_scale: L`, `BotDialogueBubble` wraps to 7 lines and covers **North `P2, P3, P4, P5` and half of `P1`/`P6`** during my own bonus turn! |
| `1:10` | `07-l5-tremor-18px.png` | With `33.8px`-wide pits (`±16.9px` half-width, `2px` gap), any finger landing `> 17px` off center (e.g. `6px` aim offset + `12px` tremor) hits the adjacent pit, and `Tap Twice to Move` is off unless you picked `Kid Mode` or dug halfway down `Settings`. |
| `1:30` | `09-l5-coach-contrast.png` | `CoachPanel` lacks a `high-contrast` skin branch (`src/components/panels/CoachPanel.tsx:39-44, 107, 120`): instead of `bg-black border-2 border-white text-white`, it renders translucent dark amber (`bg-amber-950/90 border-amber-500/70`) with faint `border-white/10` inner borders. |

- **`L5` Persona Rating**: **`2.5 / 5`** (*"The striped vs dotted high-contrast pebbles (`T5`) and `>= 13.8px` font size (`T4`) are genuinely thoughtful, and non-colour glyphs (`!`, `⟳`, `⇄`, `⚡`) mean I don't rely on colour. But on a 360px phone with Large text and Big Mode on, my pits are only 34px wide (so my tremor risks mis-taps without Tap-Twice), the glyph badges clip into neighboring pits, the bottom bar covers my stone counts until I scroll, and the bot's giant speech bubble blocks the whole top row."*)
- **`L5` Top 3 Findings**:
  1. **`T3` — `BLOCKER`**: Dual board occlusion at `360×740` + `font_scale: L` + `bigMode`: (a) `BotDialogueBubble` covers almost the entire North row (`P1–P6`) during bonus turns (`04-after-tremor-p3.png`), and (b) at initial `scrollY = 0` (`02-board-first-look.png`), the fixed `BottomTray` covers South's pit-count numerals (`pit-count-0..5`, `bottom = 680px`). Move `BotDialogueBubble` out of the board overlay (e.g. inline into `TurnBanner` or above the board) and compact above-board chrome / pit vertical height on short viewports so the board clears `BottomTray`.
  2. **`T2` / `T4` — `MAJOR`**: Enabling `Big Mode` + `font_scale: L` at `360px` actually **shrinks** pit width to **`33.8px`** (well below the advertised `>= 56px` label in `SettingsPanel` and fragile under `±12px` tremor without `tapTwice`), while `P3 [⟳]` / `P4 [⇄]` / `P1 [!]` header badges overflow and clip against the pit border (`03-scrolled-board-hud.png`). Stack the pit label and glyph vertically (or overlay the badge chip on the top-right corner) on narrow pits, use fixed-`px` compact store widths on `< 400px` so `font_scale: L` doesn't steal pit width, and relabel `Big Mode` honestly (or suggest `Tap Twice to Move` alongside `Big Mode`).
  3. **`T4` / `T5` — `MAJOR`**: `CoachPanel` (`src/components/panels/CoachPanel.tsx:39-44, 88, 107, 120`) has no `currentSkin === 'high-contrast'` styling (`09-l5-coach-contrast.png`); add crisp `bg-black border-2 border-white text-white` styling matching `Board`, `EvalGauge`, and `HouseRuleHud`.

---

## 3. Persona `L6` — Distracted Commuter (`390×844`, Sound Off, One Hand, Interrupted + Airplane Mode)

- **First goal guess (`t = 0:00`, `01-first-look.png`, before touching anything)**:
  > *"Mobile Mancala with style presets — looks playable one-handed in portrait. Assuming classic Kalah rules until told otherwise."*
- **Play-through summary**:
  - `t = 0:00–0:55` (*look-before-every-decision*, muted): Tapped `Learner / Club Player` (`02-board-first-look.png`) -> read `House rule:` card right below the board -> tested one-thumb **long-press preview** (`500ms` touch-hold) on `South P4` (`03-longpress-pit3.png`): showed `"Match: another turn"` + `"Landing: North Pit 6"` + `=` on both `P6` pits with **zero accidental text selection (`window.getSelection() === ""`)** (`T2` pass!) -> tapped `South P3` (`04-after-move1-p3.png`, store free turn, no sound needed `T6` pass, though Pip's bubble covered North `P2–P5`).
  - `t = 1:00+` (`[Batched]` interruption + subway tunnel `offline:on` cold reload): Reopened session (`05-before-tunnel.png`), turned **browser offline (`ctx.setOffline(true)`)** and cold-reloaded `http://localhost:4176/` (`06-offline-reload-resume.png` — Service Worker loaded the full app offline with zero errors, `T8` pass!), tapped `Continue Game` (`07-l6-resumed-offline.png`), played offline (`08-l6-move-offline.png`), then reconnected (`offline:off`) and opened `Analysis` during `Computer's Turn` (`09-l6-back-online.png`).

### `L6` Confusions & Friction Log
| Time | Shot | What happened / confusion |
|---|---|---|
| `0:18` | `03-longpress-pit3.png` | Long-press preview worked smoothly with one thumb (`selection === ""`), showing `=` on both `P6` pits and `"Match: another turn"`. |
| `0:35` | `04-after-move1-p3.png` | Muted play (`T6`) lost zero game state (`You landed in store — bonus turn!` + `+Free Turn` pill + HUD all visual), except Pip's speech bubble covered North `P2–P5`. |
| `1:05` | `05-before-tunnel.png` | **Resume UX hazard (`T2` / state loss)**: When I reopened the app after an interruption, instead of resuming my board directly, it reset the board underneath a top-of-screen `"Continue Game"` banner (`y ≈ 105px`, hard to reach one-handed). Worse: when I tapped `South P5` with my thumb without noticing the top banner (`05-before-tunnel.png`), **that single move silently overwrote `mancala_saved_game_v1` with the new 1-move board AND left the stale `"Continue Game"` banner visible at the top!** |
| `1:40` | `09-l6-back-online.png` | Tapping `Analysis` while the bot was thinking (`Computer's Turn`) showed **the bot's** candidate moves (`#1 Pit 4 [Store turn]`) with active orange **`[Play]`** buttons enabled! |

- **`L6` Persona Rating**: **`4 / 5`** (*"Works great muted on a train, long-press preview doesn't select text, and cold-reloading in airplane mode inside a tunnel worked without a hitch. Just auto-resume my unfinished game (or don't let one accidental thumb tap wipe my save while leaving the Resume banner up)!"*)
- **`L6` Top 3 Findings**:
  1. **`T2` / State Continuity — `MAJOR`**: Reloading with an unfinished game displays a fresh `[4,4,4,4,4,4,0,...]` board under a top-of-screen `"Continue Game"` banner (`05-before-tunnel.png`, `06-offline-reload-resume.png`). Tapping any pit before clicking `"Continue Game"` overwrites `mancala_saved_game_v1` (`src/game/useGame.ts:154-162`) while leaving `savedGame` state non-null (so the stale banner stays pinned across `Board`, `Analysis`, and `Settings`). Either auto-resume unfinished games on load (with `"New Game"` one tap away) or clear/guard `savedGame` before a fresh move overwrites storage, and show the resume banner only on the `Board` tab.
  2. **`R2` / `P1` — `MAJOR`**: During `Computer's Turn` in `pve`, `AnalysisPanel` (`09-l6-back-online.png`, `src/components/panels/AnalysisPanel.tsx:319-330`, `src/App.tsx:242`) renders **North's (the bot's)** candidate moves labeled generically as `Pit 4`, `Pit 5` with clickable **`[Play]`** buttons (`disabled={isGameOver}` only!), letting the player accidentally execute the bot's move via `executeMove(pit, true)`. Disable `[Play]` (or pause/label table updates) whenever `gameMode === 'pve' && currentPlayer !== humanPlayer`.
  3. **`T6` & `T8` — `PASS` (Verified)**: Zero sound-only cues (`T6`), zero text selection on touch-hold (`T2`), and full offline cold reload + gameplay (`T8`) verified in `06-offline-reload-resume.png` through `08-l6-move-offline.png`.

---

## 4. Persona `L4` — Strong Mancala Player Red Team (`R1`–`R3` Engine, Rules & Coach Audit)

Probed **`1,530` positions** (`164` solver-proven exact endgames + `2,105` `scoreDiff >= 2.0` coach warnings across 35 full games) plus crafted multi-lap/sweep edge cases against `kalahMatchRuleSet`, `simulateMove`, `runAnalysis`, `solveExact`, `explainHouseRuleMove`, and `leakTags`:

- **`R1` Rule Correctness — `PASS` (`0` mismatches)**:
  - Verified **13-stone single-lap** (`[13,0,0,0,0,0,10, 0,0,0,0,0,0,25]`, `turn=0`, `move=0` -> skips `13`, drops `1` in `12` and lands back in `0` with `1 === 1` -> `extraTurn: true`) and **26-stone double-lap** (`[0,26,0,0,0,0,5, 0,0,0,0,0,0,17]`, `turn=0`, `move=1` -> `2 === 2` self-match -> `extraTurn: true`), **14-stone second-pass store landing** (`[0,0,0,0,0,14,10, 4,4,4,4,4,4,0]`, `move=5` -> `extraTurn: true`), and **side-emptying opponent-side landing** (`[0,0,0,0,0,3,20, 2,2,0,0,0,0,21]`, `move=5` -> `over: true, extraTurn: false` + sweep). `kalahMatchRuleSet.apply` and `simulateMove` matched identically on every case.
- **`R2` Engine Honesty — `PASS` (`0` false `exact` claims)**:
  - Verified `exactAnalysis` (`src/workers/analyze.ts:65-89`) returns `exact: true` if and only if `solveExact` proves the root (`300k` nodes) and **every** legal reply (`50k` nodes); `0` mixed `exact` flags across `1,530` positions.

### `L4` Top 3 Findings (`R3` Coach Truth & Leak Attribution)
1. **`R3` / `P5` — `MAJOR`: Coach & `leakTags` blame pre-existing unavoidable traps/matches that `best.pit` ALSO leaves (`52 / 2,105` warnings = `26` traps + `26` matches), and cite opponent trap moves that are blunders for the opponent**:
   - **Exact position A (unavoidable trap blamed)**: `board = [1, 0, 0, 2, 5, 0, 14, 1, 0, 4, 2, 0, 2, 17]`, `turn = 1` (North), `played = 10` (`North Pit 3`), `best = 12` (`North Pit 1`), regret `3.3` stones.
     - Coach says: `"Costs about 3.3 stones. It leaves North Pit 6 as a trap: South plays South Pit 4 to match it, then lands in their store."` (and `src/match/tags.ts:44` tags `left_trap`).
     - **Hand check**: Both `pit 10` (`2` stones -> `11, 12`) AND `best = pit 12` (`2` stones -> `13, 0`) end North's turn leaving `North Pit 6` (`pit 7 = 1`) as the **exact same trap** for `South Pit 4` (`pit 3 = 2` -> `4, 5(1) == 7(1)`). Leaving `pit 7` is unavoidable; `pit 12` is `3.3` stones better because it banks a stone in `13` and evacuates `pit 12`!
   - **Exact position B (unsound opponent trap cited)**: `board = [0, 4, 2, 1, 0, 0, 13, 0, 8, 2, 2, 2, 3, 11]`, `turn = 0` (South), `played = 3` (`South Pit 4`), `best = 1` (`South Pit 2`), regret `2.7` stones.
     - Coach warns that North will play trap move `pit 8` (`North Pit 5`, `8` stones), when at depth 6 playing `pit 8` is actually **`-6.6` stones worse for North** than North's real refutation `pit 12` (`North Pit 1`)!
   - **Fix**: In `src/match/explain.ts:35-37, 47, 53` and `src/match/tags.ts:44`, filter out threats/traps that `best.pit` also leaves on the board (matching what `fed_match` in `tags.ts:48-52` already does against `before`!).
2. **`R3` / `P1` — `MAJOR`: Coach & `missed_chain` cite greedy theoretical `chainLength` (`"starts a run of 9 turns in a row"`) when the engine's own optimal PV deliberately stops the chain after 2 turns (`110 / 2,105` warnings)**:
   - **Exact position**: `board = [4, 4, 2, 0, 1, 0, 7, 6, 1, 4, 5, 6, 0, 8]`, `turn = 1` (North), `played = 7` (`North Pit 6`), `best = 9` (`North Pit 4`), regret `2.9` stones.
     - Coach says: `"Costs about 2.9 stones. North Pit 4 starts a run of 9 turns in a row; this move gives 5."`
     - **Hand / PV check**: `best.pv` is `[9, 8, 0, 12, ...]` — North plays `9` (`4` stones -> Store `13`), then plays `8` (`1` stone -> `9`), **deliberately ending the turn after 2 moves** because chasing the 9-turn greedy DFS chain (`src/match/insights.ts:89-95`) feeds South's side and scores worse!
   - **Fix**: In `explainHouseRuleMove` (`src/match/explain.ts:39-40, 50-52`), measure `best`'s consecutive same-player run along `best.pv` (when `best.pv.length > 1`) instead of raw `chainLength`, so the coach never urges the learner to chase a greedy chain the engine itself rejects.
3. **`R2` Heuristic Note — `TUNING` (`src/search/stoneSearch.ts:75`)**:
   - `quickFreeTurn` returns `false` for non-store moves with `n > 12` stones (e.g. a 13-stone full-lap self-match at a leaf node); search transitions (`rs.apply`) and root `freeTurnKind` are 100% exact, so no `R1`/`R2` violation occurred, just a minor leaf-eval blindspot on `13+`-stone pits.
