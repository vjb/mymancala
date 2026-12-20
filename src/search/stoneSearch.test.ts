import { describe, it, expect } from 'vitest';
import { searchPosition, estimateMarginP1 } from './stoneSearch';
import { kalahMatchRuleSet, kalahRuleSet } from '../rules/kalah';
import { solveExact } from '../solver/endgame';
import { runAnalysis } from '../workers/analyze';
import { GameState, Player } from '../rules/types';

const rs = kalahMatchRuleSet;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** Play random moves from the start until at most `maxPlayable` stones are left in pits. */
function randomPosition(seed: number, maxPlayable: number): GameState | null {
  const next = rng(seed);
  let s = rs.initial();
  while (!rs.isTerminal(s)) {
    const left = s.board.reduce((a, b, i) => (i === 6 || i === 13 ? a : a + b), 0);
    if (left <= maxPlayable) return s;
    const moves = rs.legalMoves(s);
    s = rs.apply(s, moves[Math.floor(next() * moves.length)]).state;
  }
  return null;
}

/** Swap South and North (pits and stores) and the side to move. */
function mirror(s: GameState): GameState {
  const b = s.board;
  return { board: [...b.slice(7, 14), ...b.slice(0, 7)], turn: (1 - s.turn) as Player, over: s.over };
}

describe('stone-scale search', () => {
  it('matches the exact endgame solver when it can search to the end', () => {
    let checked = 0;
    for (let seed = 1; checked < 25 && seed < 400; seed++) {
      const s = randomPosition(seed, 9);
      if (!s) continue;
      const exact = solveExact(rs, s, 2_000_000);
      if (!exact) continue;
      const res = searchPosition(rs, s, { maxDepth: 80, timeMs: 10_000 });
      expect(res.moves[0].score).toBe(exact.value + 0); // + 0: the solver can return -0
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(20);
  });

  it('scores are from the mover\'s point of view: a mirrored position scores the same', () => {
    for (let seed = 500; seed < 510; seed++) {
      const s = randomPosition(seed, 30);
      if (!s) continue;
      const a = searchPosition(rs, s, { maxDepth: 4, timeMs: 10_000 });
      const b = searchPosition(rs, mirror(s), { maxDepth: 4, timeMs: 10_000 });
      expect(b.moves.map((m) => m.score)).toEqual(a.moves.map((m) => m.score));
    }
  });

  it('the evaluator is antisymmetric (mirroring flips the sign)', () => {
    const s = randomPosition(7, 36)!;
    expect(estimateMarginP1(mirror(s).board, true)).toBeCloseTo(-estimateMarginP1(s.board, true));
  });

  it('stays within its time budget on a busy midgame, and always returns an answer', () => {
    const s = rs.initial(); // the opening is the most branching, free-turn-heavy position
    const t0 = performance.now();
    const res = searchPosition(rs, s, { maxDepth: 40, timeMs: 300 });
    const elapsed = performance.now() - t0;
    expect(res.depthReached).toBeGreaterThanOrEqual(3);
    expect(res.timedOut).toBe(true);
    expect(elapsed).toBeLessThan(1500);
    expect(res.moves).toHaveLength(rs.legalMoves(s).length);
  });

  it('returns depth 1 even with no time at all', () => {
    let t = 0;
    const res = searchPosition(rs, rs.initial(), { maxDepth: 10, timeMs: 0, now: () => (t += 1000) });
    expect(res.depthReached).toBe(1);
    expect(res.moves.length).toBe(6);
  });

  it('labels free turns by kind', () => {
    const res = searchPosition(rs, rs.initial(), { maxDepth: 1, timeMs: 1000 });
    const fromPit2 = res.moves.find((m) => m.pit === 2)!;
    expect(fromPit2.freeTurn).toBe('store');
  });
});

describe('runAnalysis contract', () => {
  it('best move first, regret in stones >= 0, estimate labelled with its depth', () => {
    const res = runAnalysis({ id: 1, rules: 'kalah-match', state: rs.initial(), depth: 6, timeMs: 2000 });
    expect(res.exact).toBe(false);
    expect(res.evaluation?.kind).toBe('estimate');
    expect(res.depth).toBeGreaterThanOrEqual(1);
    const ms = res.evaluatedMoves;
    expect(ms[0].scoreDiff).toBe(0);
    for (let i = 1; i < ms.length; i++) {
      expect(ms[i].score).toBeLessThanOrEqual(ms[i - 1].score);
      expect(ms[i].scoreDiff).toBeGreaterThanOrEqual(0);
    }
  });

  it('reports exact only when every move was proven', () => {
    let s = null;
    for (let seed = 11; !s; seed++) s = randomPosition(seed, 8);
    const res = runAnalysis({ id: 2, rules: 'kalah-match', state: s, depth: 6 });
    expect(res.exact).toBe(true);
    expect(res.evaluatedMoves.every((m) => m.exact)).toBe(true);
  });

  it('plain Kalah also uses the stone contract', () => {
    const res = runAnalysis({ id: 3, rules: 'kalah', state: kalahRuleSet.initial(), depth: 3, timeMs: 2000 });
    expect(Math.abs(res.evaluatedMoves[0].score)).toBeLessThan(48);
  });
});
