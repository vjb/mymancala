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

    // Pit 0 is a mistake/blunder in Kalah (pit 2 is best with free turn)
    const pit0 = page.locator('[data-testid="pit-0"]');
    await pit0.click();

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
