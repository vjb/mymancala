import React, { useState, useEffect } from 'react';
import { RulesModal } from '../../RulesModal';
import { GameReviewModal, GameReviewData } from '../../GameReviewModal';
import { DiagnosticsModal } from '../modals/DiagnosticsModal';
import { TutorialModal } from '../modals/TutorialModal';
import { AudiencePickerModal, AudienceProfile } from '../modals/AudiencePickerModal';
import { HighlightLegendModal } from '../modals/HighlightLegendModal';
import { ReplayModal } from '../modals/ReplayModal';
import { BotSelectModal } from '../modals/BotSelectModal';
import { InstallPrompt } from '../pwa/InstallPrompt';
import { SkinTheme } from '../../theme';
import { DiagnosticResult } from '../../preflight-diagnostics';
import { GameStateRecord } from '../../game/gameTypes';
import { recordActivity } from '../../progress/progress';

export interface AppModalsProps {
  /** The Matching House Rule is in play: rules, legend and tutorial teach it instead of captures. */
  houseRule?: boolean;
  gameState?: GameStateRecord;
  rulesOpen: boolean;
  setRulesOpen: (open: boolean) => void;
  gameReviewOpen: boolean;
  setGameReviewOpen: (open: boolean) => void;
  diagnosticsOpen: boolean;
  setDiagnosticsOpen: (open: boolean) => void;
  tutorialOpen: boolean;
  setTutorialOpen: (open: boolean) => void;
  audienceOpen: boolean;
  setAudienceOpen: (open: boolean) => void;
  legendOpen: boolean;
  setLegendOpen: (open: boolean) => void;
  currentSkin: SkinTheme;
  gameReviewData: GameReviewData;
  colorblindSafe: boolean;
  onRematch: () => void;
  onPracticeMistakes?: () => void;
  diagResults: DiagnosticResult[];
  isDiagRunning: boolean;
  handleRunDiagnostics: () => void;
  handleSelectProfile: (profile: AudienceProfile) => void;
  botSelectOpen?: boolean;
  setBotSelectOpen?: (open: boolean) => void;
  selectedBotId?: string;
  onSelectBot?: (botId: string) => void;
  theme?: any;
}

export const AppModals: React.FC<AppModalsProps> = ({
  houseRule = false,
  gameState,
  rulesOpen,
  setRulesOpen,
  gameReviewOpen,
  setGameReviewOpen,
  diagnosticsOpen,
  setDiagnosticsOpen,
  tutorialOpen,
  setTutorialOpen,
  audienceOpen,
  setAudienceOpen,
  legendOpen,
  setLegendOpen,
  currentSkin,
  gameReviewData,
  colorblindSafe,
  onRematch,
  onPracticeMistakes,
  diagResults,
  isDiagRunning,
  handleRunDiagnostics,
  handleSelectProfile,
  botSelectOpen = false,
  setBotSelectOpen,
  selectedBotId = 'gary',
  onSelectBot,
  theme
}) => {
  const [replayOpen, setReplayOpen] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.location.hash.startsWith('#/r/');
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleHash = () => {
      if (typeof window !== 'undefined' && window.location.hash.startsWith('#/r/')) {
        setReplayOpen(true);
      }
    };
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  return (
    <>
      <RulesModal
        isOpen={rulesOpen}
        onClose={() => setRulesOpen(false)}
        currentSkin={currentSkin}
        onOpenTutorial={() => { setRulesOpen(false); setTutorialOpen(true); }}
        onOpenLegend={() => { setRulesOpen(false); setLegendOpen(true); }}
        houseRule={houseRule}
      />
      <GameReviewModal
        isOpen={gameReviewOpen}
        onClose={() => setGameReviewOpen(false)}
        gameState={gameState}
        onRematch={onRematch}
        reviewData={gameReviewData}
        colorblindSafe={colorblindSafe}
        onPracticeMistakes={onPracticeMistakes}
      />
      {diagnosticsOpen && (
        <DiagnosticsModal
          results={diagResults}
          isRunning={isDiagRunning}
          onRun={handleRunDiagnostics}
          onClose={() => setDiagnosticsOpen(false)}
        />
      )}
      <TutorialModal
        isOpen={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onComplete={() => { recordActivity({ type: 'tutorial_completed' }); }}
        currentSkin={currentSkin}
        houseRule={houseRule}
      />
      <AudiencePickerModal
        isOpen={audienceOpen}
        onClose={() => setAudienceOpen(false)}
        onSelectProfile={handleSelectProfile}
        currentSkin={currentSkin}
      />
      <HighlightLegendModal
        isOpen={legendOpen}
        onClose={() => setLegendOpen(false)}
        currentSkin={currentSkin}
        houseRule={houseRule}
      />
      <ReplayModal
        isOpen={replayOpen}
        onClose={() => {
          setReplayOpen(false);
          try {
            if (window.location.hash.startsWith('#/r/')) {
              window.history.replaceState(null, '', window.location.pathname);
            }
          } catch {}
        }}
        theme={{ cardBorder: 'border-white/10', cardBg: 'bg-[#1c1612]' }}
        currentSkin={currentSkin}
      />
      <InstallPrompt
        hasCompletedFirstGame={gameReviewData?.totalMoves > 0}
        theme={{ cardBorder: 'border-white/10' }}
      />
      {botSelectOpen && setBotSelectOpen && onSelectBot && (
        <BotSelectModal
          isOpen={botSelectOpen}
          onClose={() => setBotSelectOpen(false)}
          selectedBotId={selectedBotId}
          onSelectBot={onSelectBot}
          currentSkin={currentSkin}
          theme={theme || { cardBg: 'bg-zinc-900', cardBorder: 'border-white/10' }}
          houseRule={houseRule}
        />
      )}
    </>
  );
};
