import { describe, it, expect, beforeEach } from 'vitest';
import { runAnalysis, EXACT_MIN_DEPTH } from './analyze';
import { clearSolverCache, countPlayableStones } from '../solver/endgame';
import { kalahMatchRuleSet } from '../rules/kalah';
import { explainHouseRuleMove, regretPhrase } from '../match/explain';
import { GameState } from '../rules/types';

describe('runAnalysis & Coach Truth-Gate Contract', () => {
  beforeEach(() => {
    clearSolverCache();
  });

  // 5 playable stones (<= 14), 48 total stones:
  // Pit 5 wins (+2: 25-23), whereas Pit 4 throws away the win to a draw (0: 24-24, loses exactly 2 stones).
  const endgameState: GameState = {
    board: [0, 0, 0, 0, 2, 2, 22, 0, 0, 0, 0, 0, 1, 21],
    turn: 0,
    over: false,
  };

  it('emits exact=true, 0/50/100 winPct, and "Loses exactly" when <=14 stones solve within budget', () => {
    expect(countPlayableStones(kalahMatchRuleSet, endgameState)).toBe(5);

    const res = runAnalysis({
      id: 1,
      rules: 'kalah-match',
      state: endgameState,
      depth: 12,
      timeMs: 200,
    });

    expect(res.exact).toBe(true);
    expect(res.evaluation?.kind).toBe('exact');
    expect([0, 50, 100]).toContain(res.evaluation?.winPct);
    expect(Number.isInteger(res.score)).toBe(true);

    for (const m of res.evaluatedMoves) {
      expect(m.exact).toBe(true);
      expect(Number.isInteger(m.score)).toBe(true);
      expect([0, 0.5, 1]).toContain(m.winProb);
    }

    const best = res.evaluatedMoves[0];
    const worst = res.evaluatedMoves[res.evaluatedMoves.length - 1];
    expect(worst.scoreDiff).toBeGreaterThan(0);
    expect(regretPhrase(worst)).toMatch(/^Loses exactly \d+ stones?$/);

    const coach = explainHouseRuleMove(endgameState.board, 0, worst, best);
    expect(coach.summary).toContain('Loses exactly');
    expect(coach.recommendationComparison).toContain('Solved:');
  });

  it('aborts exact claim for ALL moves if any single legal move exceeds child solver node budget', () => {
    // Mixed endgame: pit 5 (1 stone) clears South's side? No, pit 4 still has 0 here:
    // Give South pit 5 (1 stone -> lands in store 6, free turn, South still has pit 0) and pit 0 (2 stones -> turn passes to North).
    // Even simpler: pit 5 is South's ONLY stone if pit 0 wasn't there; to make one move terminal and another non-terminal:
    // South has pit 0 (3 stones -> sows 1, 2, 3: non-terminal, North moves) and North has 0? No, if North has stones:
    // South pit 4 has 3 stones (sows 5, 6, 7 -> turn passes to North, non-terminal).
    // Meanwhile root solves with normal budget, then childSolverBudgetNodes: 0 forces non-terminal child solves to fail!
    const res = runAnalysis({
      id: 2,
      rules: 'kalah-match',
      state: endgameState,
      depth: 8,
      timeMs: 100,
      solverBudgetNodes: 300_000,
      childSolverBudgetNodes: 0,
    });

    expect(res.exact).toBe(false);
    expect(res.evaluation?.kind).toBe('estimate');
    expect(res.evaluatedMoves.every((m) => m.exact === false)).toBe(true);

    const worst = res.evaluatedMoves[res.evaluatedMoves.length - 1];
    expect(regretPhrase(worst)).toMatch(/^Costs about /);
    expect(regretPhrase(worst)).not.toContain('exactly');
  });

  it('degrades cleanly to heuristic estimate when root solver node budget is exceeded', () => {
    const res = runAnalysis({
      id: 3,
      rules: 'kalah-match',
      state: endgameState,
      depth: 8,
      timeMs: 100,
      solverBudgetNodes: 1,
    });

    expect(res.exact).toBe(false);
    expect(res.evaluation?.kind).toBe('estimate');
    expect(res.evaluatedMoves.every((m) => m.exact === false)).toBe(true);

    const best = res.evaluatedMoves[0];
    const worst = res.evaluatedMoves[res.evaluatedMoves.length - 1];
    const coach = explainHouseRuleMove(endgameState.board, 0, worst, best);
    expect(coach.summary).toContain('Costs about');
    expect(coach.summary).not.toContain('exactly');
    expect(coach.recommendationComparison).toContain('Engine estimate:');
  });

  it('uses heuristic estimate when playable stones exceed 14 or request depth is below EXACT_MIN_DEPTH', () => {
    // 15 playable stones (> 14 threshold)
    const fifteenStones: GameState = {
      board: [3, 2, 2, 1, 0, 0, 17, 2, 2, 2, 1, 0, 0, 16],
      turn: 0,
      over: false,
    };
    expect(countPlayableStones(kalahMatchRuleSet, fifteenStones)).toBe(15);

    const overThreshold = runAnalysis({
      id: 4,
      rules: 'kalah-match',
      state: fifteenStones,
      depth: 12,
      timeMs: 100,
    });
    expect(overThreshold.exact).toBe(false);
    expect(overThreshold.evaluation?.kind).toBe('estimate');

    // <= 14 stones, but easy bot depth (depth 4 < EXACT_MIN_DEPTH = 6)
    const shallow = runAnalysis({
      id: 5,
      rules: 'kalah-match',
      state: endgameState,
      depth: EXACT_MIN_DEPTH - 2,
      timeMs: 100,
    });
    expect(shallow.exact).toBe(false);
    expect(shallow.evaluation?.kind).toBe('estimate');
  });
});
