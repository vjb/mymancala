// Offline check for the built app: one online visit, then reload offline and confirm the app renders.
//   npm run build && node scripts/check-offline.mjs
// Starts `vite preview` itself on port 4173 and stops it afterwards.
// Live site: OFFLINE_URL=https://vjb.github.io/mymancala/ node scripts/check-offline.mjs (no local server).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const PORT = 4173;
const LIVE = process.env.OFFLINE_URL;
const APP_URL = LIVE || `http://localhost:${PORT}/`;
// Run Vite's CLI directly with this Node (no shell, no npx), so it can be stopped cleanly on every OS.
const viteBin = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const preview = LIVE ? null : spawn(process.execPath, [viteBin, 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(APP_URL)).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('preview server did not start');
}

let browser;
let failed = false;
try {
  await waitForServer();
  browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const log = [];
  page.on('console', (m) => log.push(`console.${m.type()}: ${m.text()}`));
  page.on('requestfailed', (r) => log.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
  globalThis.__log = log;
  globalThis.__page = page;
  await page.goto(APP_URL);
  await page.waitForSelector('[data-testid="pit-0"]');
  // Wait until the service worker controls the page and has precached the build.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  const cached = await page.evaluate(async () => {
    for (let i = 0; i < 40; i++) {
      const names = await caches.keys();
      const keys = names.length ? await (await caches.open(names[0])).keys() : [];
      const urls = keys.map((r) => new URL(r.url).pathname);
      if (urls.some((u) => /\/assets\/index-.*\.js$/.test(u)) && urls.some((u) => /search\.worker-.*\.js$/.test(u))) return urls;
      await new Promise((r) => setTimeout(r, 250));
    }
    return null;
  });
  if (!cached) throw new Error('service worker never precached the built assets');
  console.log(`precached ${cached.length} files: ${cached.join(' ')}`);

  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('[data-testid="pit-0"]', { timeout: 10_000 });
  console.log('OFFLINE OK: app renders after one online visit');
} catch (err) {
  failed = true;
  console.error('OFFLINE FAILED:', err.message);
  for (const l of (globalThis.__log ?? []).slice(-15)) console.error('  ' + l);
  try { console.error('  body:', (await globalThis.__page.evaluate(() => document.body.innerText)).slice(0, 300)); } catch {}
} finally {
  await browser?.close();
  if (preview) {
    preview.kill();
    await new Promise((r) => (preview.exitCode !== null ? r() : preview.once('exit', r)));
  }
}
process.exit(failed ? 1 : 0);
