import { describe, it, expect } from 'vitest';
import { kalahMatchRuleSet as rs } from '../rules/kalah';
import {
  freeTurnKind, freeTurnMoves, matchingPits, nearMatchPits, opponentMatchThreats, exposedPits, trapPits, chainLength,
} from './insights';
import { GameState, Player } from '../rules/types';

const empty = () => new Array(14).fill(0);
const at = (board: number[], turn: Player): GameState => ({ board, turn, over: false });
const mirrorBoard = (b: number[]) => [...b.slice(7, 14), ...b.slice(0, 7)];
const mirrorPit = (p: number) => (p + 7) % 14;

describe('house-rule insights', () => {
  it('classifies free turns by kind', () => {
    const s = rs.initial();
    expect(freeTurnKind(rs, s, 2)).toBe('store');
    expect(freeTurnKind(rs, s, 0)).toBe(null);
    const b = empty(); b[0] = 2; b[10] = 1;
    expect(freeTurnKind(rs, at(b, 0), 0)).toBe('match');
    expect(freeTurnMoves(rs, at(b, 0))).toEqual([{ pit: 0, kind: 'match' }]);
  });

  it('matching and near-match pits, for both sides', () => {
    const b = empty();
    b[1] = 3; b[11] = 3; // match at South pit index 1
    b[2] = 1; b[10] = 2; // South pit index 2 is one short
    expect(matchingPits(b, 0)).toEqual([1]);
    expect(nearMatchPits(b, 0)).toEqual([2]);
    expect(matchingPits(b, 1)).toEqual([11]);
    expect(nearMatchPits(b, 1)).toEqual([]); // North pit 10 has 2, opposite has 1: not one short
  });

  it('a trap: opponent matches against your pit, then hits their store', () => {
    // North to move: North pit 11 (2 stones) sows 12, store -> no. Build: North pit 10 with 2 stones sows
    // 11 and 12; pit 12 becomes 1, opposite is South index 0 with 1 stone -> match. Then pit 12 (1 stone)
    // is one step from North's store -> store hit. So South's index 0 is a trap pit.
    const b = empty();
    b[10] = 2; b[0] = 1; b[3] = 4;
    const threats = opponentMatchThreats(rs, b, 0);
    expect(threats).toContainEqual({ move: 10, landing: 12, victimPit: 0, followedByStore: true });
    expect(trapPits(rs, b, 0)).toEqual([0]);
    expect(exposedPits(rs, b, 0)).toContain(0);
  });

  it('traps are symmetric: the mirrored position flags the mirrored pit for North', () => {
    const b = empty();
    b[10] = 2; b[0] = 1; b[3] = 4;
    expect(trapPits(rs, mirrorBoard(b), 1)).toEqual([mirrorPit(0)]);
  });

  it('chain length counts consecutive turns', () => {
    const s = rs.initial();
    expect(chainLength(rs, s, 0)).toBe(1);
    expect(chainLength(rs, s, 2)).toBeGreaterThanOrEqual(2);
  });
});
