import type { GraphArtifact } from '../graph/types';

export function calculateModularity(graph: Pick<GraphArtifact, 'nodes' | 'edges'>, partition: Record<string, string>, resolution = 1): number | null {
  if (!Number.isFinite(resolution) || resolution <= 0) throw new Error('A resolução precisa ser positiva e finita.');
  const nodeIds = new Set(graph.nodes.map((node) => node.id));
  for (const nodeId of nodeIds) if (!partition[nodeId]) throw new Error(`O nó ${nodeId} não possui atribuição de comunidade.`);
  const totalWeight = graph.edges.reduce((sum, edge) => sum + edge.weight, 0);
  if (!(totalWeight > 0) || !Number.isFinite(totalWeight)) return null;
  const strength = new Map([...nodeIds].map((id) => [id, 0])); const internalWeight = new Map<string, number>(); const communityStrength = new Map<string, number>();
  for (const edge of graph.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target) || edge.source === edge.target || !Number.isFinite(edge.weight) || edge.weight <= 0) throw new Error(`Grafo inválido: ${edge.id}.`);
    strength.set(edge.source, (strength.get(edge.source) ?? 0) + edge.weight); strength.set(edge.target, (strength.get(edge.target) ?? 0) + edge.weight);
    if (partition[edge.source] === partition[edge.target]) internalWeight.set(partition[edge.source], (internalWeight.get(partition[edge.source]) ?? 0) + edge.weight);
  }
  for (const nodeId of nodeIds) communityStrength.set(partition[nodeId], (communityStrength.get(partition[nodeId]) ?? 0) + (strength.get(nodeId) ?? 0));
  let modularity = 0;
  for (const communityId of new Set(Object.values(partition))) {
    const internal = internalWeight.get(communityId) ?? 0; const total = communityStrength.get(communityId) ?? 0;
    modularity += internal / totalWeight - resolution * (total / (2 * totalWeight)) ** 2;
  }
  return modularity;
}

export function calculateModularityByPairs(graph: Pick<GraphArtifact, 'nodes' | 'edges'>, partition: Record<string, string>, resolution = 1): number | null {
  if (!Number.isFinite(resolution) || resolution <= 0) throw new Error('A resolução precisa ser positiva e finita.');
  const m = graph.edges.reduce((sum, edge) => sum + edge.weight, 0); if (!(m > 0)) return null;
  const weights = new Map<string, number>(); const degree = new Map(graph.nodes.map((node) => [node.id, 0]));
  for (const edge of graph.edges) { const key = `${edge.source}\u0000${edge.target}`; weights.set(key, edge.weight); weights.set(`${edge.target}\u0000${edge.source}`, edge.weight); degree.set(edge.source, (degree.get(edge.source) ?? 0) + edge.weight); degree.set(edge.target, (degree.get(edge.target) ?? 0) + edge.weight); }
  let sum = 0; for (const left of graph.nodes) for (const right of graph.nodes) if (partition[left.id] === partition[right.id]) sum += ((weights.get(`${left.id}\u0000${right.id}`) ?? 0) - resolution * (degree.get(left.id) ?? 0) * (degree.get(right.id) ?? 0) / (2 * m));
  return sum / (2 * m);
}

