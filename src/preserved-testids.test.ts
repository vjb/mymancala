/// <reference types="vite/client" />
import { describe, it, expect } from 'vitest';

// All source files as raw text, via Vite (no Node fs/path types needed, so CI typecheck stays clean).
const sources = import.meta.glob(['./**/*.ts', './**/*.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('Preserved data-testid Invariant Verification', () => {
  // App sources only: test files list the IDs themselves and would make this pass trivially.
  const allSourceContent = Object.entries(sources)
    .filter(([file]) => !/\.test\.tsx?$/.test(file))
    .map(([, text]) => text)
    .join('\n');

  const requiredTestIds = [
    'store-13',
    'store-6',
    'pit-0', // and dynamic pit-${pitIndex}
    'pit-count-0', // and dynamic pit-count-${pitIndex}
    'sandbox-minus-0', // and dynamic sandbox-minus-${pitIndex}
    'sandbox-plus-0', // and dynamic sandbox-plus-${pitIndex}
    'reset-game-btn',
    'eval-gauge',
    'turn-indicator',
    'total-stones',
    'ribbon-hints-btn',
    'game-over-banner',
    'game-over-review-btn',
    'tutor-modal',
    'tutor-reconsider',
    'tutor-play-best',
    'tutor-confirm',
    'analysis-review-btn',
    'eval-row-0',
    'eval-row-worst',
    'preset-',
    'lens-',
    'mode-pve',
    'mode-ai_vs_ai',
    'mode-pvp',
    'mode-sandbox',
    'ai-duel-toggle',
    'open-diagnostics-btn',
    'bottom-board-btn',
    'bottom-analysis-btn',
    'tutor-toggle',
    'bottom-rules-btn',
    'bottom-settings-btn',
    'diagnostics-modal'
  ];

  /**
   * True only if THIS id is really emitted somewhere in the app source:
   * - static:  data-testid="<id>", or the id as a string literal (e.g. inside a JSX ternary)
   * - dynamic: data-testid={`<prefix>-${...}`} for "<prefix>-<n>" ids, or `<prefix>${...}` for "<prefix>-" ids;
   *   mode-<x> additionally needs the literal '<x>' to exist (the mode list it is built from).
   */
  function hasTestId(id: string): boolean {
    if (allSourceContent.includes(`data-testid="${id}"`)) return true;
    if (allSourceContent.includes(`'${id}'`) || allSourceContent.includes(`"${id}"`)) return true;
    const numbered = id.match(/^(pit-count|pit|sandbox-minus|sandbox-plus|store)-\d+$/);
    if (numbered) return allSourceContent.includes('data-testid={`' + numbered[1] + '-${');
    if (id.endsWith('-')) return allSourceContent.includes('data-testid={`' + id + '${');
    const mode = id.match(/^mode-(\w+)$/);
    if (mode) return allSourceContent.includes('data-testid={`mode-${') && allSourceContent.includes(`'${mode[1]}'`);
    return false;
  }

  for (const testId of requiredTestIds) {
    it(`preserves data-testid "${testId}" in decomposed components`, () => {
      expect(hasTestId(testId)).toBe(true);
    });
  }

  it('rejects an id that does not exist (the check is not vacuous)', () => {
    expect(hasTestId('nonexistent-testid-sentinel')).toBe(false);
    expect(hasTestId('pit-count-x')).toBe(false);
    expect(hasTestId('mode-nonexistentmode')).toBe(false);
  });
});
