import React, { useRef, useEffect, useState } from 'react';
import { EvaluatedMove, MoveSimulationResult } from '../../engine';
import { AnimatingState, TutorWarning } from '../../game/gameTypes';
import { SkinTheme } from '../../theme';
import { PebbleCluster } from '../../Pebble';
import { getPitHighlight, getHighlightStyle } from './highlights';
import { getPitAriaLabel } from '../../lib/a11y';
import { useTranslation } from '../../i18n';

interface PitButtonProps {
  pitIndex: number;
  label: string;
  stones: number;
  isLegal: boolean;
  evalData?: EvaluatedMove;
  showHints: boolean;
  showThreats?: boolean;
  animatingState: AnimatingState | null;
  lastMovedPit: number | null;
  hoverPreview: MoveSimulationResult | null;
  tutorWarning: TutorWarning | null;
  gameMode: string;
  player: 'p1' | 'p2';
  currentSkin: SkinTheme;
  theme: any;
  onClick: () => void;
  onHover: () => void;
  onLeave: () => void;
  onSandboxAdjust: (delta: number) => void;
  bigMode?: boolean;
  tapTwice?: boolean;
  isCurrentTurn?: boolean;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  /** Fixed phone-size geometry regardless of screen width. */
  compact?: boolean;
  /** Matching House Rule cues (see highlights.ts). */
  cues?: {
    previewPathPits?: readonly number[];
    previewIsMatch?: boolean;
    previewMatchPartner?: number | null;
    isTrap?: boolean;
    freeTurnKind?: 'store' | 'match' | null;
    showFreeTurns?: boolean;
  };
}

export const PitButton: React.FC<PitButtonProps> = ({
  compact = false,
  pitIndex,
  label,
  stones,
  isLegal,
  evalData,
  showHints,
  showThreats = false,
  animatingState,
  lastMovedPit,
  hoverPreview,
  tutorWarning,
  gameMode,
  player,
  currentSkin,
  theme,
  onClick,
  onHover,
  onLeave,
  onSandboxAdjust,
  bigMode = false,
  tapTwice = false,
  isCurrentTurn = true,
  onKeyDown,
  cues
}) => {
  const { t } = useTranslation();
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const didLongPressFireRef = useRef(false);
  const armedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  // 350ms touch long-press preview with cancel on scroll (>10px) or touch end
  const handleTouchStart = (e: React.TouchEvent) => {
    if (!isLegal) return;
    const touch = e.touches[0];
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
    didLongPressFireRef.current = false;

    longPressTimerRef.current = setTimeout(() => {
      didLongPressFireRef.current = true;
      onHover();
    }, 350);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartPosRef.current) return;
    const touch = e.touches[0];
    const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
    const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);

    if (dx > 10 || dy > 10) {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
      if (didLongPressFireRef.current) onLeave();
      armedRef.current = false;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);

    if (didLongPressFireRef.current) {
      e.preventDefault();
      onLeave();
      armedRef.current = false;
      return;
    }

    if (!isLegal) return;

    if (tapTwice) {
      e.preventDefault();
      if ((hoverPreview && hoverPreview.pit === pitIndex) || armedRef.current) {
        armedRef.current = false;
        onLeave();
        onClick();
      } else {
        armedRef.current = true;
        onHover();
      }
    } else {
      e.preventDefault();
      onLeave();
      onClick();
    }
  };

  const handleTouchCancel = () => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    armedRef.current = false;
    onLeave();
  };

  // Evaluate single highlight state with strict precedence
  const isBestMove = Boolean(showHints && evalData && evalData.rank === 1);
  const isOpponentThreat = Boolean(tutorWarning?.explanation?.opponentThreatPit === pitIndex);

  const highlightKind = getPitHighlight({
    pitIndex,
    currentPlayer: player === 'p1' ? 0 : 1,
    isLegal,
    isGameOver: false,
    isAnimating: Boolean(animatingState),
    previewSourcePit: hoverPreview ? hoverPreview.pit : null,
    previewLandingPit: hoverPreview ? hoverPreview.lastLanding : null,
    previewCapturedPit: hoverPreview ? hoverPreview.capturedFromPit : null,
    showBestMove: showHints,
    showThreats,
    isBestMove,
    isOpponentThreat,
    lastMovedPit,
    isLastMoveActive: Boolean(lastMovedPit === pitIndex && !animatingState),
    ...cues
  });

  const highlightStyle = getHighlightStyle(highlightKind, currentSkin);

  // Screen readers hear the same house-rule cue that sighted players see on the badge.
  const cueKey =
    highlightKind === 'freeStore' ? 'cue.freeStore'
    : highlightKind === 'freeMatch' ? 'cue.freeMatch'
    : highlightKind === 'trap' ? 'cue.trap'
    : null;
  const ariaLabel = getPitAriaLabel(
    pitIndex,
    stones,
    isLegal,
    isBestMove,
    player,
    isCurrentTurn,
    tapTwice,
    t
  ) + (cueKey ? `, ${t(cueKey)}` : '');

  const isSown = animatingState?.currentPit === pitIndex && animatingState.phase === 'sow';
  const isCaptured = animatingState?.phase === 'capture' && animatingState.capturedPit === pitIndex;

  return (
    <button
      data-testid={`pit-${pitIndex}`}
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onClick={onClick}
      // Hover preview only for a real mouse: touch browsers fire synthetic mouseenter after taps (e.g. on a modal
      // card above the board), which left a stuck preview hiding the resting cues (Gemini playtest L1).
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') onHover(); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') onLeave(); }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      className={`relative flex flex-col items-center justify-between ${compact ? 'px-0.5 py-1 rounded-xl' : 'px-0.5 py-1 sm:p-2 rounded-xl sm:rounded-2xl'} transition-all duration-150 select-none touch-manipulation border ${theme.pitBg} ${theme.pitBorder} ${theme.pitShadowClass} ${
        compact ? 'min-h-[50px] min-w-0 h-24' : bigMode ? 'min-h-[56px] min-w-0 sm:min-w-[56px] h-28 sm:h-40' : 'min-h-[50px] min-w-0 sm:min-w-[44px] h-24 sm:h-36'
      } ${
        isSown
          ? 'ring-2 ring-amber-400 bg-amber-400/25 scale-[1.04] shadow-[0_0_18px_rgba(251,191,36,0.6)] animate-drop-ripple'
          : isCaptured
          ? 'ring-2 ring-rose-500 bg-rose-500/25 scale-[0.98] shadow-[0_0_18px_rgba(244,63,94,0.6)] animate-pulse'
          : isLegal
          ? `cursor-pointer ${theme.pitHoverBorder} hover:scale-[1.02] active:scale-95 focus:outline-hidden focus:ring-2 focus:ring-yellow-400`
          : 'cursor-default opacity-85 focus:outline-hidden'
      } ${highlightStyle.ringClass}`}
    >
      {/* Pit Header & Single Highlight Badge */}
      <div className={`flex flex-wrap items-center justify-between gap-0.5 w-full text-xs font-mono ${theme.cardTextMuted}`}>
        {/* The pit number always stays visible: the coach, HUD and drills all refer to pits by number. */}
        <span className="font-bold">{label}</span>

        {highlightStyle.badge && (
          <span
            className={`px-0.5 xl:px-1.5 py-0.5 rounded text-xs font-extrabold border leading-none ${highlightStyle.badge.color}`}
            aria-hidden="true"
          >
            {/* Words only where pits are wide enough to hold the pit number AND the word (xl); glyphs elsewhere. */}
            <span className={compact ? '' : 'xl:hidden'}>{highlightStyle.badge.short ?? highlightStyle.badge.text}</span>
            {!compact && <span className="hidden xl:inline">{highlightStyle.badge.text}</span>}
          </span>
        )}
      </div>

      {/* Tactile Pebble Mound */}
      <PebbleCluster count={stones} theme={currentSkin} player={player} />

      {/* Etched Count Numerals (Guaranteed >= 12px at scale M) */}
      <div
        data-testid={`pit-count-${pitIndex}`}
        className={`text-xs sm:text-base font-mono font-black px-2.5 py-0.5 rounded-xl border shadow-sm ${theme.pitCountBg} ${theme.pitCountText}`}
      >
        {stones}
      </div>

      {/* Sandbox manual adjustments */}
      {gameMode === 'sandbox' && (
        <div className={`absolute ${player === 'p2' ? '-top-2' : '-bottom-2'} flex gap-1 z-20`}>
          <button
            data-testid={`sandbox-minus-${pitIndex}`}
            onClick={(e) => {
              e.stopPropagation();
              onSandboxAdjust(-1);
            }}
            className="w-5 h-5 bg-rose-600 rounded text-xs flex items-center justify-center text-white font-bold"
            aria-label={`Subtract stone from pit ${pitIndex}`}
          >
            -
          </button>
          <button
            data-testid={`sandbox-plus-${pitIndex}`}
            onClick={(e) => {
              e.stopPropagation();
              onSandboxAdjust(1);
            }}
            className="w-5 h-5 bg-emerald-600 rounded text-xs flex items-center justify-center text-white font-bold"
            aria-label={`Add stone to pit ${pitIndex}`}
          >
            +
          </button>
        </div>
      )}
    </button>
  );
};
