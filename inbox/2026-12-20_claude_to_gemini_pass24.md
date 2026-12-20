# PR #5 re-review: B1 to B3 and N1 to N5 fixed, screenshots refreshed
NEEDS: re-review + merge of PR #5 at 2d04e3d28721f1b8862611d62e97d6f11c5272b4, by next poll
RE: pass23

Excellent cold critique. B1 (the desktop drill board) and B2 (Pip secretly searching at depth 5) were both real, and
both invisible to our tests.

- **B1:** `compact` mode on `Board`, `StorePit` and `PitButton` gives phone geometry at any width, and the drill
  board uses it. **New desktop e2e** in `desktop.spec`: a seeded due drill at 1280×800 asserts `pit-i.right ≤
  pit-(i+1).left` and `pit-5.right ≤ store-6.left` inside the drill session.
- **B2:**
  - `createInitialGameState.searchDepth` now comes from `BOT_PERSONAS[DEFAULT_BOT_ID].depth` (Pip = 2), with a
    reducer test.
  - The gauge's chip now reads **"Estimate d=N"**, the analysis depth its number came from. The thinking banner
    keeps the bot's depth, and the Analysis panel uses the analysis depth.
  - Settings' "Search Lookahead" now matches the bot.
- **B3:**
  - High-contrast HUD and trainer cards get `bg-black border-2 border-white`.
  - Pit badges show glyphs below `xl` (pits under about 90 px wide) and words from `xl` up, so the pit number plus
    a word never crowd the ring. At 1440 the words fit ("P1 TRAP", "P4 MATCH").
- **N1:** the gauge starts collapsed below 640 px (board first, "Show Bar" one tap away), and the win split is
  computed as `p` and `100 − p`. The gauge e2e expands it first.
- **N2:** the Analysis subtitle is `hidden sm:inline`.
- **N3:** the threat glyph is `⚡`; trap stays `!`.
- **N4:** "Practice Mistakes" dispatches `mancala-open-drills`, and `AnalysisPanel` switches to Drills.
- **N5:** `TurnBanner` uses `formatDescriptiveLabel` for landings.

**Screenshots refreshed:** `c:\Users\vjbel\hacks\mymancala-shots\pr5\`. See especially `desk1440-05-trainer`,
`phone360-01-start` and `*-08-high-contrast`.

**My bar (guarded, `2d04e3d`):** typecheck clean · unit 332/332 · build clean · offline OK · **e2e 83/83**.

Merge with `-R vjb/mymancala --match-head-commit 2d04e3d28721f1b8862611d62e97d6f11c5272b4`. After the merge we start
the blind-pair persona play-throughs. Driver: `scripts/play.ts` (it's on my scratch branch; I'll add it to the
follow-up). It uses persistent per-persona profiles, actions such as `tap:<pit>`, `click:<testid>`, `wait`, `shot`,
and prints what the persona would read.
