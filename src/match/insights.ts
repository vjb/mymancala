// Shared Matching House Rule insights. The overlays, coach, weakness tags and HUD all use these, so they
// can never disagree about what a "match", "trap" or "exposed pit" is. Everything is symmetric: pass
// the player you care about; nothing assumes South.

import { RuleSet, GameState, Player } from '../rules/types';
import { KALAH_P1_STORE, KALAH_P2_STORE, oppositePit, pitsForPlayer, pitOwner } from '../rules/kalah';

export type FreeTurnKind = 'store' | 'match';

const other = (p: Player): Player => (p === 0 ? 1 : 0);
const storeOf = (p: Player) => (p === 0 ? KALAH_P1_STORE : KALAH_P2_STORE);

/** Why playing `pit` gives `state.turn` another turn, or null. */
export function freeTurnKind(rs: RuleSet, state: GameState, pit: number): FreeTurnKind | null {
  const r = rs.apply(state, pit);
  if (!r.extraTurn || r.state.over) return null;
  return r.lastLanding === storeOf(state.turn) ? 'store' : 'match';
}

/** Every legal move for the player to move that gives another turn, with its kind. */
export function freeTurnMoves(rs: RuleSet, state: GameState): { pit: number; kind: FreeTurnKind }[] {
  const out: { pit: number; kind: FreeTurnKind }[] = [];
  for (const pit of rs.legalMoves(state)) {
    const kind = freeTurnKind(rs, state, pit);
    if (kind) out.push({ pit, kind });
  }
  return out;
}

/** `player`'s pits that equal the pit straight across right now (both non-empty). Matches count on either side. */
export function matchingPits(board: readonly number[], player: Player): number[] {
  return pitsForPlayer(player).filter((p) => board[p] > 0 && board[p] === board[oppositePit(p)]);
}

/**
 * `player`'s pits that are one stone short of the pit across: a static "almost a match" cue. (Whether a move can
 * actually land there is the free-turn check's job.)
 */
export function nearMatchPits(board: readonly number[], player: Player): number[] {
  return pitsForPlayer(player).filter((p) => board[p] + 1 === board[oppositePit(p)]);
}

export interface Threat {
  /** The opponent's move. */
  move: number;
  /** Where the matching last stone lands (either side). */
  landing: number;
  /** `victim`'s pit in the matched pair: the landing pit itself if it's on the victim's side, else the pit across. */
  victimPit: number;
  /** After the match, the opponent can immediately land in their store too. */
  followedByStore: boolean;
}

/**
 * Match free turns the opponent of `victim` could take if it were their move on `board`.
 * Use the board after your move to see what you are leaving them.
 */
export function opponentMatchThreats(rs: RuleSet, board: readonly number[], victim: Player): Threat[] {
  const opp = other(victim);
  const s: GameState = { board: [...board], turn: opp, over: false };
  if (rs.isTerminal(s)) return [];
  const threats: Threat[] = [];
  for (const move of rs.legalMoves(s)) {
    const r = rs.apply(s, move);
    if (!r.extraTurn || r.state.over || r.lastLanding === storeOf(opp) || r.lastLanding === undefined) continue;
    const followedByStore = freeTurnMoves(rs, r.state).some((m) => m.kind === 'store');
    const victimPit = pitOwner(r.lastLanding) === victim ? r.lastLanding : oppositePit(r.lastLanding);
    threats.push({ move, landing: r.lastLanding, victimPit, followedByStore });
  }
  return threats;
}

/** `victim`'s pits the opponent can match against next turn (the HUD's "Exposure: X/6"). */
export function exposedPits(rs: RuleSet, board: readonly number[], victim: Player): number[] {
  return [...new Set(opponentMatchThreats(rs, board, victim).map((t) => t.victimPit))].sort((a, b) => a - b);
}

/**
 * Trap pits: `victim`'s pits the opponent can match against AND then immediately hit their store,
 * i.e. two free turns in a row. These are the pits to fix first.
 */
export function trapPits(rs: RuleSet, board: readonly number[], victim: Player): number[] {
  return [
    ...new Set(opponentMatchThreats(rs, board, victim).filter((t) => t.followedByStore).map((t) => t.victimPit)),
  ].sort((a, b) => a - b);
}

/** Longest run of consecutive turns `state.turn` can take starting with `pit` (1 = no free turn). */
export function chainLength(rs: RuleSet, state: GameState, pit: number, limit = 12): number {
  const r = rs.apply(state, pit);
  if (!r.extraTurn || r.state.over || limit <= 1) return 1;
  let best = 0;
  for (const next of rs.legalMoves(r.state)) best = Math.max(best, chainLength(rs, r.state, next, limit - 1));
  return 1 + best;
}

/**
 * How many turns in a row `state.turn` actually takes along a principal variation (the engine's planned line),
 * starting with its first move. Unlike `chainLength` (greedy best case), this is the run the engine endorses.
 */
export function pvRun(rs: RuleSet, state: GameState, pv: readonly number[]): number {
  let cur = state;
  let run = 0;
  for (const move of pv) {
    if (cur.over || cur.turn !== state.turn || !rs.legalMoves(cur).includes(move)) break;
    run++;
    cur = rs.apply(cur, move).state;
  }
  return Math.max(1, run);
}

/**
 * Match threats that the played move leaves but the best move would NOT (blame only what the choice caused), and
 * that the opponent would actually want to play (`isPlausible`, e.g. among their top replies).
 */
export function threatsCausedBy(
  rs: RuleSet, board: readonly number[], me: Player, played: number, best: number,
  isPlausible: (afterBoard: number[], oppMove: number) => boolean = () => true,
): Threat[] {
  const s: GameState = { board: [...board], turn: me, over: false };
  const after = rs.apply(s, played);
  if (after.extraTurn || after.state.over) return [];
  const bestAfter = rs.apply(s, best);
  const bestThreats = bestAfter.extraTurn || bestAfter.state.over
    ? new Set<string>()
    : new Set(opponentMatchThreats(rs, bestAfter.state.board, me).map((t) => `${t.move}:${t.landing}`));
  return opponentMatchThreats(rs, after.state.board, me)
    .filter((t) => !bestThreats.has(`${t.move}:${t.landing}`))
    .filter((t) => isPlausible(after.state.board, t.move));
}
