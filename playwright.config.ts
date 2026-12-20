import { defineConfig } from '@playwright/test';

/** Specs about layout (no horizontal scroll, tray, RTL): worth running on every viewport. */
const LAYOUT_SPECS = /(no-hscroll|tray|rtl)\.spec\.ts$/;
/** Desktop: layout plus accessibility audits plus desktop-only behaviour. */
const DESKTOP_SPECS = /(no-hscroll|rtl|a11y|desktop)\.spec\.ts$/;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    storageState: './e2e/.storage-state.json',
  },
  // Lean tests (AGENTS.md): functional tests run once on a phone. Layout tests run on every viewport.
  // Desktop runs the layout/accessibility suites plus desktop.spec (header drawer, hover).
  projects: [
    {
      name: 'mobile-small',
      testIgnore: /desktop\.spec\.ts$/,
      use: {
        viewport: { width: 360, height: 740 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'mobile-iphone',
      testMatch: LAYOUT_SPECS,
      use: {
        viewport: { width: 393, height: 852 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'tablet-portrait',
      testMatch: LAYOUT_SPECS,
      use: {
        viewport: { width: 768, height: 1024 },
        hasTouch: true,
      },
    },
    {
      name: 'desktop-landscape',
      testMatch: DESKTOP_SPECS,
      use: {
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
