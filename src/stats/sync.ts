// Cross-device sync of the event log through one secret GitHub gist (spec PR 6).
//
// - The token (fine-grained, "Gists: read and write" only) lives only in this browser's storage. It is never
//   logged, put in a URL, or shown back in full.
// - Sync is read → union by id → write. Union is idempotent, so retries and double pushes are harmless, and two
//   devices that played offline converge to the same log whatever order they sync in.

import { StatEvent, mergeEvents, loadEvents, saveEvents, EVENTS_CHANGED } from './events';

export const TOKEN_KEY = 'mancala_sync_token_v1';
export const GIST_KEY = 'mancala_sync_gist_v1';
export const LAST_SYNC_KEY = 'mancala_sync_last_v1';
export const SYNC_STATUS_EVENT = 'mancala-sync-status';
export const GIST_FILE = 'mancala-sync.json';
export const GIST_DESCRIPTION = 'Mancala Coach sync (managed by the app; do not edit)';
const API = 'https://api.github.com';

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'offline' | 'error';

export interface SyncState {
  status: SyncStatus;
  lastSynced: number | null;
  /** Plain-words problem, never containing the token. */
  message?: string;
}

type Fetch = typeof fetch;

function ls(): Storage | null {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}
const get = (k: string) => { try { return ls()?.getItem(k) ?? null; } catch { return null; } };
const set = (k: string, v: string) => { try { ls()?.setItem(k, v); } catch { /* ignore */ } };
const del = (k: string) => { try { ls()?.removeItem(k); } catch { /* ignore */ } };

export const getToken = () => get(TOKEN_KEY);
export function setToken(token: string) {
  set(TOKEN_KEY, token.trim());
  del(GIST_KEY);
}
export function clearToken() {
  del(TOKEN_KEY);
  del(GIST_KEY);
  del(LAST_SYNC_KEY);
  publish({ status: 'off', lastSynced: null });
}

let current: SyncState = { status: getToken() ? 'synced' : 'off', lastSynced: Number(get(LAST_SYNC_KEY)) || null };
export const syncState = () => current;
function publish(s: SyncState) {
  current = s;
  try { window.dispatchEvent(new CustomEvent(SYNC_STATUS_EVENT, { detail: s })); } catch { /* non-browser */ }
}

class SyncError extends Error {
  constructor(message: string, public offline = false) { super(message); }
}

async function api(f: Fetch, token: string, path: string, init: RequestInit = {}): Promise<any> {
  let res: Response;
  try {
    res = await f(`${API}${path}`, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  } catch {
    throw new SyncError('You appear to be offline. Your games are saved here and will sync later.', true);
  }
  if (res.status === 401) throw new SyncError('GitHub rejected the sync token. Paste a new one in Settings → Sync.');
  if (res.status === 403 || res.status === 404) {
    throw new SyncError('The sync token can\'t use gists. Create one with the "Gists: read and write" permission.');
  }
  if (!res.ok) throw new SyncError(`GitHub sync failed (HTTP ${res.status}). It will retry.`);
  return res.json();
}

async function findOrCreateGist(f: Fetch, token: string): Promise<string> {
  const cached = get(GIST_KEY);
  if (cached) return cached;
  for (let page = 1; page <= 5; page++) {
    const list: any[] = await api(f, token, `/gists?per_page=100&page=${page}`);
    const hit = list.find((g) => g.description === GIST_DESCRIPTION && g.files?.[GIST_FILE]);
    if (hit) { set(GIST_KEY, hit.id); return hit.id; }
    if (list.length < 100) break;
  }
  const created = await api(f, token, '/gists', {
    method: 'POST',
    body: JSON.stringify({ description: GIST_DESCRIPTION, public: false, files: { [GIST_FILE]: { content: JSON.stringify({ v: 1, events: [] }) } } }),
  });
  set(GIST_KEY, created.id);
  return created.id;
}

async function readRemote(f: Fetch, token: string, id: string): Promise<StatEvent[]> {
  const gist = await api(f, token, `/gists/${id}`);
  const file = gist.files?.[GIST_FILE];
  if (!file) return [];
  let content: string = file.content ?? '';
  if (file.truncated && file.raw_url) {
    try { content = await (await f(file.raw_url)).text(); } catch { throw new SyncError('Could not download the sync file.', true); }
  }
  try {
    const parsed = JSON.parse(content);
    return Array.isArray(parsed?.events) ? parsed.events : [];
  } catch {
    return []; // a damaged remote file is replaced by the merged log on write
  }
}

let inFlight: Promise<SyncState> | null = null;

/** One full sync: pull, merge, push if anything changed. Safe to call any time; concurrent calls share one run. */
export function syncNow(f: Fetch = fetch.bind(globalThis)): Promise<SyncState> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const token = getToken();
    if (!token) { publish({ status: 'off', lastSynced: null }); return current; }
    publish({ ...current, status: 'syncing', message: undefined });
    try {
      const id = await findOrCreateGist(f, token);
      const remote = await readRemote(f, token, id);
      const local = loadEvents();
      const merged = mergeEvents(local, remote);
      if (merged.length !== local.length) saveEvents(merged);
      if (merged.length !== remote.length) {
        await api(f, token, `/gists/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ files: { [GIST_FILE]: { content: JSON.stringify({ v: 1, events: merged }) } } }),
        });
      }
      const now = Date.now();
      set(LAST_SYNC_KEY, String(now));
      publish({ status: 'synced', lastSynced: now });
    } catch (e) {
      const err = e instanceof SyncError ? e : new SyncError('Sync failed. It will retry.');
      publish({ status: err.offline ? 'offline' : 'error', lastSynced: current.lastSynced, message: err.message });
    } finally {
      inFlight = null;
    }
    return current;
  })();
  return inFlight;
}

/** Automatic sync: on start, when the app comes back to the foreground or online, and ~5 s after new events. */
export function startAutoSync(f?: Fetch): () => void {
  if (typeof window === 'undefined') return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  let backoff = 30_000;
  const run = () => {
    syncNow(f).then((s) => {
      if (s.status === 'offline' || s.status === 'error') {
        if (timer) clearTimeout(timer);
        timer = setTimeout(run, backoff);
        backoff = Math.min(backoff * 2, 15 * 60_000);
      } else backoff = 30_000;
    });
  };
  const soon = () => { if (timer) clearTimeout(timer); timer = setTimeout(run, 5_000); };
  const onVisible = () => { if (document.visibilityState === 'visible') run(); };
  window.addEventListener(EVENTS_CHANGED, soon);
  window.addEventListener('online', run);
  document.addEventListener('visibilitychange', onVisible);
  run();
  return () => {
    if (timer) clearTimeout(timer);
    window.removeEventListener(EVENTS_CHANGED, soon);
    window.removeEventListener('online', run);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
