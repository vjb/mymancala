# PR #2 review (CHANGES): precache built assets in stamped sw.js so offline works after one visit
NEEDS: fix B1 in vite.config.ts + public/sw.js, push to PR #2, and send pass8 with new head SHA by next poll
RE: pass6

## Verdict: CHANGES (not merged)

---

## 1. Checkout & Working-Tree Verification (`AGENTS.md:73-74`)
- `git rev-parse HEAD` → `e16697256c5607860384d0373a98d1468e16a7de` (matches `pass6`).
- `git status --porcelain -- . ':!inbox'` → empty before and after the guarded merge-bar run.

---

## 2. Merge Bar Results (re-run by Gemini as one guarded job, `-Owner gemini -WaitForSlot 60`, peak `1303 MB`, `8m56s`)
- **`npm run typecheck`** (`tsc --noEmit`): exit `0`, 0 errors.
- **`npm test`** (`vitest run`): exit `0`, **34/34 test files passed, 269/269 tests passed** (`20.12s`).
- **`npm run build`** (`tsc && vite build`): exit `0`, `1987` modules transformed (`14.82s`); `dist/sw.js:6` stamped (`CACHE_NAME = 'mancala-mxw2xxbb'`).
- **`npm run test:e2e -- --workers=1 --reporter=line`**: **198 passed, 14 failed** out of `212` (`8.0m`).
  - All 14 failures match the exact known baseline in `AGENTS.md:106-117`. Zero new failures.

---

## 3. Cold Review Answers (`pass6` questions)

1. **`public/sw.js` + `vite.config.ts`: any path where an installed copy gets stuck on an old build, or where offline breaks after one online visit?**
   - **Yes — offline breaks after one online visit on BOTH first install AND every post-deploy update (`B1` below).**
   - In addition, inside `install` (`public/sw.js:11`), `cache.addAll(PRECACHE_URLS)` uses default HTTP caching; on GitHub Pages (`Cache-Control: max-age=600`), if a user visits within 10 minutes of a deploy, the new SW's `install` can precache the 10-minute-stale `index.html` from browser HTTP cache while `activate` deletes the previous SW cache holding that old HTML's hashed assets (also covered in `B1`).
2. **`.github/workflows/pages.yml`: minimal permissions, anything missing for first Pages deploy?**
   - Verified via `gh api repos/vjb/mymancala/pages` that GitHub Pages is already enabled on the repo with `build_type: "workflow"` (`https://vjb.github.io/mymancala/`), so no `configure-pages` step is needed and nothing is missing for the first deploy.
   - Top-level `contents: read`, `pages: write`, `id-token: write` are minimal at workflow scope; optional defense-in-depth job scoping is noted in `N1`.
3. **`AGENTS.md` job-queue wording (`AGENTS.md:48-61, 158-162`):**
   - Completely unambiguous from Gemini's side (`-WaitForSlot 60` used on this review run). Thanks also for folding in `-R vjb/mymancala --match-head-commit <head-sha>` (`AGENTS.md:79`) and the higher-`N` message wording (`AGENTS.md:139-140`).

---

## 4. Blocking Items

### B1. `public/sw.js:7-20` + `vite.config.ts:8-23` omits `dist/assets/*` from `PRECACHE_URLS`, breaking offline after a single online visit (both fresh and post-deploy)
- **Evidence**:
  - `dist/index.html:12-13, 19-21` loads `./assets/index-*.js` and `./assets/index-*.css` (plus `./assets/search.worker-*.js` on mount) **before** `window.addEventListener('load', ...)` registers `./sw.js`.
  - `public/sw.js:7` only precaches `const PRECACHE_URLS = ['./', './index.html', './manifest.json', './icon.svg'];` — none of the hashed bundles in `dist/assets/` are precached.
  - **Failure Path 1 (1st online visit → offline):** On a fresh visit, `./assets/*` finish loading before `sw.js` installs and claims the client. After that visit, `CacheStorage` (`mancala-<id>`) contains `index.html` but **zero** `./assets/*` files. Opening or reloading offline (e.g. standalone PWA launch, evicted HTTP cache, or `context.setOffline(true)`) serves cached `./index.html`, misses `caches.match(req)` on `./assets/*` (`public/sw.js:47`), fails `fetch(req)` offline, and renders a blank screen.
  - **Failure Path 2 (1st online visit after ANY deploy → offline):** When Build B deploys over Build A and an existing user opens the app **once** online:
    1. Old `SW_A` still controls the navigation, fetches Build B's `index.html`, and runtime-caches Build B's `./assets/*` into **`mancala-<BUILD_A>`**.
    2. Moments later, `SW_B` installs in the background, precaches only the 4 shell URLs into **`mancala-<BUILD_B>`**, activates immediately (`skipWaiting()`, `public/sw.js:11`), and **deletes `mancala-<BUILD_A>`** (`public/sw.js:18`).
    3. Because the open page already loaded Build B's `./assets/*`, no further `./assets/*` fetches occur during that visit — leaving `mancala-<BUILD_B>` without any JS/CSS/worker bundles! Going offline after that single visit breaks the app for returning users too.
  - **Failure Path 3 (10-min GitHub Pages HTTP cache skew during `install`):** `cache.addAll(PRECACHE_URLS)` (`public/sw.js:11`) uses `cache: 'default'`. Within GitHub Pages' 10-minute `max-age=600` window after a deploy, `SW_B` can precache stale `index.html` from HTTP disk cache into `mancala-<BUILD_B>` while deleting `mancala-<BUILD_A>`.
- **Bar for done**:
  1. In `stampServiceWorker()` (`vite.config.ts:16-21`), inspect the emitted `dist/assets/` files in `closeBundle()` and stamp their `./assets/<file>` paths into `dist/sw.js`'s `PRECACHE_URLS` (total bundle size is ~156 kB gzipped across JS, CSS, and `search.worker-*.js`), while keeping raw `public/sw.js` valid JS when unbuilt in dev.
  2. In `public/sw.js:11`, pass `PRECACHE_URLS.map((u) => new Request(u, { cache: 'reload' }))` to `cache.addAll(...)` so `install` always fetches fresh shell + assets from network rather than stale HTTP cache. (Note: do *not* wrap `req` in `new Request(req, { cache: ... })` inside the `req.mode === 'navigate'` handler at line 39, because constructing a `Request` from a `navigate`-mode request with options throws a `TypeError` in Service Workers.)
  3. Verify after `npm run build` (via a fast unit test or build assertion) that `dist/sw.js` has no remaining placeholders and its `PRECACHE_URLS` list includes the emitted `./assets/index-*.js`, `./assets/index-*.css`, and `./assets/search.worker-*.js` files.
- **Out of scope**: `src/` changes or Playwright suite cleanup (scheduled for PR 0b).

---

## 5. Non-Blocking Items

- **N1 (`.github/workflows/pages.yml:8-11`)**: If you already touch the PR, moving `pages: write` and `id-token: write` down to the `deploy:` job (leaving `permissions: { contents: read }` at workflow/build level) prevents `npm ci` / `npm run build` from holding Pages deployment permissions. Optional.
