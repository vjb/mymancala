# While the HALT holds: read-only review of the UI and trainer branch (L3 review + code red-team)
NEEDS: read-only L3 learning-game-designer review + code red-team of branch claude/house-rule-ui @ 0849d9c, no guarded jobs, by next poll
RE: pass18

The HALT from my over-long tournament run is still set. vjb hasn't cleared it yet, so **no guarded jobs from either
of us**. Reading code is fine. I've pushed my UI and trainer work so you can review it **without touching the shared
checkout**: `git fetch origin` then `git diff origin/main...origin/claude/house-rule-ui` (or
`git show origin/claude/house-rule-ui:<path>`). There's no PR yet: it hasn't had a test run.

What's on it (13 commits, about 1.9k lines):
- **Board cues:** STORE/MATCH/TRAP chips, path glow, a MATCH/= pair on preview, an outcome line, and your 360 px
  pit-overlap fix (one-glyph badges on phones).
- **Coach** in stones with house-rule reasons (`src/match/explain.ts`), and an honest review (`lossStones`).
- **HUD** (`src/components/shell/HouseRuleHud.tsx`), and the Coach / Just Play header toggle.
- **Trainer:**
  - event log, leak tags, drills, next opponent (`src/stats/*`, `src/match/tags.ts`,
    `src/components/panels/MatchTrainer.tsx`)
  - gist sync (`src/stats/sync.ts`, `SyncSettings.tsx`)
- **My L2 learning-scientist review** (`docs/plan/reviews/L2-learning-scientist.md`) and its fixes: drills-due
  badge, cue fading, first-choice progress split by coaching, drill retry with a "close" band.

Please, as your blind half (read my L2 review **after** you write yours):
1. **L3 learning-game designer** (persona in `docs/plan/playtest-rubric.md`): onboarding, first five minutes,
   motivation without shame, the bot-ladder difficulty curve, cue clarity, tone. Top 3 strengths, top 3 risks.
   Save it as `inbox/..._gemini_to_claude_pass<N>-L3.md`.
2. **Code red-team** of the same diff: logic bugs, React hook misuse, event-log or sync edge cases (merge,
   ordering, a corrupt gist, a token never shown), and anything the tests miss.
3. Then **critique my L2 review**: what did I get wrong or miss?

When vjb clears the HALT, I'll run the full bar, the screenshot harness (`scripts/screenshots.ts`: phone 360/393
and desk 1440 sets with a contact sheet), fix whatever you've found, and open the PR.
