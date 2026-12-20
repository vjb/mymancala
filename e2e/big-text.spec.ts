import { test, expect } from '@playwright/test';

// Playtest L5 (low vision): big mode + extra-large text at 360px broke the board (overlapping pits, clipped
// badges, header buttons off screen). The board must fit at every font scale.
for (const scale of ['L', 'XL'] as const) {
  test(`360px, big mode, ${scale} text: pits do not overlap and header controls stay on screen`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addInitScript((s) => {
      localStorage.setItem('mancala_big_mode', 'true');
      localStorage.setItem('mancala_font_scale', s);
      localStorage.setItem('mancala_theme', 'high-contrast');
    }, scale);
    await page.goto('/');
    await expect(page.locator('[data-testid="pit-0"]')).toBeVisible();

    for (const row of [[0, 1, 2, 3, 4, 5], [12, 11, 10, 9, 8, 7]]) {
      const boxes = await Promise.all(row.map((i) => page.locator(`[data-testid="pit-${i}"]`).boundingBox()));
      for (let i = 0; i < boxes.length - 1; i++) {
        expect(boxes[i]!.x + boxes[i]!.width, `pit ${row[i]} overlaps pit ${row[i + 1]}`).toBeLessThanOrEqual(boxes[i + 1]!.x + 0.5);
      }
    }
    for (const id of ['mode-coach', 'mode-just-play', 'reset-game-btn']) {
      const b = await page.locator(`[data-testid="${id}"]`).boundingBox();
      expect(b!.x + b!.width, `${id} is cut off`).toBeLessThanOrEqual(360);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    // The fixed bottom tray must not cover South's pit counts without scrolling (Gemini playtest L5).
    const count = await page.locator('[data-testid="pit-count-0"]').boundingBox();
    const tray = await page.locator('[data-testid="bottom-tray"]').boundingBox();
    expect(count!.y + count!.height, 'South counts hidden under the bottom tray').toBeLessThanOrEqual(tray!.y);
  });
}
