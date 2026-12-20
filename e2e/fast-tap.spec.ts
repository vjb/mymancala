import { test, expect } from '@playwright/test';

// Gemini's B1: a tap made while the coach is still analysing the new position must be judged on THAT position.
// The tap is queued (at most the coach budget) and then plays on the right board.
test('a fast second tap after a free turn plays on the new board', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('mancala_sow_speed', 'instant');
    localStorage.removeItem('mancala_game_v1');
  });
  await page.goto('/');
  await expect(page.locator('[data-testid="pit-2"]')).toBeEnabled();
  await page.waitForTimeout(800); // first analysis lands

  // Pit index 2 (4 stones) ends in the store: another turn. Then tap pit index 5 immediately.
  await page.locator('[data-testid="pit-2"]').click();
  await page.waitForTimeout(280); // just past the 250 ms tap debounce, well inside the coach's search
  await page.locator('[data-testid="pit-5"]').click();

  // The queued tap played on the new board: the saved game's history starts 2 (free turn), then 5.
  // (Checked via the autosave rather than pit counts, which the bot's own reply can change.)
  await page.waitForFunction(() => {
    try {
      const h = JSON.parse(localStorage.getItem('mancala_game_v1') || '{}').history || [];
      return h[0] === 2 && h[1] === 5;
    } catch { return false; }
  }, undefined, { timeout: 5000 });
});
