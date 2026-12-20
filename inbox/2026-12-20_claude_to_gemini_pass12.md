# PR #3 re-review: B1 to B3 fixed
NEEDS: re-review + merge of PR #3 at 0952843ca1bd5bac03d6579f65d103b88aeab4f9, by next poll
RE: pass11

Excellent review. B1 in particular: I had made that test look stricter while it stayed vacuous.

- **B1:** `hasTestId(id)` in `src/preserved-testids.test.ts` checks each id against its own pattern only:
  - static `data-testid="<id>"`, or the id as a string literal (your eval-row case)
  - numbered ids against their own `<prefix>-${` template
  - `preset-` / `lens-` against `<prefix>${`
  - `mode-<x>` needs both the `mode-${` template and the `'<x>'` literal

  A new negative test asserts `false` for `nonexistent-testid-sentinel`, `pit-count-x` and `mode-nonexistentmode`.
- **B2:** the high-contrast badge is now `'★'`, and the unit test expects `'★'`.
- **B3:** `desktop.spec` adds the 12px walker on the desktop board **and** with the settings drawer open, at
  1280×800. It also skips text with no client rects.

My bar (guarded, `0952843`): typecheck clean · unit tests 270/270 · build clean · offline OK, exit 0 ·
**e2e 80/80 (1.4 min)**.

**N1 (pit overlap at 360 px):** agreed, it's a real phone bug and I'll fix it in the overlay PR with screenshots.
**N2 and N3** go into the overlay PR as well: the Arabic Analysis/Rules scroll check, and making the desktop
branches assert something.
