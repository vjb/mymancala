/**
 * Persona play-through driver (honest play: look before every decision).
 *   npx vite-node scripts/play.ts <persona> <outDir> <action> [action...]
 * persona: l1-phone (393x852 touch) | l1-desk (1440x900) | l5 (360x740 touch, contrast skin, big text)
 *          | l6 (390x844 touch, one hand)
 * actions: tap:<pit>  click:<data-testid>  text:<visible text>  wait:<ms>  shot:<name>  goto  reset
 * A persistent browser profile per persona keeps the game (the app autosaves) and the event log between runs,
 * so a game can be played one decision at a time. Serves dist/ (run `npm run build` first) on port 4175.
 * Prints the visible status line and pit counts after the run (a stand-in for the persona's eyes, disclosed).
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const [persona, outArg, ...actions] = process.argv.slice(2);
const OUT = resolve(outArg ?? '../mymancala-shots/play');
mkdirSync(OUT, { recursive: true });
const PORT = 4175;
const URL_BASE = `http://localhost:${PORT}/`;

const PERSONAS: Record<string, { viewport: { width: number; height: number }; touch: boolean; init: Record<string, string> }> = {
  'l1-phone': { viewport: { width: 393, height: 852 }, touch: true, init: {} },
  'l1-desk': { viewport: { width: 1440, height: 900 }, touch: false, init: {} },
  l5: { viewport: { width: 360, height: 740 }, touch: true, init: { mancala_theme: 'high-contrast', mancala_font_scale: 'L', mancala_big_mode: 'true', mancala_sound_enabled: 'false' } },
  l6: { viewport: { width: 390, height: 844 }, touch: true, init: { mancala_sound_enabled: 'false' } },
};
const p = PERSONAS[persona];
if (!p) { console.error(`unknown persona ${persona}`); process.exit(1); }

const viteBin = resolve('node_modules/vite/bin/vite.js');
const preview = spawn(process.execPath, [viteBin, 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(URL_BASE)).ok) break; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  const profile = resolve(`../mymancala-shots/.profiles/${persona}`);
  const ctx = await chromium.launchPersistentContext(profile, {
    viewport: p.viewport, isMobile: p.touch, hasTouch: p.touch, deviceScaleFactor: 2, serviceWorkers: 'block',
  });
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  await page.addInitScript((init: Record<string, string>) => {
    if (!localStorage.getItem('mancala_persona_init')) {
      for (const [k, v] of Object.entries(init)) localStorage.setItem(k, v);
      localStorage.setItem('mancala_persona_init', '1');
    }
  }, p.init);
  await page.goto(URL_BASE);
  await page.waitForLoadState('domcontentloaded');
  let n = 0;
  for (const a of actions) {
    const [cmd, ...rest] = a.split(':');
    const arg = rest.join(':');
    if (cmd === 'tap') {
      const loc = page.locator(`[data-testid="pit-${arg}"]`).first();
      if (p.touch) await loc.tap(); else await loc.click();
    } else if (cmd === 'click') await page.locator(`[data-testid="${arg}"]`).first().click();
    else if (cmd === 'text') await page.getByText(arg, { exact: false }).first().click();
    else if (cmd === 'wait') await page.waitForTimeout(Number(arg));
    else if (cmd === 'reset') { await page.evaluate(() => localStorage.clear()); await page.reload(); }
    else if (cmd === 'goto') await page.goto(URL_BASE);
    else if (cmd === 'shot') await page.screenshot({ path: join(OUT, `${String(++n).padStart(2, '0')}-${arg}.png`) });
    await page.waitForTimeout(150);
  }
  // What the persona would read: turn status, stores, pits (disclosed as a stand-in for eyes).
  const state = await page.evaluate(() => {
    const txt = (sel: string) => document.querySelector(sel)?.textContent?.trim() ?? '';
    // Pits show their count; stores show "P1" + count, so keep just the trailing number for stores.
    const pits = Array.from({ length: 14 }, (_, i) =>
      txt(`[data-testid="pit-count-${i}"]`) || (txt(`[data-testid="store-${i}"]`).match(/(\d+)\s*$/)?.[1] ?? ''));
    return { turn: txt('[data-testid="turn-indicator"]'), coach: txt('[data-testid="tutor-modal"]').slice(0, 220), pits };
  });
  console.log(JSON.stringify(state));
  await ctx.close();
} finally {
  preview.kill();
}
