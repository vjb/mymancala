/**
 * Deterministic Paired Bot Calibration Tournament (Matching House Rule)
 *
 * Runs via:
 *   node scripts/calibrate-bots.mjs [openings=15] [seed=20261227] [--out docs/bot-tournament.txt]
 *
 * Uses the actual production engine modules:
 * - Ruleset: `kalahMatchRuleSet` (Matching House Rule, `matchFreeTurn: true`, 6 pits/side, 4 stones/pit)
 * - Search: `searchPosition` (`src/search/stoneSearch.ts`) with `EVAL_WEIGHTS` and deterministic node-tick clock
 * - Endgame: `solveExact` (`src/solver/endgame.ts`) for depth >= 6 (`EXACT_MIN_DEPTH`) at <= 14 playable stones
 * - Elo fit: Whole-tournament Maximum Likelihood (Bradley-Terry logistic model) anchored at `pip = 900`.
 */

import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { kalahMatchRuleSet as rs } from '../src/rules/kalah';
import { searchPosition, EVAL_WEIGHTS } from '../src/search/stoneSearch';
import { solveExact, countPlayableStones, DEFAULT_ENDGAME_THRESHOLD, clearSolverCache } from '../src/solver/endgame';
import { EXACT_MIN_DEPTH } from '../src/workers/analyze';
import { BOT_PERSONAS } from '../src/bots';
import { GameState } from '../src/rules/types';

interface BotSpec {
  id: 'pip' | 'gary' | 'pebble' | 'kalah';
  name: string;
  depth: number;
}

const BOTS: BotSpec[] = (['pip', 'gary', 'pebble', 'kalah'] as const).map((id) => ({
  id,
  name: BOT_PERSONAS[id].name,
  depth: BOT_PERSONAS[id].depth,
}));

/** Deterministic 1024-node tick cap per move (~35,840 nodes max; depths 2, 4, 6 complete unconstrained). */
const MAX_NODE_CHUNKS = 35;

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** Generate a non-terminal 2-to-3-ply opening position from the initial board. */
function makeOpening(seed: number): { state: GameState; plies: number[] } {
  const next = makeRng(seed);
  let s = rs.initial();
  const plies: number[] = [];
  const count = 2 + Math.floor(next() * 2); // 2 or 3 plies
  for (let i = 0; i < count && !rs.isTerminal(s); i++) {
    const legal = rs.legalMoves(s);
    const mv = legal[Math.floor(next() * legal.length)];
    plies.push(mv);
    s = rs.apply(s, mv).state;
  }
  return { state: s, plies };
}

function chooseBotMove(bot: BotSpec, s: GameState): number {
  const legal = rs.legalMoves(s);
  if (legal.length === 1) return legal[0];

  if (bot.depth >= EXACT_MIN_DEPTH && countPlayableStones(rs, s) <= DEFAULT_ENDGAME_THRESHOLD) {
    const exact = solveExact(rs, s, 50_000);
    if (exact && exact.best.length > 0 && legal.includes(exact.best[0])) {
      return exact.best[0];
    }
  }

  let ticks = 0;
  const res = searchPosition(rs, s, {
    maxDepth: bot.depth,
    timeMs: MAX_NODE_CHUNKS,
    now: () => ticks++,
  });
  const top = res.moves[0]?.pit;
  return top !== undefined && legal.includes(top) ? top : legal[0];
}

interface GameOutcome {
  southScore: number;
  northScore: number;
  plies: number;
}

function playMatch(opening: GameState, south: BotSpec, north: BotSpec): GameOutcome {
  let s = opening;
  let plies = 0;
  const MAX_PLIES = 400;
  while (!rs.isTerminal(s) && plies < MAX_PLIES) {
    const mover = s.turn === 0 ? south : north;
    const mv = chooseBotMove(mover, s);
    s = rs.apply(s, mv).state;
    plies++;
  }
  const [southScore, northScore] = rs.score(s);
  return { southScore, northScore, plies };
}

/**
 * Fits Bradley-Terry / logistic Elo across the full tournament score matrix, anchored at `pip = 900`.
 * Maximizes sum_{i<j} [ S_{ij} log E_{ij} + S_{ji} log(1 - E_{ij}) ] where E_{ij} = 1 / (1 + 10^((R_j - R_i)/400)).
 */
function fitAnchoredElo(
  ids: string[],
  gamesMatrix: number[][],
  pointsMatrix: number[][],
  anchorIndex = 0,
  anchorRating = 900
): { ratings: Record<string, number>; smoothed: boolean; maxResidual: number } {
  const n = ids.length;
  // Check strong connectivity of positive-score edges (i -> j if pointsMatrix[i][j] > 0)
  const canReach = (start: number): boolean => {
    const seen = new Set<number>([start]);
    const stack = [start];
    while (stack.length) {
      const u = stack.pop()!;
      for (let v = 0; v < n; v++) {
        if (u !== v && pointsMatrix[u][v] > 0 && !seen.has(v)) {
          seen.add(v);
          stack.push(v);
        }
      }
    }
    return seen.size === n;
  };
  let stronglyConnected = true;
  for (let i = 0; i < n; i++) {
    if (!canReach(i)) stronglyConnected = false;
  }

  // Only add tiny 0.25-point Haldane prior on disconnected components; exact unsmoothed MLE when connected
  const prior = stronglyConnected ? 0 : 0.25;
  const gMat = gamesMatrix.map((row, i) => row.map((g, j) => (i === j ? 0 : g + 2 * prior)));
  const pMat = pointsMatrix.map((row, i) => row.map((p, j) => (i === j ? 0 : p + prior)));

  const r = ids.map((_, idx) => anchorRating + idx * 250);
  r[anchorIndex] = anchorRating;

  const LN10_OVER_400 = Math.LN10 / 400;

  for (let iter = 0; iter < 2000; iter++) {
    for (let i = 0; i < n; i++) {
      if (i === anchorIndex) continue;
      let actual = 0;
      let expected = 0;
      let info = 0;
      for (let j = 0; j < n; j++) {
        if (i === j || gMat[i][j] === 0) continue;
        const e = 1 / (1 + 10 ** ((r[j] - r[i]) / 400));
        actual += pMat[i][j];
        expected += gMat[i][j] * e;
        info += gMat[i][j] * e * (1 - e) * LN10_OVER_400;
      }
      if (info > 0) {
        const step = (actual - expected) / info;
        r[i] += Math.max(-100, Math.min(100, step));
      }
    }
  }

  let maxResidual = 0;
  for (let i = 0; i < n; i++) {
    if (i === anchorIndex) continue;
    let actual = 0;
    let expected = 0;
    for (let j = 0; j < n; j++) {
      if (i === j || gMat[i][j] === 0) continue;
      const e = 1 / (1 + 10 ** ((r[j] - r[i]) / 400));
      actual += pMat[i][j];
      expected += gMat[i][j] * e;
    }
    maxResidual = Math.max(maxResidual, Math.abs(actual - expected));
  }

  const ratings: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    ratings[ids[i]] = i === anchorIndex ? anchorRating : Math.round(r[i]);
  }
  return { ratings, smoothed: !stronglyConnected, maxResidual };
}

export async function runCalibration(argv: string[]) {
  const positional: string[] = [];
  let outPath: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) {
      outPath = argv[++i];
    } else {
      positional.push(argv[i]);
    }
  }

  const openingsCount = Number(positional[0] ?? 15);
  const baseSeed = Number(positional[1] ?? 20261227);

  let commitSha = 'unknown';
  try {
    commitSha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {}

  clearSolverCache();
  const startedAt = new Date().toISOString();
  const t0 = Date.now();

  const openings = Array.from({ length: openingsCount }, (_, idx) => makeOpening(baseSeed + idx));
  const n = BOTS.length;
  const gamesMatrix = Array.from({ length: n }, () => new Array(n).fill(0));
  const winsMatrix = Array.from({ length: n }, () => new Array(n).fill(0));
  const drawsMatrix = Array.from({ length: n }, () => new Array(n).fill(0));
  const pointsMatrix = Array.from({ length: n }, () => new Array(n).fill(0));
  const marginMatrix = Array.from({ length: n }, () => new Array(n).fill(0));

  interface PairRow {
    a: BotSpec;
    b: BotSpec;
    games: number;
    aWins: number;
    bWins: number;
    draws: number;
    southWins: number;
    northWins: number;
    meanMarginA: number;
  }
  const pairRows: PairRow[] = [];

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = BOTS[i];
      const b = BOTS[j];
      let aWins = 0;
      let bWins = 0;
      let draws = 0;
      let southWins = 0;
      let northWins = 0;
      let marginA = 0;

      for (const op of openings) {
        // Seat 1: A as South, B as North
        const g1 = playMatch(op.state, a, b);
        const diff1 = g1.southScore - g1.northScore;
        marginA += diff1;
        if (diff1 > 0) { aWins++; southWins++; }
        else if (diff1 < 0) { bWins++; northWins++; }
        else draws++;

        // Seat 2: B as South, A as North
        const g2 = playMatch(op.state, b, a);
        const diff2 = g2.southScore - g2.northScore;
        marginA -= diff2;
        if (diff2 > 0) { bWins++; southWins++; }
        else if (diff2 < 0) { aWins++; northWins++; }
        else draws++;
      }

      const games = openingsCount * 2;
      gamesMatrix[i][j] = games;
      gamesMatrix[j][i] = games;
      winsMatrix[i][j] = aWins;
      winsMatrix[j][i] = bWins;
      drawsMatrix[i][j] = draws;
      drawsMatrix[j][i] = draws;
      pointsMatrix[i][j] = aWins + 0.5 * draws;
      pointsMatrix[j][i] = bWins + 0.5 * draws;
      marginMatrix[i][j] = marginA / games;
      marginMatrix[j][i] = -marginA / games;

      pairRows.push({
        a, b, games, aWins, bWins, draws, southWins, northWins, meanMarginA: marginA / games,
      });
      const dt = ((Date.now() - t0) / 1000).toFixed(1);
      process.stderr.write(
        `[calibrate-bots ${dt}s] pair ${pairRows.length}/6: ${a.id}(d=${a.depth}) ${aWins}W - ${bWins}W ${b.id}(d=${b.depth}) (${draws}D)\n`
      );
    }
  }

  const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
  const totalGames = pairRows.reduce((acc, r) => acc + r.games, 0);
  const totalSouthWins = pairRows.reduce((acc, r) => acc + r.southWins, 0);
  const totalNorthWins = pairRows.reduce((acc, r) => acc + r.northWins, 0);
  const totalDraws = pairRows.reduce((acc, r) => acc + r.draws, 0);

  const fit = fitAnchoredElo(
    BOTS.map((b) => b.id),
    gamesMatrix,
    pointsMatrix,
    0,
    900
  );

  const cmdShown = `node scripts/calibrate-bots.mjs ${openingsCount} ${baseSeed}${outPath ? ` --out ${outPath}` : ''}`;
  const lines: string[] = [];
  lines.push('=== Mancala Coach Paired Bot Calibration Tournament ===');
  lines.push(`Command: ${cmdShown}`);
  lines.push(`UTC Date: ${startedAt}`);
  lines.push(`Base Commit: ${commitSha}`);
  lines.push(`Ruleset: kalah-match (Matching House Rule: freeTurn=true, captureOpposite=false, matchFreeTurn=true)`);
  lines.push(`Eval Weights: ${JSON.stringify(EVAL_WEIGHTS)}, exact solver threshold <= ${DEFAULT_ENDGAME_THRESHOLD} stones (depth >= ${EXACT_MIN_DEPTH})`);
  lines.push(`Deterministic Budget: maxDepth per persona, ${MAX_NODE_CHUNKS} x 1024-node ticks/move cap, seed=${baseSeed}, ${openingsCount} openings x 2 sides x 6 pairs = ${totalGames} games`);
  lines.push(`Elapsed: ${elapsedSec}s`);
  lines.push('');
  lines.push('1. Overall Standings & Measured Elo (Bradley-Terry MLE anchored at pip = 900)');
  lines.push(`   Fit: ${fit.smoothed ? '0.25-game Haldane prior (sweep present)' : 'exact unsmoothed MLE (strongly connected)'}, max score residual = ${fit.maxResidual.toExponential(2)}`);
  lines.push('   Bot                    ID       Depth   Games    W    L    D   Score%   ExpectedPts   MeasuredElo');
  for (let i = 0; i < n; i++) {
    const b = BOTS[i];
    const games = gamesMatrix[i].reduce((a, x) => a + x, 0);
    const wins = winsMatrix[i].reduce((a, x) => a + x, 0);
    const draws = drawsMatrix[i].reduce((a, x) => a + x, 0);
    const losses = games - wins - draws;
    const pts = pointsMatrix[i].reduce((a, x) => a + x, 0);
    let expPts = 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      expPts += gamesMatrix[i][j] / (1 + 10 ** ((fit.ratings[BOTS[j].id] - fit.ratings[b.id]) / 400));
    }
    const pct = ((pts / games) * 100).toFixed(1);
    lines.push(
      `   ${b.name.padEnd(22)} ${b.id.padEnd(8)} ${String(b.depth).padStart(5)}   ${String(games).padStart(5)}  ${String(wins).padStart(3)}  ${String(losses).padStart(3)}  ${String(draws).padStart(3)}   ${pct.padStart(5)}%   ${expPts.toFixed(1).padStart(11)}   ${String(fit.ratings[b.id]).padStart(11)}`
    );
  }

  lines.push('');
  lines.push('2. Head-to-Head Matrix (Row vs Col: W-L-D, Row Score %, Mean Stone Margin)');
  lines.push('   Pairing                            Games   A_Win  B_Win  Draw   A_Score%   MeanMargin(A)');
  for (const r of pairRows) {
    const label = `${r.a.id} (d=${r.a.depth}) vs ${r.b.id} (d=${r.b.depth})`;
    const scorePct = (((r.aWins + 0.5 * r.draws) / r.games) * 100).toFixed(1);
    const marginStr = (r.meanMarginA >= 0 ? '+' : '') + r.meanMarginA.toFixed(2);
    lines.push(
      `   ${label.padEnd(34)} ${String(r.games).padStart(5)}   ${String(r.aWins).padStart(5)}  ${String(r.bWins).padStart(5)}  ${String(r.draws).padStart(4)}     ${scorePct.padStart(5)}%       ${marginStr.padStart(9)}`
    );
  }

  lines.push('');
  lines.push('3. Seat Balance (South / First Player vs North / Second Player across paired games)');
  const southWinPct = ((totalSouthWins / totalGames) * 100).toFixed(1);
  const southScorePct = (((totalSouthWins + 0.5 * totalDraws) / totalGames) * 100).toFixed(1);
  lines.push(`   South Wins: ${totalSouthWins} | North Wins: ${totalNorthWins} | Draws: ${totalDraws} | South Win %: ${southWinPct}% | South Score %: ${southScorePct}%`);
  lines.push('');
  lines.push(`4. BOT_RATINGS literal for src/trainer/rating.ts:`);
  lines.push(`   ${JSON.stringify(fit.ratings)}`);

  const output = lines.join('\n') + '\n';
  process.stdout.write(output);

  if (outPath) {
    const target = resolve(process.cwd(), outPath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, output, 'utf8');
  }
}
