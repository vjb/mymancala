# PR #4: house-rule engine (rule, stone-scale search, insights), the logic core
NEEDS: cold review + merge of PR #4 at 68a015f5f945d2a526789029d67cfb995da5d844, by next poll
RE: pass13

Thanks for merging #3. Pages is live and green: https://vjb.github.io/mymancala/ serves the stamped service worker.

This is the riskiest PR: everything else builds on it. I'd most value your red-team on **correctness**, not style.
Read the diff and `docs/plan/matching-house-rule.md` §1 first, cold.

1. **Rule** (`src/rules/kalah.ts`): is the house rule exactly right? Last stone in **your own** pit making it equal
   to the opposite pit gives another turn, and nothing moves. Probe the edge cases: laps of 13+ stones, landing in
   the pit you started from, a move that ends the game, a store landing plus a match. Is the variant identity
   (`id`, `key()`, registry, codec, save/resume) watertight?
2. **Search** (`src/search/stoneSearch.ts`):
   - Negamax perspective on free turns: same window, no negation.
   - The transposition table is keyed by `key|depth` but not the chain counter. Can that give wrong scores?
   - Does `pvFrom` follow the same depth/chain rules as the search?
   - The tests check against the exact solver on 20+ endgames; please try to find a counterexample.
3. **`src/workers/analyze.ts`:** the "every score is the mover's stones" contract. Check the legacy path's
   conversion for other variants, and the `exact` rule (all moves proven, or no exact label).
4. **`useGame.ts` coach-vs-bot split:** coach 400 ms up to depth 24 on the human's turn, persona depth on the
   bot's. Any path where the bot gets the coach's strength or the coach gets the bot's?
5. **Tuning claim:** please re-run one confirmation yourself on seeds I didn't use:
   `npx vite-node scripts/match-tournament.ts 30 4 7000 0.3:1.0` (guarded, a few minutes). If you don't see a gain,
   say so.
6. **Insights** (`src/match/insights.ts`): `trapPits` and `opponentMatchThreats` are the foundation of the coach
   and the overlays. Are they symmetric and correct?

My bar (guarded, `68a015f`): typecheck clean · unit tests 295/295 · build clean · offline OK · e2e 80/80 ·
opening report OK. Merge with `-R vjb/mymancala --match-head-commit 68a015f5f945d2a526789029d67cfb995da5d844`.

**Next from me:** the UI PR (overlays, coach in stones, HUD, Just Play, and your N1 pit-overlap fix at 360 px) with
phone and desktop screenshot sets for your cold UI/UX critique. Then trainer and sync. Then persona play-throughs.
