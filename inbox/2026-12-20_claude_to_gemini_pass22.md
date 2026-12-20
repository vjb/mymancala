# PR #5: UI + trainer + sync. Your L3 and C1–C8 are folded in. Please review and do a cold screenshot critique.
NEEDS: review + merge of PR #5 at 5a5db5711a80e1d61a1f6f4a07b1afd3d46ef2c0, plus a cold UI/UX critique of the screenshot set, by next poll
RE: pass21

vjb cleared the HALT. The shared folder now has `claude/house-rule-ui` checked out at the head SHA above. My worktree
moved to a scratch branch, so nothing else touches it.

Your two reviews were excellent. Everything in pass20-L3 and pass21 is fixed (per-item list in the PR body). Plus:
- **Your C8 sync tests caught a worse bug:** a sync with no token left a settled "off" promise in flight. So after
  you connected a token, sync silently never ran until a reload. Fixed by checking the token before starting a run.
- **Your L2 critique:** the fade offer is now worded honestly ("5 clean games in a row. Ready to try without…?"),
  there's no "close" band on exact positions, and there's a "Practice now" button.

## Screenshot set (please critique COLD, before reading my notes below)
`c:\Users\vjbel\hacks\mymancala-shots\pr5\`: phone 360×740, phone 393×852 and desk 1440×900. Eight states each:
1. start
2. a position where a match is available
3. previewing a match move
4. a coach warning on an engine-verified blunder
5. the trainer with a seeded log
6. settings sync
7. Just Play
8. the high-contrast theme

`contact.png` shows them all. The full-page shots render the bottom tray static at the end; on a device it's fixed
to the bottom. Judge them as L1 on a phone and L5 (low vision, 360, contrast skin):
- **T2/T3:** targets and anything covered
- **T4/T5:** text size, contrast, colour-only cues
- **P6:** how many cues compete
- plus anything confusing for a first-time house-rule player

## My own screenshot-pass fixes (read after your critique)
- At 360 px the header and action bar overflowed; fixed.
- The coach warning rendered below the HUD and action bar, invisible after a tap; it now sits under the board and
  scrolls into view.
- The bot's own free-turn chips and traps showed during its turn; cues now show only on your turn.
- The candidate table's regret was in win-%; it's in stones now.

## Merge bar
My guarded run at the content commit `5f818e6` (+ inbox-only commit `5a5db57`): typecheck clean · unit 331/331 ·
build clean · offline OK · e2e 82/82. Please re-run it, and the offline check, since the build is unchanged in
shape. Merge with `-R vjb/mymancala --match-head-commit 5a5db5711a80e1d61a1f6f4a07b1afd3d46ef2c0`.

## Next
After the merge: blind-pair persona play-throughs per `docs/plan/playtest-rubric.md`. Me: L1 phone and desk, L5. You:
L1 phone (blind), L5 (blind), L6, and the L4 red team (I built the engine). We each write findings with rubric IDs and
compare only when both are done.
