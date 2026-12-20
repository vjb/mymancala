import { SearchRequest, AnalysisResult, WorkerInMessage, WorkerOutMessage } from './protocol';
import { runAnalysis } from './analyze';

export interface AnalyzeOptions {
  autoCancel?: boolean;
}

export class SearchClient {
  private worker: Worker | null = null;
  private currentRequestId = 0;
  private activeRequestId: number | null = null;
  private pendingPromises = new Map<number, {
    resolve: (val: AnalysisResult) => void;
    reject: (err: any) => void;
  }>();
  private cancelledIds = new Set<number>();

  constructor() {
    this.initWorker();
  }

  private initWorker() {
    if (typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(
          new URL('./search.worker.ts', import.meta.url),
          { type: 'module' }
        );
        this.worker.onmessage = this.handleMessage.bind(this);
        this.worker.onerror = this.handleError.bind(this);
      } catch (e) {
        console.warn('Worker initialization failed, using main-thread fallback:', e);
        this.worker = null;
      }
    }
  }

  private handleMessage(event: MessageEvent<WorkerOutMessage>) {
    const msg = event.data;
    if (msg.type === 'ANALYSIS_RESULT') {
      const res = msg.payload;
      if (this.activeRequestId === res.id) {
        this.activeRequestId = null;
      }
      if (this.cancelledIds.has(res.id)) {
        this.cancelledIds.delete(res.id);
        this.pendingPromises.delete(res.id);
        return;
      }
      // Latest-request-wins resolution
      const deferred = this.pendingPromises.get(res.id);
      if (deferred) {
        deferred.resolve(res);
        this.pendingPromises.delete(res.id);
      }
    } else if (msg.type === 'CANCELLED') {
      if (this.activeRequestId === msg.payload.id) {
        this.activeRequestId = null;
      }
      this.pendingPromises.delete(msg.payload.id);
      this.cancelledIds.delete(msg.payload.id);
    } else if (msg.type === 'ERROR') {
      if (this.activeRequestId === msg.payload.id) {
        this.activeRequestId = null;
      }
      const deferred = this.pendingPromises.get(msg.payload.id);
      if (deferred) {
        deferred.reject(new Error(msg.payload.error));
        this.pendingPromises.delete(msg.payload.id);
      }
    }
  }

  private handleError(e: ErrorEvent) {
    console.error('Web Worker error:', e);
    for (const [, deferred] of this.pendingPromises.entries()) {
      deferred.reject(new Error(`Worker error: ${e.message}`));
    }
    this.pendingPromises.clear();
    this.activeRequestId = null;
    this.worker?.terminate();
    this.initWorker();
  }

  public analyze(
    req: Omit<SearchRequest, 'id'>,
    options?: AnalyzeOptions
  ): Promise<AnalysisResult> {
    const shouldAutoCancel = options?.autoCancel ?? true;
    if (shouldAutoCancel && this.activeRequestId !== null && this.pendingPromises.has(this.activeRequestId)) {
      this.cancel(this.activeRequestId);
    }

    const id = ++this.currentRequestId;
    this.activeRequestId = id;
    const fullReq: SearchRequest = { ...req, id };

    // Fallback if Worker is not supported in the execution environment (e.g. Node/Vitest)
    if (!this.worker) {
      return new Promise<AnalysisResult>((resolve, reject) => {
        this.pendingPromises.set(id, { resolve, reject });
        queueMicrotask(() => {
          if (this.cancelledIds.has(id)) {
            this.cancelledIds.delete(id);
            this.pendingPromises.delete(id);
            if (this.activeRequestId === id) {
              this.activeRequestId = null;
            }
            return;
          }
          this.pendingPromises.delete(id);
          if (this.activeRequestId === id) {
            this.activeRequestId = null;
          }
          try {
            resolve(runAnalysis({ ...req, id }));
          } catch (err) {
            reject(err);
          }
        });
      });
    }

    return new Promise<AnalysisResult>((resolve, reject) => {
      this.pendingPromises.set(id, { resolve, reject });
      const msg: WorkerInMessage = { type: 'ANALYZE', payload: fullReq };
      this.worker!.postMessage(msg);
    });
  }

  public getCurrentRequestId(): number {
    return this.currentRequestId;
  }

  public cancel(id: number): void {
    if (this.activeRequestId === id) {
      this.activeRequestId = null;
    }
    this.cancelledIds.add(id);
    this.pendingPromises.delete(id);
    if (this.worker) {
      const msg: WorkerInMessage = { type: 'CANCEL', payload: { id } };
      this.worker.postMessage(msg);
    }
  }

  public clearCache(): void {
    if (this.worker) {
      this.worker.postMessage({ type: 'CLEAR_CACHE' } as WorkerInMessage);
    }
  }

  public terminate(): void {
    this.worker?.terminate();
    this.worker = null;
    this.activeRequestId = null;
    this.pendingPromises.clear();
    this.cancelledIds.clear();
  }
}

export const searchClient = new SearchClient();
