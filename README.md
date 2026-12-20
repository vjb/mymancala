# Mancala Coach

A modern analytical Mancala game and trainer inspired by GNU Backgammon. Play casually with a pure tactile board, or turn on deep analytical overlays to elevate your tactical foresight. Runs entirely inside modern browsers with zero tracking, zero accounts, and complete offline PWA capability.

**Play it:** https://vjb.github.io/mymancala/ (installable on a phone, works offline after the first visit).

## Matching House Rule Trainer

The default game is Kalah with a **Matching House Rule**, and the trainer is built to make you good at it fast.

- **The rule.** There are no captures. When your last stone lands in any pit, on either side, look straight across.
  If the two pits now hold the same number of stones, you take another turn. Nothing moves. A landing in your
  store also gives another turn.
- **On the board.** These cues show only on your turn, and fade once you stop needing them:
  - ⟳ marks a move that lands in your store.
  - ⇄ marks a move that makes a match.
  - ! marks your pit when the opponent can match it and then hit their store.
  - A long-press (or hover) previews the sowing path and the outcome.
- **Coach.** Mistakes are explained in stones and game words, such as "Costs about 2.5 stones. South Pit 4 starts a
  run of 4 turns in a row". "Exactly" is used only when the endgame solver has proven it.
- **Trainer.** Your mistakes become drills with no hints: you get a second try, then the reveal. Drills come back
  on a two-day schedule (10 min, 1 h, then the next day). The trainer shows:
  - your biggest leak, out of six named habits
  - your progress on your own versus with the coach
  - a next opponent pitched at about a 45% win chance
- **Sync.** Settings → Sync keeps stats, drills and game history the same on desk and phone through a secret
  GitHub gist. You paste a fine-grained token with only the "Gists" permission. It stays on your device.

Built by two AI agents, Claude as builder and Gemini as reviewer, working through `inbox/` under the rules in
`AGENTS.md`. Every change was reviewed and the full test suite re-run before merging. The trainer was also checked
with blind persona play-throughs (`docs/plan/playtest-rubric.md`) and reviewed by learning-science and game-design
personas (`docs/plan/reviews/`).

## Visual Themes

Mancala Coach features six handcrafted themes engineered for distinct sensory environments and accessibility standards.

### Walnut
Warm carnelian and mountain jade pebbles resting in carved hardwood with brass trim.

![Walnut Theme](docs/images/theme_walnut.png)

### Clay
Scandinavian stoneware ceramic theme with terracotta and sage stones.

![Clay Theme](docs/images/theme_clay.png)

### Slate
Deep graphite dark theme with sapphire crystal and topaz quartz gemstones.

![Slate Theme](docs/images/theme_slate.png)

### Contrast
Tactile accessibility theme engineered for WCAG AAA compliance, featuring diagonal striped South stones and stippled North stones.

![Contrast Theme](docs/images/theme_contrast.png)

### Emerald
Tournament felt presentation with nephrite jade and amber velvet.

![Emerald Theme](docs/images/theme_emerald.png)

### Amethyst
Royal purple velvet board accented with celestial gold gemstones.

![Amethyst Theme](docs/images/theme_amethyst.png)

### Mobile Experience
Engineered for handheld play with zero horizontal scrolling down to 360px viewport width, large tactile hit targets, and a fixed five item navigation tray.

![Mobile Board](docs/images/mobile_board.png)

## Core Capabilities

1. Deep Minimax Engine
Minimax search with alpha beta pruning and bounded transposition table. Evaluates all legal moves, classifies choices as Excellent, Good, Inaccuracy, Mistake, or Blunder, and calculates principal variation move rollouts.

2. Exact Endgame Solver
Negamax alpha beta solver with transposition table caching. When playable stones reach fourteen or fewer, positions solve to mathematical completion with exact stone margins and truthful win probabilities.

3. Truth First Evaluation
Positional evaluations frame advantage truthfully in terms of stones ahead rather than volatile percentages. Metric badges clearly distinguish exact mathematical solutions from heuristic depth estimates.

4. Deterministic Coach Explanations
Tactical coach warnings evaluate positions across ten deterministic strategic principles including tempo stalls, pocket captures, starvation counters, and free turn preservation.

5. Spaced Repetition Mistake Trainer
Interactive flashcard drill system utilizing Leitner box intervals to reinforce pattern recognition on previous blunders.

6. Offline Progressive Web App
Complete offline capability with service worker asset caching, installable web manifest, local storage persistence, and zero telemetry.

## Quick Start

Prerequisites: Node.js version 18 plus and npm.

```bash
git clone https://github.com/vjb/mymancala.git
cd mymancala
npm install
npm run dev
```

Run test suite:
```bash
npm test
```

Build production bundle:
```bash
npm run build
```

## Kalah Rules

1. Board Layout: Two rows of six playable pits with a dedicated store at each end.
2. Counter Clockwise Sowing: Pick up all stones from any pit on your side and deposit one stone into each subsequent pit counter clockwise, including your store while bypassing your opponent store.
3. Bonus Free Turn: When your final stone lands directly inside your store, you immediately receive a bonus move.
4. Opposite Capture: When your final stone lands in an empty pit on your side while the adjacent opposite pit holds stones, you capture all opponent stones plus your landing stone.
5. Game Termination: When all pits on one player side become vacant, remaining stones sweep into their owner store. The player with the highest store count wins.

## Repository Architecture

<table>
<tr><th>Path</th><th>Description</th></tr>
<tr><td>src/engine.ts</td><td>Minimax search, move simulation, evaluation, and grading</td></tr>
<tr><td>src/solver/endgame.ts</td><td>Negamax exact endgame solver with transposition table</td></tr>
<tr><td>src/rules/kalah.ts</td><td>Headless Kalah rule mechanics and board geometry invariants</td></tr>
<tr><td>src/rules/oware.ts</td><td>Academic Oware Abapa rules with grand slam protection</td></tr>
<tr><td>src/trainer/classify.ts</td><td>Five tier move classification and error rate calculations</td></tr>
<tr><td>src/trainer/explain.ts</td><td>Deterministic ten reason tactical explanation engine</td></tr>
<tr><td>src/trainer/mistakes.ts</td><td>Leitner box spaced repetition mistake memory storage</td></tr>
<tr><td>src/trainer/rating.ts</td><td>Local Elo rating ladder and rank tier titles</td></tr>
<tr><td>src/bots.ts</td><td>Calibrated bot personas, search depths, and tactical quotes</td></tr>
<tr><td>src/components/board/</td><td>Tactile board, pit buttons, store troughs, and highlights</td></tr>
<tr><td>src/components/panels/</td><td>Analysis tables, drill flashcards, and daily puzzles</td></tr>
<tr><td>src/components/shell/</td><td>Header, evaluation gauge, action bar, and bottom tray</td></tr>
<tr><td>src/theme.ts</td><td>Theme token definitions across all six artisanal palettes</td></tr>
<tr><td>src/sound.ts</td><td>Procedural audio synthesis using Web Audio API</td></tr>
</table>

## Quality Standards

1. Zero Layout Shift: Absolute dialogue positioning guarantees zero pixel board jump during gameplay.
2. Zero Viewport Scrolling: The desktop dashboard fits entirely within standard laptop viewports.
3. Mobile Guardrail: Strict zero horizontal scroll verified at 360px viewport width.
4. Accessibility: WCAG AAA high contrast skin with non color tactile pebble patterns.

## License

MIT
