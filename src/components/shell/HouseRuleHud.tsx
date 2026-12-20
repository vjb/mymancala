import React, { useMemo } from 'react';
import { kalahMatchRuleSet as rs, formatPitLabel, KALAH_P1_STORE, KALAH_P2_STORE } from '../../rules/kalah';
import { freeTurnMoves, trapPits, exposedPits } from '../../match/insights';
import { Player } from '../../rules/types';

interface HouseRuleHudProps {
  board: number[];
  /** The player the HUD speaks for (the human in a bot game). */
  me: Player;
  /** Engine's projected final margin for `me`, in stones (estimate or exact), or null while thinking. */
  projected: number | null;
  projectedExact: boolean;
  isGameOver: boolean;
  theme: any;
  currentSkin: string;
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** Compact house-rule HUD: lead now vs projected, free turns available, and your safety. */
export const HouseRuleHud: React.FC<HouseRuleHudProps> = ({ board, me, projected, projectedExact, isGameOver, theme, currentSkin }) => {
  const opp: Player = me === 0 ? 1 : 0;
  const data = useMemo(() => {
    const mine = freeTurnMoves(rs, { board, turn: me, over: false });
    const theirs = freeTurnMoves(rs, { board, turn: opp, over: false });
    return {
      lead: board[me === 0 ? KALAH_P1_STORE : KALAH_P2_STORE] - board[me === 0 ? KALAH_P2_STORE : KALAH_P1_STORE],
      myStore: mine.filter((m) => m.kind === 'store').length,
      myMatch: mine.filter((m) => m.kind === 'match').length,
      oppStore: theirs.filter((m) => m.kind === 'store').length,
      oppMatch: theirs.filter((m) => m.kind === 'match').length,
      traps: trapPits(rs, board, me),
      exposed: exposedPits(rs, board, me).length,
    };
  }, [board, me, opp]);

  if (isGameOver) return null;
  const cell = `p-2 rounded-xl border flex flex-col gap-0.5 min-w-0 ${
    currentSkin === 'porcelain' ? 'bg-[#ede5d8] border-[#dbd0c0]' : 'bg-black/30 border-white/10'
  }`;
  const label = `text-xs font-bold uppercase tracking-wide ${theme.cardTextMuted}`;

  return (
    <section aria-label="House rule overview" data-testid="house-rule-hud" className="grid grid-cols-3 gap-1.5 sm:gap-2 text-xs">
      <div className={cell}>
        <span className={label}>Lead</span>
        <span className="font-mono font-bold" data-testid="hud-lead">Now {signed(data.lead)}</span>
        <span className={`font-mono ${theme.cardTextMuted}`}>
          {projectedExact ? 'Final' : 'Likely'} {projected === null ? '…' : signed(Math.round(projected))}
        </span>
      </div>
      <div className={cell}>
        <span className={label}>Free turns</span>
        <span data-testid="hud-free-turns">You: {data.myStore} store, {data.myMatch} match</span>
        <span className={theme.cardTextMuted}>Them: {data.oppStore} store, {data.oppMatch} match</span>
      </div>
      <div className={cell}>
        <span className={label}>Safety</span>
        <span data-testid="hud-safety">
          {data.traps.length ? <span className="text-orange-300 font-bold">⚠ Trap: {data.traps.map(formatPitLabel).join(', ')}</span> : 'No traps'}
        </span>
        <span className={theme.cardTextMuted}>Exposed {data.exposed}/6</span>
      </div>
    </section>
  );
};
