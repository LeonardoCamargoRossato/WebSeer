import type { SimilarityCell } from '../similarity';
import { METRIC_REGISTRY } from '../similarity';
import type { GraphArtifact, GraphBuildInput, GraphConfiguration, GraphEdge, GraphNode } from './types';
import { DEFAULT_GRAPH_CONFIGURATION } from './types';

const stableStringify = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
};

async function sha256(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(stableStringify(value));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function termNodeId(term: string) { return `term:${encodeURIComponent(term)}`; }
function termEdgeId(left: string, right: string) {
  const [source, target] = [left, right].sort((a, b) => a.localeCompare(b, 'und'));
  return `edge:${encodeURIComponent(source)}::${encodeURIComponent(target)}`;
}

function finiteConfiguration(value: GraphConfiguration) {
  if (!Number.isFinite(value.similarityThreshold)) throw new Error('O limiar de similaridade deve ser finito.');
  if (!Number.isInteger(value.minimumCooccurrence) || value.minimumCooccurrence < 0) throw new Error('A coocorrência mínima deve ser um inteiro não negativo.');
  if (value.topKNeighbors !== null && (!Number.isInteger(value.topKNeighbors) || value.topKNeighbors < 1)) throw new Error('Top K deve ser um inteiro positivo.');
}

export async function buildGraphArtifact(input: GraphBuildInput): Promise<GraphArtifact> {
  const configuration = { ...DEFAULT_GRAPH_CONFIGURATION, ...input.configuration };
  finiteConfiguration(configuration);
  const frequencies = new Map(input.frequencies.map((row) => [row.term, row]));
  const nodes: GraphNode[] = input.similarity.terms.map((term) => {
    const frequency = frequencies.get(term);
    return {
      id: termNodeId(term), termId: termNodeId(term), label: term,
      absoluteFrequency: frequency?.absolute ?? 0,
      documentFrequency: frequency?.documentFrequency ?? 0,
      respondentFrequency: frequency?.respondentFrequency ?? null,
      metadata: { sourceTerm: term },
    };
  });
  const nodeIds = new Set(nodes.map((node) => node.id));
  const diagnostics = { excludedBelowThreshold: 0, excludedBelowCooccurrence: 0, excludedUndefinedOrNonFinite: 0, excludedNonPositive: 0, excludedByTopK: 0, topKTieBoundaryNodeIds: [] as string[], removedIsolatedNodeIds: [] as string[] };
  const candidates: GraphEdge[] = [];
  for (const cell of input.similarity.cells) {
    const value = cell.values[input.metric];
    const weight = value.kind === 'finite' ? value.value : value.kind === 'negative-infinity' ? Number.NEGATIVE_INFINITY : Number.NaN;
    if (!Number.isFinite(weight)) { diagnostics.excludedUndefinedOrNonFinite++; continue; }
    if (weight < 0 && configuration.negativeWeightPolicy === 'block') throw new Error(`A métrica ${METRIC_REGISTRY[input.metric].name} produziu pesos negativos. O Louvain padrão exige pesos positivos; selecione outra política ou métrica.`);
    if (cell.cooccurrence < configuration.minimumCooccurrence) { diagnostics.excludedBelowCooccurrence++; continue; }
    if (weight < configuration.similarityThreshold) { diagnostics.excludedBelowThreshold++; continue; }
    if (weight <= 0) {
      diagnostics.excludedNonPositive++;
      continue;
    }
    const source = termNodeId(cell.left); const target = termNodeId(cell.right);
    candidates.push({ id: termEdgeId(cell.left, cell.right), source, target, weight, cooccurrence: cell.cooccurrence, similarityMetric: input.metric, evidenceReference: { evidenceUnitIds: cell.evidenceUnitIds, evidenceResponseRecordIds: cell.evidenceResponseRecordIds, pairEvidence: cell.pairEvidence } });
  }

  let edges = candidates;
  if (configuration.topKNeighbors !== null) {
    const selected = new Map<string, Set<string>>();
    for (const node of nodes) {
      const adjacent = candidates.filter((edge) => edge.source === node.id || edge.target === node.id)
        .sort((left, right) => right.weight - left.weight || left.id.localeCompare(right.id, 'und'));
      const boundary = adjacent[configuration.topKNeighbors - 1];
      if (boundary && adjacent.slice(configuration.topKNeighbors).some((edge) => edge.weight === boundary.weight)) diagnostics.topKTieBoundaryNodeIds.push(node.id);
      selected.set(node.id, new Set(adjacent.slice(0, configuration.topKNeighbors).map((edge) => edge.source === node.id ? edge.target : edge.source)));
    }
    const before = edges.length;
    edges = candidates.filter((edge) => {
      const sourceSelected = selected.get(edge.source)?.has(edge.target) ?? false;
      const targetSelected = selected.get(edge.target)?.has(edge.source) ?? false;
      return configuration.symmetrization === 'union' ? sourceSelected || targetSelected : sourceSelected && targetSelected;
    });
    diagnostics.excludedByTopK = before - edges.length;
  }

  const connected = new Set(edges.flatMap((edge) => [edge.source, edge.target]));
  if (!configuration.keepIsolatedNodes) {
    diagnostics.removedIsolatedNodeIds = nodes.filter((node) => !connected.has(node.id)).map((node) => node.id);
  }
  const finalNodes = configuration.keepIsolatedNodes ? nodes : nodes.filter((node) => connected.has(node.id));
  const finalIds = new Set(finalNodes.map((node) => node.id));
  edges = edges.filter((edge) => finalIds.has(edge.source) && finalIds.has(edge.target));
  if (edges.some((edge) => edge.source === edge.target)) throw new Error('Self-loops não são permitidos no grafo lexical inicial.');
  const vocabularyHash = await sha256([...input.similarity.terms].sort((a, b) => a.localeCompare(b, 'und')));
  const graphHash = await sha256({ projectId: input.projectId, corpusRevisionId: input.corpusRevisionId, preprocessingRunId: input.preprocessingRunId, similarityRunId: input.similarityRunId, vocabularyHash, metric: input.metric, nodes: finalNodes, edges, graphConfiguration: configuration, provenance: { incidenceMode: input.similarity.incidenceMode, cooccurrenceUnit: input.cooccurrenceUnit, similarityVersion: input.similarityVersion } });
  return {
    id: `graph:${graphHash.slice(0, 24)}`, projectId: input.projectId, corpusRevisionId: input.corpusRevisionId,
    preprocessingRunId: input.preprocessingRunId, similarityRunId: input.similarityRunId, vocabularyHash,
    metric: input.metric, nodes: finalNodes, edges: edges.sort((a, b) => a.id.localeCompare(b.id, 'und')),
    graphConfiguration: configuration, graphHash, createdAt: new Date().toISOString(), schemaVersion: 1,
    diagnostics, provenance: { incidenceMode: input.similarity.incidenceMode, cooccurrenceUnit: input.cooccurrenceUnit, similarityVersion: input.similarityVersion },
  };
}

export function validateGraphArtifact(graph: Pick<GraphArtifact, 'nodes' | 'edges'>): string[] {
  const errors: string[] = []; const nodeIds = new Set<string>();
  for (const node of graph.nodes) { if (nodeIds.has(node.id)) errors.push(`duplicate node: ${node.id}`); nodeIds.add(node.id); }
  const edgeIds = new Set<string>(); const pairs = new Set<string>();
  for (const edge of graph.edges) {
    if (edgeIds.has(edge.id)) errors.push(`duplicate edge id: ${edge.id}`); edgeIds.add(edge.id);
    if (!Number.isFinite(edge.weight) || edge.weight <= 0) errors.push(`non-positive or non-finite edge weight: ${edge.id}`);
    if (edge.source === edge.target) errors.push(`self-loop: ${edge.id}`);
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) errors.push(`edge references unknown node: ${edge.id}`);
    const pair = [edge.source, edge.target].sort().join('\u0000'); if (pairs.has(pair)) errors.push(`parallel edge: ${edge.id}`); pairs.add(pair);
  }
  return errors;
}

export function similarityCellForEdge(graph: GraphArtifact, edgeId: string): SimilarityCell | undefined {
  const edge = graph.edges.find((item) => item.id === edgeId);
  if (!edge) return undefined;
  const left = graph.nodes.find((node) => node.id === edge.source)?.label;
  const right = graph.nodes.find((node) => node.id === edge.target)?.label;
  if (!left || !right) return undefined;
  return { left, right, cooccurrence: edge.cooccurrence, leftCount: 0, rightCount: 0, leftTokenCount: 0, rightTokenCount: 0, unitCount: 0, evidenceUnitIds: edge.evidenceReference.evidenceUnitIds, evidenceResponseRecordIds: edge.evidenceReference.evidenceResponseRecordIds, pairEvidence: edge.evidenceReference.pairEvidence, values: {} as SimilarityCell['values'] };
}

