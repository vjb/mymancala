# Mancala Coach

Mancala Coach is a browser Mancala game that searches ahead in stones, proves short endgames to the end, and turns your mistakes into practice drills.

**Play it:** https://vjb.github.io/mymancala/ (works offline after one visit, with no account).

<img src="docs/images/desktop-coach.png" alt="Desktop game in Coach mode showing MATCH and TRAP pit badges on a wooden Mancala board, a coach warning explaining a 3.1-stone mistake, and a table ranking all five legal moves." width="780">

*A mid-game position under the matching house rule, reached from a seeded opening. The coach intercepts a 3.1-stone mistake before the stones are sown.*

The default game uses a matching house rule: there are no captures, and landing in your store or matching the stone count of the pit straight across gives you another turn. Game-tree search and an exact 14-stone endgame solver — not a language model — judge every move, so the coach only says what the board math backs up. You can switch to standard Kalah (opposite-pit captures) in Settings.

## Try it

You need [Node.js](https://nodejs.org) 20 or newer. No API keys or accounts are used.

```sh
git clone https://github.com/vjb/mymancala.git
cd mymancala
npm ci
npm run dev
```

Open `http://localhost:5173`. To build a static page that works offline:

```sh
npm run build
npm run preview
```

## How it works

```mermaid
flowchart TD
  board["Board move"] --> check{"14 stones or fewer left?"}
  check -->|"No"| search["Look ahead a few turns<br/>(estimated stones)"]
  check -->|"Yes"| solver["Play out every move to the end"]
  solver -->|"All moves solved in time"| coach["Coach and move scores"]
  solver -->|"Step limit reached"| search
  search --> coach
  coach -->|"Mistake of 2+ stones"| drills["Practice drills and next opponent"]
```

While you play, a background helper scores every legal move by how many stones ahead or behind it leaves you. With more than 14 stones in play it looks several turns ahead and labels its numbers as estimates. At 14 stones or fewer it plays every legal move out to the end of the game, and the coach only uses the word "exactly" when every move on the board finishes within the step limit.

When your first choice on a turn against a bot costs two or more stones, that position comes back later as a practice drill with no hints: after 10 minutes, 1 hour, and the next day, focused on the habit costing you the most stones. Small badges on the pits mark extra turns and opponent traps while you learn, then offer to hide after five clean games.

<img src="docs/images/phone-drill.png" alt="Phone screen at 360 pixels wide showing player rating 1000, next opponent Greedy Gary at about 34 percent expected score, a bar chart of stones lost by habit, and a due drill board." width="260"> <img src="docs/images/phone-high-contrast.png" alt="Phone screen at 360 pixels wide in the High Contrast theme showing diagonal-striped South stones, stippled North stones, and match and trap cues." width="260">

*Left: the phone drill screen at 360px width, populated from a seeded sample log. Right: the high-contrast theme with patterned stones for players who do not rely on colour alone.*

## What's real and what's simulated

The rules, search, 14-stone endgame solver, coach explanations, spaced-repetition drills, 366 daily puzzles, and offline cache all run in the browser with no server and no tracking. Optional sync saves your progress to a secret GitHub Gist in your own account and merges two offline devices without overwriting a damaged file.

The four bot ratings (`900`, `1112`, `1272`, and `1280`) come from a 180-game paired tournament under the matching house rule rather than hand-picked numbers. Automated sync tests use a stand-in HTTP client instead of calling GitHub's live API, and the drill screenshot above uses a seeded sample log.

## Tests

```sh
npm ci && npm test
```

That runs 319 unit checks covering the rules, search, endgame solver, drills, replay links, and sync merge rules. `npm run build && node scripts/check-offline.mjs` checks that the built app reloads with the network cut, and `npm run test:e2e -- --workers=1` runs 85 browser checks across phone and desktop widths, right-to-left Arabic, keyboard play, and all six themes.

## Limits

- **Endgames are only proven up to 14 stones.** Above 14 stones, or when a branch hits the solver's step limit, the coach falls back to an estimate.
- **The top two bots play at nearly the same strength.** Both use the same 14-stone solver, and long extra-turn chains use up most of the per-move search cap (`1272` vs `1280`).
- **Four bots leave gaps in difficulty.** Picking the bot closest to a 45% win chance gives a new player about a 34% chance against Greedy Gary.
- **Standard Kalah uses a separate drill list.** Its drills return after 1, 3, and 7 days on that device only, and do not sync through GitHub.
- **Accessibility checks cover WCAG AA, not full AAA.** All six themes pass automated AA scans, and only three text samples on High Contrast are checked at 7:1.
- **Optional sync keeps your GitHub token in the browser.** Use a token restricted to Gists on your own device, and clear it in Settings on a shared computer.

## More

[Proof for the claims here](docs/PROOF.md) · [Lessons learned](LESSONS.md) · [Guide for coding agents](AGENTS.md)

## Credits and licence

Built by vjb with help from Claude and Gemini, using React, TypeScript, Vite, Tailwind CSS, Lucide icons, Vitest, Playwright, and `axe-core`. Cultural notes in the Rules dialog cite board-game scholarship by H. J. R. Murray, R. C. Bell, Philip Townshend, Walter Crist, and Alexander J. de Voogt.

[MIT](LICENSE)
