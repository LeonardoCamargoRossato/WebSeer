import type { GraphArtifact } from '../graph/types';
import type { CommunityRun } from './types';
import type { LouvainOptions } from './louvainAdapter';

export function runLouvainInWorker(graph: GraphArtifact, options: LouvainOptions, signal?: AbortSignal): Promise<CommunityRun> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/community.worker.ts', import.meta.url), { type: 'module' });
    const jobId = crypto.randomUUID();
    const cleanup = () => { worker.terminate(); signal?.removeEventListener('abort', cancel); };
    const cancel = () => { cleanup(); reject(new DOMException('Community run cancelled.', 'AbortError')); };
    if (signal?.aborted) { cancel(); return; }
    signal?.addEventListener('abort', cancel, { once: true });
    worker.onerror = (event) => { cleanup(); reject(new Error(event.message || 'Community worker failed.')); };
    worker.onmessage = (event: MessageEvent<{ jobId: string; result?: CommunityRun; error?: string }>) => {
      if (event.data.jobId !== jobId) return;
      cleanup();
      if (event.data.error) reject(new Error(event.data.error));
      else if (event.data.result) resolve(event.data.result);
      else reject(new Error('Community worker returned an empty result.'));
    };
    worker.postMessage({ jobId, graph, options });
  });
}

