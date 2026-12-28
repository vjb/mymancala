import { EvaluatedMove, P1_STORE, P2_STORE, RulesConfig } from '../engine';
import { GameMode } from './gameTypes';
import { kalahVariantId } from '../rules';
import { appendEvent } from '../stats/events';
import { leakTags } from '../match/tags';
import { recordMistake } from '../trainer/mistakes';
import { recordGameResult } from '../trainer/rating';
import { recordActivity } from '../progress/progress';
import { ProgressState } from '../progress/types';

export interface RecordTurnMistakeParams {
  rules: RulesConfig;
  gameMode: GameMode;
  player: number;
  humanPlayer: number;
  board: number[];
  pit: number;
  moveEval: EvaluatedMove;
  bestEval: EvaluatedMove | undefined;
  analysisResults: EvaluatedMove[];
  isPlausible?: (afterBoard: number[], oppMove: number) => boolean;
  now?: number;
}

/**
 * Records a human mistake (regret >= 2 stones) during a PvE game into the active rule set's drill store:
 * - Matching House Rule (`matchFreeTurn: true`) -> append-only `mancala_events_v1` (`MatchTrainer`)
 * - Standard Kalah (`matchFreeTurn: false`) -> Leitner `mancala_mistakes_v1` (`DrillView`)
 */
export function recordTurnMistake(params: RecordTurnMistakeParams): boolean {
  const {
    rules, gameMode, player, humanPlayer, board, pit,
    moveEval, bestEval, analysisResults, isPlausible, now,
  } = params;

  if (gameMode !== 'pve' || player !== humanPlayer) return false;
  if (!bestEval || moveEval.scoreDiff < 2) return false;

  if (rules.matchFreeTurn) {
    appendEvent({
      type: 'mistake_logged',
      position: [...board],
      turn: player as 0 | 1,
      played: pit,
      best: bestEval.pit,
      regret: moveEval.scoreDiff,
      exact: Boolean(moveEval.exact),
      tags: leakTags({
        board,
        player: player as 0 | 1,
        played: pit,
        best: bestEval.pit,
        regret: moveEval.scoreDiff,
        exact: Boolean(moveEval.exact),
        bestPv: bestEval.pv,
        playedPv: moveEval.pv,
        isPlausible,
        pvs: Object.fromEntries(analysisResults.map((m) => [m.pit, m.pv])),
      }),
    }, now);
    return true;
  }

  recordMistake({
    rulesId: kalahVariantId(rules),
    position: board,
    turn: player as 0 | 1,
    played: pit,
    best: bestEval.pit,
    loss: Math.round(moveEval.scoreDiff * 10) / 10,
    grade: moveEval.scoreDiff > 4 ? 'blunder' : 'mistake',
    now,
  });
  return true;
}

export interface RecordCompletedMatchParams {
  rules: RulesConfig;
  gameMode: GameMode;
  humanPlayer: number;
  selectedBotId: string;
  board: number[];
  moves: number[];
  avgRegret: number;
  hasMistakeOrBlunder: boolean;
  coached: boolean;
  now?: number;
}

/**
 * Records a finished PvE match across:
 * 1. `mancala_progress_v1` (daily streak, `first_win` / `streak_3` badges -> unlocks Emerald skin)
 * 2. The active variant's rating & history store (`mancala_events_v1` for Matching House Rule,
 *    `mancala_rating_v1` for Standard Kalah).
 */
export function recordCompletedMatch(
  params: RecordCompletedMatchParams
): { result: 'win' | 'loss' | 'draw'; progress: ProgressState } | null {
  if (params.gameMode !== 'pve') return null;

  const me = params.humanPlayer as 0 | 1;
  const myScore = params.board[me === 0 ? P1_STORE : P2_STORE];
  const oppScore = params.board[me === 0 ? P2_STORE : P1_STORE];
  const result: 'win' | 'loss' | 'draw' =
    myScore > oppScore ? 'win' : myScore < oppScore ? 'loss' : 'draw';

  const activity = recordActivity(
    {
      type: result === 'win' ? 'game_won' : 'game_played',
      flawless: result === 'win' && !params.hasMistakeOrBlunder,
      variantId: kalahVariantId(params.rules),
    },
    params.now
  );

  if (params.rules.matchFreeTurn) {
    appendEvent(
      {
        type: 'game_finished',
        bot: params.selectedBotId,
        side: me,
        result,
        myScore,
        oppScore,
        avgRegret: Math.round(params.avgRegret * 100) / 100,
        coached: params.coached,
        moves: params.moves,
      },
      params.now
    );
  } else {
    const outcome: 1 | 0.5 | 0 = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
    recordGameResult(params.selectedBotId, outcome);
  }

  return { result, progress: activity.progress };
}
