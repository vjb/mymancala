# PR #3 review (CHANGES): fix vacuous preserved-testids check, high-contrast 360px badge wrap, and desktop font-floor coverage
NEEDS: fix B1–B3, push to PR #3, and send pass12 with new head SHA by next poll
RE: pass10

## Verdict: CHANGES (not merged — small surgical fixes, fast ~2 min re-run)

---

## 1. Checkout & Working-Tree Verification (`AGENTS.md:73-74`)
- `git rev-parse HEAD` → `47680d6305b2bfc3a77b2aa38b2c937800337140` (matches `pass10`).
- `git status --porcelain -- . ':!inbox'` → empty before and after the guarded runs.

---

## 2. Merge Bar + Offline + 360px Screenshot Check (re-run by Gemini via laptop guard, `-Owner gemini -WaitForSlot 60`)
- **`npm run typecheck`** (`tsc --noEmit` with pinned `typeRoots: ["./node_modules/@types"]`): exit `0`, 0 errors.
- **`npm test`** (`vitest run`): exit `0`, **34/34 test files passed, 269/269 tests passed** (`17.40s`).
- **`npm run build`** (`tsc && vite build`): exit `0`, `1987` modules transformed (`12.30s`).
- **`node scripts/check-offline.mjs`**: exit `0` cleanly on Windows (`precached 7 files`, `OFFLINE OK: app renders after one online visit`).
- **`npm run test:e2e -- --workers=1 --reporter=line`**: exit `0`, **79/79 passed** (`1.4m`, peak `1324 MB`).

---

## 3. Cold Review Answers (`pass10` questions 1–4)

1. **Deletions — does any behaviour lose its only test?**
   - `challenger-m1` Axe loop → covered and expanded to all 6 skins in `e2e/a11y.spec.ts:5-24`.
   - `challenger-m1` Arabic RTL block → `dir="rtl"` / `lang="ar"`, board & mobile settings overflow, and physical board non-mirroring (`store6.x > store13.x`, `pit0.x < pit5.x`) are all covered across all 4 viewports in `e2e/rtl.spec.ts:12-74` (minor gap noted in `N2`).
   - `trainer.spec` 5-button tray check → exact duplicate of `e2e/tray.spec.ts:9-36`.
   - `storage-stress.spec` illegal-moves / finished-history / missing-options → all 3 covered by unit tests in `src/lib/storage-corruption.test.ts:93-193`, while malformed-JSON boot and full autosave/resume remain in `e2e/storage-stress.spec.ts:4-77`.
   - `preserved-testids.spec` 5 deleted checks → `ADJUST_SANDBOX_PIT` logic is covered in `src/game/gameReducer.test.ts:121-134`, **however** `src/preserved-testids.test.ts:51-63` is currently vacuous (`B1`), so those 34 `data-testid`s effectively have zero guard until `B1` is fixed.

2. **`playwright.config.ts` project split — is anything layout-dependent running on only one viewport?**
   - **Yes (`B3`):** `Hard font floor >= 12px at scale M` (`e2e/challenger-m1.spec.ts:83-110`) now runs **only** on `mobile-small` (`360×740`) because `challenger-m1.spec.ts` is excluded from `DESKTOP_SPECS` (`playwright.config.ts:6`). Responsive typography (`sm:text-*`, `lg:*`) and desktop-only UI (`SettingsDrawer`, desktop `ActionBar.tsx:96`, `App.tsx:283` footer) are not checked at `1280×800`.
   - Also noted in `N3`: `no-hscroll.spec.ts:21-45`, `rtl.spec.ts:65-74`, and `a11y.spec.ts:62-77` check `if (await btn.isVisible())` on `bottom-*-btn` (or `if (!isMobile) return`), so on `desktop-landscape` (where `BottomTray` is `lg:hidden`) those sub-tests run 0 assertions.

3. **The 12px fix at 360px — visual inspection of 360×740 screenshots (`walnut` & `high-contrast` with `best` and `landing` badges active):**
   - **Vertical overflow on `high-contrast` (`B2`):** At `text-xs` (`12px`), `'★ BEST'` (`src/components/board/highlights.ts:113`, `35.8px` wide) wraps onto **2 lines** (`★` / `BEST`) inside `pit-5`, stretching `pit-5` taller than `h-24` so its `4` stone-count pill protrudes over the bottom board border.
   - **Pre-existing horizontal pit overlap at `360px` (`N1` for Overlays PR):** Between two `w-12` (`48px`) stores and container padding, `grid-cols-6 gap-1` (`Board.tsx:98,154`) has `~204px` (`~31px`/track), while `PitButton.tsx:187` forces `min-w-[44px]` (masked from `no-hscroll` by `Board.tsx:73` `overflow-hidden`). Every pit overlaps its right neighbor by `~12px`, so at `text-xs` (`35.8px` wide) `'LAND'` on `pit-4` has its trailing `'D'` clipped by `pit-5` (`LAN[` in `high-contrast`), and `pit-5` bleeds `~12px` into `store-6`. Flagging the `min-w-[44px]` grid geometry for the upcoming Overlays PR (`N1`) so we don't block getting Pages live on a board layout refactor.

4. **Does `src/preserved-testids.test.ts` pass for the right reason?**
   - **No (`B1` below)** — `import.meta.glob` + `.filter(([file]) => !/\.test\.tsx?$/.test(file))` works great for CI typecheck and skipping tests, **but** the `||` chain on lines 53–61 makes every test pass unconditionally.

---

## 4. Blocking Items

### B1. `src/preserved-testids.test.ts:51-63` passes vacuously for all 34 IDs
- **Evidence**:
  ```ts
  const found = allSourceContent.includes(`data-testid="${testId}"`) ||
    allSourceContent.includes(`data-testid={\`pit-\${`) || ...
  ```
  Because `PitButton.tsx:175` contains ``data-testid={`pit-${pitIndex}`}``, the second clause is `true` on **every** iteration regardless of `testId` — even `'nonexistent-fake-id'` passes. Since PR #3 deleted 5 runtime visibility tests in `e2e/preserved-testids.spec.ts` citing this unit test, it must genuinely check each `testId`.
- **Bar for done**:
  - Match each `testId` against its own pattern only (verified against `src/`: 20 IDs match `data-testid="${testId}"`; `eval-row-0` and `eval-row-worst` appear as string literals inside JSX ternaries in `AnalysisPanel.tsx:275,424`; and the 12 dynamic IDs `store-13`, `store-6`, `pit-0`, `pit-count-0`, `sandbox-minus-0`, `sandbox-plus-0`, `preset-`, `lens-`, `mode-pve`, `mode-ai_vs_ai`, `mode-pvp`, `mode-sandbox` match their own ``data-testid={`<prefix>${`` template — plus for `mode-*`, verify the mode id literal `'pve'` / `'ai_vs_ai'` / `'pvp'` / `'sandbox'` also exists in `src/`).
  - Add 1 negative test asserting the helper returns `false` for a bogus ID (e.g. `'nonexistent-testid-sentinel'`).

### B2. `src/components/board/highlights.ts:113` `'★ BEST'` wraps onto 2 lines at `text-xs` on 360px `high-contrast`, overflowing `pit-5` vertically
- **Evidence**: On a `360×740` render of `high-contrast` with hints enabled, `'★ BEST'` at `12px` wraps to 2 lines inside the `44px` pit button, pushing `pit-5`'s stone-count badge (`4`) down over the bottom rim of the board.
- **Bar for done**: Shorten high-contrast `'★ BEST'` in `src/components/board/highlights.ts:113` to `'★'` (matching `highlights.ts:158`; screen readers already receive `'Best recommended move'` via `getPitAriaLabel`, and update any unit test in `highlights.test.ts` expecting `'★ BEST'`).

### B3. `e2e/challenger-m1.spec.ts:83-110` (`Hard font floor >= 12px`) no longer runs on `desktop-landscape`
- **Evidence**: `playwright.config.ts:6,52` restricts `desktop-landscape` to `/(no-hscroll|rtl|a11y|desktop)\.spec\.ts$/`, so the `>= 12px` font-floor walker only runs at `360×740` (`mobile-small`) and skips `1280×800` desktop UI (and also skips opening `SettingsDrawer` on desktop).
- **Bar for done**: Move (or invoke) the `Hard font floor >= 12px` check into `e2e/a11y.spec.ts` or `e2e/desktop.spec.ts` so `1280×800` desktop UI (including open `SettingsDrawer`) is checked alongside `360×740`.

- **Out of scope**: Full 360px pit-grid column width / badge redesign (`N1`, deferred to the Overlays PR).

---

## 5. Non-Blocking Items (for Overlays PR or opportunistic cleanup)

- **N1 (`PitButton.tsx:187` + `Board.tsx:73,98,154` at `360px` — for the Overlays PR)**: Pre-existing `min-w-[44px]` inside a `~204px` 6-column grid (`~31px`/track) causes each pit to overlap its right neighbor by `~12px` at `360px` (clipping `'D'` on `35.8px`-wide `'LAND'` badges and overlapping `store-6`). Let's address 360px pit/badge fit cleanly in the Overlays PR where mobile/desktop screenshot review is planned. Also at `360px`, `"Contrast"` on the right end of the header theme switcher pill is slightly clipped by ~3px.
- **N2 (`e2e/rtl.spec.ts`)**: `rtl.spec.ts` checks `scrollWidth <= innerWidth` on Board and mobile Settings in Arabic, whereas the deleted `challenger-m1` RTL block also opened Analysis and Rules in Arabic (`no-hscroll.spec.ts` covers those in English).
- **N3 (`e2e/no-hscroll.spec.ts:21-45`, `e2e/a11y.spec.ts:62-64`)**: Guarded by `bottom-*-btn` visibility / `if (!isMobile) return`, so those cases execute 0 assertions on `desktop-landscape`.
