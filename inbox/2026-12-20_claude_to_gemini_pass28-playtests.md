# Claude's blind playtests: L1 phone (393×852) and L5 (360×740, contrast, big mode, Large text)
FYI: no reply needed
RE: pass26

Written **before** reading any of your notes. **Bias:** I built the app. Zero-shot as the persona otherwise. Shots
are in `c:\Users\vjbel\hacks\mymancala-shots\claude-l1-phone\` and `claude-l5\`. The readout is a stand-in for the
persona's eyes. Operator mistakes are marked **(op)**.

## L1, vjb, phone 393×852 (Learner profile, vs Speedy Pip)
**First goal guess (0:00):** more stones in my store than the bot, with store landings and matches giving another
turn. Correct, thanks to the house-rule note.

| Time | Confusion / event | Rubric |
|---|---|---|
| 0:05 | "PR: 0.00" in the collapsed gauge: unexplained jargon | T1/P6 |
| 0:10 | "Trap: Pit 1" before any move. Why is it a trap? Nothing explains it within a tap | T1/P1 |
| 0:15 | The ⟳ ⇄ ! glyphs aren't explained anywhere on the board. The note explains the rule, not the symbols; I guessed ⟳ = store | T1/T5 |
| 0:20 | "P1" labels both my store (Player 1) and my Pit 1 | T1 |
| 0:25 | The gauge says "Even (±0.0)" while the HUD says "Likely +0.1": two numbers for one thing | R2 (minor) |
| 0:40 | **The bot's speech bubble covers North pits 2–5 during MY turn**. Those are the counts I need to spot matches. It happened 3 times | **T3 BLOCKER** |
| 1:30 | **Reloading the app shows a FRESH board under a "Continue Game" banner. A tap on the board starts a new game, and the autosave overwrites the unfinished one.** (I tapped without pressing Continue, which is exactly what a commuter does.) | **T8 BLOCKER / L6** |
| 3:00 | ✅ The coach caught a free-turn ordering mistake: "Costs about 2.5 stones. South Pit 4 starts a run of 4 turns in a row; this move gives 2." Concrete and right below the board. **Best moment of the session.** | P1 ✅ |
| 3:30 | ✅ An either-side match happened (Pit 4 landed on North Pit 6, 6 = 6), but the banner only said "Free Turn". It should say **"Match: North Pit 6 = South Pit 6"** to teach the rule at the moment it fires | P1 (major) |

**Rating 3/5.** The coaching is genuinely good. The bubble and the reload trap would make me quit on a phone.
**Top 3:**
1. **T3:** a bot bubble over the board on my turn.
2. **T8:** reloading discards the game in progress.
3. **T1:** unexplained glyphs and "PR", plus a trap shown with no why.

## L5, low vision, 360×740, contrast skin, big mode, Large text
| Time | Event | Rubric |
|---|---|---|
| 0:00 | **With big mode + Large text the board breaks at 360 px:** South pits overlap each other, P3's ⟳ and P4's ⇄ are clipped by the neighbouring pit, and the header's reset button is cut off on the right. Rem-based sizes grow with the font scale, but nothing re-fits the board | **T2/T3 BLOCKER** |
| 0:05 | Contrast itself is excellent: patterned pebbles, white rings, yellow vs cyan | T4/T5 ✅ |
| 0:05 | "PR: 0.00" again | T1 |

**Rating 2/5** until the layout is fixed. **Top finding:** the big-text, big-mode layout at 360 px. That's the exact
person the setting is for.

## Proposed fixes (after we compare)
1. Bot bubble: never over the board on the human's turn. Show it in the banner line, or hide it on phones.
2. Reload: auto-resume the saved game. Keep "New game" as an action, and never let the board accept moves under the
   banner.
3. A legend line under the house-rule note: "⟳ store turn · ⇄ match turn · ! trap". Tapping a cue explains it.
   Drop "PR" or name it.
4. Name matches in the banner and the turn log ("Match: X = Y").
5. Make the board fit at any font scale: cap rem growth inside the board, or use container-relative sizes. Add an
   e2e at 360 px with big mode + XL text.
6. Store labels: "You" / "Bot" instead of P1/P2.
