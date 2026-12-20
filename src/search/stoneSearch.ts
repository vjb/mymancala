// Stone-scale search for the Kalah family (kalah, kalah-match).
//
// Every score is an estimate of the FINAL STONE MARGIN from the point of view of the player to move
// (positive = good for the mover). Finished games score their exact margin. Search uses negamax with
// alpha-beta, a transposition table, iterative deepening under a time budget, and a cap on free-turn
// extensions so long chains of extra turns can't explode the tree.

import { RuleSet, GameState, Player } from '../rules/types';
import { KALAH_P1_STORE, KALAH_P2_STORE, oppositePit } from '../rules/kalah';
import { freeTurnKind as sharedFreeTurnKind } from '../match/insights';

export interface SearchOptions {
  /** Deepest iteration to try, counted in turns (free turns don't use depth until the cap). */
  maxDepth: number;
  /** Wall-clock budget in ms. The deepest fully completed iteration is returned. */
  timeMs: number;
  /** Consecutive free turns searched at no depth cost before depth is charged anyway. */
  extensionCap?: number;
  /** Clock, injectable for tests. */
  now?: () => number;
  /** Evaluation weights (defaults to EVAL_WEIGHTS); lets tournaments compare settings. */
  weights?: EvalWeights;
}

export type FreeTurnKind = 'store' | 'match' | null;

export interface ScoredMove {
  pit: number;
  /** Estimated final margin for the mover, in stones. */
  score: number;
  pv: number[];
  freeTurn: FreeTurnKind;
  resultingBoard: number[];
}

export interface SearchResult {
  /** Best first. */
  moves: ScoredMove[];
  depthReached: number;
  nodes: number;
  timedOut: boolean;
}

/**
 * Evaluation weights, tuned with scripts/match-tournament.ts (paired games, both seats, vs the previous 0.5/0.6):
 *  - grid, depth 4, 16 openings: 20W 2D 10L, +3.4 stones/game
 *  - confirmation on 60 fresh openings, depth 4: 76W 5D 39L, +4.6
 *  - depth 6, 24 fresh openings: 24W 2D 22L, -1.0 (neutral)
 * Clearly stronger at shallow depth (easy bots, phone coach), no worse deeper.
 */
export interface EvalWeights { sideStone: number; freeTurnPit: number }

export const EVAL_WEIGHTS: EvalWeights = {
  /** Value of a stone sitting on your side of the board (it is swept to you if the game ends now). */
  sideStone: 0.3,
  /** Value of each pit that would give its owner a free turn right now. */
  freeTurnPit: 1.0,
};

const P1_PITS = [0, 1, 2, 3, 4, 5];
const P2_PITS = [7, 8, 9, 10, 11, 12];

/**
 * Does the move from `pit` end in a free turn? Exact for moves under a full lap (n <= 12): walks the sowing path,
 * counting the emptied origin pit and stones dropped along the way. Matches count on EITHER side (house rule).
 * Longer moves only check for a store landing (a cheap approximation; the search itself is exact).
 */
function quickFreeTurn(board: readonly number[], player: Player, pit: number, matchRule: boolean): boolean {
  const n = board[pit];
  if (n === 0) return false;
  const store = player === 0 ? KALAH_P1_STORE : KALAH_P2_STORE;
  const oppStore = player === 0 ? KALAH_P2_STORE : KALAH_P1_STORE;
  const dist = store - pit; // own pits sit just below their store
  if (n >= dist && (n - dist) % 13 === 0) return true;
  if (!matchRule || n > 12) return false;
  const sown = new Set<number>();
  let pos = pit;
  for (let left = n; left > 0; ) {
    pos = (pos + 1) % 14;
    if (pos === oppStore) continue;
    sown.add(pos);
    left--;
  }
  if (pos === store) return true;
  const count = (x: number) => (x === pit ? 0 : board[x]) + (sown.has(x) ? 1 : 0);
  return count(pos) === count(oppositePit(pos));
}

/** Estimated final margin for South (P1), in stones. */
export function estimateMarginP1(board: readonly number[], matchRule: boolean, w: EvalWeights = EVAL_WEIGHTS): number {
  let side = 0;
  let ft = 0;
  for (const p of P1_PITS) {
    side += board[p];
    if (quickFreeTurn(board, 0, p, matchRule)) ft++;
  }
  for (const p of P2_PITS) {
    side -= board[p];
    if (quickFreeTurn(board, 1, p, matchRule)) ft--;
  }
  return board[KALAH_P1_STORE] - board[KALAH_P2_STORE] + w.sideStone * side + w.freeTurnPit * ft;
}

class Timeout extends Error {}

type Flag = 0 | 1 | 2; // exact, lower, upper
interface Entry { depth: number; value: number; flag: Flag; best: number }

const TT_MAX = 400_000;

/** Why a move gives another turn (shared with the overlays and coach; a game-ending move is never a free turn). */
export function freeTurnKind(rs: RuleSet, state: GameState, pit: number): FreeTurnKind {
  return sharedFreeTurnKind(rs, state, pit);
}

export function searchPosition(rs: RuleSet, root: GameState, opts: SearchOptions): SearchResult {
  const now = opts.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const deadline = now() + opts.timeMs;
  const cap = opts.extensionCap ?? 6;
  const matchRule = rs.id === 'kalah-match';
  const weights = opts.weights ?? EVAL_WEIGHTS;
  const tt = new Map<string, Entry>();
  let nodes = 0;
  let enforceDeadline = false; // depth 1 always completes, so there is always a usable answer

  const marginFor = (s: GameState, who: Player) => {
    const [a, b] = rs.score(s);
    return who === 0 ? a - b : b - a;
  };

  function negamax(s: GameState, depth: number, alpha: number, beta: number, chain: number): number {
    nodes++;
    if (enforceDeadline && (nodes & 1023) === 0 && now() > deadline) throw new Timeout();
    const me = s.turn;
    if (s.over || rs.isTerminal(s)) return marginFor(s, me);
    if (depth <= 0) {
      const m = estimateMarginP1(s.board, matchRule, weights);
      return me === 0 ? m : -m;
    }
    const key = rs.key(s) + '|' + depth + '|' + chain;
    const e = tt.get(key);
    const alpha0 = alpha;
    if (e) {
      if (e.flag === 0) return e.value;
      if (e.flag === 1) alpha = Math.max(alpha, e.value);
      else beta = Math.min(beta, e.value);
      if (alpha >= beta) return e.value;
    }
    let moves = rs.legalMoves(s);
    if (e && e.best >= 0 && moves.includes(e.best)) moves = [e.best, ...moves.filter((m) => m !== e.best)];
    let best = -Infinity;
    let bestMove = moves[0];
    for (const mv of moves) {
      const r = rs.apply(s, mv);
      let v: number;
      if (r.state.over) v = marginFor(r.state, me);
      else if (r.state.turn === me) {
        const charge = chain + 1 >= cap;
        v = negamax(r.state, charge ? depth - 1 : depth, alpha, beta, charge ? 0 : chain + 1);
      } else v = -negamax(r.state, depth - 1, -beta, -alpha, 0);
      if (v > best) { best = v; bestMove = mv; }
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    if (tt.size >= TT_MAX) tt.clear();
    tt.set(key, { depth, value: best, flag: best <= alpha0 ? 2 : best >= beta ? 1 : 0, best: bestMove });
    return best;
  }

  /** Follow best moves stored in the table to build a principal variation. */
  function pvFrom(s: GameState, depth: number, chain: number): number[] {
    const pv: number[] = [];
    let cur = s;
    let d = depth;
    let c = chain;
    for (let i = 0; i < 16 && d > 0 && !cur.over && !rs.isTerminal(cur); i++) {
      const e = tt.get(rs.key(cur) + '|' + d + '|' + c);
      if (!e || e.best < 0) break;
      pv.push(e.best);
      const r = rs.apply(cur, e.best);
      if (r.state.turn === cur.turn) { if (c + 1 >= cap) { d--; c = 0; } else c++; }
      else { d--; c = 0; }
      cur = r.state;
    }
    return pv;
  }

  const legal = rs.legalMoves(root);
  const kinds = new Map(legal.map((p) => [p, freeTurnKind(rs, root, p)]));
  let completed: ScoredMove[] = legal.map((pit) => ({
    pit, score: 0, pv: [pit], freeTurn: kinds.get(pit) ?? null, resultingBoard: rs.apply(root, pit).state.board,
  }));
  let depthReached = 0;
  let timedOut = false;

  for (let depth = 1; depth <= opts.maxDepth; depth++) {
    enforceDeadline = depth > 1;
    try {
      const scored: ScoredMove[] = [];
      // Search moves in last iteration's order (best first); each root move gets a full window so every
      // move's score is accurate, which the coach needs for regret.
      for (const prev of completed) {
        const r = rs.apply(root, prev.pit);
        let score: number;
        let pv: number[] = [prev.pit];
        if (r.state.over) score = marginFor(r.state, root.turn);
        else if (r.state.turn === root.turn) {
          score = negamax(r.state, depth, -Infinity, Infinity, 1);
          pv = [prev.pit, ...pvFrom(r.state, depth, 1)];
        } else {
          score = -negamax(r.state, depth - 1, -Infinity, Infinity, 0);
          pv = [prev.pit, ...pvFrom(r.state, depth - 1, 0)];
        }
        scored.push({ ...prev, score: score + 0, pv }); // + 0 turns -0 into 0
      }
      scored.sort((a, b) => b.score - a.score);
      completed = scored;
      depthReached = depth;
      if (now() > deadline) { timedOut = depth < opts.maxDepth; break; }
    } catch (err) {
      if (err instanceof Timeout) { timedOut = true; break; }
      throw err;
    }
  }

  return { moves: completed, depthReached, nodes, timedOut };
}
