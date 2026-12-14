import { runLouvain, type LouvainOptions } from '../community/louvainAdapter';
import type { GraphArtifact } from '../graph/types';

interface WorkerRequest { jobId: string; graph: GraphArtifact; options: LouvainOptions }
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (event) => {
  const { jobId, graph, options } = event.data;
  try { scope.postMessage({ jobId, result: runLouvain(graph, options) }); }
  catch (error) { scope.postMessage({ jobId, error: error instanceof Error ? error.message : 'Community detection failed.' }); }
};

