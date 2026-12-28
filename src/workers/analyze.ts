// One analysis routine shared by the Web Worker and the main-thread fallback.
//
// Contract for every EvaluatedMove returned:
//   score      estimated (or exact) final stone margin for the player to move
//   scoreDiff  stones lost versus the best move (>= 0)
//   winProb    mover's chance of winning (exact: 1 / 0.5 / 0)
//   exact      true only when the endgame solver proved the value

import { getRuleSet } from '../rules';
import { RuleSet, GameState } from '../rules/types';
import { analyzeAllMoves, EvaluatedMove } from '../engine';
import { solveExact, countPlayableStones, getTerminalScore, DEFAULT_ENDGAME_THRESHOLD } from '../solver/endgame';
import { searchPosition } from '../search/stoneSearch';
import { freeTurnKind } from '../match/insights';
import { AnalysisResult, SearchRequest } from './protocol';

/** Requests shallower than this (easy bots) never use the exact endgame solver. */
export const EXACT_MIN_DEPTH = 6;

/** Default wall-clock budget for one analysis, in ms. */
export const DEFAULT_ANALYSIS_MS = 350;

type Grade = Pick<EvaluatedMove, 'classification' | 'badgeColor'>;

/** Grade a move by stones lost versus the best move (<=0.05 Best, <=1 Good, <=2 Inaccuracy, <=4 Mistake, >4 Blunder). */
export function gradeByStones(lossStones: number): Grade {
  if (lossStones <= 0.05) return { classification: 'Excellent (Best)', badgeColor: 'bg-emerald-500/25 text-emerald-300 border-emerald-400' };
  if (lossStones <= 1) return { classification: 'Good', badgeColor: 'bg-teal-500/20 text-teal-300 border-teal-500/30' };
  if (lossStones <= 2) return { classification: 'Inaccuracy', badgeColor: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30' };
  if (lossStones <= 4) return { classification: 'Mistake', badgeColor: 'bg-amber-600/25 text-amber-300 border-amber-600/40' };
  return { classification: 'Blunder', badgeColor: 'bg-rose-600/25 text-rose-300 border-rose-600/40' };
}

/** Mover's win chance from an estimated margin in stones. 1 stone ~ 61%, 3 stones ~ 79%. */
export function winProbFromStones(margin: number): number {
  const p = 1 / (1 + Math.exp(-0.45 * margin));
  return Math.min(0.999, Math.max(0.001, p));
}

const round1 = (x: number) => Math.round(x * 10) / 10;

function finish(id: number, moves: Omit<EvaluatedMove, 'rank' | 'scoreDiff' | 'equityLoss' | 'classification' | 'badgeColor'>[], exact: boolean, depth: number, nodes?: number): AnalysisResult {
  const sorted = [...moves].sort((a, b) => b.score - a.score);
  const best = sorted[0];
  const graded: EvaluatedMove[] = sorted.map((m, i) => {
    const loss = best ? Math.max(0, best.score - m.score) : 0;
    return { ...m, rank: i + 1, scoreDiff: loss, equityLoss: best ? Math.max(0, best.winProb - m.winProb) : 0, ...gradeByStones(loss) };
  });
  const value = best ? best.score : 0;
  return {
    id,
    score: value,
    winProb: best ? best.winProb : 0.5,
    pv: best ? best.pv : [],
    evaluatedMoves: graded,
    depth,
    exact,
    evaluation: exact
      ? { value, kind: 'exact', winPct: value > 0 ? 100 : value === 0 ? 50 : 0, nodes }
      : { value, kind: 'estimate', depth, nodes },
  };
}

/** Exact analysis of every legal move, or null if any part exceeds the solver budget. */
function exactAnalysis(
  rs: RuleSet,
  s: GameState,
  id: number,
  rootBudget = 300_000,
  childBudget = 50_000
): AnalysisResult | null {
  const root = solveExact(rs, s, rootBudget);
  if (!root) return null;
  const moves = [];
  for (const pit of rs.legalMoves(s)) {
    const r = rs.apply(s, pit);
    let value: number;
    let pv = [pit];
    if (r.state.over || rs.isTerminal(r.state)) {
      const t = getTerminalScore(rs, r.state);
      value = r.state.turn === s.turn ? t : -t;
    } else {
      const sol = solveExact(rs, r.state, childBudget);
      if (!sol) return null; // never report "exact" for a move we couldn't prove
      value = r.state.turn === s.turn ? sol.value : -sol.value;
      pv = [pit, ...sol.best];
    }
    moves.push({
      pit, label: rs.layout.label(pit), score: value + 0, winProb: value > 0 ? 1 : value === 0 ? 0.5 : 0, pv,
      freeTurn: r.extraTurn && !r.state.over, freeTurnKind: freeTurnKind(rs, s, pit),
      captures: r.captured, resultingBoard: r.state.board, exact: true,
    });
  }
  return finish(id, moves, true, 0, root.nodes);
}

export function runAnalysis(req: SearchRequest): AnalysisResult {
  const rs = getRuleSet(req.rules, req.rulesOptions);
  const s = req.state;

  // The exact solver plays perfectly; the easy bots (shallow depth) keep their own, beatable endgames.
  if (req.depth >= EXACT_MIN_DEPTH && countPlayableStones(rs, s) <= DEFAULT_ENDGAME_THRESHOLD) {
    const rootBudget = req.solverBudgetNodes ?? 300_000;
    const childBudget = req.childSolverBudgetNodes ?? Math.min(50_000, rootBudget);
    const exact = exactAnalysis(rs, s, req.id, rootBudget, childBudget);
    if (exact) return exact;
  }

  if (rs.id === 'kalah' || rs.id === 'kalah-match') {
    const res = searchPosition(rs, s, { maxDepth: req.depth, timeMs: req.timeMs ?? DEFAULT_ANALYSIS_MS });
    const moves = res.moves.map((m) => {
      const r = rs.apply(s, m.pit);
      return {
        pit: m.pit, label: rs.layout.label(m.pit), score: round1(m.score), winProb: winProbFromStones(m.score), pv: m.pv,
        freeTurn: m.freeTurn !== null, freeTurnKind: m.freeTurn, captures: r.captured, resultingBoard: m.resultingBoard, exact: false,
        // (m.freeTurn comes from the shared helper, which never calls a game-ending move a free turn)
      };
    });
    return finish(req.id, moves, false, res.depthReached, res.nodes);
  }

  // Other variants: legacy search. Its scores are South-perspective: heuristic units (~3.5 per stone) for
  // unfinished lines, and margin x 100 for lines that reach the end. Convert both to the mover's stones and clamp
  // to the stones on the board, so every caller sees the same contract (an approximation for these variants).
  const legacy = analyzeAllMoves(s.board, s.turn, req.depth, rs);
  const total = s.board.reduce((a, b) => a + b, 0);
  const toStones = (raw: number) => {
    const mover = s.turn === 0 ? raw : -raw;
    const stones = Math.abs(mover) >= 100 ? mover / 100 : mover / 3.5;
    return Math.max(-total, Math.min(total, stones));
  };
  const moves = legacy.map((m) => {
    const stones = round1(toStones(m.score));
    return { ...m, score: stones, winProb: winProbFromStones(stones), exact: false };
  });
  return finish(req.id, moves, false, req.depth);
}
