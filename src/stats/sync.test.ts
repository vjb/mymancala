import { describe, it, expect, beforeEach } from 'vitest';
import { syncNow, setToken, getToken, clearToken, GIST_FILE, GIST_KEY } from './sync';
import { StatEvent, loadEvents, saveEvents, EVENTS_KEY } from './events';
import { ratingFromEvents, leakStats } from './derive';
import { BOT_RATINGS } from '../trainer/rating';

/** In-memory GitHub gists API: enough of GET/POST/PATCH for the sync code. */
function fakeGitHub(validToken = 'good') {
  const gists = new Map<string, { id: string; description: string; files: Record<string, any> }>();
  const raw = { status: 200, body: '' };
  let nextId = 1;
  const calls: string[] = [];
  const f = (async (url: string, init: RequestInit = {}) => {
    const auth = (init.headers as Record<string, string>)?.Authorization;
    calls.push(`${init.method ?? 'GET'} ${url}`);
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
    if (url.startsWith('https://raw.example/')) return new Response(raw.body, { status: raw.status });
    if (auth !== `Bearer ${validToken}`) return json(401, { message: 'Bad credentials' });
    const path = url.replace('https://api.github.com', '');
    const method = init.method ?? 'GET';
    if (method === 'GET' && path.startsWith('/gists?')) return json(200, [...gists.values()]);
    if (method === 'POST' && path === '/gists') {
      const body = JSON.parse(String(init.body));
      const g = { id: `g${nextId++}`, description: body.description, files: body.files };
      gists.set(g.id, g);
      return json(201, g);
    }
    const m = path.match(/^\/gists\/(\w+)$/);
    if (m && gists.has(m[1])) {
      const g = gists.get(m[1])!;
      if (method === 'PATCH') {
        const body = JSON.parse(String(init.body));
        for (const [name, file] of Object.entries(body.files as Record<string, { content: string }>)) g.files[name] = file;
      }
      return json(200, g);
    }
    return json(404, {});
  }) as unknown as typeof fetch;
  return { f, gists, calls, raw };
}

/** Each "device" is its own localStorage. */
function device() {
  const mem = new Map<string, string>();
  return {
    use() {
      (globalThis as any).localStorage = {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => void mem.set(k, String(v)),
        removeItem: (k: string) => void mem.delete(k),
        clear: () => mem.clear(),
      };
    },
  };
}

const ev = (id: string, t: number, extra: Partial<StatEvent> = {}): StatEvent =>
  ({ id, t, device: 'x', v: 1, type: 'game_finished', bot: 'gary', side: 0, result: 'win', myScore: 26, oppScore: 22, avgRegret: 1, moves: [], ...extra } as StatEvent);

describe('gist sync', () => {
  let gh: ReturnType<typeof fakeGitHub>;
  beforeEach(() => { gh = fakeGitHub(); });

  it('two devices that played offline end up with identical logs and stats, in either sync order', async () => {
    const desk = device(), phone = device();
    desk.use(); setToken('good'); saveEvents([ev('d1', 1), ev('d2', 3, { result: 'loss' } as any)]);
    phone.use(); setToken('good'); saveEvents([ev('p1', 2)]);

    phone.use(); expect((await syncNow(gh.f)).status).toBe('synced');
    desk.use(); expect((await syncNow(gh.f)).status).toBe('synced');
    phone.use(); await syncNow(gh.f);

    phone.use(); const onPhone = loadEvents();
    desk.use(); const onDesk = loadEvents();
    expect(onPhone.map((e) => e.id)).toEqual(['d1', 'p1', 'd2']);
    expect(onDesk).toEqual(onPhone);
    expect(ratingFromEvents(onDesk, BOT_RATINGS)).toEqual(ratingFromEvents(onPhone, BOT_RATINGS));
    expect(leakStats(onDesk)).toEqual(leakStats(onPhone));
    expect(gh.gists.size).toBe(1); // both devices found the same gist
  });

  it('syncing twice adds nothing and makes no extra write', async () => {
    const d = device(); d.use(); setToken('good'); saveEvents([ev('a', 1)]);
    await syncNow(gh.f);
    const writes = () => gh.calls.filter((c) => c.startsWith('PATCH') || c.startsWith('POST')).length;
    const before = writes();
    await syncNow(gh.f);
    expect(writes()).toBe(before);
    const g = [...gh.gists.values()][0];
    expect(JSON.parse(g.files[GIST_FILE].content).events).toHaveLength(1);
  });

  it('a bad token gives a plain error without the token text, and keeps local data', async () => {
    const d = device(); d.use(); setToken('ghp_secret123'); saveEvents([ev('a', 1)]);
    const s = await syncNow(gh.f);
    expect(s.status).toBe('error');
    expect(s.message).toMatch(/rejected the sync token/);
    expect(s.message).not.toContain('ghp_secret123');
    expect(loadEvents()).toHaveLength(1);
  });

  it('offline: reports offline and keeps everything local', async () => {
    const d = device(); d.use(); setToken('good'); saveEvents([ev('a', 1)]);
    const offline = (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch;
    expect((await syncNow(offline)).status).toBe('offline');
    expect(loadEvents()).toHaveLength(1);
  });

  it('with no token, sync is off and nothing is sent; clearing the token forgets the gist', async () => {
    const d = device(); d.use(); saveEvents([ev('a', 1)]);
    expect((await syncNow(gh.f)).status).toBe('off');
    expect(gh.calls).toHaveLength(0);
    setToken('good'); await syncNow(gh.f);
    clearToken();
    expect(getToken()).toBeNull();
    expect(localStorage.getItem(GIST_KEY)).toBeNull();
    expect(localStorage.getItem(EVENTS_KEY)).not.toBeNull(); // the log itself stays
  });

  it('a failed download of a large remote file never overwrites it (C2.1)', async () => {
    const d = device(); d.use(); setToken('good'); saveEvents([ev('a', 1)]);
    await syncNow(gh.f);
    const g = [...gh.gists.values()][0];
    const remoteBefore = JSON.stringify({ v: 1, events: [ev('a', 1), ev('far', 2)] });
    g.files[GIST_FILE] = { content: '', truncated: true, raw_url: 'https://raw.example/big' };
    gh.raw.status = 503;
    const s1 = await syncNow(gh.f);
    expect(s1.status).toBe('offline');
    expect(g.files[GIST_FILE].raw_url).toBe('https://raw.example/big'); // untouched: no overwrite
    gh.raw.status = 200; gh.raw.body = remoteBefore;
    expect((await syncNow(gh.f)).status).toBe('synced');
    expect(loadEvents().map((e) => e.id)).toContain('far');
  });

  it('a deleted gist is forgotten and recreated instead of wedging sync (C2.2)', async () => {
    const d = device(); d.use(); setToken('good'); saveEvents([ev('a', 1)]);
    await syncNow(gh.f);
    gh.gists.clear(); // deleted on GitHub
    expect((await syncNow(gh.f)).status).toBe('synced');
    expect(gh.gists.size).toBe(1);
  });

  it('an event added while a sync runs is pushed by a follow-up sync (C2.3)', async () => {
    const d = device(); d.use(); setToken('good'); saveEvents([ev('a', 1)]);
    const first = syncNow(gh.f);
    saveEvents([ev('a', 1), ev('late', 2)]);
    const second = syncNow(gh.f); // arrives mid-flight
    await first; await second;
    const g = [...gh.gists.values()][0];
    expect(JSON.parse(g.files[GIST_FILE].content).events.map((e: StatEvent) => e.id)).toContain('late');
  });

  it('duplicate entries in the remote file do not hide new local events (C2.4)', async () => {
    const d = device(); d.use(); setToken('good'); saveEvents([ev('a', 1)]);
    await syncNow(gh.f);
    const g = [...gh.gists.values()][0];
    g.files[GIST_FILE] = { content: JSON.stringify({ v: 1, events: [ev('a', 1), ev('a', 1)] }) };
    saveEvents([ev('a', 1), ev('b', 2)]);
    await syncNow(gh.f);
    expect(JSON.parse(g.files[GIST_FILE].content).events.map((e: StatEvent) => e.id)).toEqual(['a', 'b']);
  });

  it('a damaged remote file pauses sync instead of being overwritten', async () => {
    const d = device(); d.use(); setToken('good'); saveEvents([ev('a', 1)]);
    await syncNow(gh.f);
    const g = [...gh.gists.values()][0];
    g.files[GIST_FILE] = { content: '{not json' };
    const s1 = await syncNow(gh.f);
    expect(s1.status).toBe('error');
    expect(g.files[GIST_FILE].content).toBe('{not json');
  });
});
