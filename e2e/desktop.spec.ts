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
});
