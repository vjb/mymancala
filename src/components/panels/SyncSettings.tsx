import React, { useEffect, useState } from 'react';
import { Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { getToken, setToken, clearToken, syncNow, syncState, SyncState, SYNC_STATUS_EVENT } from '../../stats/sync';

const ago = (t: number | null) => {
  if (!t) return 'never';
  const m = Math.round((Date.now() - t) / 60_000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};

const LABEL: Record<SyncState['status'], string> = {
  off: 'Off', syncing: 'Syncing…', synced: 'Synced', offline: 'Offline (will retry)', error: 'Problem',
};

/** Settings → Sync: keep stats, drills and history the same on every device via a secret gist. */
export const SyncSettings: React.FC<{ mutedClass: string }> = ({ mutedClass }) => {
  const [state, setState] = useState<SyncState>(syncState());
  const [connected, setConnected] = useState(Boolean(getToken()));
  const [draft, setDraft] = useState('');

  useEffect(() => {
    const on = (e: Event) => {
      const detail = (e as CustomEvent<SyncState>).detail;
      setState(detail);
      setConnected(detail.status !== 'off'); // e.g. "Erase my data" or another tab cleared the token
    };
    window.addEventListener(SYNC_STATUS_EVENT, on);
    return () => window.removeEventListener(SYNC_STATUS_EVENT, on);
  }, []);

  const connect = () => {
    if (!draft.trim()) return;
    setToken(draft);
    setDraft('');
    setConnected(true);
    syncNow();
  };

  return (
    <div className="flex flex-col gap-2 text-xs" data-testid="sync-settings">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold flex items-center gap-1.5">
          {connected ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />} Sync across devices
        </span>
        <span data-testid="sync-status" aria-live="polite">
          {LABEL[state.status]}{connected && state.status !== 'syncing' ? ` · last ${ago(state.lastSynced)}` : ''}
        </span>
      </div>
      {state.message && <p className="font-bold" role="status">⚠ {state.message}</p>}
      {connected ? (
        <div className="flex gap-2">
          <button data-testid="sync-now" onClick={() => syncNow()} className="flex-1 min-h-[44px] rounded-xl border border-current/30 font-bold flex items-center justify-center gap-1.5">
            <RefreshCw className="w-4 h-4" /> Sync now
          </button>
          <button data-testid="sync-disconnect" onClick={() => { clearToken(); setConnected(false); }} className="min-h-[44px] px-3 rounded-xl border border-current/30">
            Disconnect
          </button>
        </div>
      ) : (
        <>
          <p className={mutedClass}>
            Your house-rule stats, drills and game history can follow you between desk and phone. Paste a GitHub
            fine-grained token with only the <strong>Gists: read and write</strong> permission. It stays on this device.
          </p>
          <div className="flex gap-2">
            <input
              data-testid="sync-token-input"
              type="password"
              autoComplete="off"
              spellCheck={false}
              aria-label="GitHub token for sync"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="github_pat_…"
              className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl border border-current/30 bg-transparent font-mono"
            />
            <button data-testid="sync-connect" onClick={connect} className="min-h-[44px] px-3 rounded-xl bg-amber-500 text-black font-bold">
              Connect
            </button>
          </div>
        </>
      )}
    </div>
  );
};
