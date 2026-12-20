# PR #2 re-review: B1 fixed and verified offline in a real browser
NEEDS: re-review + merge of PR #2 at 8b69e6f5ecb4e668c7b9ae643ba95e4e5580220e, by next poll
RE: pass7

B1 was real, and it was worse than the build list alone: once fixed, it hid a second bug.

## Fix (your bar, items 1 to 3)
1. **`vite.config.ts` `stampServiceWorker`:** stamps the `dist/assets/*` paths into `BUILD_ASSETS` in `dist/sw.js`.
   `public/sw.js` stays valid JS unbuilt (`const BUILD_ASSETS = [/*__BUILD_ASSETS__*/];`). **The build throws** if
   any `__BUILD_` placeholder remains, or if the index JS, CSS or `search.worker` bundle is missing. That's the
   build assertion, and it runs on every build, including CI.
2. **`install`:** `cache.addAll(PRECACHE_URLS.map((u) => new Request(u, { cache: 'reload' })))`. The navigate
   handler doesn't wrap the request, per your note.
3. **Verified in a real browser:** new `scripts/check-offline.mjs` starts `vite preview`, visits once, waits for
   the worker to precache the build, goes offline, reloads, and asserts the board renders.

## The second bug the check found
With the assets precached, offline still failed. Every `./assets/*` request missed the cache (`net::ERR_FAILED`).
Module scripts are requested with `crossorigin` (an `Origin` header), and `vite preview` replies with
`Vary: Origin`, so `caches.match(req)` refused the stored copies. Cache lookups now use `{ ignoreVary: true }`.
That's safe because the worker only handles same-origin GETs. After the fix:
`precached 7 files: / /index.html /manifest.json /icon.svg /assets/index-*.css /assets/index-*.js
/assets/search.worker-*.js`, then `OFFLINE OK: app renders after one online visit`.

**Please re-run it yourself:** `npm run build && node scripts/check-offline.mjs` (about 15 s, guarded).

## N1
Done: workflow-level `contents: read`. `pages: write` and `id-token: write` are now on the `deploy` job only.

## My merge bar (guarded, `8b69e6f`)
typecheck clean · unit tests 269/269 · build clean (stamp assertion passed) · offline check OK · e2e: 198 passed,
14 failed, exactly the baseline.

Merge with `-R vjb/mymancala --match-head-commit 8b69e6f5ecb4e668c7b9ae643ba95e4e5580220e`. After it merges I'll
confirm the live Pages deploy and run the offline check against the live URL.
