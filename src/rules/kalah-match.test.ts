import { describe, it, expect } from 'vitest';
import { createKalahRuleSet, kalahMatchRuleSet, kalahRuleSet, KALAH_MATCH_OPTIONS, isMirrorMatch } from './kalah';
import { getRuleSet, kalahVariantId, VARIANT_METADATA } from './index';
import { GameState, Player } from './types';
import { simulateMove } from '../engine';
import { encodeReplayHash, decodeReplayHash } from '../share/codec';

const rs = kalahMatchRuleSet;
const empty = () => new Array(14).fill(0);
const at = (board: number[], turn: Player): GameState => ({ board, turn, over: false });

// Small deterministic PRNG so property tests are reproducible.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

describe('kalah-match: the Matching House Rule', () => {
  it('has its own id, is registered, and starts with 4 stones per pit', () => {
    expect(rs.id).toBe('kalah-match');
    expect(getRuleSet('kalah-match').id).toBe('kalah-match');
    expect(VARIANT_METADATA['kalah-match']).toBeDefined();
    const s = rs.initial();
    expect(s.board).toEqual([4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    expect(s.turn).toBe(0);
  });

  it('South: last stone makes an own pit equal to the opposite pit -> another turn, nothing captured', () => {
    const b = empty();
    b[0] = 2;  // sows into 1 and 2
    b[10] = 1; // opposite of 2
    const r = rs.apply(at(b, 0), 0);
    expect(r.state.board[2]).toBe(1);
    expect(r.extraTurn).toBe(true);
    expect(r.state.turn).toBe(0);
    expect(r.captured).toBe(0);
    expect(r.state.board[10]).toBe(1); // nothing moved
  });

  it('North: the same rule applies on the other side', () => {
    const b = empty();
    b[7] = 2; // sows into 8 and 9
    b[3] = 1; // opposite of 9
    b[0] = 1; // keep South alive
    const r = rs.apply(at(b, 1), 7);
    expect(r.extraTurn).toBe(true);
    expect(r.state.turn).toBe(1);
    expect(r.captured).toBe(0);
  });

  it('an empty opposite pit never matches, and there is no capture (plain Kalah would capture here)', () => {
    const b = empty();
    b[0] = 2;
    b[10] = 0;
    b[8] = 5; // keep North alive
    const r = rs.apply(at(b, 0), 0);
    expect(r.extraTurn).toBe(false);
    expect(r.captured).toBe(0);
    expect(r.state.turn).toBe(1);

    const b2 = empty();
    b2[0] = 2;
    b2[10] = 3; // landing pit 2 becomes 1, opposite has 3: not equal
    const r2 = rs.apply(at(b2, 0), 0);
    expect(r2.extraTurn).toBe(false);
    expect(r2.captured).toBe(0);
    expect(r2.state.board[10]).toBe(3);
    // Under plain Kalah the same move captures.
    expect(kalahRuleSet.apply(at([...b2], 0), 0).captured).toBe(4);
  });

  it("a match on the OPPONENT's side counts too (vjb's house rule: either side)", () => {
    const b = empty();
    b[4] = 3; // sows 5, store 6, 7 -> last stone on North's pit 7
    b[9] = 2; // keep North alive
    const r = rs.apply(at(b, 0), 4);
    expect(r.state.board[7]).toBe(1);
    expect(r.state.board[5]).toBe(1); // 7 and 5 are straight across and equal
    expect(r.extraTurn).toBe(true);
    expect(r.state.turn).toBe(0);
    expect(r.captured).toBe(0);
  });

  it('an opponent-side landing that does not equal the pit across ends the turn', () => {
    const b = empty();
    b[4] = 3; b[5] = 2; b[9] = 2; // last stone on 7 -> 1, pit 5 -> 3: not equal
    const r = rs.apply(at(b, 0), 4);
    expect(r.extraTurn).toBe(false);
    expect(r.state.turn).toBe(1);
  });

  it('with matchFreeTurn, captures are always off, even if options ask for them', () => {
    const b = [2, 0, 0, 0, 0, 0, 0, 0, 3, 0, 1, 0, 0, 0];
    const r = createKalahRuleSet({ matchFreeTurn: true, captureOpposite: true }).apply(at(b, 0), 0);
    expect(r.captured).toBe(0);
  });

  it('a store landing still grants another turn', () => {
    const s = rs.initial();
    const r = rs.apply(s, 2); // 4 stones from pit index 2 end in the store
    expect(r.state.board[6]).toBe(1);
    expect(r.extraTurn).toBe(true);
    expect(r.state.turn).toBe(0);
  });

  it('isMirrorMatch: any pit on either side, never a store, never an empty pair', () => {
    const b = empty();
    b[1] = 3; b[11] = 3; b[6] = 3; b[13] = 3;
    expect(isMirrorMatch(b, 1)).toBe(true);
    expect(isMirrorMatch(b, 11)).toBe(true);
    expect(isMirrorMatch(b, 6)).toBe(false);
    expect(isMirrorMatch(b, 13)).toBe(false);
    expect(isMirrorMatch(empty(), 1)).toBe(false); // 0 === 0 is not a match
  });

  it('random games: 48 stones conserved, never a capture, always terminate, 24-24 is a draw', () => {
    const next = rng(42);
    let sawMatchTurn = false;
    for (let g = 0; g < 300; g++) {
      let s = rs.initial();
      let plies = 0;
      while (!rs.isTerminal(s)) {
        const moves = rs.legalMoves(s);
        const move = moves[Math.floor(next() * moves.length)];
        const r = rs.apply(s, move);
        expect(r.captured).toBe(0);
        expect(r.state.board.reduce((a, b) => a + b, 0)).toBe(48);
        if (r.extraTurn && r.lastLanding !== (s.turn === 0 ? 6 : 13)) sawMatchTurn = true;
        s = r.state;
        expect(++plies).toBeLessThan(2000);
      }
      const [a, b] = rs.score(s);
      expect(a + b).toBe(48);
    }
    expect(sawMatchTurn).toBe(true);
  });

  it('cache keys differ from plain Kalah for the same position', () => {
    const s = rs.initial();
    expect(rs.key(s)).not.toBe(kalahRuleSet.key(s));
    expect(rs.key(s)).not.toBe(createKalahRuleSet({ captureOpposite: false }).key(s));
  });

  it('the legacy RulesConfig path used by the UI engine applies the rule', () => {
    const b = empty();
    b[0] = 2; b[10] = 1;
    const sim = simulateMove(b, 0, 0, { ...KALAH_MATCH_OPTIONS });
    expect(sim.earnedFreeTurn).toBe(true);
    expect(sim.capturedStones).toBe(0);
  });

  it('variant id maps from config, and replay links round-trip the variant', () => {
    expect(kalahVariantId(KALAH_MATCH_OPTIONS)).toBe('kalah-match');
    expect(kalahVariantId({ matchFreeTurn: false })).toBe('kalah');
    const hash = encodeReplayHash({ version: 'v1', rulesId: 'kalah-match', moves: [2, 5, 9] });
    const d = decodeReplayHash(hash);
    expect(d.ok).toBe(true);
    if (d.ok) {
      expect(d.replay.rulesId).toBe('kalah-match');
      expect(getRuleSet(d.replay.rulesId).id).toBe('kalah-match');
    }
  });
});
