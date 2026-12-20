// Coach explanations for the Matching House Rule, in game words and stones.
// Built only from the shared insights (insights.ts), so the coach can never contradict the board cues.

import { EvaluatedMove } from '../engine';
import { TacticalExplanation } from '../tactics';
import { kalahMatchRuleSet as rs, formatDescriptiveLabel, oppositePit } from '../rules/kalah';
import { GameState, Player } from '../rules/types';
import { freeTurnKind, threatsCausedBy, pvRun, FreeTurnKind } from './insights';
import { runAnalysis } from '../workers/analyze';

const label = formatDescriptiveLabel;
const kindWords = (k: FreeTurnKind) => (k === 'store' ? 'lands in your store' : 'makes a match');
const stones = (n: number) => `${n.toFixed(n % 1 === 0 ? 0 : 1)} stone${Math.abs(n) === 1 ? '' : 's'}`;

/** "Costs about 3 stones" (estimate) or "Loses exactly 3 stones" (solver). */
export function regretPhrase(m: EvaluatedMove): string {
  const loss = Math.max(0, m.scoreDiff);
  return m.exact ? `Loses exactly ${stones(loss)}` : `Costs about ${stones(loss)}`;
}

export function explainHouseRuleMove(
  board: number[],
  player: number,
  played: EvaluatedMove,
  best: EvaluatedMove
): TacticalExplanation {
  const me = player as Player;
  const opp: Player = me === 0 ? 1 : 0;
  const oppName = opp === 0 ? 'South' : 'North';
  const s: GameState = { board, turn: me, over: false };
  const playedKind = freeTurnKind(rs, s, played.pit);
  const bestKind = freeTurnKind(rs, s, best.pit);
  const after = rs.apply(s, played.pit);

  // What the opponent gets that the BEST move would not have given them, and only replies they'd really play
  // (among their top moves in a quick check). Red-team R3: never blame an unavoidable trap or cite a bad reply.
  const plausible = (afterBoard: number[], oppMove: number) => {
    const res = runAnalysis({ id: -3, rules: 'kalah-match', state: { board: afterBoard, turn: opp, over: false }, depth: 4, timeMs: 120 });
    const m = res.evaluatedMoves.find((x) => x.pit === oppMove);
    return Boolean(m && m.scoreDiff <= 1);
  };
  const threats = playedKind || after.state.over ? [] : threatsCausedBy(rs, board, me, played.pit, best.pit, plausible);
  const trap = threats.find((t) => t.followedByStore) ?? null;
  const fed = trap ?? threats[0] ?? null;

  // Turns in a row the engine actually plans (along its principal line), not a greedy best case it rejects.
  const bestChain = pvRun(rs, s, best.pv?.length ? best.pv : [best.pit]);
  const playedChain = pvRun(rs, s, played.pv?.length ? played.pv : [played.pit]);

  let badge: TacticalExplanation['badge'] = 'Tactical Mistake';
  let reason: string;
  if (bestKind && !playedKind) {
    badge = 'Free Turn Loss';
    reason = `${label(best.pit)} ${kindWords(bestKind)}, so you'd move again; ${label(played.pit)} ends your turn.`;
  } else if (trap) {
    badge = 'Tempo Forfeited';
    reason = `It leaves ${label(trap.victimPit)} as a trap: ${oppName} plays ${label(trap.move)} to match it, then lands in their store.`;
  } else if (bestChain > playedChain) {
    badge = 'Free Turn Loss';
    reason = `${label(best.pit)} starts a run of ${bestChain} turns in a row; this move gives ${playedChain}.`;
  } else if (fed) {
    badge = 'Tempo Forfeited';
    reason = `It gives ${oppName} a match: ${label(fed.move)} ends on ${label(fed.landing)}, equal to ${label(oppositePit(fed.landing))}.`;
  } else {
    reason = `${label(best.pit)} keeps a better position for the stones still in play.`;
  }

  const consequence = playedKind
    ? `${label(played.pit)} ${kindWords(playedKind)} and you move again, but the follow-up is weaker than ${label(best.pit)}.`
    : `${label(played.pit)} ends your turn${after.state.over ? ' and the game' : ''}.`;

  const threat = trap
    ? `${oppName} can play ${label(trap.move)} (ends on ${label(trap.landing)}, equal to ${label(oppositePit(trap.landing))}) and then hit their store: two extra turns.`
    : fed
      ? `${oppName} can play ${label(fed.move)}: it ends on ${label(fed.landing)}, equal to ${label(oppositePit(fed.landing))}, so they go again.`
      : null;

  const margin = best.score;
  const recommendationComparison = `${label(best.pit)}${bestKind ? ` ${kindWords(bestKind)} (another turn)` : ''}. ${
    best.exact ? 'Solved' : 'Engine estimate'
  }: you finish ${margin >= 0 ? 'ahead' : 'behind'} by ${stones(Math.abs(margin))} with best play.`;

  return {
    summary: `${regretPhrase(played)}. ${reason}`,
    consequence,
    threat,
    opponentThreatPit: fed ? fed.move : null,
    vulnerablePit: fed ? fed.victimPit : null,
    recommendationComparison,
    badge,
  };
}
