// Append-only event log for the Matching House Rule trainer (spec §5).
// Devices never sync counters, only events; every number is derived from the log, so two devices that
// played offline end up with identical stats once their logs are merged (union by id).

export type LeakTag = 'missed_match' | 'missed_chain' | 'bad_order' | 'left_trap' | 'fed_match' | 'endgame_error';
export const LEAK_TAGS: readonly LeakTag[] = ['missed_match', 'missed_chain', 'bad_order', 'left_trap', 'fed_match', 'endgame_error'];

interface Base {
  /** Random unique id (merge key). */
  id: string;
  /** Epoch ms. */
  t: number;
  /** Random per-install id. */
  device: string;
  v: 1;
}

export type StatEvent =
  | (Base & {
      type: 'game_finished';
      bot: string;
      side: 0 | 1;
      result: 'win' | 'loss' | 'draw';
      myScore: number;
      oppScore: number;
      /** Average stones lost per move by the player, judged on their FIRST choice (before any coach take-back). */
      avgRegret: number;
      /** Coaching (warnings/overlays) was on during the game. Progress on your own = coached false. */
      coached?: boolean;
      moves: number[];
    })
  | (Base & {
      type: 'mistake_logged';
      position: number[];
      turn: 0 | 1;
      played: number;
      best: number;
      regret: number;
      exact: boolean;
      tags: LeakTag[];
    })
  | (Base & { type: 'drill_answered'; mistakeId: string; correct: boolean; chosen: number })
  | (Base & { type: 'cue_graduated'; cue: string; by: 'coach' | 'manual' })
  | (Base & { type: 'cue_restored'; cue: string });

export type NewEvent = StatEvent extends infer E ? (E extends StatEvent ? Omit<E, keyof Base> : never) : never;

export const EVENTS_KEY = 'mancala_events_v1';
export const DEVICE_KEY = 'mancala_device_v1';
export const EVENTS_CHANGED = 'mancala-events-changed';

function randomId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function deviceId(): string {
  const s = storage();
  try {
    const existing = s?.getItem(DEVICE_KEY);
    if (existing) return existing;
    const id = randomId();
    s?.setItem(DEVICE_KEY, id);
    return id;
  } catch {
    return 'unknown-device';
  }
}

function isEvent(x: unknown): x is StatEvent {
  const e = x as StatEvent;
  return !!e && typeof e === 'object' && typeof e.id === 'string' && typeof e.t === 'number' && typeof e.type === 'string';
}

/** Union by id, ordered by time then id (deterministic on every device). */
export function mergeEvents(...logs: readonly StatEvent[][]): StatEvent[] {
  const byId = new Map<string, StatEvent>();
  for (const log of logs) for (const e of log) if (isEvent(e) && !byId.has(e.id)) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function loadEvents(): StatEvent[] {
  try {
    const raw = storage()?.getItem(EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? mergeEvents(parsed) : [];
  } catch {
    return [];
  }
}

export function saveEvents(events: StatEvent[]): void {
  try {
    storage()?.setItem(EVENTS_KEY, JSON.stringify(events));
  } catch {
    /* storage full or blocked: keep playing; the log simply isn't persisted */
  }
  try {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTS_CHANGED));
  } catch {
    /* non-browser */
  }
}

export function appendEvent(e: NewEvent, now = Date.now()): StatEvent {
  const full = { ...e, id: randomId(), t: now, device: deviceId(), v: 1 } as StatEvent;
  saveEvents(mergeEvents(loadEvents(), [full]));
  return full;
}
