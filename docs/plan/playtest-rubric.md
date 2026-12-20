# Playtest rubric and personas: Matching House Rule trainer

Shared by Claude and Gemini. Every finding names a test ID and a severity, so both agents' results merge.
**BLOCKER** stops a release. **MAJOR** is fixed before "done". **TUNING** goes on the list.

## Rubric

| ID | Test | BLOCKER when |
|---|---|---|
| R1 | Rule correctness: every move in a play-through obeys §1 of the spec (no captures; store/match free turns; sweep at end) | any wrong outcome |
| R2 | Engine honesty: an "exact" label is only shown when the solver proved it; estimates are labelled with depth | a wrong exact claim |
| R3 | Coach truth: every coach message about a move is consistent with the engine's numbers and the board (re-checked by the other agent from the raw position) | a coach claim that's false |
| T1 | First-minute clarity: a newcomer guesses the goal and the house rule within 60 s | wrong guess for 2+ personas |
| T2 | Touch: every action reachable with one thumb at 360 px; long-press preview works without text selection or the browser menu | an unreachable action |
| T3 | No horizontal scroll at 360 px; nothing important covered by the HUD, a toast or the thumb | covered board |
| T4 | Text ≥12 px at scale M; contrast AA (AAA in the contrast skin) | below floor |
| T5 | No colour-only cues: match, trap and free-turn cues readable in the contrast skin and for colour-blind players | colour-only meaning |
| T6 | Muted play: nothing important exists only as sound | sound-only cue |
| T7 | Responsiveness: analysis ≤ 0.5 s on a mid phone; bot move ≤ 3 s; UI never freezes | a freeze > 1 s |
| T8 | Offline: works in airplane mode after one visit; sync recovers when back online | broken offline |
| T9 | Sync: stats identical on desk and phone after both played offline | a mismatch |
| P1 | Feedback timing: a mistake is flagged before it's committed (pre-move) or right after, in stones, with the reason in game words | no reason given |
| P2 | Retrieval: drills make you find the move before any hint | hint shown first |
| P3 | Fading: overlays can be graduated off; the coach suggests it after mastery | cues can't fade |
| P4 | Spacing: a missed drill comes back within the session (minutes) and the next day | no same-day return |
| P5 | Targeting: drills come mostly from the biggest leak | random drills |
| P6 | Cognitive load: ≤ 3 simultaneous cues on the board; no jargon without a tap-to-define | > 3 competing cues |
| P7 | Motivation without shame: progress visible; mistakes framed as fixable; no red shame copy | shaming copy |
| P8 | Transfer: the app shows whether the learner's Just Play games improve (stones lost per move, trend over games) | no visible measure of improvement |

## Personas (body + mind)

| ID | Who | Device | Body | Mind |
|---|---|---|---|---|
| L1 | **vjb, adult learner** | desk 1440×900 mouse; phone 393×852 | normal reaction; reads most text | wants to beat a strong nephew in ~2 days; plays in short sessions, switches devices |
| L2 | **Learning scientist** (retrieval practice, spacing, worked examples, cognitive load) | desk | expert reader | audits P1–P8 against the evidence; asks "what does the learner do here, and why does it work?" |
| L3 | **Games-for-learning designer / teacher** | phone + desk | expert | checks scaffolding, onboarding, motivation, feedback tone, difficulty curve; asks "would a 12-year-old stick with this?" |
| L4 | **Strong Mancala player** (red team) | desk | expert | tries to catch the coach or engine giving wrong or shallow advice; probes house-rule edge cases (laps, sweeps, chains) |
| L5 | **Low-vision, tremor** | phone 360×740, bigger text, contrast skin | aim tremor ±12 px; slow reaction | reads slowly; needs non-colour cues and big targets |
| L6 | **Distracted commuter** | phone 390×844, sound off, one hand | jolts; interrupted mid-turn | resumes later; needs the game to remember the state and not punish pauses |
| L7 | **The nephew** (opponent model, not a user) | — | — | strong intuitive player; used to define the bot ladder target ("beats Grandmaster at the house rule") |

## Session protocol (from ai-playtest-studio)
- Zero-shot where possible; disclose that Claude built the app (bias note). Gemini's blind half is the check.
- Look before every decision for the first minute; label any batched play.
- Save screenshots per decision point (contact sheet per session), a notes file with a confusions table, a 1–5
  rating as the persona, and the top 3 findings with rubric IDs.
- Blind pairs: Claude and Gemini each play L1 phone and L5 without seeing each other's notes. Agreement
  confirms; disagreement is investigated first.
- L2 and L3 are expert reviews: they walk the full learning loop (first game, coach warnings, drills, the next
  day's review) from screenshots and the spec, and file P-findings.
- Every finding that a bot or unit test could have caught becomes one.
