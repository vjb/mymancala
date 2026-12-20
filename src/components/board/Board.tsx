import React, { useCallback, useMemo } from 'react';
import { P1_STORE, P2_STORE, EvaluatedMove, MoveSimulationResult, RulesConfig } from '../../engine';
import { kalahRuleSet, kalahMatchRuleSet, oppositePit, pitsForPlayer } from '../../rules';
import { freeTurnKind, trapPits } from '../../match/insights';
import { Player } from '../../rules/types';
import { AnimatingState, TutorWarning } from '../../game/gameTypes';
import { SkinTheme } from '../../theme';
import { PitButton } from './PitButton';
import { StorePit } from './StorePit';
import { getNextPitOnArrowKey } from '../../lib/a11y';
import { useTranslation } from '../../i18n';

interface BoardProps {
  displayBoard: number[];
  currentPlayer: number;
  isGameOver: boolean;
  animatingState: AnimatingState | null;
  isMoveLocked: React.MutableRefObject<boolean>;
  analysisResults: EvaluatedMove[];
  showHints: boolean;
  showThreats?: boolean;
  hoverPreview: MoveSimulationResult | null;
  hoveredPit: number | null;
  setHoveredPit: (pit: number | null) => void;
  tutorWarning: TutorWarning | null;
  lastMovedPit: number | null;
  gameMode: string;
  onPitClick: (pit: number) => void;
  onSandboxAdjust: (pitIndex: number, delta: number) => void;
  theme: any;
  currentSkin: SkinTheme;
  bigMode?: boolean;
  tapTwice?: boolean;
  /** Rules in play; Matching House Rule cues appear only for kalah-match. */
  rules?: RulesConfig;
  /** Free-turn chips and preview cues (the "Sowing Path Preview" lens). */
  showFreeTurns?: boolean;
  /** The side the learner plays: house-rule cues only show on that side's turn (not the bot's). */
  cueSide?: number;
  /** Phone-size geometry at any screen width (for boards inside narrow panels such as drills). */
  compact?: boolean;
}

export const Board: React.FC<BoardProps> = ({
  displayBoard,
  currentPlayer,
  isGameOver,
  animatingState,
  isMoveLocked,
  analysisResults,
  showHints,
  showThreats = false,
  hoverPreview,
  hoveredPit,
  setHoveredPit,
  tutorWarning,
  lastMovedPit,
  gameMode,
  onPitClick,
  onSandboxAdjust,
  theme,
  currentSkin,
  bigMode = false,
  tapTwice = false,
  rules,
  showFreeTurns = false,
  cueSide,
  compact = false
}) => {
  const { t } = useTranslation();

  // Matching House Rule cues, computed once per render for the whole board.
  const houseRule = Boolean(rules?.matchFreeTurn);
  const cueData = useMemo(() => {
    if (!houseRule || isGameOver || animatingState) return null;
    if (cueSide !== undefined && cueSide !== currentPlayer) return null; // the bot's turn: no cues for its moves
    const me = currentPlayer as Player;
    const state = { board: displayBoard, turn: me, over: false };
    const freeTurns = new Map<number, 'store' | 'match' | null>();
    for (const p of pitsForPlayer(me)) {
      if (displayBoard[p] > 0) freeTurns.set(p, freeTurnKind(kalahMatchRuleSet, state, p));
    }
    // While previewing, traps are what the previewed move would leave; otherwise what exists now.
    const trapBoard = hoverPreview ? hoverPreview.newBoard : displayBoard;
    // A move that earns another turn gives the opponent no immediate reply, so it leaves no trap yet.
    const traps = new Set(hoverPreview?.earnedFreeTurn ? [] : trapPits(kalahMatchRuleSet, trapBoard, me));
    const isMatch = Boolean(
      hoverPreview && hoverPreview.earnedFreeTurn && !hoverPreview.isGameOver && hoverPreview.lastLanding !== (me === 0 ? P1_STORE : P2_STORE)
    );
    return {
      freeTurns,
      traps,
      previewIsMatch: isMatch,
      previewMatchPartner: isMatch && hoverPreview ? oppositePit(hoverPreview.lastLanding) : null,
      previewPathPits: hoverPreview ? hoverPreview.path.slice(0, -1) : [],
    };
  }, [houseRule, isGameOver, animatingState, currentPlayer, displayBoard, hoverPreview, cueSide]);

  const cuesFor = (pitIndex: number) =>
    cueData
      ? {
          previewPathPits: cueData.previewPathPits,
          previewIsMatch: cueData.previewIsMatch,
          previewMatchPartner: cueData.previewMatchPartner,
          isTrap: cueData.traps.has(pitIndex),
          freeTurnKind: cueData.freeTurns.get(pitIndex) ?? null,
          showFreeTurns,
        }
      : undefined;

  // One plain-language line describing the previewed move's outcome (fixed height: no layout shift).
  const previewOutcome = hoverPreview && houseRule
    ? `${hoverPreview.isGameOver ? t('preview.gameEnds') : hoverPreview.earnedFreeTurn ? (cueData?.previewIsMatch ? t('preview.match') : t('preview.store')) : t('preview.end')}${
        cueData && cueData.traps.size > 0 ? ` · ${t('preview.trapWarning')}` : ''
      }`
    : null;
  const northPits = [12, 11, 10, 9, 8, 7];
  const southPits = [0, 1, 2, 3, 4, 5];

  const handlePitKeyDown = useCallback((currentPit: number, e: React.KeyboardEvent) => {
    const nextPit = getNextPitOnArrowKey(currentPit, e.key);
    if (nextPit !== null) {
      e.preventDefault();
      const targetBtn = document.querySelector<HTMLButtonElement>(`[data-testid="pit-${nextPit}"]`);
      if (targetBtn) targetBtn.focus();
    }
  }, []);

  return (
    /* CRITICAL: Explicit dir="ltr" ensures the physical board layout NEVER mirrors in RTL locales! */
    <div
      dir="ltr"
      className={`relative ${compact ? 'p-1.5 rounded-3xl border-2' : 'p-1.5 sm:p-5 rounded-3xl sm:rounded-4xl border-2 sm:border-4'} shadow-2xl transition-all duration-300 ${theme.boardBg} ${theme.boardBorder} w-full overflow-hidden`}
    >
      {/* Inlay Trim */}
      <div className={`absolute inset-1 sm:inset-2 border ${theme.boardTrim} rounded-xl sm:rounded-2xl pointer-events-none`} />

      <div className={`relative flex items-center justify-between ${compact ? 'gap-1' : 'gap-1 sm:gap-3'}`}>
        {/* Left Store: Player 2 (North) */}
        <StorePit
          storeIndex={P2_STORE}
          title={t('board.p2Store')}
          label={cueSide === 0 ? "Bot" : cueSide === 1 ? "You" : "P2"}
          player="p2"
          stones={displayBoard[P2_STORE]}
          animatingState={animatingState}
          hoverPreview={hoverPreview}
          gameMode={gameMode}
          currentSkin={currentSkin}
          theme={theme}
          onSandboxAdjust={(delta) => onSandboxAdjust(P2_STORE, delta)}
          bigMode={bigMode}
          compact={compact}
        />

        {/* Center Playable Pits */}
        <div className={`flex-1 flex flex-col ${compact ? 'gap-2' : 'gap-2 sm:gap-3.5'} min-w-0`}>
          {/* North Row (Indices 12 down to 7) */}
          <div className={`grid grid-cols-6 ${compact ? 'gap-0.5' : 'gap-0.5 sm:gap-2.5'}`}>
            {northPits.map((pitIndex) => {
              const stones = displayBoard[pitIndex];
              const isLegal = currentPlayer === 1 && stones > 0 && !isGameOver && !animatingState && !isMoveLocked.current;
              const evalData = analysisResults.find(m => m.pit === pitIndex);
              const labelText = `P${kalahRuleSet.layout.label(pitIndex).replace('Pit ', '')}`;

              return (
                <PitButton
                  key={pitIndex}
                  pitIndex={pitIndex}
                  label={labelText}
                  stones={stones}
                  isLegal={isLegal}
                  evalData={evalData}
                  showHints={showHints}
                  showThreats={showThreats}
                  animatingState={animatingState}
                  lastMovedPit={lastMovedPit}
                  hoverPreview={hoverPreview}
                  tutorWarning={tutorWarning}
                  gameMode={gameMode}
                  player="p2"
                  currentSkin={currentSkin}
                  theme={theme}
                  bigMode={bigMode}
                  tapTwice={tapTwice}
                  isCurrentTurn={currentPlayer === 1}
                  onKeyDown={(e) => handlePitKeyDown(pitIndex, e)}
                  cues={cuesFor(pitIndex)}
                  compact={compact}
                  onClick={() => {
                    if (gameMode === 'sandbox') onSandboxAdjust(pitIndex, 1);
                    else if (isLegal) onPitClick(pitIndex);
                  }}
                  onHover={() => !animatingState && setHoveredPit(pitIndex)}
                  onLeave={() => setHoveredPit(null)}
                  onSandboxAdjust={(delta) => onSandboxAdjust(pitIndex, delta)}
                />
              );
            })}
          </div>

          {/* Center Inlay & Dynamic Flow Indicator */}
          <div className="flex items-center justify-between px-3 py-1 text-xs font-mono font-semibold min-h-[22px]">
            {previewOutcome ? (
              <span data-testid="preview-outcome" className="w-full text-center text-amber-200 font-bold" aria-live="polite">
                {previewOutcome}
              </span>
            ) : hoverPreview ? (
              <>
                <span className="text-amber-400/90 animate-pulse">{t('board.ccwFlow')}</span>
                <span className="text-emerald-400/90 animate-pulse">{t('board.ownStorePoints')}</span>
              </>
            ) : (
              <div className="w-full flex items-center justify-center opacity-25">
                <div className="h-px w-32 bg-gradient-to-r from-transparent via-current to-transparent" />
              </div>
            )}
          </div>

          {/* South Row (Indices 0 to 5) */}
          <div className={`grid grid-cols-6 ${compact ? 'gap-0.5' : 'gap-0.5 sm:gap-2.5'}`}>
            {southPits.map((pitIndex) => {
              const stones = displayBoard[pitIndex];
              const isLegal = currentPlayer === 0 && stones > 0 && !isGameOver && !animatingState && !isMoveLocked.current;
              const evalData = analysisResults.find(m => m.pit === pitIndex);
              const labelText = `P${kalahRuleSet.layout.label(pitIndex).replace('Pit ', '')}`;

              return (
                <PitButton
                  key={pitIndex}
                  pitIndex={pitIndex}
                  label={labelText}
                  stones={stones}
                  isLegal={isLegal}
                  evalData={evalData}
                  showHints={showHints}
                  showThreats={showThreats}
                  animatingState={animatingState}
                  lastMovedPit={lastMovedPit}
                  hoverPreview={hoverPreview}
                  tutorWarning={tutorWarning}
                  gameMode={gameMode}
                  player="p1"
                  currentSkin={currentSkin}
                  theme={theme}
                  bigMode={bigMode}
                  tapTwice={tapTwice}
                  isCurrentTurn={currentPlayer === 0}
                  onKeyDown={(e) => handlePitKeyDown(pitIndex, e)}
                  cues={cuesFor(pitIndex)}
                  compact={compact}
                  onClick={() => {
                    if (gameMode === 'sandbox') onSandboxAdjust(pitIndex, 1);
                    else if (isLegal) onPitClick(pitIndex);
                  }}
                  onHover={() => !animatingState && setHoveredPit(pitIndex)}
                  onLeave={() => setHoveredPit(null)}
                  onSandboxAdjust={(delta) => onSandboxAdjust(pitIndex, delta)}
                />
              );
            })}
          </div>
        </div>

        {/* Right Store: Player 1 (South) */}
        <StorePit
          storeIndex={P1_STORE}
          title={t('board.p1Store')}
          label={cueSide === 0 ? "You" : cueSide === 1 ? "Bot" : "P1"}
          player="p1"
          stones={displayBoard[P1_STORE]}
          animatingState={animatingState}
          hoverPreview={hoverPreview}
          gameMode={gameMode}
          currentSkin={currentSkin}
          theme={theme}
          onSandboxAdjust={(delta) => onSandboxAdjust(P1_STORE, delta)}
          bigMode={bigMode}
          compact={compact}
        />
      </div>
    </div>
  );
};
