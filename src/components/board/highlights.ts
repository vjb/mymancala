/**
 * src/components/board/highlights.ts
 * Pure deterministic highlight assignment for Mancala pits.
 * Enforces strict precedence: preview > best > lastMove > threat > playable > none.
 * Single active role per pit.
 */

export type HighlightKind =
  | 'none'
  | 'playable'    // Soft gold ring: legal pit on current player's turn
  | 'preview'     // Thick gold glow: source pit of active touch/hover preview
  | 'landing'     // Soft emerald pulse: final landing pit during preview
  | 'captured'    // Crimson pulse: opponent pit captured during preview
  | 'best'        // Gold star badge + emerald ring: engine top pick (lens gated)
  | 'threat'      // Dashed amber ring: opponent pit holding tactical threat (lens gated)
  | 'lastMove'    // Faint dashed white ring: pit played on prior turn (fades in 2.5s)
  // Matching House Rule cues
  | 'path'        // Pit a previewed sowing passes through
  | 'match'       // Preview landing pit that makes a match (another turn)
  | 'matchPartner'// The opposite pit it matches
  | 'trap'        // Your pit the opponent can match against and then hit their store
  | 'freeStore'   // Legal pit whose move ends in your store (another turn)
  | 'freeMatch';  // Legal pit whose move ends in a match (another turn)

export interface PitHighlightContext {
  pitIndex: number;
  currentPlayer: number; // 0 (South) or 1 (North)
  isLegal: boolean;
  isGameOver: boolean;
  isAnimating: boolean;

  // Active preview state
  previewSourcePit: number | null;
  previewLandingPit: number | null;
  previewCapturedPit: number | null;

  // Lens states
  showBestMove: boolean;     // lenses.bestMoveHighlight
  showThreats: boolean;      // lenses.threatPits

  // Engine evaluation data
  isBestMove: boolean;
  isOpponentThreat: boolean;

  // Last move tracking
  lastMovedPit: number | null;
  isLastMoveActive: boolean; // true if within 2500ms and not dismissed

  // Matching House Rule cues (all optional so other variants are unaffected)
  previewPathPits?: readonly number[];
  previewIsMatch?: boolean;
  previewMatchPartner?: number | null;
  /** Trap pits: after the previewed move while previewing, otherwise right now. */
  isTrap?: boolean;
  /** Free-turn kind of this pit's move, if legal (shown when free-turn cues are on). */
  freeTurnKind?: 'store' | 'match' | null;
  showFreeTurns?: boolean;
}

/**
 * Strict precedence resolver:
 * preview/landing/captured > best > lastMove > threat > playable > none
 */
export function getPitHighlight(ctx: PitHighlightContext): HighlightKind {
  // If moving pebbles are currently animating, suppress static highlights
  if (ctx.isAnimating) return 'none';

  // 1. PREVIEW PRECEDENCE (Active hover or 350ms touch preview)
  if (ctx.previewSourcePit !== null) {
    if (ctx.pitIndex === ctx.previewSourcePit) return 'preview';
    if (ctx.pitIndex === ctx.previewLandingPit) return ctx.previewIsMatch ? 'match' : 'landing';
    if (ctx.pitIndex === ctx.previewCapturedPit) return 'captured';
    if (ctx.previewIsMatch && ctx.pitIndex === ctx.previewMatchPartner) return 'matchPartner';
    if (ctx.showThreats && ctx.isTrap) return 'trap';
    if (ctx.previewPathPits?.includes(ctx.pitIndex)) return 'path';
    return 'none';
  }

  // 2. BEST MOVE PRECEDENCE
  if (ctx.showBestMove && ctx.isBestMove && !ctx.isGameOver) {
    return 'best';
  }

  // 2b. TRAP: your pit the opponent can match against and then hit their store
  if (ctx.showThreats && ctx.isTrap && !ctx.isGameOver) {
    return 'trap';
  }

  // 2c. FREE TURN CUES on legal pits (house rule)
  if (ctx.showFreeTurns && ctx.isLegal && ctx.freeTurnKind && !ctx.isGameOver) {
    return ctx.freeTurnKind === 'store' ? 'freeStore' : 'freeMatch';
  }

  // 3. LAST MOVE PRECEDENCE (prior move source, expires in 2.5s)
  if (ctx.lastMovedPit === ctx.pitIndex && ctx.isLastMoveActive && !ctx.isGameOver) {
    return 'lastMove';
  }

  // 4. THREAT PIT PRECEDENCE (opponent tactical threats)
  if (ctx.showThreats && ctx.isOpponentThreat && !ctx.isGameOver) {
    return 'threat';
  }

  // 5. PLAYABLE PRECEDENCE (current player's legal pits)
  if (ctx.isLegal && !ctx.isGameOver) {
    return 'playable';
  }

  return 'none';
}

export interface HighlightStyle {
  ringClass: string;
  /** `short` is a one-glyph form for narrow phone pits (each meaning has its own glyph, never colour alone). */
  badge: { text: string; color: string; short?: string } | null;
}

const SHORT_BADGE: Partial<Record<HighlightKind, string>> = {
  landing: '↓', captured: '✕', best: '★', lastMove: '•', threat: '⚡',
  // freeMatch (at rest: "this move makes a match") gets its own glyph so "=" only ever means a matched pair.
  match: '=', matchPartner: '=', trap: '!', freeStore: '⟳', freeMatch: '⇄',
};

/**
 * Returns Tailwind styling tokens for a given HighlightKind.
 */
/** Light theme (Clay/porcelain): dark text on pale chips so every badge clears WCAG AA contrast. */
const LIGHT_BADGE: Partial<Record<HighlightKind, string>> = {
  match: 'bg-lime-100 text-lime-900 border-lime-700 font-extrabold',
  matchPartner: 'bg-lime-100 text-lime-900 border-lime-700 font-extrabold',
  trap: 'bg-orange-100 text-orange-900 border-orange-700 font-bold',
  freeStore: 'bg-amber-100 text-amber-900 border-amber-700 font-bold',
  freeMatch: 'bg-lime-100 text-lime-900 border-lime-700 font-bold',
  landing: 'bg-emerald-100 text-emerald-900 border-emerald-700',
  captured: 'bg-rose-100 text-rose-900 border-rose-700',
  best: 'bg-emerald-100 text-emerald-900 border-emerald-700 font-bold',
  lastMove: 'bg-stone-100 text-stone-900 border-stone-600',
  threat: 'bg-amber-100 text-amber-900 border-amber-700',
};

export function getHighlightStyle(kind: HighlightKind, skin = 'walnut'): HighlightStyle {
  const style = baseHighlightStyle(kind, skin);
  if (!style.badge) return style;
  const color = skin === 'porcelain' ? LIGHT_BADGE[kind] ?? style.badge.color : style.badge.color;
  return { ...style, badge: { ...style.badge, color, short: SHORT_BADGE[kind] ?? style.badge.text } };
}

function baseHighlightStyle(kind: HighlightKind, skin: string): HighlightStyle {
  const isHighContrast = skin === 'high-contrast';

  if (isHighContrast) {
    switch (kind) {
      case 'preview':
        return {
          ringClass: 'ring-4 ring-yellow-400 bg-yellow-400/30',
          badge: null
        };
      case 'landing':
        return {
          ringClass: 'ring-4 ring-lime-400 bg-lime-400/30 animate-pulse',
          badge: { text: 'LAND', color: 'bg-black text-lime-300 border border-lime-400 font-extrabold' }
        };
      case 'captured':
        return {
          ringClass: 'ring-4 ring-rose-500 bg-rose-950/60 animate-pulse',
          badge: { text: 'CAPT', color: 'bg-black text-rose-300 border border-rose-500 font-extrabold' }
        };
      case 'best':
        return {
          ringClass: 'ring-4 ring-yellow-300 bg-yellow-400/20',
          badge: { text: '★', color: 'bg-black text-yellow-300 border border-yellow-300 font-black' } // short: fits a 360px pit; aria-label says "best"
        };
      case 'lastMove':
        return {
          ringClass: 'ring-2 ring-dashed ring-white',
          badge: { text: 'LAST', color: 'bg-black text-white border border-white font-bold' }
        };
      case 'threat':
        return {
          ringClass: 'ring-4 ring-dashed ring-yellow-400 bg-yellow-400/20',
          badge: { text: 'THREAT', color: 'bg-black text-yellow-300 border border-dashed border-yellow-400 font-bold' }
        };
      case 'playable':
        return {
          ringClass: 'ring-2 ring-yellow-400 hover:ring-4 hover:ring-yellow-300',
          badge: null
        };
      case 'path':
        return { ringClass: 'ring-2 ring-dotted ring-cyan-300 bg-cyan-950/60', badge: null };
      case 'match':
        return {
          ringClass: 'ring-4 ring-double ring-lime-300 bg-lime-400/30',
          badge: { text: 'MATCH', color: 'bg-black text-lime-300 border border-lime-300 font-extrabold' }
        };
      case 'matchPartner':
        return {
          ringClass: 'ring-4 ring-double ring-lime-300',
          badge: { text: '=', color: 'bg-black text-lime-300 border border-lime-300 font-extrabold' }
        };
      case 'trap':
        return {
          ringClass: 'ring-4 ring-dashed ring-orange-400 bg-orange-500/20',
          badge: { text: 'TRAP', color: 'bg-black text-orange-300 border border-dashed border-orange-400 font-extrabold' }
        };
      case 'freeStore':
        return {
          ringClass: 'ring-2 ring-yellow-300',
          badge: { text: 'STORE', color: 'bg-black text-yellow-200 border border-yellow-300 font-bold' }
        };
      case 'freeMatch':
        return {
          ringClass: 'ring-2 ring-lime-300',
          badge: { text: 'MATCH', color: 'bg-black text-lime-200 border border-lime-300 font-bold' }
        };
      case 'none':
      default:
        return {
          ringClass: '',
          badge: null
        };
    }
  }

  switch (kind) {
    case 'preview':
      return {
        ringClass: 'ring-2 ring-amber-400 bg-amber-500/20 shadow-[0_0_16px_rgba(251,191,36,0.5)]',
        badge: null
      };
    case 'landing':
      return {
        ringClass: 'ring-2 ring-emerald-400 bg-emerald-500/20 shadow-[0_0_18px_rgba(52,211,153,0.6)] animate-pulse',
        badge: { text: 'LAND', color: 'bg-emerald-500/30 text-emerald-300 border-emerald-500/50' }
      };
    case 'captured':
      return {
        ringClass: 'ring-2 ring-rose-500 bg-rose-950/40 shadow-[0_0_18px_rgba(244,63,94,0.6)] animate-pulse',
        badge: { text: 'CAPT', color: 'bg-rose-500/30 text-rose-300 border-rose-500/50' }
      };
    case 'best':
      return {
        ringClass: 'ring-1.5 ring-emerald-400/80 bg-emerald-500/10 shadow-[0_0_12px_rgba(52,211,153,0.3)]',
        badge: { text: '★', color: 'bg-emerald-500/30 text-emerald-300 border-emerald-500/50 font-bold' }
      };
    case 'lastMove':
      return {
        ringClass: 'ring-1 ring-dashed ring-white/30 border-white/30',
        badge: { text: 'LAST', color: 'bg-white/20 text-white border-white/30' }
      };
    case 'threat':
      return {
        ringClass: 'ring-1.5 ring-dashed ring-amber-500/70 bg-amber-500/10 shadow-[0_0_12px_rgba(245,158,11,0.25)]',
        badge: { text: 'THREAT', color: 'bg-amber-500/30 text-amber-300 border-amber-500/50' }
      };
    case 'playable':
      return {
        ringClass: 'ring-1 ring-amber-400/40 hover:ring-amber-400/80 hover:bg-amber-500/10',
        badge: null
      };
    case 'path':
      return { ringClass: 'ring-1 ring-dotted ring-sky-400/70 bg-sky-500/10', badge: null };
    case 'match':
      return {
        ringClass: 'ring-2 ring-double ring-lime-400 bg-lime-500/20 shadow-[0_0_18px_rgba(163,230,53,0.55)]',
        badge: { text: 'MATCH', color: 'bg-lime-500/30 text-lime-200 border-lime-400/60 font-extrabold' }
      };
    case 'matchPartner':
      return {
        ringClass: 'ring-2 ring-double ring-lime-400/80',
        badge: { text: '=', color: 'bg-lime-500/30 text-lime-200 border-lime-400/60 font-extrabold' }
      };
    case 'trap':
      return {
        ringClass: 'ring-2 ring-dashed ring-orange-500/80 bg-orange-500/10',
        badge: { text: 'TRAP', color: 'bg-orange-500/30 text-orange-200 border-orange-500/60 font-bold' }
      };
    case 'freeStore':
      return {
        ringClass: 'ring-1 ring-amber-300/70',
        badge: { text: 'STORE', color: 'bg-amber-500/25 text-amber-200 border-amber-400/50 font-bold' }
      };
    case 'freeMatch':
      return {
        ringClass: 'ring-1 ring-lime-400/70',
        badge: { text: 'MATCH', color: 'bg-lime-500/25 text-lime-200 border-lime-400/50 font-bold' }
      };
    case 'none':
    default:
      return {
        ringClass: '',
        badge: null
      };
  }
}
