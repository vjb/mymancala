/**
 * UI screenshot set for review (AGENTS.md: visual PRs attach phone + desktop sets).
 *   npm run build && npx vite-node scripts/screenshots.ts <outDir>
 * Serves dist/ with `vite preview`, finds real positions with the engine (a match available, a trap, a coach
 * warning), seeds the saved game / event log, and captures each state at 360x740, 393x852 and 1440x900, plus a
 * contact sheet (contact.html + contact.png).
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, Page } from '@playwright/test';
import { kalahMatchRuleSet as rs } from '../src/rules/kalah';
import { freeTurnMoves, trapPits } from '../src/match/insights';
import { runAnalysis } from '../src/workers/analyze';
import { GameState } from '../src/rules/types';

const OUT = resolve(process.argv[2] ?? '../mymancala-shots/latest');
mkdirSync(OUT, { recursive: true });
const PORT = 4174;
const URL_BASE = `http://localhost:${PORT}/`;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** A move list (South human vs North) reaching a South-to-move position that satisfies `want`. */
function findPosition(want: (s: GameState) => boolean, maxPlies = 30): number[] {
  for (let seed = 1; seed < 5000; seed++) {
    const next = rng(seed);
    let s = rs.initial();
    const moves: number[] = [];
    for (let i = 0; i < maxPlies && !rs.isTerminal(s); i++) {
      if (s.turn === 0 && moves.length >= 4 && want(s)) return moves;
      const legal = rs.legalMoves(s);
      const m = legal[Math.floor(next() * legal.length)];
      moves.push(m);
      s = rs.apply(s, m).state;
    }
  }
  throw new Error('no position found');
}

const matchMoves = findPosition((s) => freeTurnMoves(rs, s).some((m) => m.kind === 'match') && trapPits(rs, s.board, 0).length > 0);

const savedGame = (history: number[]) =>
  JSON.stringify({
    version: 1, rulesId: 'kalah-match', options: { stonesPerPit: 4, freeTurn: true, captureOpposite: false, matchFreeTurn: true },
    history, mode: 'pve', botLevel: 'gary', humanPlayer: 0, savedAt: Date.now(),
  });

/** A small event log so the trainer screens show real data. */
function seededEvents(): unknown[] {
  const t0 = Date.now() - 3 * 3600_000;
  let s = rs.initial();
  const ev: unknown[] = [];
  const tags = [['left_trap'], ['missed_match', 'missed_chain'], ['left_trap', 'fed_match'], ['missed_match'], ['left_trap']];
  for (let i = 0; i < tags.length; i++) {
    const legal = rs.legalMoves(s);
    ev.push({ id: `m${i}`, t: t0 + i * 60_000, device: 'shots', v: 1, type: 'mistake_logged', position: [...s.board], turn: s.turn,
      played: legal[0], best: legal[legal.length - 1], regret: 2 + i, exact: false, tags: tags[i] });
    s = rs.apply(s, legal[legal.length - 1]).state;
    if (rs.isTerminal(s)) s = rs.initial();
  }
  ev.push({ id: 'g1', t: t0 + 600_000, device: 'shots', v: 1, type: 'game_finished', bot: 'gary', side: 0, result: 'loss', myScore: 21, oppScore: 27, avgRegret: 1.8, moves: [] });
  ev.push({ id: 'g2', t: t0 + 900_000, device: 'shots', v: 1, type: 'game_finished', bot: 'gary', side: 0, result: 'win', myScore: 26, oppScore: 22, avgRegret: 1.1, moves: [] });
  return ev;
}

interface Shot { name: string; setup: (page: Page, mobile: boolean) => Promise<void>; local?: Record<string, string> }

const base = { mancala_onboarding_v1: 'learner', mancala_lang_v1: 'en' };

async function openTab(page: Page, mobile: boolean, tab: 'analysis' | 'settings') {
  if (mobile) await page.locator(`[data-testid="bottom-${tab}-btn"]`).click();
  else if (tab === 'settings') await page.locator('[data-testid="header-settings-btn"]').click();
}

async function resume(page: Page) {
  const cont = page.getByRole('button', { name: /Continue Game/i });
  if (await cont.isVisible().catch(() => false)) await cont.click();
  await page.waitForTimeout(600);
}

const SHOTS: Shot[] = [
  { name: '01-start', setup: async () => {} },
  { name: '02-match-position', local: { mancala_game_v1: savedGame(matchMoves) }, setup: async (p) => resume(p) },
  {
    name: '03-preview-match-move',
    local: { mancala_game_v1: savedGame(matchMoves) },
    setup: async (p) => {
      await resume(p);
      let s = rs.initial();
      for (const m of matchMoves) s = rs.apply(s, m).state;
      const pit = freeTurnMoves(rs, s).find((m) => m.kind === 'match')!.pit;
      await p.locator(`[data-testid="pit-${pit}"]`).hover();
      await p.waitForTimeout(300);
    },
  },
  {
    name: '04-coach-warning',
    local: { mancala_game_v1: savedGame(matchMoves) },
    setup: async (p) => {
      await resume(p);
      let s = rs.initial();
      for (const m of matchMoves) s = rs.apply(s, m).state;
      // Tap the engine's clearest blunder here (largest regret), after the coach's analysis has landed.
      const res = runAnalysis({ id: 0, rules: 'kalah-match', state: s, depth: 24, timeMs: 1500 });
      const worst = res.evaluatedMoves[res.evaluatedMoves.length - 1];
      if (worst.scoreDiff < 2.5) throw new Error(`no clear blunder in this position (worst ${worst.scoreDiff})`);
      await p.waitForTimeout(1200);
      await p.locator(`[data-testid="pit-${worst.pit}"]`).click();
      await p.locator('[data-testid="tutor-modal"]').waitFor({ timeout: 4000 });
    },
  },
  {
    name: '05-trainer',
    local: { mancala_events_v1: JSON.stringify(seededEvents()) },
    setup: async (p, mobile) => {
      await openTab(p, mobile, 'analysis');
      await p.locator('[data-testid="tab-drills"]').first().click();
      await p.waitForTimeout(400);
    },
  },
  { name: '06-settings-sync', setup: async (p, mobile) => { await openTab(p, mobile, 'settings'); await p.locator('[data-testid="sync-settings"]').scrollIntoViewIfNeeded(); } },
  { name: '07-just-play', setup: async (p) => { await p.locator('[data-testid="mode-just-play"]').click(); await p.waitForTimeout(300); } },
  { name: '08-high-contrast', local: { mancala_theme: 'high-contrast', mancala_game_v1: savedGame(matchMoves) }, setup: async (p) => resume(p) },
];

const VIEWPORTS = [
  { tag: 'phone360', width: 360, height: 740, mobile: true },
  { tag: 'phone393', width: 393, height: 852, mobile: true },
  { tag: 'desk1440', width: 1440, height: 900, mobile: false },
];

const viteBin = resolve('node_modules/vite/bin/vite.js');
const preview = spawn(process.execPath, [viteBin, 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const files: { vp: string; name: string; file: string; ok: boolean; note?: string }[] = [];
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(URL_BASE)).ok) break; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  const browser = await chromium.launch();
  for (const vp of VIEWPORTS) {
    for (const shot of SHOTS) {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile, deviceScaleFactor: 2,
        serviceWorkers: 'block',
      });
      const page = await ctx.newPage();
      await page.addInitScript((entries: Record<string, string>) => {
        for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
      }, { ...base, ...(shot.local ?? {}) });
      await page.goto(URL_BASE);
      await page.waitForSelector('[data-testid="pit-0"]');
      let ok = true, note: string | undefined;
      try {
        // Every shot starts in Coach mode so the training cues are visible (Just Play switches it off itself).
        await page.locator('[data-testid="mode-coach"]').click({ timeout: 3000 });
        await shot.setup(page, vp.mobile);
      } catch (e) { ok = false; note = (e as Error).message.split('\n')[0]; }
      await page.waitForTimeout(250);
      // Full-page shots: let the fixed bottom tray sit at the end instead of floating mid-page.
      await page.addStyleTag({ content: '[data-testid="bottom-tray"]{position:static!important}' });
      const file = `${vp.tag}-${shot.name}.png`;
      await page.screenshot({ path: join(OUT, file), fullPage: true });
      files.push({ vp: vp.tag, name: shot.name, file, ok, note });
      await ctx.close();
    }
  }
  const html = `<!doctype html><meta charset="utf-8"><title>Contact sheet</title><style>
    body{font:12px system-ui;background:#111;color:#eee;margin:16px} .row{display:flex;gap:12px;align-items:flex-start;margin-bottom:24px}
    figure{margin:0} img{display:block;border:1px solid #444} .phone img{width:240px} .desk img{width:480px} figcaption{margin-top:4px}
  </style>${SHOTS.map((s) => `<h2>${s.name}</h2><div class="row">${VIEWPORTS.map((vp) => {
    const f = files.find((x) => x.vp === vp.tag && x.name === s.name)!;
    return `<figure class="${vp.mobile ? 'phone' : 'desk'}"><img src="${f.file}"><figcaption>${vp.tag}${f.ok ? '' : ' ⚠ setup failed: ' + f.note}</figcaption></figure>`;
  }).join('')}</div>`).join('')}`;
  writeFileSync(join(OUT, 'contact.html'), html);
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.goto('file:///' + join(OUT, 'contact.html').replace(/\\/g, '/'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, 'contact.png'), fullPage: true });
  await browser.close();
  for (const f of files) console.log(`${f.ok ? 'OK  ' : 'FAIL'} ${f.file}${f.note ? '  ' + f.note : ''}`);
  console.log(`saved to ${OUT}`);
} finally {
  preview.kill();
}
