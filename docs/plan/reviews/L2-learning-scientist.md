# L2 review: learning scientist (Claude, 2026-12-20)

**Method:** walked the learning loop (first game → coach warning → mistake logged → drill → next-day review → Just
Play) through the spec and the UI-branch code, against the rubric's P1–P8.
**Bias note:** Claude built this. Gemini's L3 review is the independent check.

## Summary
The loop is sound. Feedback is immediate and concrete (in stones, in game words). Drills use retrieval before any
hint, spacing is compressed for a two-day curve, and practice targets the biggest leak with some interleaving.
Three gaps would stop it working as well as it should, though. One rubric item fails outright (P3).

## Findings (most leverage first)

| # | Rubric | Finding | Recommendation |
|---|---|---|---|
| 1 | **P4** spacing | Spacing only works if the learner comes back when drills are due, and nothing tells them. The 10-min and 1-h reviews will mostly be missed. | **A "drills due" count badge** on the Analysis tray button (phone) and the Drills tab (desktop), plus a gentle banner after a game: "2 drills ready (2 min)". |
| 2 | **P3** fading | **Fails.** The spec says the coach suggests switching a cue off after mastery, but nothing implements it. The `cue_graduated` event exists and nothing writes it. Learners who never fade the overlays will depend on them in Just Play. | After 5 games in a row with no `missed_match`/`missed_chain` mistake, offer "You're spotting free turns yourself. Hide the STORE/MATCH chips?" (one tap, logs `cue_graduated`, reversible). The same applies to the trap cues and `left_trap`. |
| 3 | **P8** transfer | The "stones lost per move" trend mixes coached games, where take-backs hide mistakes, with real play, so progress looks better than it is. | Compute the progress number from **Just Play games** (or from the first move chosen, before any coach intervention). Show both: "with coach 0.6, on your own 1.4". |
| 4 | P2 retrieval | A wrong drill answer immediately reveals the best move. A second attempt first (generation effect, desirable difficulty) is cheap and stronger. | On a miss: "Not quite: that costs about 2 stones. Try once more", then reveal on the second miss. Log only the first attempt as the answer. |
| 5 | P1 feedback | Drill judging uses a 0.5-stone tolerance on an **estimate**. Near-equal moves can flip between "right" and "wrong" from search noise, which is demoralising and teaches nothing. | Grade in three bands: **correct** (≤0.5), **close** (≤1.5, counts as correct for spacing, and shows the better move), **miss**. |
| 6 | Worked examples | The leak card has a one-line hint. Novices learn a new pattern faster from one worked example before practising it. | "See an example" on the biggest leak: the learner's own worst position for that tag, with the explanation and the board cues on. Then the drills. |
| 7 | P6 load | On a phone a single board can show STORE/MATCH chips, TRAP, the ★, the HUD and the coach panel at once. Over 3 simultaneous cues for a novice. | Collapse the HUD by default on phones (a one-line summary, tap to expand). Leave the ★ off by default in the learner preset. The chips already teach "where are free turns". |
| 8 | Self-explanation | Strong evidence for prompting learners to explain before seeing the answer. | Optional "Why?" prompt in the coach warning: "What does North get if you play this?" with two choices before the reveal. Lower priority. |

## What already works (protect it)
- **Pre-move coach warning** with Take Back / Play Best / Confirm: error prevention with a reason given in stones.
- **No-hint drills**, decide first. That's retrieval practice.
- **10-min first review** after a mistake: spacing within the same session.
- **4:1 focus/interleave mix:** deliberate practice without blocking.
- **Plain game vocabulary** (store, match, trap) and "about" vs "exactly", which is honest uncertainty.

## Verdict
Fix **#1, #2 and #3 before calling it done** (P4 and P3 fail or underperform, and P8 measures the wrong thing).
#4 and #5 are cheap and worth doing in the same pass. #6 to #8 are polish.
