// Everything the trainer shows is derived from the event log (never stored as truth).

import { StatEvent, LeakTag, LEAK_TAGS } from './events';
import { calculateRatingDelta } from '../trainer/rating';

type Mistake = Extract<StatEvent, { type: 'mistake_logged' }>;
type Game = Extract<StatEvent, { type: 'game_finished' }>;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Spacing for a two-day learning curve (spec §2.3): first review 10 min after the mistake, then 1 h after the
 * first correct answer; two correct in a row graduates it; one check the next day keeps it fresh. */
export const DRILL_STEPS = { first: 10 * MIN, afterOneCorrect: HOUR, graduationCheck: DAY };

export interface LeakStat {
  tag: LeakTag;
  count: number;
  stones: number;
}

export function leakStats(events: readonly StatEvent[]): LeakStat[] {
  const stats = new Map<LeakTag, LeakStat>(LEAK_TAGS.map((tag) => [tag, { tag, count: 0, stones: 0 }]));
  for (const e of events) {
    if (e.type !== 'mistake_logged') continue;
    for (const tag of e.tags) {
      const s = stats.get(tag);
      if (s) { s.count++; s.stones += e.regret; }
    }
  }
  return [...stats.values()].sort((a, b) => b.stones - a.stones || b.count - a.count);
}

/** The tag that has cost the most stones overall, or null with no mistakes yet. */
export function biggestLeak(events: readonly StatEvent[]): LeakStat | null {
  const top = leakStats(events)[0];
  return top && top.stones > 0 ? top : null;
}

export interface DrillState {
  mistake: Mistake;
  /** Correct answers in a row since the last miss. */
  streak: number;
  graduated: boolean;
  /** Passed the next-day check after graduating: done for good. */
  retired: boolean;
  due: number;
  answers: number;
}

export function drillStates(events: readonly StatEvent[]): DrillState[] {
  const byId = new Map<string, DrillState>();
  for (const e of events) {
    if (e.type === 'mistake_logged') {
      byId.set(e.id, { mistake: e, streak: 0, graduated: false, retired: false, due: e.t + DRILL_STEPS.first, answers: 0 });
    } else if (e.type === 'drill_answered') {
      const d = byId.get(e.mistakeId);
      if (!d || d.retired) continue;
      d.answers++;
      if (!e.correct) {
        d.streak = 0;
        d.graduated = false;
        d.due = e.t + DRILL_STEPS.first;
      } else if (d.graduated) {
        d.retired = true;
      } else {
        d.streak++;
        if (d.streak >= 2) {
          d.graduated = true;
          d.due = e.t + DRILL_STEPS.graduationCheck;
        } else {
          d.due = e.t + DRILL_STEPS.afterOneCorrect;
        }
      }
    }
  }
  return [...byId.values()];
}

/**
 * Due drills, ordered for deliberate practice: about 4 of every 5 come from the biggest leak, the rest from other
 * tags so nothing goes stale. Within each group, the most overdue first.
 */
export function drillQueue(events: readonly StatEvent[], now = Date.now()): DrillState[] {
  const due = drillStates(events).filter((d) => !d.retired && d.due <= now).sort((a, b) => a.due - b.due);
  const leak = biggestLeak(events)?.tag;
  if (!leak) return due;
  const focus = due.filter((d) => d.mistake.tags.includes(leak));
  const rest = due.filter((d) => !d.mistake.tags.includes(leak));
  const out: DrillState[] = [];
  while (focus.length || rest.length) {
    for (let i = 0; i < 4 && focus.length; i++) out.push(focus.shift()!);
    if (rest.length) out.push(rest.shift()!);
  }
  return out;
}

/** When the next drill becomes due (for "next drill in 8 min"), or null if none are pending. */
export function nextDrillDue(events: readonly StatEvent[]): number | null {
  const pending = drillStates(events).filter((d) => !d.retired).map((d) => d.due);
  return pending.length ? Math.min(...pending) : null;
}

export interface RatingSummary {
  rating: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
}

/** Elo against the bots, replaying games in time order (identical on every device). */
export function ratingFromEvents(events: readonly StatEvent[], botRatings: Record<string, number>, start = 1000): RatingSummary {
  let rating = start;
  let games = 0, wins = 0, losses = 0, draws = 0;
  for (const e of events) {
    if (e.type !== 'game_finished') continue;
    const opp = botRatings[e.bot] ?? 1200;
    const outcome: 1 | 0.5 | 0 = e.result === 'win' ? 1 : e.result === 'draw' ? 0.5 : 0;
    rating += calculateRatingDelta(rating, opp, outcome, games);
    games++;
    if (outcome === 1) wins++; else if (outcome === 0) losses++; else draws++;
  }
  return { rating: Math.round(rating), games, wins, losses, draws };
}

export function gameHistory(events: readonly StatEvent[]): Game[] {
  return events.filter((e): e is Game => e.type === 'game_finished').slice().reverse();
}

/** Average stones lost per move across the last `n` games (the "am I improving?" number). */
export function recentRegret(events: readonly StatEvent[], n = 5): number | null {
  const games = gameHistory(events).slice(0, n);
  if (!games.length) return null;
  return games.reduce((a, g) => a + g.avgRegret, 0) / games.length;
}

/** Cues the player has graduated from (hidden), replaying graduate/restore events in order. */
export function graduatedCues(events: readonly StatEvent[]): Set<string> {
  const out = new Set<string>();
  for (const e of events) {
    if (e.type === 'cue_graduated') out.add(e.cue);
    else if (e.type === 'cue_restored') out.delete(e.cue);
  }
  return out;
}

/** The cues the trainer can fade, and the leak tags that show the player no longer needs them. */
export const FADEABLE_CUES: Record<string, { label: string; tags: LeakTag[] }> = {
  freeTurnChips: { label: 'the STORE / MATCH chips', tags: ['missed_match', 'missed_chain', 'bad_order'] },
  trapCues: { label: 'the TRAP warnings', tags: ['left_trap', 'fed_match'] },
};

/**
 * A cue is ready to fade once the player's last `games` finished games had no mistake with any of its tags
 * (they're spotting it themselves). Already-graduated cues are skipped.
 */
export function cueReadyToFade(events: readonly StatEvent[], games = 5): string | null {
  const finished = events.filter((e): e is Game => e.type === 'game_finished');
  if (finished.length < games) return null;
  const since = finished.length > games ? finished[finished.length - games - 1].t : 0;
  const done = graduatedCues(events);
  for (const [cue, { tags }] of Object.entries(FADEABLE_CUES)) {
    if (done.has(cue)) continue;
    // After "show again", it takes `games` NEW clean games before offering to hide it again (Gemini C3).
    const restoredAt = Math.max(0, ...events.filter((e) => e.type === 'cue_restored' && e.cue === cue).map((e) => e.t));
    if (restoredAt && finished.filter((g) => g.t > restoredAt).length < games) continue;
    const from = Math.max(since, restoredAt);
    const slipped = events.some((e) => e.type === 'mistake_logged' && e.t > from && e.tags.some((t) => tags.includes(t)));
    if (!slipped) return cue;
  }
  return null;
}

/** Stones lost per move over the last `n` games, split by coaching (on your own is the honest progress number). */
export function regretBySupport(events: readonly StatEvent[], n = 5): { coached: number | null; own: number | null } {
  const games = gameHistory(events);
  const avg = (gs: Game[]) => (gs.length ? gs.reduce((a, g) => a + g.avgRegret, 0) / gs.length : null);
  return {
    coached: avg(games.filter((g) => g.coached !== false).slice(0, n)),
    own: avg(games.filter((g) => g.coached === false).slice(0, n)),
  };
}

/**
 * Next opponent: picks whichever of the four fixed-depth bots gives an expected score closest to 45%
 * (a slight stretch, without jumping straight to an unwinnable tier). With four discrete bots, the
 * actual expected score shown in the UI varies by player rating rather than sitting at 45% everywhere.
 * `topped` is true when even the strongest bot is comfortable (expected score above 55%).
 */
export function suggestOpponent(rating: number, botRatings: Record<string, number>): { bot: string; expected: number; topped: boolean } {
  const expected = (r: number) => 1 / (1 + 10 ** ((r - rating) / 400));
  const bots = Object.entries(botRatings).sort((a, b) => a[1] - b[1]);
  let best = bots[0];
  for (const b of bots) if (Math.abs(expected(b[1]) - 0.45) < Math.abs(expected(best[1]) - 0.45)) best = b;
  const strongest = bots[bots.length - 1];
  const topped = best === strongest && expected(strongest[1]) > 0.55;
  return { bot: best[0], expected: expected(best[1]), topped };
}

