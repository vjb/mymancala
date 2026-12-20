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

  // Pit 5 had 5 stones after the first move; once the queued tap plays it is empty and North pit 10 has 5.
  await expect(page.locator('[data-testid="pit-count-5"]')).toHaveText('0', { timeout: 5000 });
  await expect(page.locator('[data-testid="pit-count-10"]')).toHaveText('5');
  await expect(page.locator('[data-testid="pit-count-6"], [data-testid="store-6"]').first()).toBeVisible();
});
