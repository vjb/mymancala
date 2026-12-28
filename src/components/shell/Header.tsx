import React from 'react';
import { RotateCcw, Settings } from 'lucide-react';
import { SkinTheme } from '../../theme';
import { isSkinUnlocked, getSkinUnlockRequirement } from '../../theme/unlocks';

interface HeaderProps {
  currentSkin: SkinTheme;
  onSelectSkin: (skin: SkinTheme) => void;
  onReset: () => void;
  onOpenSettings?: () => void;
  theme: any;
  /** Coach Mode vs Just Play (switches the lens presets). */
  isJustPlay?: boolean;
  onSetJustPlay?: (justPlay: boolean) => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentSkin,
  onSelectSkin,
  onReset,
  onOpenSettings,
  theme,
  isJustPlay = false,
  onSetJustPlay
}) => {
  return (
    <header className={`border-b ${theme.headerBorder} ${theme.headerBg} backdrop-blur-md sticky top-0 z-40 px-3 sm:px-6 py-2 transition-colors w-full overflow-hidden`}>
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
        {/* Brand Mark */}
        <div className="flex items-center space-x-2 shrink-0">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold border shadow-xs ${
            currentSkin === 'porcelain' 
              ? 'bg-[#eae3d5] border-[#d8cfbe] text-[#342e29]' 
              : currentSkin === 'walnut'
              ? 'bg-[#2b1b12] border-[#4a2e1d] text-amber-300'
              : 'bg-[#181a24] border-[#292d3b] text-sky-300'
          }`}>
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="8" cy="12" r="3.5" />
              <circle cx="16" cy="12" r="3.5" />
            </svg>
          </div>
          <div>
            <div className="flex items-center space-x-1.5">
              <h1 className="sr-only sm:not-sr-only font-extrabold text-sm sm:text-base tracking-tight">
                Mancala
              </h1>
              <span className={`hidden sm:inline-block text-floor text-xs uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-full border ${
                currentSkin === 'porcelain'
                  ? 'bg-[#eee7dc] text-[#5e5346] border-[#d8cfbe]'
                  : currentSkin === 'walnut'
                  ? 'bg-[#2a1a12] text-amber-300/90 border-[#4a2e1d]'
                  : 'bg-[#151722] text-sky-300 border-[#2b3042]'
              }`}>
                Coach
              </span>
            </div>
          </div>
        </div>

        {/* Theme Switcher & Fast Reset */}
        <div className="flex items-center space-x-1.5 shrink-0">
          {/* Coach Mode / Just Play */}
          {onSetJustPlay && (
            <div
              role="group"
              aria-label="Coaching"
              className={`flex items-center rounded-xl p-0.5 border text-xs font-bold ${
                currentSkin === 'porcelain' ? 'bg-[#ede5d8] border-[#dbd0c0]' : 'bg-black/30 border-white/10'
              }`}
            >
              {[{ v: false, label: 'Coach' }, { v: true, label: 'Just Play' }].map(({ v, label }) => (
                <button
                  key={label}
                  data-testid={v ? 'mode-just-play' : 'mode-coach'}
                  aria-pressed={isJustPlay === v}
                  onClick={() => onSetJustPlay(v)}
                  className={`px-2 sm:px-2.5 min-h-[44px] rounded-lg transition ${
                    isJustPlay === v
                      ? (currentSkin === 'porcelain' ? 'bg-[#2c2723] text-white' : 'bg-amber-500 text-black')
                      : (currentSkin === 'porcelain' ? 'text-[#4e463f]' : 'text-slate-300 hover:text-white')
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Skin Selector Pill (desktop; on phones themes live in Settings) */}
          <div className={`hidden md:flex items-center rounded-xl p-0.5 border text-xs ${
            currentSkin === 'porcelain' ? 'bg-[#ede5d8] border-[#dbd0c0]' : 'bg-black/30 border-white/10'
          }`}>
            {[
              { id: 'walnut', label: 'Walnut' },
              { id: 'porcelain', label: 'Clay' },
              { id: 'obsidian', label: 'Slate' },
              { id: 'high-contrast', label: 'Contrast' },
              { id: 'emerald', label: 'Emerald' },
              { id: 'amethyst', label: 'Amethyst' }
            ].map((s) => {
              const skinId = s.id as SkinTheme;
              const unlocked = isSkinUnlocked(skinId);
              return (
                <button
                  key={s.id}
                  data-testid={`skin-select-${s.id}`}
                  disabled={!unlocked}
                  onClick={() => unlocked && onSelectSkin(skinId)}
                  title={unlocked ? s.label : `Locked: ${getSkinUnlockRequirement(skinId)}`}
                  className={`px-1.5 sm:px-2 py-1 rounded-lg font-semibold transition text-xs ${
                    currentSkin === s.id
                      ? currentSkin === 'porcelain'
                        ? 'bg-white text-[#2c2723] shadow-xs'
                        : 'bg-white/20 text-white font-bold shadow-xs'
                      : !unlocked
                        ? 'opacity-40 cursor-not-allowed'
                        : `${theme.cardTextMuted} hover:opacity-100`
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>

          {/* Settings Drawer Button */}
          {onOpenSettings && (
            <button
              onClick={onOpenSettings}
              data-testid="header-settings-btn"
              title="Settings & Options"
              className={`flex items-center space-x-1 px-2.5 py-1 rounded-xl border text-xs font-bold transition shadow-xs ${
                currentSkin === 'porcelain'
                  ? 'bg-stone-200 hover:bg-stone-300 text-stone-800 border-stone-300'
                  : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          )}

          {/* Quick Reset Button */}
          <button
            onClick={onReset}
            data-testid="reset-game-btn"
            title="Reset Board"
            className={`flex items-center space-x-1 px-2.5 py-1 rounded-xl border text-xs font-bold transition shadow-xs ${
              currentSkin === 'porcelain'
                ? 'bg-[#2c2723] hover:bg-[#1a1714] text-white border-transparent'
                : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">New</span>
          </button>
        </div>
      </div>
    </header>
  );
};
