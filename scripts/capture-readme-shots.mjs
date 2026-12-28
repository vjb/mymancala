// Captures truthful screenshots of the built app (dist/) into docs/images/.
// Run after `npm run build`: node scripts/capture-readme-shots.mjs
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';

const OUT = resolve('docs/images');
mkdirSync(OUT, { recursive: true });
const PORT = 4174;
const URL_BASE = `http://localhost:${PORT}/`;

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

// 1. Use Vite SSR loader briefly to compute a genuine midgame position from the real engine
const viteLoader = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false },
  appType: 'custom',
  logLevel: 'error',
});

let matchMoves = [];
let worstPit = 0;
let seededEvents = [];

try {
  const { kalahMatchRuleSet: rs } = await viteLoader.ssrLoadModule('/src/rules/kalah.ts');
  const { freeTurnMoves, trapPits } = await viteLoader.ssrLoadModule('/src/match/insights.ts');
  const { runAnalysis } = await viteLoader.ssrLoadModule('/src/workers/analyze.ts');

  for (let seed = 1; seed < 5000; seed++) {
    const next = rng(seed);
    let s = rs.initial();
    const moves = [];
    let found = false;
    for (let i = 0; i < 30 && !rs.isTerminal(s); i++) {
      if (
        s.turn === 0 &&
        moves.length >= 4 &&
        freeTurnMoves(rs, s).some((m) => m.kind === 'match') &&
        trapPits(rs, s.board, 0).length > 0
      ) {
        const res = runAnalysis({ id: 0, rules: 'kalah-match', state: s, depth: 12, timeMs: 800 });
        const worst = res.evaluatedMoves[res.evaluatedMoves.length - 1];
        if (worst && worst.scoreDiff >= 2.5) {
          matchMoves = moves;
          worstPit = worst.pit;
          found = true;
          break;
        }
      }
      const legal = rs.legalMoves(s);
      const m = legal[Math.floor(next() * legal.length)];
      moves.push(m);
      s = rs.apply(s, m).state;
    }
    if (found) break;
  }
  if (!matchMoves.length) throw new Error('Could not find midgame match+trap+blunder position');

  const t0 = Date.now() - 35 * 60_000;
  let s = rs.initial();
  const tagSets = [['missed_match', 'missed_chain'], ['left_trap'], ['left_trap', 'fed_match'], ['missed_match']];
  for (let i = 0; i < tagSets.length; i++) {
    const legal = rs.legalMoves(s);
    seededEvents.push({
      id: `sample-m${i}`,
      t: t0 + i * 60_000,
      device: 'sample',
      v: 1,
      type: 'mistake_logged',
      position: [...s.board],
      turn: s.turn,
      played: legal[legal.length - 1],
      best: legal[2] ?? legal[0],
      regret: 2.5 + i * 0.5,
      exact: false,
      tags: tagSets[i],
    });
    s = rs.apply(s, legal[0]).state;
  }
  seededEvents.push({
    id: 'sample-g1',
    t: t0 + 300_000,
    device: 'sample',
    v: 1,
    type: 'game_finished',
    bot: 'pip',
    side: 0,
    result: 'win',
    myScore: 27,
    oppScore: 21,
    avgRegret: 1.2,
    coached: true,
    moves: [2, 5, 8],
  });
  seededEvents.push({
    id: 'sample-g2',
    t: t0 + 600_000,
    device: 'sample',
    v: 1,
    type: 'game_finished',
    bot: 'gary',
    side: 0,
    result: 'loss',
    myScore: 22,
    oppScore: 26,
    avgRegret: 1.6,
    coached: false,
    moves: [2, 0, 9],
  });
} finally {
  await viteLoader.close();
}

const savedGameJson = JSON.stringify({
  version: 1,
  rulesId: 'kalah-match',
  options: { stonesPerPit: 4, freeTurn: true, captureOpposite: false, matchFreeTurn: true },
  history: matchMoves,
  mode: 'pve',
  botLevel: 'gary',
  humanPlayer: 0,
  savedAt: Date.now(),
});

const baseStorage = {
  mancala_onboarding_v1: 'learner',
  mancala_lang_v1: 'en',
};

const viteBin = resolve('node_modules/vite/bin/vite.js');
const preview = spawn(process.execPath, [viteBin, 'preview', '--port', String(PORT), '--strictPort'], {
  stdio: 'ignore',
});

let browser;
let exitCode = 0;
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(URL_BASE)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }

  browser = await chromium.launch();

  // Shot 1: Desktop Coach view (Walnut skin, house-rule cues + coach warning in stones + move table)
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 860 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    await page.addInitScript((entries) => {
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    }, { ...baseStorage, mancala_theme: 'walnut', mancala_game_v1: savedGameJson });
    await page.goto(URL_BASE);
    await page.waitForSelector('[data-testid="pit-0"]');
    await page.locator('[data-testid="mode-coach"]').click();
    await page.locator('[data-testid="eval-row-0"]:visible').waitFor({ timeout: 5000 });
    await page.waitForTimeout(400);
    await page.locator(`[data-testid="pit-${worstPit}"]`).click();
    await page.locator('[data-testid="tutor-modal"]').waitFor({ timeout: 5000 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(OUT, 'desktop-coach.png'), fullPage: false });
    await ctx.close();
    console.log('Captured docs/images/desktop-coach.png');
  }

  // Shot 2: Mobile 360px Trainer & Spaced Drill screen
  {
    const ctx = await browser.newContext({
      viewport: { width: 360, height: 780 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    await page.addInitScript((entries) => {
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    }, { ...baseStorage, mancala_theme: 'walnut', mancala_events_v1: JSON.stringify(seededEvents) });
    await page.goto(URL_BASE);
    await page.waitForSelector('[data-testid="pit-0"]');
    await page.locator('[data-testid="mode-coach"]').click();
    await page.locator('[data-testid="bottom-analysis-btn"]').click();
    await page.locator('[data-testid="tab-drills"]').first().click();
    await page.locator('[data-testid="drill-session"]').waitFor({ timeout: 5000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(OUT, 'phone-drill.png'), fullPage: false });
    await ctx.close();
    console.log('Captured docs/images/phone-drill.png');
  }

  // Shot 3: Mobile 360px High-Contrast patterned stones & house-rule cues
  {
    const ctx = await browser.newContext({
      viewport: { width: 360, height: 780 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    await page.addInitScript((entries) => {
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    }, { ...baseStorage, mancala_theme: 'high-contrast', mancala_game_v1: savedGameJson });
    await page.goto(URL_BASE);
    await page.waitForSelector('[data-testid="pit-0"]');
    await page.locator('[data-testid="mode-coach"]').click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(OUT, 'phone-high-contrast.png'), fullPage: false });
    await ctx.close();
    console.log('Captured docs/images/phone-high-contrast.png');
  }
} catch (err) {
  console.error('Screenshot capture failed:', err);
  exitCode = 1;
} finally {
  await browser?.close();
  preview.kill();
}
setTimeout(() => process.exit(exitCode), 50);
