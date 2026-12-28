import { GameState } from '../rules/types';
import { EvaluatedMove, RulesConfig } from '../engine';

export type { EvaluatedMove, RulesConfig };

export interface SearchRequest {
  id: number;
  rules: string;
  rulesOptions?: RulesConfig;
  state: GameState;
  /** Deepest search iteration (turns). */
  depth: number;
  /** Wall-clock budget in ms for Kalah-family searches (default DEFAULT_ANALYSIS_MS). */
  timeMs?: number;
  /** Optional root node budget override for exact endgame solving (default 300_000). */
  solverBudgetNodes?: number;
  /** Optional per-legal-move node budget override for exact endgame solving (default 50_000). */
  childSolverBudgetNodes?: number;
}

export type EvaluationKind = 'exact' | 'estimate';

export interface Evaluation {
  value: number;
  kind: EvaluationKind;
  depth?: number;
  winPct?: number;
  nodes?: number;
}

export interface AnalysisResult {
  id: number;
  score: number;
  winProb: number;
  pv: number[];
  evaluatedMoves: EvaluatedMove[];
  depth: number;
  exact?: boolean;
  evaluation?: Evaluation;
}

export interface CancelRequest {
  id: number;
}

export type WorkerInMessage =
  | { type: 'ANALYZE'; payload: SearchRequest }
  | { type: 'CANCEL'; payload: CancelRequest }
  | { type: 'CLEAR_CACHE' };

export type WorkerOutMessage =
  | { type: 'ANALYSIS_RESULT'; payload: AnalysisResult }
  | { type: 'CANCELLED'; payload: { id: number } }
  | { type: 'ERROR'; payload: { id: number; error: string } };
