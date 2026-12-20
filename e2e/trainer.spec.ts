import { test, expect } from '@playwright/test';

test.describe('M2 Trainer & Exact Solver E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Set desktop-friendly viewport by default or let mobile override
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
  });

  test('Interactive Drills view is reachable via Analysis panel', async ({ page }) => {
    // If on mobile viewport, navigate to Analysis tab via bottom tray
    const analysisNavBtn = page.locator('[data-testid="bottom-analysis-btn"]');
    if (await analysisNavBtn.isVisible()) {
      await analysisNavBtn.click();
    }

    // Click Drills tab in Candidate Move Evaluations
    const drillsTab = page.locator('[data-testid="tab-drills"]');
    await expect(drillsTab).toBeVisible();
    await drillsTab.click();

    // House-rule games (the default) show the trainer in the Drills tab
    const drillView = page.locator('[data-testid="match-trainer"]');
    await expect(drillView).toBeVisible();

    // Switch back to Candidate Moves
    const movesTab = page.locator('[data-testid="tab-moves"]');
    await expect(movesTab).toBeVisible();
    await movesTab.click();

    await expect(drillView).not.toBeVisible();
  });

  test('Evaluation gauge renders truthfulness indicators', async ({ page }) => {
    const evalGauge = page.locator('[data-testid="eval-gauge"]');
    await expect(evalGauge).toBeVisible();

    // Phones start with the gauge collapsed (board first); expand it to check the label.
    const showBar = page.getByTitle('Expand advantage gauge');
    if (await showBar.isVisible()) await showBar.click();
    // Check advantage bar lead label
    const leadLabel = page.locator('[data-testid="eval-lead-label"]');
    await expect(leadLabel).toBeVisible();
  });

  test('Game Review modal displays 5-tier classification', async ({ page }) => {
    // Open review if review button is active or trigger 2 moves
    // Play move pit 0 to create game history
    const pit0 = page.locator('[data-testid="pit-0"]');
    await pit0.click();
    await page.waitForTimeout(500);

    const reviewBtn = page.locator('[data-testid="analysis-review-btn"]');
    if (await reviewBtn.isVisible()) {
      await reviewBtn.click();
      const modal = page.locator('[data-testid="game-review-modal"]');
      await expect(modal).toBeVisible();

      // Check 5-tier move quality labels
      await expect(modal.getByText('Best Move', { exact: true })).toBeVisible();
      await expect(modal.getByText('Good', { exact: true })).toBeVisible();
      await expect(modal.getByText('Inaccuracy', { exact: true })).toBeVisible();
      await expect(modal.getByText('Mistake', { exact: true })).toBeVisible();
      await expect(modal.getByText('Blunder', { exact: true })).toBeVisible();
    }
  });

  test('house-rule drill loop: due badge, no-hint drill, feedback', async ({ page }) => {
    // One mistake logged 20 minutes ago: past its 10-minute first review, so it is due now.
    await page.addInitScript(() => {
      const t = Date.now() - 20 * 60_000;
      const position = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
      localStorage.setItem('mancala_events_v1', JSON.stringify([
        { id: 'm1', t, device: 'e2e', v: 1, type: 'mistake_logged', position, turn: 0, played: 5, best: 2, regret: 5, exact: false, tags: ['missed_chain'] },
      ]));
    });
    await page.reload();
    await expect(page.locator('[data-testid="drills-due-badge"]')).toHaveText('1');

    await page.locator('[data-testid="bottom-analysis-btn"]').click();
    await page.locator('[data-testid="tab-drills"]').click();
    await expect(page.locator('[data-testid="leak-summary"]')).toContainText('Missed longer runs');
    const session = page.locator('[data-testid="drill-session"]');
    await expect(session).toBeVisible();

    // Answer with the blunder (South Pit 6): first a "try once more", then the reveal on the second miss.
    await session.locator('[data-testid="pit-5"]').click();
    await expect(page.locator('[data-testid="drill-prompt"]')).toContainText('Try once more', { timeout: 5000 });
    await session.locator('[data-testid="pit-5"]').click();
    await expect(page.locator('[data-testid="drill-feedback"]')).toContainText('Best was', { timeout: 5000 });
  });
});
