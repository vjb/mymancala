import { WorkerInMessage, WorkerOutMessage } from './protocol';
import { transpositionTable } from '../engine';
import { runAnalysis } from './analyze';

function getRulesCacheKey(rules: string, options?: { freeTurn?: boolean; captureOpposite?: boolean; matchFreeTurn?: boolean }): string {
  if (!options) return rules;
  return `${rules}_ft${options.freeTurn !== false ? 1 : 0}_co${options.captureOpposite !== false ? 1 : 0}_mf${options.matchFreeTurn ? 1 : 0}`;
}

let activeRulesKey: string | null = null;
const cancelledIds = new Set<number>();

self.onmessage = (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;

  if (msg.type === 'CANCEL') {
    cancelledIds.add(msg.payload.id);
    const response: WorkerOutMessage = {
      type: 'CANCELLED',
      payload: { id: msg.payload.id }
    };
    self.postMessage(response);
    return;
  }

  if (msg.type === 'CLEAR_CACHE') {
    transpositionTable.clear();
    return;
  }

  if (msg.type === 'ANALYZE') {
    const req = msg.payload;

    if (cancelledIds.has(req.id)) {
      cancelledIds.delete(req.id);
      self.postMessage({ type: 'CANCELLED', payload: { id: req.id } } as WorkerOutMessage);
      return;
    }

    const rulesKey = getRulesCacheKey(req.rules, req.rulesOptions);
    if (activeRulesKey !== rulesKey) {
      transpositionTable.clear();
      activeRulesKey = rulesKey;
    }

    try {
      const result = runAnalysis(req);
      if (cancelledIds.has(req.id)) {
        cancelledIds.delete(req.id);
        self.postMessage({ type: 'CANCELLED', payload: { id: req.id } } as WorkerOutMessage);
        return;
      }
      self.postMessage({ type: 'ANALYSIS_RESULT', payload: result } as WorkerOutMessage);
    } catch (err: any) {
      const response: WorkerOutMessage = {
        type: 'ERROR',
        payload: { id: req.id, error: err?.message || String(err) }
      };
      self.postMessage(response);
    }
  }
};
