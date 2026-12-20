import { test, expect } from '@playwright/test';

// Desktop-only behaviour. Settings logic itself is tested once on the phone project; here we check that on a
// wide screen everything in Settings is reachable through the header drawer (the bottom tray is hidden).
test.describe('Desktop settings drawer', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('[data-testid="bottom-tray"]')).toBeHidden();
  });

  test('header button opens the drawer with presets, and Escape closes it', async ({ page }) => {
    await page.locator('[data-testid="header-settings-btn"]').click();
    const drawer = page.getByRole('dialog', { name: /Game Settings/i });
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('[data-testid="preset-coach"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
  });

  test('tutorial, diagnostics and Erase My Data are reachable from the drawer', async ({ page }) => {
    await page.locator('[data-testid="header-settings-btn"]').click();
    const drawer = page.getByRole('dialog', { name: /Game Settings/i });
    await expect(drawer.getByRole('button', { name: /Erase My Data/i })).toBeVisible();
    await expect(drawer.locator('[data-testid="open-diagnostics-btn"]')).toBeVisible();
    await drawer.locator('[data-testid="settings-tutorial-btn"]').click();
    await expect(page.locator('[aria-labelledby="tutorial-step-title"]')).toBeVisible();
  });

  test('text is at least 12px on desktop, on the board and inside the open drawer', async ({ page }) => {
    const smallText = () =>
      page.evaluate(() => {
        const issues: { text: string; size: number }[] = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
          const el = node.parentElement;
          const text = node.textContent?.trim();
          if (!el || !text) continue;
          const st = getComputedStyle(el);
          if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0' || el.getClientRects().length === 0) continue;
          const size = parseFloat(st.fontSize);
          if (size < 11.95) issues.push({ text: text.slice(0, 30), size });
        }
        return issues;
      });
    expect(await smallText(), 'board view').toEqual([]);
    await page.locator('[data-testid="header-settings-btn"]').click();
    await expect(page.getByRole('dialog', { name: /Game Settings/i })).toBeVisible();
    expect(await smallText(), 'settings drawer').toEqual([]);
  });

  test('the drill board fits its panel: no overlapping pits at 1280px (Gemini B1)', async ({ page }) => {
    await page.addInitScript(() => {
      const t = Date.now() - 20 * 60_000;
      localStorage.setItem('mancala_events_v1', JSON.stringify([
        { id: 'm1', t, device: 'e2e', v: 1, type: 'mistake_logged', position: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0],
          turn: 0, played: 5, best: 2, regret: 5, exact: false, tags: ['missed_chain'] },
      ]));
    });
    await page.reload();
    await page.locator('[data-testid="tab-drills"]').first().click();
    const session = page.locator('[data-testid="drill-session"]');
    await expect(session).toBeVisible();
    const rect = (sel: string) => session.locator(sel).boundingBox();
    const pits = await Promise.all([0, 1, 2, 3, 4, 5].map((i) => rect(`[data-testid="pit-${i}"]`)));
    for (let i = 0; i < 5; i++) expect(pits[i]!.x + pits[i]!.width).toBeLessThanOrEqual(pits[i + 1]!.x + 0.5);
    const store = await rect('[data-testid="store-6"]');
    expect(pits[5]!.x + pits[5]!.width).toBeLessThanOrEqual(store!.x + 0.5);
  });
});
