import { describe, it, expect } from 'vitest';
import { explainHouseRuleMove, regretPhrase } from './explain';
import { EvaluatedMove } from '../engine';

const ev = (pit: number, over: Partial<EvaluatedMove> = {}): EvaluatedMove => ({
  pit, label: `Pit ${pit}`, score: 0, winProb: 0.5, pv: [pit], freeTurn: false, captures: 0, resultingBoard: [],
  rank: 1, equityLoss: 0, scoreDiff: 0, classification: 'Excellent (Best)', badgeColor: '', ...over,
});

describe('house-rule coach explanations', () => {
  it('speaks in stones, and says "exactly" only for solved positions', () => {
    expect(regretPhrase(ev(0, { scoreDiff: 2.5 }))).toBe('Costs about 2.5 stones');
    expect(regretPhrase(ev(0, { scoreDiff: 3, exact: true }))).toBe('Loses exactly 3 stones');
    expect(regretPhrase(ev(0, { scoreDiff: 1 }))).toBe('Costs about 1 stone');
  });

  it('names a missed free turn', () => {
    const board = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
    const x = explainHouseRuleMove(board, 0, ev(0, { scoreDiff: 2.5 }), ev(2, { score: 3 }));
    expect(x.badge).toBe('Free Turn Loss');
    expect(x.summary).toContain('Costs about 2.5 stones');
    expect(x.summary).toContain('South Pit 3 lands in your store');
    expect(x.summary).not.toMatch(/captur/i);
  });

  it('names a trap left for the opponent (match, then their store)', () => {
    const board = new Array(14).fill(0);
    board[0] = 1; board[4] = 1; board[10] = 2;
    const x = explainHouseRuleMove(board, 0, ev(4, { scoreDiff: 3 }), ev(0, { score: 1 }));
    expect(x.badge).toBe('Tempo Forfeited');
    expect(x.vulnerablePit).toBe(0);
    expect(x.opponentThreatPit).toBe(10);
    expect(x.summary).toContain('South Pit 1 as a trap');
    expect(x.threat).toContain('then hit their store');
  });

  it('never mentions captures', () => {
    const board = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
    for (const pit of [0, 1, 3, 4, 5]) {
      const x = explainHouseRuleMove(board, 0, ev(pit, { scoreDiff: 2 }), ev(2));
      expect(JSON.stringify(x)).not.toMatch(/captur/i);
    }
  });

  it('red team A: never blames a trap the best move would leave too', () => {
    const board = [1, 0, 0, 2, 5, 0, 14, 1, 0, 4, 2, 0, 2, 17];
    const x = explainHouseRuleMove(board, 1, ev(10, { scoreDiff: 3.3 }), ev(12, { score: 1 }));
    expect(x.summary).not.toMatch(/as a trap/);
  });

  it('red team: chain claims follow the engine line, not a greedy run it rejects', () => {
    const board = [4, 4, 2, 0, 1, 0, 7, 6, 1, 4, 5, 6, 0, 8];
    const x = explainHouseRuleMove(board, 1, ev(7, { scoreDiff: 2.9, pv: [7] }), ev(9, { score: 1, pv: [9, 8, 0, 12] }));
    expect(x.summary).not.toMatch(/run of 9/);
  });
});
