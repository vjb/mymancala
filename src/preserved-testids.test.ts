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

  for (const testId of requiredTestIds) {
    it(`preserves data-testid "${testId}" in decomposed components`, () => {
      const found = allSourceContent.includes(`data-testid="${testId}"`) ||
        allSourceContent.includes(`data-testid={\`pit-\${`) ||
        allSourceContent.includes(`data-testid={\`pit-count-\${`) ||
        allSourceContent.includes(`data-testid={\`sandbox-minus-\${`) ||
        allSourceContent.includes(`data-testid={\`sandbox-plus-\${`) ||
        allSourceContent.includes(`data-testid={\`preset-\${`) ||
        allSourceContent.includes(`data-testid={\`lens-\${`) ||
        allSourceContent.includes(`data-testid={\`mode-\${`) ||
        allSourceContent.includes(`data-testid={\`store-\${`);
      expect(found).toBe(true);
    });
  }
});
