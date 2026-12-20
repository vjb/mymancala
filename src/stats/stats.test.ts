import { describe, it, expect, beforeEach } from 'vitest';
import { StatEvent, LeakTag, mergeEvents, appendEvent, loadEvents, EVENTS_KEY } from './events';
import { leakStats, biggestLeak, drillStates, drillQueue, ratingFromEvents, suggestOpponent, DRILL_STEPS } from './derive';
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

  it('suggests the weakest bot at or below a 45% expected score, and flags a topped-out ladder', () => {
    expect(suggestOpponent(1000, BOT_RATINGS).bot).toBe('gary');
    expect(suggestOpponent(2600, BOT_RATINGS)).toMatchObject({ bot: 'kalah', topped: true });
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
