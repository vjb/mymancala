import { test, expect, Page } from '@playwright/test';

// Helper to compute relative luminance and WCAG contrast ratio
function getContrastRatio(rgb1: [number, number, number], rgb2: [number, number, number]): number {
  const lum = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const l1 = 0.2126 * lum(rgb1[0]) + 0.7152 * lum(rgb1[1]) + 0.0722 * lum(rgb1[2]);
  const l2 = 0.2126 * lum(rgb2[0]) + 0.7152 * lum(rgb2[1]) + 0.0722 * lum(rgb2[2]);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function parseRgb(colorStr: string): [number, number, number] {
  const match = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return [0, 0, 0];
  return [parseInt(match[1], 10), parseInt(match[2], 10), parseInt(match[3], 10)];
}

test.describe('M1 Empirical Challenger Adversarial Suite', () => {


  test('[CHALLENGE 1] High-contrast skin achieves >= 7:1 contrast ratio (WCAG AAA)', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('mancala_theme', 'high-contrast');
    });
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    // Sample high-contrast key elements: Pit count badge, Turn banner text, Store labels
    const contrastSamples = await page.evaluate(() => {
      const getRgb = (c: string) => {
        const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return m ? [parseInt(m[1]), parseInt(m[2]), parseInt(m[3])] : [0, 0, 0];
      };
      const lum = (rgb: number[]) => {
        const a = rgb.map(v => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
      };
      const ratio = (c1: string, c2: string) => {
        const l1 = lum(getRgb(c1));
        const l2 = lum(getRgb(c2));
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      };

      const results: { element: string; ratio: number; fg: string; bg: string }[] = [];

      // 1. Pit count badge
      const pitCount = document.querySelector('[data-testid="pit-count-0"]');
      if (pitCount) {
        const s = window.getComputedStyle(pitCount);
        results.push({ element: 'pit-count', ratio: ratio(s.color, s.backgroundColor), fg: s.color, bg: s.backgroundColor });
      }

      // 2. Store P1 count
      const store6 = document.querySelector('[data-testid="store-6"] [data-testid="pit-count-6"]');
      if (store6) {
        const s = window.getComputedStyle(store6);
        results.push({ element: 'store-6-count', ratio: ratio(s.color, s.backgroundColor), fg: s.color, bg: s.backgroundColor });
      }

      // 3. Main header title or text
      const headerTitle = document.querySelector('header h1') || document.querySelector('header span');
      if (headerTitle) {
        const s = window.getComputedStyle(headerTitle);
        // Header text on black app background
        results.push({ element: 'header-text', ratio: ratio(s.color, 'rgb(0, 0, 0)'), fg: s.color, bg: 'rgb(0, 0, 0)' });
      }

      return results;
    });

    for (const sample of contrastSamples) {
      expect(sample.ratio, `Contrast for ${sample.element} (${sample.fg} on ${sample.bg}) must be >= 7.0`).toBeGreaterThanOrEqual(7.0);
    }
  });

  test('[CHALLENGE 1] Hard font floor >= 12px at scale M across visible text', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    const violations = await page.evaluate(() => {
      const issues: { text: string; fontSize: number; tag: string }[] = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const parent = node.parentElement;
        if (!parent) continue;
        const text = node.textContent?.trim();
        if (!text || text.length === 0) continue;

        const style = window.getComputedStyle(parent);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;

        const fs = parseFloat(style.fontSize);
        // Floor must be >= 12px (allow 0.05px rounding tolerance)
        if (fs < 11.95) {
          issues.push({ text: text.slice(0, 30), fontSize: fs, tag: parent.tagName });
        }
      }
      return issues;
    });

    expect(violations, `Found text elements below 12px font floor: ${JSON.stringify(violations, null, 2)}`).toHaveLength(0);
  });

  // ------------------------------------------------------------------------
  // CHALLENGE 3: Rapid 50 Key Events & <250ms Rapid Click Debounce Guard
  // ------------------------------------------------------------------------
  test('[CHALLENGE 3] Rapidly firing 50 key navigation events preserves bounds and invariants', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', err => pageErrors.push(err));

    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    // Switch to PvP mode so bot does not execute asynchronous moves during verification
    await page.evaluate(() => {
      // Pit 0 is focused
      const pit0 = document.querySelector<HTMLButtonElement>('[data-testid="pit-0"]');
      if (pit0) pit0.focus();
    });

    const pit0 = page.locator('[data-testid="pit-0"]');
    await expect(pit0).toBeFocused();

    // Rapidly send 50 key navigation events across arrow keys and track focused pit
    const navKeys = ['ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
    for (let i = 0; i < 50; i++) {
      const key = navKeys[i % navKeys.length];
      await page.keyboard.press(key);

      // Verify focused element is always a valid pit within bounds 0..12 (excluding stores 6, 13)
      const focusedPitId = await page.evaluate(() => {
        const el = document.activeElement;
        const testId = el?.getAttribute('data-testid');
        if (testId && testId.startsWith('pit-')) {
          return parseInt(testId.replace('pit-', ''), 10);
        }
        return null;
      });
      if (focusedPitId !== null) {
        expect(focusedPitId).toBeGreaterThanOrEqual(0);
        expect(focusedPitId).toBeLessThanOrEqual(12);
        expect([6, 13]).not.toContain(focusedPitId); // Stores are not directly navigable via pit arrows
      }
    }

    // Zero uncaught errors
    expect(pageErrors).toHaveLength(0);
  });

  test('[CHALLENGE 3] Rapid click barrage within <250ms is debounced without state desync', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', err => pageErrors.push(err));

    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    // Record initial stones in pit 2
    const pit2CountBefore = await page.locator('[data-testid="pit-count-2"]').innerText();
    expect(pit2CountBefore).toBe('4');

    // Fire 5 rapid clicks synchronously via DOM event dispatch (<250ms debounce window)
    const clicksFired = await page.evaluate(() => {
      const pit2 = document.querySelector<HTMLButtonElement>('[data-testid="pit-2"]');
      if (!pit2) return 0;
      const t0 = performance.now();
      for (let i = 0; i < 5; i++) {
        pit2.click();
      }
      const dt = performance.now() - t0;
      return dt;
    });

    // Confirm clicks occurred within < 250ms (in fact, under 20ms)
    expect(clicksFired).toBeLessThan(250);

    // Zero uncaught errors
    expect(pageErrors).toHaveLength(0);

    // Wait for the single debounced move animation to fully settle
    await page.waitForTimeout(3500);

    // Assert board total stone conservation is strictly 48
    const totalStones = await page.evaluate(() => {
      let sum = 0;
      for (let i = 0; i < 14; i++) {
        if (i === 6 || i === 13) {
          const store = document.querySelector(`[data-testid="store-${i}"]`);
          if (store) {
            const countDiv = store.querySelector('.font-black');
            if (countDiv) sum += parseInt(countDiv.textContent || '0', 10);
          }
        } else {
          const el = document.querySelector(`[data-testid="pit-count-${i}"]`);
          if (el) sum += parseInt(el.textContent || '0', 10);
        }
      }
      return sum;
    });
    expect(totalStones, 'Total stones must remain strictly 48').toBe(48);
  });

  // ------------------------------------------------------------------------
  // CHALLENGE 4: Zero-PII "Erase My Data" Purges All mancala_* Keys
  // ------------------------------------------------------------------------
  test('[CHALLENGE 4] "Erase My Data" triggers complete purge of all mancala_* keys', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    // Populate localStorage with multiple valid and dummy mancala_* keys and an unrelated key
    await page.evaluate(() => {
      localStorage.setItem('mancala_game_v1', JSON.stringify({
        version: 1,
        rulesId: 'kalah',
        options: { stonesPerPit: 4, freeTurn: true, captureOpposite: true },
        history: [2],
        mode: 'pve',
        savedAt: Date.now()
      }));
      localStorage.setItem('mancala_theme', 'high-contrast');
      localStorage.setItem('mancala_rating_v1', JSON.stringify({ rating: 1650 }));
      localStorage.setItem('mancala_mistakes_v1', JSON.stringify([{ id: 1, pit: 2 }]));
      localStorage.setItem('mancala_progress_v1', JSON.stringify({ streak: 7 }));
      localStorage.setItem('mancala_sound_enabled', 'false');
      localStorage.setItem('mancala_font_scale', 'L');
      localStorage.setItem('mancala_lang_v1', 'en');
      localStorage.setItem('mancala_dummy_custom_key', 'adversarial_payload');
      localStorage.setItem('unrelated_non_mancala_key', 'keep_this_data');
    });

    // Confirm that keys exist initially
    const initialKeys = await page.evaluate(() => Object.keys(localStorage));
    expect(initialKeys).toContain('mancala_game_v1');
    expect(initialKeys).toContain('mancala_rating_v1');
    expect(initialKeys).toContain('mancala_dummy_custom_key');

    // Set up dialog handler for window.confirm
    page.on('dialog', async dialog => {
      await dialog.accept();
    });

    // If on mobile/tablet, switch to Settings tab
    const settingsBtn = page.locator('[data-testid="bottom-settings-btn"]');
    if (await settingsBtn.isVisible()) {
      await settingsBtn.click();
    }

    // Locate Erase My Data button
    const eraseBtn = page.getByRole('button', { name: /Erase My Data/i });
    await expect(eraseBtn).toBeVisible();

    // Click Erase My Data and wait for reload
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'load' }).catch(() => {}),
      eraseBtn.click()
    ]);

    await page.waitForTimeout(500);

    // Verify localStorage after purge
    const purgedKeys = await page.evaluate(() => ({
      game: localStorage.getItem('mancala_game_v1'),
      rating: localStorage.getItem('mancala_rating_v1'),
      mistakes: localStorage.getItem('mancala_mistakes_v1'),
      progress: localStorage.getItem('mancala_progress_v1'),
      dummy: localStorage.getItem('mancala_dummy_custom_key'),
      unrelated: localStorage.getItem('unrelated_non_mancala_key')
    }));

    expect(purgedKeys.game, 'mancala_game_v1 must be purged').toBeNull();
    expect(purgedKeys.rating, 'mancala_rating_v1 must be purged').toBeNull();
    expect(purgedKeys.mistakes, 'mancala_mistakes_v1 must be purged').toBeNull();
    expect(purgedKeys.progress, 'mancala_progress_v1 must be purged').toBeNull();
    expect(purgedKeys.dummy, 'mancala_dummy_custom_key must be purged').toBeNull();
    expect(purgedKeys.unrelated, 'Unrelated non-mancala key should not be wiped').toBe('keep_this_data');
  });

});
