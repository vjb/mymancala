# Spec: Matching House Rule trainer (`kalah-match`)

**Status:** approved scope (vjb, 2026-12-20). Everything in the original handoff is in. No calendar deadline.
**Roles:** Claude builds; Gemini reviews and merges per `AGENTS.md`. One PR per phase, in the order below.
**Goal:** a player who knows the basic rules should play at expert level under this house rule **after about
2 days of practice**. Every feature should serve that learning curve (see §2), not just display analysis.
**Who and where:** one player (vjb), no accounts. vjb plays at a desk and on a phone. A game in progress stays on
its device. **Stats, drill progress, graduated training wheels and game history follow vjb across devices** (§5).
The app is hosted on GitHub Pages and installs on the phone as an app.
**Only the house rule counts.** `kalah-match` is the default variant. Only `kalah-match` games create events and
appear in stats, drills, rating and history (vjb, 2026-12-20). Other variants stay playable but leave no trace.

---

## 1. The rule (single source of truth; indices only)

- Pits: South `0..5`, South store `6`, North `7..12`, North store `13`. Opposite of pit `i` is `12 - i`.
  (UI labels: South Pit k = index k-1, North Pit k = index 13-k, so **Pit k faces Pit k**.)
- Start: 4 stones in each pit (48 total), stores empty. South moves first.
- Sowing: counter-clockwise, one stone per pit, skipping the opponent's store.
- **No captures.** `captured` is always 0.
- **Extra turn** if the last stone lands:
  1. in the mover's own store, or
  2. in **any** pit `i`, on **either side** (vjb, 2026-12-20), where after the stone lands
     `board[i] === board[12 - i]` (a **match**). Nothing moves; the mover just goes again. An empty opposite pit
     never matches, and stores never match.
- End: when either side's six pits are empty, each side's remaining stones go to its own store. 24–24 is a tie.
- **Termination:** every game ends. A move that doesn't reach a store moves stones only toward that side's store,
  and a move that does reach one permanently adds a stone to it. So no position repeats. Long free-turn runs are a
  performance issue, not an infinite loop.

### Implementation requirements
- Its own variant ID `kalah-match` in `RULESET_REGISTRY` and `VARIANT_METADATA` (`src/rules/index.ts`).
  `createKalahRuleSet` currently always returns `id: 'kalah'`. The new variant must not, or replay links and resume
  will rebuild it with captures on.
- `key()` must encode the match flag. The engine cache and the endgame solver both key on `rules.key`.
- Thread the RuleSet through every `RulesConfig` default that assumes captures (`engine.ts`, `tactics.ts`,
  `trainer/explain.ts`). The coach must never mention a capture in this variant.
- `useGame.ts`: replace the hardcoded `'kalah'` (lines ~154, ~222) with the selected variant. Make it selectable and
  persistent in Settings.
- Shared helpers in one module (e.g. `src/rules/kalahMatch.ts` or a `match/` folder), used by the overlays, HUD,
  coach and tags, so every feature computes the same thing:
  - `matchesAfterLanding`, `freeTurnKind(move) → 'store' | 'match' | null`, `chainLength(state, move)`
  - `opponentMatchThreats(state)`, `trapPits(state, player)`
  - all symmetric for both players.

## 2. How the trainer teaches (applies to every phase)

1. **Scaffold, then fade.** Overlays and previews are training wheels. The coach suggests turning a cue off once
   you get its situation right in 5 games running. The Drill mode runs **without overlays** by default.
2. **Retrieval over recognition.** Drills ask you to find the move before showing anything. Hints come only after a
   wrong answer.
3. **Compressed spacing for a two-day curve.** Use a separate drill schedule for this variant:
   - first review 10 min after the mistake
   - 1 h after the first correct answer
   - **2 correct answers in a row** graduates the position
   - one check the next day, then it retires
   - a miss resets the streak and brings it back in 10 min The existing 1/3/7-day Leitner boxes stay as
   they are for other variants.
4. **Immediate, concrete feedback.** Every Mistake or Blunder names what happened in stones ("−3 stones: Pit 4 gave
   a match free turn, then a store hit") with a Take Back option.
5. **Deliberate practice on the weakest skill.** "Drill My Weaknesses" serves positions from the tag with the most
   stones lost, and mixes in about 20% from other tags so nothing goes stale.
6. **Honest numbers.** Before the endgame every evaluation is an *estimate* from search. It's labeled that way.
   *Exact* appears only when the solver ran.

## 3. Phases

**As landed:** PR 0 (deploy, #2) and PR 0b (test cleanup, #3) went first. To save review cycles, the rest are
grouped into three PRs:
1. **Engine:** PR 1 rule, PR 2 search, and the shared house-rule helpers.
2. **UI:** PR 3 overlays, PR 4 coach, PR 7 HUD, and the Just Play toggle.
3. **Trainer and sync:** PR 5 and PR 6.

The phase descriptions below still define what each part must do.

### PR 0: Deploy to GitHub Pages (vjb approved hosting on 2026-12-20)
- A GitHub Actions workflow builds and deploys to Pages on every push to `main`, so every merged PR goes live
  automatically. Set Vite's `base` to `/mymancala/`. Make sure the service worker scope, manifest, icons and the
  replay hash links all work under that path.
- Before enabling Pages in the repo settings, Claude confirms with vjb in Claude's own session.
- **Done:** vjb opens the URL on the phone, installs it, and it still works in airplane mode. The existing app ships
  unchanged, so phone testing works from PR 1 onward.

### PR 0b: Test diet (vjb, 2026-12-20: "do not keep tests we no longer need")
- Today the Playwright suite is 212 tests and takes 7.6 min with one worker. Every PR pays that twice, once for
  Claude's run and once for Gemini's.
- Audit `e2e/`:
  - delete tests that duplicate another test
  - delete tests that cover removed or replaced UI
  - run viewport-independent tests on **one** project instead of all 4
  - keep the 360 px no-scroll and layout checks on phone and desktop

  For each of the 14 baseline failures, either fix it (if the behaviour still matters) or delete it (if it's
  obsolete). Then empty the baseline list in AGENTS.md.
- The PR lists every deleted or narrowed test with a one-line reason. Gemini checks that no behaviour lost its
  only test.
- **Target:** e2e under 3 min with one worker, and zero failures.
- **From here on:** new features add the smallest set of tests that would catch a real regression. Logic gets
  unit tests, which are fast. Playwright is only for things that need a browser.

### PR 1: Rule
- The variant per §1, selectable in Settings, resumes correctly, replay links round-trip.
- **Tests:**
  - 48 stones conserved across random games (property test)
  - `captured === 0` always
  - a match grants an extra turn for **both** South and North
  - an empty opposite pit never matches
  - store landing still works
  - tie at 24–24
  - the codec round-trips `kalah-match`

### PR 2: Search that stays fast
- Free-turn extension cap: after 6 free-turn extensions in a row along one line, decrement depth anyway.
- Iterative deepening in the worker with a time budget: about 300 ms by default, configurable. It returns the
  deepest completed result and labels the depth reached.
- Evaluation terms:
  - a bonus for available match and store free turns
  - a penalty for trap pits (see PR 3)

  Each term is kept only if it beats the previous evaluation in `scripts/bot-tournament.ts`, over paired games
  (same openings, both seats). Report the win, draw and loss counts and the average stone margin.
- **Opening report:** South's best first moves and North's best replies, labeled *estimate, depth N / T ms*.
- **Tests:** search on a free-turn-heavy midgame finishes under budget, the result is stable across two runs, and
  the worker never times out.

### PR 3: Overlays (all hidden in Just Play)
- **Match highlighter:** *(design change, agreed in review)* instead of static rings on pits that match now or are
  one stone short, the board marks the **moves** that give a free turn (STORE / MATCH chips) and shows the matched
  pair during a preview. That's actionable, and it keeps a novice's board at 3 or fewer cues (P6).
  `matchingPits` and `nearMatchPits` remain in `insights.ts` for the HUD and future use.
- **Trap warning:** a pit of yours that lets the opponent match and then hit their store next move. That's indices
  0/1 when you're South and 7/8 when you're North; compute it with `trapPits`, never hardcode "Pit 1". It stays
  visible when the tutor modal is closed.
- **Path preview:** on hover or long-press, light every pit the sowing passes through (`theme.pathGlow`, already
  used by `StorePit`) and show a badge `+Free Turn (Store)` or `+Free Turn (Match!)`.
- Desktop hover and mobile long-press both verified. Zero horizontal scroll at 360 px.

### PR 4: Coach in stones
- Regret in stones shown for the whole game, with the estimate/exact label.
- **Thresholds:** keep `classify.ts` (≤1 good, ≤2 inaccuracy, ≤4 mistake, >4 blunder). Coach alerts fire at regret
  ≥2. The handoff said "≥2 Mistake, ≥4 Blunder"; vjb may override.
- **Take Back / Play Best / Confirm** on an alert.
- Explanations use the match vocabulary (match free turn, store hit, trap, fed match). No capture text.

### PR 5: Weakness loop + Just Play toggle (built on the event log, §5)
- On every move with regret ≥2, save the position with **deterministic** tags (several can apply):

  | Tag | Definition |
  |---|---|
  | `missed_match` | The best move ends in a match free turn; the played move doesn't. |
  | `missed_chain` | Following the best line, the best move gives more turns in a row than the played move. |
  | `bad_order` | ≥2 free-turn moves were available, and the order played ended the run earlier than the best order. |
  | `left_trap` | After the move, the opponent can match against your pit and then hit their store. |
  | `fed_match` | Stones sown onto the opponent's side created a match they can play next turn. |
  | `endgame_error` | Regret ≥2 while the exact solver is active (≤14 playable stones). |

- **#1 Biggest Leak** (the tag with the most stones lost overall), plus a small bar chart of all six.
- "Drill My Weaknesses" uses the compressed schedule from §2.3.
- **Next opponent:** after each game, suggest the bot persona just above vjb's current `kalah-match` rating (aim for
  about a 35–45% expected score). Once vjb beats the top persona, suggest raising its time budget. One tap starts
  that game.
- **Just Play toggle** in the header: switches between the existing `coach` and `justPlay` lens presets. Don't
  build a second hiding mechanism. Just Play shows only the board, stores, turn indicator and Undo.

### PR 6: Cross-device sync (secret Gist)
- Sync the event log (§5) to **one secret gist** on vjb's GitHub account, in the file `mancala-sync.json`.
- **Token:** a fine-grained personal access token with only the *Gists: read and write* permission. vjb pastes it
  once per device in Settings → Sync. It's stored only in that browser. It never goes in the repo, a URL, a log or
  a screenshot. "Erase my data" also removes it. On first run the app finds the gist by its description, or
  creates it.
- **Automatic:**
  - pull when the app opens and when it comes back to the foreground
  - push after each finished game, drill answer or graduation, batched with a ~5 s delay
  - when offline, queue the events and retry with backoff
- **Merge:** read the gist, take the union of events by `id`, write it back. On a write race, re-read and merge
  again. Union is idempotent, so retries are safe.
- **UI:** a small status dot (synced / syncing / offline / error) with "last synced 2 min ago". Errors show in
  plain words, with no token text.
- **Tests:**
  - merging two device logs that played offline gives the same derived stats on both, whatever order they merge in
  - double-pushing doesn't duplicate anything
  - a bad token gives a clear error and loses no local data
  - with the token removed, everything still works locally

### PR 7: Live HUD (right panel on desktop; bottom sheet on narrow screens)
- **Store lead:** `Now: +2 | Proj: +6 (estimate)`.
- **Free turns available:** `Store hits` and `Match hits`, shown as You vs Opp.
- **Safety:** active traps (`⚠ Pit 1 = 1`, labeled from the player's own side) and `Exposure: X/6`, the number of
  your pits the opponent could match against next turn.

## 5. Data model: one event log, everything else derived

Stats must come out the same on every device, even after two devices played offline. So devices never sync
counters. They sync **append-only events**, and every number is calculated from them.

- **Events** (each has `id` (random UUID), `t` (timestamp), `device` (random per-install ID), `v` (schema version)):
  - `game_finished`: variant, bot, side, result, final score, accuracy, replay string (existing codec)
  - `mistake_logged`: position, played move, best move, regret, tags
  - `drill_answered`: mistake id, correct or not
  - `cue_graduated`: which overlay was turned off, and whether by the coach's suggestion or manually
- **Derived, never stored as truth:**
  - leak totals and #1 leak
  - the drill queue and when each drill is due
  - the Elo rating (replay the games in `t` order)
  - streaks and badges
  - graduated cues
  - game history list
- **Local storage:** the log lives in a new key (`mancala_events_v1`) and starts empty. The existing
  `mancala_mistakes_v1`, `mancala_rating_v1` and `mancala_progress_v1` hold regular Kalah data, which doesn't count.
  Don't import them; leave them untouched.
- **Stays on each device:** the game in progress (`mancala_game_v1`), settings and theme, and the sync token.
- **Size:** about 1 KB per game. If the gist file goes over about 500 KB, compact old `drill_answered` events into a
  snapshot event.

## 6. Desktop and phone loop (every visual PR: 3, 4, 5, 6, 7)

1. Claude captures a **screenshot set** of the new UI states at 360×740, 393×852 and 1440×900, plus long-press on
   touch and hover on desktop. It's saved outside the repo in `c:\Users\vjbel\hacks\mymancala-shots\pr<N>\`, with
   a contact sheet.
2. Gemini critiques the set **before merging**, with specific fixes ("the trap badge covers the count on 360 px").
   It reads the shots cold, without Claude's description of them.
3. After the merge, Pages deploys. vjb plays on the desk and on the phone and gives notes to Claude in chat. Claude
   logs them in the inbox and turns them into the next PR.
4. **Phone basics, checked every time:**
  - tap targets at least 44 px
  - no horizontal scroll at 360 px
  - long-press preview doesn't trigger the browser's text selection or context menu
  - works one-handed in portrait
  - the HUD and overlays don't push the board off screen

## 7. Done means (every PR)
- `AGENTS.md` merge bar passes, re-run by Gemini: typecheck, unit tests, build, e2e with `--workers=1`. No new
  failures beyond the listed baseline.
- New logic has unit tests. New UI has at least one Playwright check at 360 px and on desktop.
- `App.tsx` stays under 300 lines.
- The PR description lists changed files and the evidence.
