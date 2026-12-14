import Graph from 'graphology';
import louvain from 'graphology-communities-louvain';
import type { GraphArtifact } from '../graph/types';
import { calculateCommunityStatistics, calculateNetworkStatistics, calculateNodeStatistics } from '../graph/metrics';
import { calculateModularity } from './modularity';
import type { CommunityRun } from './types';

export const LOUVAIN_IMPLEMENTATION_VERSION = 'graphology-communities-louvain/2.0.2';
export const SEEDED_RNG_VERSION = 'mulberry32/1.0.0';
export function seededRandom(seed: number): () => number {
  if (!Number.isSafeInteger(seed)) throw new Error('A semente deve ser um inteiro seguro.');
  let state = seed >>> 0;
  return () => { state = (state + 0x6D2B79F5) | 0; let value = state; value = Math.imul(value ^ (value >>> 15), value | 1); value ^= value + Math.imul(value ^ (value >>> 7), value | 61); return ((value ^ (value >>> 14)) >>> 0) / 4294967296; };
}

export interface LouvainOptions { resolution: number; seed: number; }
export function runLouvain(graphArtifact: GraphArtifact, options: LouvainOptions): CommunityRun {
  if (!Number.isFinite(options.resolution) || options.resolution <= 0) throw new Error('A resolução precisa ser positiva e finita.');
  if (!Number.isSafeInteger(options.seed)) throw new Error('A semente deve ser um inteiro seguro.');
  const graph = new Graph({ type: 'undirected', multi: false, allowSelfLoops: false });
  const nodes = [...graphArtifact.nodes].sort((a, b) => a.id.localeCompare(b.id, 'und'));
  const edges = [...graphArtifact.edges].sort((a, b) => a.id.localeCompare(b.id, 'und'));
  for (const node of nodes) graph.addNode(node.id, { label: node.label });
  for (const edge of edges) {
    if (!Number.isFinite(edge.weight) || edge.weight <= 0) throw new Error(`O algoritmo Louvain exige peso finito positivo: ${edge.id}.`);
    graph.addUndirectedEdgeWithKey(edge.id, edge.source, edge.target, { weight: edge.weight });
  }
  let partition: Record<string, string>;
  if (graph.order === 0) partition = {};
  else if (graph.size === 0) partition = Object.fromEntries(nodes.map((node) => [node.id, `community:${node.id}`]));
  else {
    const raw = louvain(graph, { resolution: options.resolution, rng: seededRandom(options.seed), randomWalk: true, getEdgeWeight: 'weight' });
    partition = Object.fromEntries(Object.entries(raw).map(([nodeId, community]) => [nodeId, `community:${community}`]));
  }
  const modularity = calculateModularity(graphArtifact, partition, options.resolution);
  const networkStatistics = calculateNetworkStatistics(graphArtifact); const nodeStatistics = calculateNodeStatistics(graphArtifact, partition);
  const communityStatistics = calculateCommunityStatistics(graphArtifact, partition, nodeStatistics);
  return {
    id: crypto.randomUUID(), projectId: graphArtifact.projectId, corpusRevisionId: graphArtifact.corpusRevisionId,
    preprocessingRunId: graphArtifact.preprocessingRunId, similarityRunId: graphArtifact.similarityRunId,
    graphId: graphArtifact.id, graphHash: graphArtifact.graphHash, algorithm: 'louvain', algorithmVersion: LOUVAIN_IMPLEMENTATION_VERSION,
    objectiveFunction: 'weighted-modularity', resolution: options.resolution, seed: options.seed, rngVersion: SEEDED_RNG_VERSION,
    nodeOrder: nodes.map((node) => node.id), edgeOrder: edges.map((edge) => edge.id), partition, modularity,
    networkStatistics, nodeStatistics, communityStatistics,
    diagnostics: { excludedIsolatedNodeIds: graphArtifact.diagnostics.removedIsolatedNodeIds, warnings: graph.size === 0 ? ['No positive-weight edges; Louvain optimization was not run.'] : [] },
    createdAt: new Date().toISOString(), softwareVersion: 'WebSeer Taxonomy Lab Checkpoint C', gitCommit: null, schemaVersion: 1, graph: graphArtifact,
  };
}

