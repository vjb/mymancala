import { describe, it, expect, beforeEach } from 'vitest';
import { StatEvent, LeakTag, mergeEvents, appendEvent, loadEvents, EVENTS_KEY } from './events';
import {
  leakStats, biggestLeak, drillStates, drillQueue, ratingFromEvents, suggestOpponent, DRILL_STEPS,
  graduatedCues, cueReadyToFade, regretBySupport,
} from './derive';
import { leakTags } from '../match/tags';
import { BOT_RATINGS } from '../trainer/rating';

const base = (id: string, t: number) => ({ id, t, device: 'd1', v: 1 as const });
const mistake = (id: string, t: number, tags: LeakTag[], regret = 3): StatEvent => ({
  ...base(id, t), type: 'mistake_logged', position: new Array(14).fill(1), turn: 0, played: 0, best: 1, regret, exact: false, tags,
});
const answer = (id: string, t: number, mistakeId: string, correct: boolean): StatEvent => ({
  ...base(id, t), type: 'drill_answered', mistakeId, correct, chosen: 1,
});
const game = (id: string, t: number, result: 'win' | 'loss' | 'draw', bot = 'gary'): StatEvent => ({
  ...base(id, t), type: 'game_finished', bot, side: 0, result, myScore: 25, oppScore: 23, avgRegret: 1, moves: [2],
});

describe('event log', () => {
  beforeEach(() => {
    const mem = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, String(v)),
      removeItem: (k: string) => void mem.delete(k),
      clear: () => mem.clear(),
    };
  });

  it('merging two device logs gives the same result in any order, and duplicates collapse', () => {
    const a = [mistake('m1', 1, ['left_trap']), game('g1', 5, 'win')];
    const b = [answer('a1', 3, 'm1', true), game('g1', 5, 'win'), game('g2', 9, 'loss')];
    const ab = mergeEvents(a, b);
    const ba = mergeEvents(b, a);
    expect(ab).toEqual(ba);
    expect(ab.map((e) => e.id)).toEqual(['m1', 'a1', 'g1', 'g2']);
    expect(mergeEvents(ab, ab)).toEqual(ab);
    expect(ratingFromEvents(ab, BOT_RATINGS)).toEqual(ratingFromEvents(ba, BOT_RATINGS));
  });

  it('append persists, and a corrupt store reads as empty instead of crashing', () => {
    appendEvent({ type: 'cue_graduated', cue: 'freeTurns', by: 'manual' });
    expect(loadEvents()).toHaveLength(1);
    localStorage.setItem(EVENTS_KEY, '{not json');
    expect(loadEvents()).toEqual([]);
  });
});

describe('derived stats', () => {
  it('ranks leaks by stones lost', () => {
    const ev = [mistake('m1', 1, ['left_trap'], 2), mistake('m2', 2, ['missed_match', 'left_trap'], 5), mistake('m3', 3, ['fed_match'], 1)];
    const stats = leakStats(ev);
    expect(stats[0]).toEqual({ tag: 'left_trap', count: 2, stones: 7 });
    expect(biggestLeak(ev)?.tag).toBe('left_trap');
    expect(biggestLeak([])).toBeNull();
  });

  it('spacing: 10 min after the mistake, 1 h after one correct, graduate after two, retire after the next-day check', () => {
    const t0 = 1_000_000;
    let ev: StatEvent[] = [mistake('m1', t0, ['left_trap'])];
    expect(drillStates(ev)[0].due).toBe(t0 + DRILL_STEPS.first);
    expect(drillQueue(ev, t0 + 5 * 60_000)).toHaveLength(0); // not due yet
    expect(drillQueue(ev, t0 + DRILL_STEPS.first)).toHaveLength(1);

    const t1 = t0 + DRILL_STEPS.first;
    ev = [...ev, answer('a1', t1, 'm1', true)];
    expect(drillStates(ev)[0]).toMatchObject({ streak: 1, graduated: false, due: t1 + DRILL_STEPS.afterOneCorrect });

    const t2 = t1 + DRILL_STEPS.afterOneCorrect;
    ev = [...ev, answer('a2', t2, 'm1', true)];
    expect(drillStates(ev)[0]).toMatchObject({ streak: 2, graduated: true, due: t2 + DRILL_STEPS.graduationCheck });

    ev = [...ev, answer('a3', t2 + DRILL_STEPS.graduationCheck, 'm1', true)];
    expect(drillStates(ev)[0].retired).toBe(true);
    expect(drillQueue(ev, t2 * 10)).toHaveLength(0);
  });

  it('a miss resets the streak and brings the drill back in 10 minutes', () => {
    const ev = [mistake('m1', 0, ['left_trap']), answer('a1', 100, 'm1', true), answer('a2', 200, 'm1', false)];
    expect(drillStates(ev)[0]).toMatchObject({ streak: 0, graduated: false, due: 200 + DRILL_STEPS.first });
  });

  it('the queue serves mostly the biggest leak, mixing in others', () => {
    const ev: StatEvent[] = [];
    for (let i = 0; i < 8; i++) ev.push(mistake(`t${i}`, i, ['left_trap'], 4));
    for (let i = 0; i < 3; i++) ev.push(mistake(`f${i}`, 10 + i, ['fed_match'], 1));
    const q = drillQueue(ev, 10 ** 9).map((d) => d.mistake.tags[0]);
    expect(q.slice(0, 5)).toEqual(['left_trap', 'left_trap', 'left_trap', 'left_trap', 'fed_match']);
    expect(q).toHaveLength(11);
  });

  it('suggests the bot closest to a 45% expected score across measured bot ratings, and flags a topped-out ladder', () => {
    expect(suggestOpponent(900, BOT_RATINGS).bot).toBe('pip');
    expect(suggestOpponent(1000, BOT_RATINGS).bot).toBe('gary');
    expect(suggestOpponent(1200, BOT_RATINGS).bot).toBe('pebble');
    expect(suggestOpponent(1250, BOT_RATINGS).bot).toBe('kalah');
    expect(suggestOpponent(1500, BOT_RATINGS)).toMatchObject({ bot: 'kalah', topped: true });
  });
});

describe('leak tags', () => {
  it('missed_match: best makes a match, played gives no free turn', () => {
    const b = new Array(14).fill(0);
    b[0] = 2; b[10] = 1; // pit 0 -> lands on 2, matches 10
    b[4] = 1;            // pit 4 -> lands on 5, opposite 7 is empty: no free turn
    b[8] = 3;            // keep North alive
    expect(leakTags({ board: b, player: 0, played: 4, best: 0, regret: 2, exact: false })).toContain('missed_match');
  });

  it('left_trap: the played move leaves a match-then-store for the opponent', () => {
    const b = new Array(14).fill(0);
    b[0] = 1; b[4] = 1; b[10] = 2;
    expect(leakTags({ board: b, player: 0, played: 4, best: 0, regret: 3, exact: false })).toContain('left_trap');
  });

  it('endgame_error only for solver-proven regret of 2+', () => {
    const b = [0, 0, 0, 0, 1, 1, 20, 0, 0, 0, 0, 1, 1, 24];
    expect(leakTags({ board: b, player: 0, played: 4, best: 5, regret: 2, exact: true })).toContain('endgame_error');
    expect(leakTags({ board: b, player: 0, played: 4, best: 5, regret: 2, exact: false })).not.toContain('endgame_error');
  });
});

describe('training wheels and honest progress (L2 review)', () => {
  const cue = (id: string, t: number, type: 'cue_graduated' | 'cue_restored', name: string): StatEvent =>
    (type === 'cue_graduated' ? { ...base(id, t), type, cue: name, by: 'coach' } : { ...base(id, t), type, cue: name }) as StatEvent;

  it('graduate then restore replays in order', () => {
    const ev = [cue('c1', 1, 'cue_graduated', 'freeTurnChips'), cue('c2', 2, 'cue_restored', 'freeTurnChips'), cue('c3', 3, 'cue_graduated', 'trapCues')];
    expect([...graduatedCues(ev)]).toEqual(['trapCues']);
  });

  it('offers to fade a cue only after 5 games with no related slip', () => {
    const games = (from: number) => Array.from({ length: 5 }, (_, i) => game(`g${from + i}`, (from + i) * 10, 'win'));
    expect(cueReadyToFade(games(0).slice(0, 4))).toBeNull(); // not enough games
    const withSlip = [...games(0), mistake('m1', 25, ['missed_match'])];
    expect(cueReadyToFade(withSlip)).toBe('trapCues'); // free-turn chips still needed; traps clean
    const clean = [...withSlip, ...games(10)]; // 5 more games after the slip, no slips
    expect(cueReadyToFade(clean)).toBe('freeTurnChips');
    expect(cueReadyToFade([...clean, cue('c1', 999, 'cue_graduated', 'freeTurnChips')])).toBe('trapCues');
  });

  it('splits stones lost per move by coaching (on your own is the honest number)', () => {
    const g = (id: string, t: number, avg: number, coached: boolean): StatEvent =>
      ({ ...base(id, t), type: 'game_finished', bot: 'gary', side: 0, result: 'win', myScore: 25, oppScore: 23, avgRegret: avg, coached, moves: [] } as StatEvent);
    const r = regretBySupport([g('a', 1, 0.4, true), g('b', 2, 1.6, false), g('c', 3, 1.2, false)]);
    expect(r.coached).toBeCloseTo(0.4);
    expect(r.own).toBeCloseTo(1.4);
    expect(regretBySupport([])).toEqual({ coached: null, own: null });
  });

  it('after "show again", the fade offer waits for 5 new clean games (C3)', () => {
    const games = (from: number) => Array.from({ length: 5 }, (_, i) => game(`g${from + i}`, (from + i) * 10, 'win'));
    const restored = [...games(0), cue('c1', 45, 'cue_graduated', 'trapCues'), cue('c2', 46, 'cue_restored', 'trapCues')];
    expect(cueReadyToFade(restored)).toBe('freeTurnChips'); // traps just restored: not offered again yet
    expect(cueReadyToFade([...restored, cue('c3', 47, 'cue_graduated', 'freeTurnChips')])).toBeNull();
    expect(cueReadyToFade([...restored, cue('c3', 47, 'cue_graduated', 'freeTurnChips'), ...games(10)])).toBe('trapCues');
  });
});

describe('fed_match on either side (C4)', () => {
  it("flags feeding the opponent's half of a pair that they complete on your side", () => {
    const b = [0, 0, 0, 2, 5, 0, 0, 0, 0, 2, 0, 0, 5, 0];
    expect(leakTags({ board: b, player: 0, played: 4, best: 3, regret: 2, exact: false })).toContain('fed_match');
  });

  it('red team A: left_trap is not tagged when the best move leaves the same trap', () => {
    const b = [1, 0, 0, 2, 5, 0, 14, 1, 0, 4, 2, 0, 2, 17];
    expect(leakTags({ board: b, player: 1, played: 10, best: 12, regret: 3.3, exact: false })).not.toContain('left_trap');
  });
});
