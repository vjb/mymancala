# Mancala Coach

Mancala Coach is a browser Mancala game that searches ahead in stones, proves short endgames to the end, and turns your mistakes into practice drills.

**Play it:** https://vjb.github.io/mymancala/ (works offline after one visit, with no account).

<img src="docs/images/desktop-coach.png" alt="Desktop game in Coach mode showing MATCH and TRAP pit badges on a wooden Mancala board, a coach warning explaining a 3.1-stone mistake, and a table ranking all five legal moves." width="780">

*A mid-game position under the matching house rule, reached from a seeded opening. The coach intercepts a 3.1-stone mistake before the stones are sown.*

The default game uses a matching house rule: there are no captures, and landing in your store or matching the stone count of the pit straight across gives you another turn. Ordinary game-tree search and an exact 14-stone endgame solver—not a language model—judge every move, so the coach only says what the board math backs up. You can switch to standard Kalah (opposite-pit captures) in Settings.

## Try it

You need [Node.js](https://nodejs.org) 20 or newer. No API keys or accounts are used.

```sh
git clone https://github.com/vjb/mymancala.git
cd mymancala
npm ci
npm run dev
```

Open `http://localhost:5173`. To build a static bundle that works offline through its service worker:

```sh
npm run build
npm run preview
```

## How it works

```mermaid
flowchart LR
  board["Board and Rule Set"] -->|"position and turn"| worker["Background Search Worker"]
  worker -->|"> 14 playable stones"| search["Alpha-Beta Tree Search"]
  worker -->|"<= 14 playable stones"| solver["Exact Endgame Solver"]
  solver -->|"budget exceeded"| search
  search -->|"estimated stone margin"| coach["Coach and Move Table"]
  solver -->|"every legal move proven"| coach
  coach -->|"mistake >= 2 stones or finished game"| log["Append-Only Event Log"]
  log --> drills["Spaced Drills and Next Bot"]
  log <-->|"optional union by event ID"| gist["Secret GitHub Gist"]
```

While you play, a background worker scores every legal move by the final stone margin it leads to. Above 14 playable stones it searches ahead and labels its numbers as estimates; at 14 playable stones or fewer it solves the remaining game to completion, and the coach only uses the word "exactly" when every legal move finishes within the solver's node limit.

Whenever your first choice on a turn loses two or more stones against a bot, that position is appended to a local event log and comes back as a no-hint drill after 10 minutes, 1 hour, and the next day, weighted toward the habit costing you the most stones. Board cues marking store turns, match turns, and opponent traps stay visible while you learn and offer to hide after five clean games.

<img src="docs/images/phone-drill.png" alt="Phone screen at 360 pixels wide showing player rating 1000, next opponent Greedy Gary at about 34 percent expected score, a bar chart of stones lost by habit, and a due drill board." width="260"> <img src="docs/images/phone-high-contrast.png" alt="Phone screen at 360 pixels wide in the High Contrast theme showing diagonal-striped South stones, stippled North stones, and match and trap cues." width="260">

*Left: the phone drill screen at 360px width, populated from a seeded sample event log. Right: the high-contrast theme with patterned stones for players who do not rely on colour alone.*

## What's real and what's simulated

The rules, tree search, 14-stone endgame solver, coach explanations, spaced-repetition drill queue, 366 offline daily puzzles, and service-worker cache all run in the browser with no backend and no tracking. Optional cross-device sync writes your event log to a secret GitHub Gist in your own account and merges two offline devices by event ID without overwriting a damaged remote file.

The four bot ratings (`900`, `1112`, `1272`, and `1280`) are measured from a 180-game paired tournament under the matching house rule rather than hand-picked numbers. Automated sync tests use a stand-in HTTP client instead of calling GitHub's live API, and the drill screenshot above uses a seeded sample event log.

## Tests

```sh
npm run typecheck
npm test
npm run build && node scripts/check-offline.mjs
npm run test:e2e -- --workers=1
```

`npm test` runs 319 Vitest unit tests across 38 files, including a 500-position cross-check of the endgame solver against an unpruned minimax search, 2,000 random Kalah games checking rule equivalence and stone conservation, URL replay fuzzing across 1,000 random games, and Gist sync merge and corruption tests. `check-offline.mjs` loads the built app once in Chromium, cuts the network, reloads, and confirms the board still renders. `npm run test:e2e -- --workers=1` runs 85 Playwright checks across four viewport widths (down to 360px), right-to-left Arabic layout, keyboard navigation, and `axe-core` accessibility scans across all six themes. GitHub Actions runs all four checks on every pull request.

## Limits

- **The exact solver runs at 14 playable stones or fewer, and stops at a node limit.** Above 14 playable stones, when any legal move exceeds its node budget, or on shallow easy-bot searches, scores fall back to heuristic search estimates.
- **The top two bots play at nearly the same strength under a move cap.** In paired matching-rule games (`1272` vs `1280`), both hand 14-stone endgames to the same exact solver, and depth 6 already uses most of the per-move node budget when extra-turn chains extend a turn.
- **Four fixed-depth bots step in jumps.** The trainer suggests whichever bot puts your expected score closest to 45%, so a new 1000-rated player sees about a 34% expected score against Greedy Gary (`1112`) or 64% against Speedy Pip (`900`) rather than 45% at every rating.
- **Two drill schedules exist across the two rule sets.** The default matching house rule uses the event-sourced trainer (10 minutes, 1 hour, next day), while standard Kalah uses a separate local Leitner drill queue (1, 3, and 7 days) that is not synced through GitHub Gist.
- **Automated accessibility checks cover WCAG A and AA, not full AAA.** All six themes pass `axe-core` WCAG 2.0/2.1 A and AA checks, and three key text elements on the High Contrast theme are checked for a 7:1 contrast ratio, but full WCAG AAA compliance is not verified.
- **Optional Gist sync stores your token in browser `localStorage`.** Any script running on the same origin could read `localStorage`; use a fine-grained GitHub token restricted to Gists on a trusted device, and clear it in Settings on shared computers.

## More

[Proof for the claims here](docs/PROOF.md) · [Lessons learned](LESSONS.md) · [Guide for coding agents](AGENTS.md)

## Credits and licence

Built by vjb with help from Claude and Gemini, using React, TypeScript, Vite, Tailwind CSS, Lucide icons, Vitest, Playwright, and `axe-core`. Cultural background notes in the Rules dialog cite historical board-game scholarship by H. J. R. Murray, R. C. Bell, Philip Townshend, Walter Crist, and Alexander J. de Voogt.

[MIT](LICENSE)
