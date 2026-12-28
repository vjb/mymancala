import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { recordTurnMistake, recordCompletedMatch } from './matchOutcomes';
import { isSkinUnlocked } from '../theme/unlocks';
import { loadMistakes } from '../trainer/mistakes';
import { loadRatingProfile, BOT_RATINGS } from '../trainer/rating';
import { loadEvents, appendEvent } from '../stats/events';
import { loadProgress } from '../progress/progress';
import { EvaluatedMove } from '../engine';
import { KALAH_MATCH_OPTIONS } from '../rules/kalah';

const makeEval = (pit: number, over: Partial<EvaluatedMove> = {}): EvaluatedMove => ({
  pit,
  label: `Pit ${pit + 1}`,
  score: 0,
  winProb: 0.5,
  pv: [pit],
  freeTurn: false,
  captures: 0,
  resultingBoard: [],
  rank: 1,
  equityLoss: 0,
  scoreDiff: 0,
  classification: 'Excellent (Best)',
  badgeColor: '',
  ...over,
});

describe('Match Outcomes, Rule-Set Trainer Separation & Emerald Skin Unlock', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    const store = new Map<string, string>();
    globalThis.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => store.clear(),
      length: 0,
      key: () => null,
    } as any;
  });

  afterEach(() => {
    globalThis.localStorage = originalLocalStorage;
  });

  it('unlocks Emerald skin immediately after winning a match under Matching House Rule', () => {
    expect(isSkinUnlocked('emerald')).toBe(false);

    const out = recordCompletedMatch({
      rules: { ...KALAH_MATCH_OPTIONS },
      gameMode: 'pve',
      humanPlayer: 0,
      selectedBotId: 'pip',
      board: [0, 0, 0, 0, 0, 0, 28, 0, 0, 0, 0, 0, 0, 20],
      moves: [2, 5, 8],
      avgRegret: 0.6,
      hasMistakeOrBlunder: false,
      coached: false,
      now: 1_700_000_000_000,
    });

    expect(out?.result).toBe('win');
    expect(loadProgress().badges).toContain('first_win');
    expect(loadProgress().stats.gamesWon).toBe(1);
    expect(isSkinUnlocked('emerald')).toBe(true);
    expect(loadEvents().filter((e) => e.type === 'game_finished')).toHaveLength(1);
  });

  it('unlocks Emerald skin from a synced house-rule victory even on a fresh device progress state', () => {
    expect(isSkinUnlocked('emerald')).toBe(false);

    appendEvent({
      type: 'game_finished',
      bot: 'gary',
      side: 0,
      result: 'win',
      myScore: 26,
      oppScore: 22,
      avgRegret: 0.9,
      moves: [2, 4],
    });

    expect(loadProgress().stats.gamesWon).toBe(0);
    expect(isSkinUnlocked('emerald')).toBe(true);
  });

  it('unlocks Emerald skin after 3 consecutive daily matches even without a victory', () => {
    const DAY = 86_400_000;
    const t0 = 1_700_000_000_000;

    for (let d = 0; d < 3; d++) {
      expect(isSkinUnlocked('emerald')).toBe(false);
      recordCompletedMatch({
        rules: { ...KALAH_MATCH_OPTIONS },
        gameMode: 'pve',
        humanPlayer: 0,
        selectedBotId: 'gary',
        board: [0, 0, 0, 0, 0, 0, 20, 0, 0, 0, 0, 0, 0, 28],
        moves: [0, 7],
        avgRegret: 1.5,
        hasMistakeOrBlunder: true,
        coached: true,
        now: t0 + d * DAY,
      });
    }

    expect(loadProgress().streak).toBe(3);
    expect(isSkinUnlocked('emerald')).toBe(true);
  });

  it('routes Standard Kalah mistakes to Leitner DrillView storage and game results to Elo profile', () => {
    const standardRules = { freeTurn: true, captureOpposite: true, matchFreeTurn: false };
    const board = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
    const best = makeEval(2, { score: 2.5 });
    const blunder = makeEval(5, { score: -2.0, scoreDiff: 4.5, classification: 'Blunder' });

    const logged = recordTurnMistake({
      rules: standardRules,
      gameMode: 'pve',
      player: 0,
      humanPlayer: 0,
      board,
      pit: 5,
      moveEval: blunder,
      bestEval: best,
      analysisResults: [best, blunder],
      now: 1_700_000_000_000,
    });

    expect(logged).toBe(true);
    // Standard Kalah writes to Leitner mistakes (DrillView), NOT house-rule event log (MatchTrainer)
    const mistakes = loadMistakes();
    expect(mistakes).toHaveLength(1);
    expect(mistakes[0]).toMatchObject({
      rulesId: 'kalah',
      played: 5,
      best: 2,
      loss: 4.5,
      grade: 'blunder',
    });
    expect(loadEvents()).toHaveLength(0);

    // Finishing a Standard Kalah match updates mancala_rating_v1 and unlocks Emerald on win
    recordCompletedMatch({
      rules: standardRules,
      gameMode: 'pve',
      humanPlayer: 0,
      selectedBotId: 'pip',
      board: [0, 0, 0, 0, 0, 0, 27, 0, 0, 0, 0, 0, 0, 21],
      moves: [2, 0],
      avgRegret: 1.2,
      hasMistakeOrBlunder: true,
      coached: false,
      now: 1_700_000_000_000,
    });

    const profile = loadRatingProfile();
    expect(profile.gamesPlayed).toBe(1);
    expect(profile.wins).toBe(1);
    expect(profile.history[0].opponentRating).toBe(BOT_RATINGS.pip);
    expect(profile.rating).toBeGreaterThan(1000);
    expect(isSkinUnlocked('emerald')).toBe(true);
  });

  it('routes Matching House Rule mistakes solely to event-sourced MatchTrainer log', () => {
    const board = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
    const best = makeEval(2, { score: 1.5, pv: [2, 5] });
    const mistake = makeEval(5, { score: -1.5, scoreDiff: 3.0, classification: 'Mistake', pv: [5] });

    const logged = recordTurnMistake({
      rules: { ...KALAH_MATCH_OPTIONS },
      gameMode: 'pve',
      player: 0,
      humanPlayer: 0,
      board,
      pit: 5,
      moveEval: mistake,
      bestEval: best,
      analysisResults: [best, mistake],
      now: 1_700_000_000_000,
    });

    expect(logged).toBe(true);
    expect(loadEvents().filter((e) => e.type === 'mistake_logged')).toHaveLength(1);
    expect(loadMistakes()).toHaveLength(0);
  });
});
