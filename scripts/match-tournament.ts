/**
 * Paired tournament for kalah-match evaluation settings, using the production search.
 *
 *   npx vite-node scripts/match-tournament.ts [openings=40] [depth=5]
 *
 * Each candidate weight set plays the baseline from the same random openings (2-4 random plies),
 * once with each side, at a fixed search depth (deterministic, no clock). A candidate is only worth
 * keeping if it wins more paired games than it loses AND has a positive mean stone margin.
 */
import { kalahMatchRuleSet as rs } from '../src/rules/kalah';
import { searchPosition, EVAL_WEIGHTS, EvalWeights } from '../src/search/stoneSearch';
import { GameState } from '../src/rules/types';

const OPENINGS = Number(process.argv[2] ?? 40);
const DEPTH = Number(process.argv[3] ?? 5);
/** Opening seed base: use a fresh base to confirm a grid winner on openings it never saw. */
const SEED = Number(process.argv[4] ?? 1000);
/** Optional candidates instead of the grid, as sideStone:freeTurnPit pairs, e.g. 0.5:1.5,0.3:1.0 */
const ONLY: EvalWeights[] | null = process.argv[5]
  ? process.argv[5].split(',').map((p) => { const [a, b] = p.split(':').map(Number); return { sideStone: a, freeTurnPit: b }; })
  : null;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

function opening(seed: number): GameState {
  const next = rng(seed);
  let s = rs.initial();
  const plies = 2 + Math.floor(next() * 3);
  for (let i = 0; i < plies && !rs.isTerminal(s); i++) {
    const m = rs.legalMoves(s);
    s = rs.apply(s, m[Math.floor(next() * m.length)]).state;
  }
  return s;
}

/** Plays to the end; returns the final margin for South. */
function play(start: GameState, south: EvalWeights, north: EvalWeights): number {
  let s = start;
  while (!rs.isTerminal(s)) {
    const w = s.turn === 0 ? south : north;
    const best = searchPosition(rs, s, { maxDepth: DEPTH, timeMs: 1e9, weights: w }).moves[0];
    s = rs.apply(s, best.pit).state;
  }
  const [a, b] = rs.score(s);
  return a - b;
}

function duel(cand: EvalWeights, base: EvalWeights) {
  let w = 0, d = 0, l = 0, margin = 0;
  for (let i = 0; i < OPENINGS; i++) {
    const start = opening(SEED + i);
    for (const candIsSouth of [true, false]) {
      const m = candIsSouth ? play(start, cand, base) : -play(start, base, cand);
      margin += m;
      if (m > 0) w++; else if (m < 0) l++; else d++;
    }
  }
  return { w, d, l, mean: margin / (2 * OPENINGS) };
}

const base = { ...EVAL_WEIGHTS };
const grid: EvalWeights[] = [];
for (const sideStone of [0.3, 0.5, 0.7, 0.9]) {
  for (const freeTurnPit of [0, 0.3, 0.6, 1.0, 1.5]) {
    if (sideStone === base.sideStone && freeTurnPit === base.freeTurnPit) continue;
    grid.push({ sideStone, freeTurnPit });
  }
}

const candidates = ONLY ?? grid;
console.log(`baseline ${JSON.stringify(base)}; ${OPENINGS} openings x 2 sides; depth ${DEPTH}; seeds ${SEED}+`);
console.log('sideStone freeTurnPit   W   D   L   mean');
for (const c of candidates) {
  const r = duel(c, base);
  console.log(
    `${c.sideStone.toFixed(1).padStart(9)} ${c.freeTurnPit.toFixed(1).padStart(11)} ${String(r.w).padStart(3)} ${String(r.d).padStart(3)} ${String(r.l).padStart(3)} ${r.mean.toFixed(2).padStart(6)}`,
  );
}
