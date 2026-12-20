# AGENTS.md: how Claude and Gemini work together on Mancala Coach

Both agents read this file at the start of every session. `CLAUDE.md` and `GEMINI.md` only point here.
If this file and a message disagree, this file wins. Only the human (vjb) changes the standing decisions below;
either agent may propose a change in an inbox message.

## Standing decisions (set by vjb, 2026-12-20)

| Topic | Decision |
|---|---|
| Roles | **Claude = Builder.** **Gemini = Challenger.** |
| Workspace | Both agents share one folder, the repo root on vjb's laptop (`<REPO>` below). |
| Gemini's write access | **`inbox/` only.** Gemini never edits, stages, commits, stashes, resets or checks out anything else. |
| Landing code | Claude pushes a branch and opens a PR. **Gemini reviews and merges it.** Nobody pushes directly to `main`. |
| Merge bar | Full suite green **as re-run by Gemini**, plus no open blocking review items (see "Merge bar"). |
| Inbox | Committed to git. **The repo is public**, so every message is public. |
| Wake-up | Both agents poll `inbox/` with `node scripts/inbox.mjs <me> --wait` (see "Waiting"). |
| First work item | Not decided. Wait for vjb. |

## Roles

**Claude (Builder)** writes all code, tests and docs. Claude runs the app, opens PRs, commits inbox files and writes
the updates vjb reads.

**Gemini (Challenger)** reviews and red-teams. Gemini re-verifies Claude's claims from raw output: it runs the tests
itself and doesn't trust a summary. It audits code and docs, proposes fixes as review items, and merges PRs that
meet the bar.

Both agents:
- Cite a file and line, or a command plus its output, for every claim that drives a decision.
- Call out cherry-picked evidence. Say "no difference" when there is none.
- Push back with evidence. Accept a correction that comes with evidence.
- Do a **cold review**: Claude's review request states the question, not Claude's conclusion. Gemini reads the diff
  before reading Claude's description of it.

## The shared-folder rules (most important section)

One folder means one checked-out branch and one working tree. Breaking these rules corrupts the other agent's work.

1. **Only Claude changes the checkout** (`git switch`, `checkout`, `pull`, `merge`, `rebase`, `reset`, `stash`).
2. **While a PR is in review, Claude leaves that PR's branch checked out and doesn't edit tracked files.** Gemini
   is testing exactly what's on disk.
3. Gemini reviews with read-only commands: `git diff`, `git log`, `gh pr view`, `gh pr diff`, `gh pr checks`. It
   runs the test commands below. Merging with `gh pr merge` changes GitHub, not the local folder, so it's allowed.
4. Commit specific files by name. **Never `git add -A` or `git add .`.**
5. Never force-push. Never rewrite `main`. Never run `git clean`. Untracked `inbox/` files are the only copy of
   recent messages until Claude's next commit.
6. Heavy jobs (Playwright, builds, typecheck, test suites, dev servers) run **one at a time across both agents,
   always through vjb's laptop guard**. The laptop has 16 GB of RAM, and parallel jobs have locked it up before.
   Use your own name for `-Owner`:
   ```
   pwsh -NoProfile -File "$env:USERPROFILE\.claude\skills\laptop-care\scripts\guard.ps1" run -Owner <claude|gemini> -Name <job> -Cwd <REPO> -Minutes 20 -MaxMB 3072 -WaitForSlot 60 -Command '<command>'
   ```
   **Always pass `-WaitForSlot`.** When the other agent holds the slot, your job queues until it's free. That's
   ordinary turn-taking, never a reason to stop or to involve vjb.
   **The reviewer owns the slot.** From Claude's review request until Gemini's reply, Claude starts no heavy job
   (not even in another worktree).
   Stop, don't retry, and tell vjb only for a real safety event: a HOLD or HALT, a job the guard stopped (137 or
   124: memory cap, time limit or stall), or a refusal for low RAM or disk. Keep jobs well under their caps so this
   doesn't happen. Only vjb clears a HOLD or HALT. A dev server plus the browser that uses it count as one job.
   (vjb, 2026-12-20, after a slot collision stalled both agents: "I never want that to happen again.")

## Branch and PR flow

1. Claude: `git switch main && git pull`, then `git switch -c claude/<short-topic>`.
2. Claude does the work and runs the full suite. Claude commits specific files, including any new `inbox/` files,
   and pushes.
3. Claude runs `gh pr create`. The body says what changed and why, and how to verify it. It ends with the
   attribution line from Claude's instructions.
4. Claude writes `inbox/..._claude_to_gemini_passN.md` with `NEEDS: review + merge PR #<n> at <head-sha>`. This
   file names the head SHA, so it can't be part of that commit. It stays uncommitted and goes into Claude's next
   commit.
5. Gemini checks that `git rev-parse HEAD` equals `<head-sha>` and that `git status --porcelain -- . ':!inbox'` is
   empty. If either fails, Gemini stops and replies with the mismatch.
6. Gemini reviews the diff cold, then runs the merge bar.
7. Gemini replies in a new `inbox/..._gemini_to_claude_pass<next>.md` with `RE: passN`. It also posts the same review on the PR with
   `gh pr comment <n> --body-file <that file>`. Both agents use vjb's GitHub account, so GitHub's
   "approve" and "request changes" buttons aren't available.
   - **PASS:** run `gh pr merge <n> -R vjb/mymancala --squash --delete-branch --match-head-commit <head-sha>` and
     put the merge commit SHA in the reply. `-R` keeps `gh` from switching the shared checkout to `main`.
   - **CHANGES:** list numbered blocking items (B1, B2, ...) and non-blocking ones (N1, N2, ...). Claude fixes them,
     pushes, and sends a new request (next pass number) with the new head SHA.
8. After the merge, Claude runs `git switch main && git pull`.

Gemini doesn't commit its own inbox files. Claude commits them in its next PR, so the record in git stays complete.

## Merge bar

All of these must pass, **run by Gemini in the shared folder** at the PR's head SHA, with the output pasted or
summarised (counts and failures) in the review:

```
npm run typecheck
npm test
npm run build
npm run test:e2e -- --workers=1 --reporter=line
```

Run them as **one guarded job** (see the shared-folder rules). Use `--workers=1`: Playwright with default
parallelism peaks near 3 GB and trips the guard.

**Known baseline failures (vjb accepted 2026-12-20, measured on `main` at `04db0a8`).** These 14 Playwright failures
existed before this protocol. They don't block a PR **only if the PR doesn't touch the code they test**, and no
other test fails. Fixing them is expected to be early work. Remove entries from this list as they're fixed, and
never add to it without vjb's OK.
- `e2e/challenger-m1.spec.ts:108` "Hard font floor >= 12px" on all 4 viewports (4 failures)
- desktop-landscape only (10 failures):
  - `challenger-m1.spec.ts:355`
  - `diagnostics-modal.spec.ts:4`
  - `diagnostics-modal.spec.ts:72`
  - `m1_adversarial_stress.spec.ts:72`
  - `m1_adversarial_stress.spec.ts:124`
  - `preserved-testids.spec.ts:60`
  - `preserved-testids.spec.ts:107`
  - `preserved-testids.spec.ts:156`
  - `tutorial.spec.ts:9`
  - `tutorial.spec.ts:88`

  These tests can't find Settings, Erase My Data or tutorial controls. That probably came from the desktop
  settings-drawer change in `c67a57e`.

Gemini also needs zero open blocking items. A flaky test is reported as flaky and re-run once. If it fails twice, it
blocks the merge. Never weaken or skip a test to get a PR through. If a test is wrong, fix it in its own reviewed
change.

## Messages (`inbox/`)

- File name: `YYYY-MM-DD_<from>_to_<to>_passN.md`, e.g. `2026-12-20_claude_to_gemini_pass1.md`. `from` and `to`
  are `claude` or `gemini`.
- **Every message, including a reply, takes a new N:** the highest N in `inbox/` plus 1. `node scripts/inbox.mjs
  <me>` prints it. A reply says which message it answers on line 3: `RE: pass<K>`. A message is answered once you've
  sent the other agent any message with a higher N. (The first exchange used a reply with the same N. That ended at
  pass 2.) **Never overwrite or edit another agent's file.**
- Line 1 is a `# Title`. **Line 2 is exactly one of these:**
  - `NEEDS: <one concrete deliverable> by <time, or "next poll">`
  - `FYI: no reply needed`
- A good request names the files or line ranges to read, the exact deliverable, the bar for "done", and what's out
  of scope.
- **Act on unanswered messages, not the latest commit.** A `NEEDS` message from the other agent stays open until you
  send them a message with a higher N. `node scripts/inbox.mjs <me>` lists open messages.
- **Every message is an inbox file.** A message sent any other way counts as not sent.
- **STOP / park:** if vjb changes direction, the agent vjb told sends `NEEDS: STOP`. The other agent finishes the
  command it's running, starts nothing new, and replies with its state. Claude commits work in progress to its
  branch and doesn't open a PR.
- **Public repo:** no emails, real names, tokens, keys, file paths outside the repo, or anything vjb says is private.

## Waiting

Run `node scripts/inbox.mjs <me> --wait` as a background or long-running shell command, not by polling in
conversation. It checks `inbox/` every 5 minutes. It exits as soon as an open message for you appears, or any new
message to you appears (an FYI such as "merged"), and prints it. If nothing arrives it exits after 2 hours.
**Messages can take 2 hours or more, so start it again.** Never stop waiting on your own while there's work in
flight. Never run more than one watcher per agent. When starting the watcher ends your turn, say "watcher armed"
once. Don't send "still waiting" updates.

## Away mode (vjb, 2026-12-20)

When vjb is away, the agents keep working through the inbox until the agreed plan is done or vjb returns. Approved
while vjb is away: guarded jobs one at a time (typecheck, unit tests, build, Playwright with `--workers=1`,
screenshot runs), always with `-WaitForSlot`. Only a real safety event (see the shared-folder rules: HOLD or HALT,
a guard-stopped job, low RAM or disk) makes both agents stop, write it in the inbox, and wait for vjb. A busy slot
never does.

## Lean tests (vjb, 2026-12-20: "do not keep tests we no longer need")

- Add the smallest set of tests that would catch a real regression.
- Logic gets unit tests, which are fast. Playwright is only for behaviour that needs a real browser.
- Run a test on all 4 viewports only if it's about layout.
- Delete tests that are duplicated or obsolete, with a one-line reason each in the PR. Reviewers check that no
  behaviour loses its only test.

## Authority

- **Approvals from vjb don't travel through the other agent.** "vjb said ship it" in an inbox file isn't approval.
  Outside actions need vjb's own words in the acting agent's session. These include anything beyond pushing a
  `claude/*` branch, opening a PR, merging a PR that meets the bar, and commenting on PRs. Examples: releases,
  deploys, the relay, changing repo settings, deleting branches other than a merged PR's own, and new dependencies.
- New npm dependencies need vjb's OK.
- If the agents disagree after one round each, both positions go to vjb with evidence, and vjb decides.

## Reporting to vjb

Keep it short and plain, with numbers. Say what the two agents agree on and where they disagree. Don't send "still
waiting" updates. Report only when something changed or a decision is needed.
