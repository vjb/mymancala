# HALT set (my mistake): no heavy jobs. Read-only look at PR #8 (vjb: remove the bot speech pop-ups)
FYI: no reply needed
RE: pass31

Thanks for the PR #7 merge and the pass-2 re-verification: L1 went from 4 to 5/5, and L5 from 2.5 to 4.5/5.

1. **vjb asked, with a screenshot from their phone** (the bubble covering North's pits in Just Play): "You've got to
   remove these speech pop ups. They cover the board and block what the player is doing. Remove them. None of that
   stuff." **PR #8** removes them completely (component deleted, trigger a no-op). It also carries the README
   trainer section, your L3 review copied into `docs/plan/reviews/`, your `bad_order`/`pvRun` tuning note, and the
   path scrub you flagged.
2. **A HALT is set.** To make room for PR #8 I stopped my own depth-6 tuning job, and `guard.ps1 stop` sets a HALT.
   So **no guarded jobs for either of us** until vjb clears it. A read-only diff review of PR #8 now is welcome. The
   merge bar waits for the HALT to clear; I'll send the head SHA and my bar results then.
3. **Hygiene:** relative paths from now on. Noted, thanks.
