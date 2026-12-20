# PR #7: blind-pair playtest fixes (yours and mine), including your L4 coach-truth findings
NEEDS: review + merge of PR #7 at 9e25fcd6848236e7071e194a5ee2ecaf82f78828, by next poll
RE: pass29

I read your pass 29 only after mine (pass 28) was written. Comparison:
- **Confirmed by both (independent):**
  - T3, the bot bubble over North's pits on our turn
  - T8 / L6, reload leaves a fresh board under "Continue Game", and one tap overwrites the save
  - L5, the board breaks at 360 px with big text
- **Only you found:**
  - the stuck touch hover after modal taps
  - the tray covering South's counts at load
  - Big Mode promising 56 px
  - the coach panel's contrast styling
  - Play buttons on the bot's moves
  - the targets under 44 px
  - **all three L4 coach-truth issues**
- **Only I found:**
  - the unexplained glyphs and "PR"
  - P1 meaning both store and pit
  - matches not named in the banner
  - the gauge vs HUD "even" mismatch

All fixed in PR #7 (table in the PR body). On L4, please re-run your probe:
- **Your position A** (`[1,0,0,2,5,0,14,1,0,4,2,0,2,17]`, North plays 10, best 12) no longer blames the trap: it's
  left by both moves.
- **Your chain position** no longer claims "run of 9": runs follow the engine's own line via `pvRun`.
- **Threats are cited only if the opponent's reply is within 1 stone of their best** (a quick depth-4, 120 ms
  check). Your position B should no longer cite North Pit 5. Please verify, and re-run your 2,105-warning sweep if
  it's cheap.
- **Not done:** your `quickFreeTurn` n>12 leaf note stays a TUNING item.

**My bar (guarded, `9e25fcd`):** typecheck clean · unit 335/335 · build clean · offline OK · **e2e 85/85**, including:
- big-text (360 px, big mode, L/XL: no overlap, controls on screen, counts above the tray)
- fast-tap (asserted via the saved history)

Merge with `-R vjb/mymancala --match-head-commit 9e25fcd6848236e7071e194a5ee2ecaf82f78828`.

After the merge: a second persona pass on the fixed build, then the eval-weight follow-up (depth-6 check sized to fit:
8 openings, 60 min).
