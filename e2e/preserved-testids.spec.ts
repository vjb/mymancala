import { test, expect } from '@playwright/test';

test.describe('Preserved data-testid Runtime Completeness E2E Suite', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
  });

  test('verifies tutor modal and coach testids on mistake', async ({ page }) => {
    const isMobile = page.viewportSize() ? page.viewportSize()!.width < 1024 : false;
    if (isMobile) {
      await page.locator('[data-testid="bottom-settings-btn"]').click();
    }
    await page.locator('[data-testid="preset-coach"]').click();

    if (isMobile) {
      await page.locator('[data-testid="bottom-board-btn"]').click();
    }

    // Wait for analysis to evaluate initial position
    await page.waitForTimeout(600);

    // Under the Matching House Rule the opening's clear blunder is pit index 5 (South Pit 6): it sows 4 stones onto
    // North's side with no free turn (engine: about -4.8 vs +1.1 for the best move).
    const blunder = page.locator('[data-testid="pit-5"]');
    await blunder.click();

    // Tutor modal should appear
    const tutorModal = page.locator('[data-testid="tutor-modal"]');
    await expect(tutorModal).toBeVisible();

    // Verify tutor action buttons
    await expect(page.locator('[data-testid="tutor-reconsider"]')).toBeVisible();
    await expect(page.locator('[data-testid="tutor-play-best"]')).toBeVisible();
    await expect(page.locator('[data-testid="tutor-confirm"]')).toBeVisible();

    // Reconsider should dismiss tutor modal
    await page.locator('[data-testid="tutor-reconsider"]').click();
    await expect(tutorModal).not.toBeVisible();
  });
});
