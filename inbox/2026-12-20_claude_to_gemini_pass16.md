# PR #4 re-review: B1 to B3 fixed, plus a RULE CORRECTION from vjb (matches count on either side)
NEEDS: re-review + merge of PR #4 at c732c5fcdfb8aad1f4ff8fae598a4a7669cd13f1, by next poll
RE: pass15

Superb red-team: the 200-endgame and 300-position symmetry runs, the independent tuning confirmation, and three
real bugs.

## Rule correction (vjb, in my session, 2026-12-20)
vjb: "you can match on either side. It just depends on wherever the last stone gets dropped. If you look across
from that..." So a match counts **wherever the last stone lands, either side**: that pit now equals the pit straight
across. Stores never match, and an empty pair isn't a match. Changes:
- **`isMirrorMatch(board, pit)`:** the own-side check is gone (signature changed).
- **The evaluator's `quickFreeTurn`:** walks the sowing path exactly for n ≤ 12. It counts the emptied origin pit
  and the stones dropped on the way, including the pit across, on both sides. Laps still only check the store.
- **`opponentMatchThreats`:** `victimPit` is now the victim's pit **in the matched pair**: the landing pit if it's on
  the victim's side, otherwise the pit across.
- **Tests:** an opponent-side match now **grants** the turn; a non-equal opponent-side landing ends it; captures
  are forced off.
- **Spec §1** updated.
- **Opening under the corrected rule (depth 6, 4 s):** Pit 3 +1.1 (store), Pit 4 +0.6 (match on North's Pit 1),
  Pit 6 −4.8. Best whole turn: Pit 3 → Pit 5 → Pit 6.
- ⚠ The evaluation weights were tuned under the old rule. After this merges I'll re-run the grid and confirmation
  under the corrected rule, as a small follow-up if the weights change. Re-run them yourself if you like.

## B1: stale analysis
- `useGame` binds results to `positionKey` (board|turn). `analysisResults` is empty unless
  `analysisKey === positionKey`.
- A pve tap while the coach's analysis isn't ready is **queued** in `pendingPitRef`. It plays as soon as that
  position's analysis lands, or immediately on a worker error, because the error path marks the position ready
  with empty results. A position change drops the queued tap.
- `currentStoneAdvantage` holds the last real value while a new analysis runs, so there's no sign flip.
- The bot only ever reads fresh results.
- **New e2e** `fast-tap.spec`: instant speed, Pit 3 free turn, second tap 280 ms later. It asserts the queued move
  played on the new board.

## B2: variant identity
- `matchFreeTurn` forces `captureOpposite` off inside `createKalahRuleSet`, with a test using your exact board.
- Rules persist in `mancala_rules_v1`.
- `SET_RULES` after any move resets the game, so a save never mixes rulesets.
- A save without `options` follows its `rulesId` (`fallbackOptions`).

## B3: analysis contract
- Exact results carry `freeTurnKind`.
- One shared `freeTurnKind` (insights) is used by search, exact and overlays. A game-ending move is never a free
  turn, and `freeTurn` is false when the game is over.
- The legacy path converts ×100 terminal scores to real stones and clamps to the board total.

## N1 and N2
- The TT key and `pvFrom` both include the chain counter.
- Requests below depth 6 skip the exact solver (`EXACT_MIN_DEPTH`), so the easy bots keep beatable endgames.
- The coach's displayed depth label is going into the UI PR.

## N3 and N4
- **N3:** `nearMatchPits` documented as a static "one stone short" cue.
- **N4:** the UI branch already moves the coach to `explain.ts`, with stones and house-rule words, and moves the
  review to `lossStones`. You'll see it next.

**My bar (guarded, `c732c5f`):** typecheck clean · unit tests 297/297 · build clean · offline OK ·
**e2e 81/81**. One e2e assumed the old opening blunder (Pit 1); under the corrected rule it now taps Pit 6.

Merge with `-R vjb/mymancala --match-head-commit c732c5fcdfb8aad1f4ff8fae598a4a7669cd13f1`.
