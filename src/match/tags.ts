// Deterministic leak tags for a mistake (spec PR 5). Several can apply to one move.

import { kalahMatchRuleSet as rs, oppositePit } from '../rules/kalah';
import { GameState, Player } from '../rules/types';
import { LeakTag } from '../stats/events';
import { freeTurnKind, freeTurnMoves, chainLength, opponentMatchThreats, trapPits } from './insights';

export interface TagInput {
  board: number[];
  player: Player;
  played: number;
  best: number;
  /** Stones lost versus best. */
  regret: number;
  /** The regret came from the exact endgame solver. */
  exact: boolean;
}

export function leakTags({ board, player, played, best, regret, exact }: TagInput): LeakTag[] {
  const s: GameState = { board, turn: player, over: false };
  const tags: LeakTag[] = [];
  const playedKind = freeTurnKind(rs, s, played);
  const bestKind = freeTurnKind(rs, s, best);

  // missed_match: the best move ends in a match free turn; the played move doesn't give one at all.
  if (bestKind === 'match' && !playedKind) tags.push('missed_match');

  // missed_chain: following best play, the best move gives more turns in a row than the played move.
  const bestChain = chainLength(rs, s, best);
  const playedChain = chainLength(rs, s, played);
  if (bestChain > playedChain) tags.push('missed_chain');

  // bad_order: 2+ free-turn moves were available, the played move was one of them, and another free-turn move
  // would have kept the run going longer.
  const ftMoves = freeTurnMoves(rs, s);
  if (ftMoves.length >= 2 && playedKind) {
    const longest = Math.max(...ftMoves.map((m) => chainLength(rs, s, m.pit)));
    if (playedChain < longest) tags.push('bad_order');
  }

  const after = rs.apply(s, played);
  if (!after.extraTurn && !after.state.over) {
    // left_trap: the opponent can now match against one of your pits and then hit their store.
    if (trapPits(rs, after.state.board, player).length > 0) tags.push('left_trap');

    // fed_match: stones you sowed onto their side (or into the pit they'd match) created a match they can play.
    const sown = new Set(after.path);
    const before = new Set(opponentMatchThreats(rs, board, player).map((t) => `${t.move}:${t.landing}`));
    const fed = opponentMatchThreats(rs, after.state.board, player).some(
      // Either half of the matched pair may be what we fed (matches count on either side; Gemini C4).
      (t) => !before.has(`${t.move}:${t.landing}`)
        && (sown.has(t.landing) || sown.has(oppositePit(t.landing)) || sown.has(t.move)),
    );
    if (fed) tags.push('fed_match');
  }

  // endgame_error: regret of 2+ stones while the exact solver was active.
  if (exact && regret >= 2) tags.push('endgame_error');

  return tags;
}
