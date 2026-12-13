import type { GraphArtifact, GraphEdge, GraphNode } from './types';

export interface NetworkStatistics {
  nodeCount: number; edgeCount: number; possibleEdgeCount: number; totalWeight: number;
  density: number | null; averageDegree: number | null; averageStrength: number | null;
  componentCount: number; largestComponentSize: number; isolatedNodeCount: number;
  minimumWeight: number | null; maximumWeight: number | null;
}
export interface NodeStatistics {
  nodeId: string; degree: number; strength: number; degreeCentrality: number | null;
  clusteringCoefficient: number; betweenness: number; weightedBetweenness: number;
  communityId?: string; internalEdgeCount: number; externalEdgeCount: number;
  internalStrength: number; externalStrength: number;
}
export interface CommunityStatistics {
  communityId: string; size: number; nodeIds: string[]; internalEdgeCount: number;
  internalWeight: number; externalEdgeCount: number; externalWeight: number;
  density: number | null; internalComponentCount: number; topCentralityNodeIds: string[];
  topFrequencyNodeIds: string[]; interpretiveLabel?: { label: string; rationale: string; author: string; updatedAt: string; version: number };
}
export interface CommunityConnectionCell { sourceCommunityId: string; targetCommunityId: string; edgeCount: number; totalWeight: number }

function adjacency(nodes: GraphNode[], edges: GraphEdge[]) {
  const ids = nodes.map((node) => node.id); const map = new Map(ids.map((id) => [id, new Map<string, number>()]));
  for (const edge of edges) { map.get(edge.source)?.set(edge.target, edge.weight); map.get(edge.target)?.set(edge.source, edge.weight); }
  return map;
}

function connectedComponents(nodes: GraphNode[], edges: GraphEdge[], allowed?: Set<string>) {
  const adj = adjacency(nodes.filter((node) => !allowed || allowed.has(node.id)), edges.filter((edge) => !allowed || allowed.has(edge.source) && allowed.has(edge.target)));
  const seen = new Set<string>(); const groups: string[][] = [];
  for (const start of adj.keys()) { if (seen.has(start)) continue; const stack = [start]; const group: string[] = []; seen.add(start); while (stack.length) { const current = stack.pop()!; group.push(current); for (const next of adj.get(current)?.keys() ?? []) if (!seen.has(next)) { seen.add(next); stack.push(next); } } groups.push(group); }
  return groups;
}

export function calculateNetworkStatistics(graph: Pick<GraphArtifact, 'nodes' | 'edges'>): NetworkStatistics {
  const nodeCount = graph.nodes.length; const edgeCount = graph.edges.length; const totalWeight = graph.edges.reduce((sum, edge) => sum + edge.weight, 0);
  const components = connectedComponents(graph.nodes, graph.edges); const strengths = new Map(graph.nodes.map((node) => [node.id, 0]));
  for (const edge of graph.edges) { strengths.set(edge.source, (strengths.get(edge.source) ?? 0) + edge.weight); strengths.set(edge.target, (strengths.get(edge.target) ?? 0) + edge.weight); }
  return { nodeCount, edgeCount, possibleEdgeCount: nodeCount * (nodeCount - 1) / 2, totalWeight,
    density: nodeCount > 1 ? 2 * edgeCount / (nodeCount * (nodeCount - 1)) : null,
    averageDegree: nodeCount ? 2 * edgeCount / nodeCount : null,
    averageStrength: nodeCount ? [...strengths.values()].reduce((a, b) => a + b, 0) / nodeCount : null,
    componentCount: components.length, largestComponentSize: Math.max(0, ...components.map((group) => group.length)),
    isolatedNodeCount: graph.nodes.filter((node) => (strengths.get(node.id) ?? 0) === 0).length,
    minimumWeight: edgeCount ? Math.min(...graph.edges.map((edge) => edge.weight)) : null,
    maximumWeight: edgeCount ? Math.max(...graph.edges.map((edge) => edge.weight)) : null };
}

function dijkstra(source: string, nodes: GraphNode[], edges: GraphEdge[], weighted: boolean) {
  const graph = adjacency(nodes, edges); const distance = new Map<string, number>(nodes.map((node) => [node.id, Number.POSITIVE_INFINITY])); const sigma = new Map<string, number>(nodes.map((node) => [node.id, 0]));
  const predecessors = new Map<string, string[]>(nodes.map((node) => [node.id, []])); const order: string[] = []; const settled = new Set<string>(); distance.set(source, 0); sigma.set(source, 1);
  while (settled.size < nodes.length) {
    let current: string | undefined; let min = Number.POSITIVE_INFINITY;
    for (const [id, value] of distance) if (!settled.has(id) && value < min) { min = value; current = id; }
    if (current === undefined) break;
    settled.add(current); order.push(current);
    for (const [next, weight] of graph.get(current) ?? []) {
      const nextDistance = min + (weighted ? 1 / weight : 1); const prior = distance.get(next) ?? Number.POSITIVE_INFINITY;
      if (nextDistance < prior - 1e-12) { distance.set(next, nextDistance); sigma.set(next, sigma.get(current) ?? 0); predecessors.set(next, [current]); }
      else if (Math.abs(nextDistance - prior) <= 1e-12) { sigma.set(next, (sigma.get(next) ?? 0) + (sigma.get(current) ?? 0)); predecessors.get(next)?.push(current); }
    }
  }
  return { order, sigma, predecessors };
}

function betweenness(nodes: GraphNode[], edges: GraphEdge[], weighted: boolean) {
  const values = new Map(nodes.map((node) => [node.id, 0]));
  for (const source of nodes) {
    const { order, sigma, predecessors } = dijkstra(source.id, nodes, edges, weighted); const dependency = new Map(nodes.map((node) => [node.id, 0]));
    for (const target of [...order].reverse()) for (const predecessor of predecessors.get(target) ?? []) {
      const paths = sigma.get(target) ?? 0; if (paths) dependency.set(predecessor, (dependency.get(predecessor) ?? 0) + ((sigma.get(predecessor) ?? 0) / paths) * (1 + (dependency.get(target) ?? 0)));
      if (target !== source.id) values.set(target, (values.get(target) ?? 0) + (dependency.get(target) ?? 0));
    }
  }
  const normalization = nodes.length > 2 ? 1 / ((nodes.length - 1) * (nodes.length - 2)) : 0;
  for (const [id, value] of values) values.set(id, value * normalization);
  return values;
}

export function calculateNodeStatistics(graph: Pick<GraphArtifact, 'nodes' | 'edges'>, partition: Record<string, string> = {}): NodeStatistics[] {
  const neighbors = adjacency(graph.nodes, graph.edges); const bet = betweenness(graph.nodes, graph.edges, false); const weightedBet = betweenness(graph.nodes, graph.edges, true); const n = graph.nodes.length;
  return graph.nodes.map((node) => {
    const adjacent = neighbors.get(node.id) ?? new Map(); const degree = adjacent.size; const strength = [...adjacent.values()].reduce((a, b) => a + b, 0); const neighborIds = [...adjacent.keys()];
    const closed = neighborIds.reduce((sum, a, index) => sum + neighborIds.slice(index + 1).filter((b) => neighbors.get(a)?.has(b)).length, 0);
    const internal = graph.edges.filter((edge) => (edge.source === node.id || edge.target === node.id) && partition[edge.source] && partition[edge.source] === partition[edge.target]);
    const external = graph.edges.filter((edge) => (edge.source === node.id || edge.target === node.id) && partition[edge.source] && partition[edge.target] && partition[edge.source] !== partition[edge.target]);
    return { nodeId: node.id, degree, strength, degreeCentrality: n > 1 ? degree / (n - 1) : null,
      clusteringCoefficient: degree < 2 ? 0 : 2 * closed / (degree * (degree - 1)), betweenness: bet.get(node.id) ?? 0,
      weightedBetweenness: weightedBet.get(node.id) ?? 0, communityId: partition[node.id],
      internalEdgeCount: internal.length, externalEdgeCount: external.length,
      internalStrength: internal.reduce((sum, edge) => sum + edge.weight, 0), externalStrength: external.reduce((sum, edge) => sum + edge.weight, 0) };
  });
}

export function calculateCommunityStatistics(graph: Pick<GraphArtifact, 'nodes' | 'edges'>, partition: Record<string, string>, nodeStatistics = calculateNodeStatistics(graph, partition)): CommunityStatistics[] {
  const ids = [...new Set(Object.values(partition))].sort((a, b) => a.localeCompare(b, 'und'));
  return ids.map((communityId) => {
    const nodes = graph.nodes.filter((node) => partition[node.id] === communityId); const nodeIds = new Set(nodes.map((node) => node.id));
    const internal = graph.edges.filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target)); const external = graph.edges.filter((edge) => nodeIds.has(edge.source) !== nodeIds.has(edge.target));
    const internalComponents = connectedComponents(nodes, internal);
    return { communityId, size: nodes.length, nodeIds: nodes.map((node) => node.id), internalEdgeCount: internal.length,
      internalWeight: internal.reduce((sum, edge) => sum + edge.weight, 0), externalEdgeCount: external.length,
      externalWeight: external.reduce((sum, edge) => sum + edge.weight, 0),
      density: nodes.length > 1 ? 2 * internal.length / (nodes.length * (nodes.length - 1)) : null,
      internalComponentCount: internalComponents.length,
      topCentralityNodeIds: [...nodes].sort((a, b) => (nodeStatistics.find((item) => item.nodeId === b.id)?.betweenness ?? 0) - (nodeStatistics.find((item) => item.nodeId === a.id)?.betweenness ?? 0) || a.label.localeCompare(b.label, 'und')).slice(0, 5).map((node) => node.id),
      topFrequencyNodeIds: [...nodes].sort((a, b) => b.absoluteFrequency - a.absoluteFrequency || a.label.localeCompare(b.label, 'und')).slice(0, 5).map((node) => node.id) };
  });
}

export function calculateCommunityConnectionMatrix(graph: Pick<GraphArtifact, 'nodes' | 'edges'>, partition: Record<string, string>): CommunityConnectionCell[] {
  const communityIds = [...new Set(graph.nodes.map((node) => partition[node.id]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'und'));
  const cells = new Map<string, CommunityConnectionCell>();
  for (const sourceCommunityId of communityIds) for (const targetCommunityId of communityIds) cells.set(`${sourceCommunityId}\u0000${targetCommunityId}`, { sourceCommunityId, targetCommunityId, edgeCount: 0, totalWeight: 0 });
  for (const edge of graph.edges) {
    const sourceCommunityId = partition[edge.source]; const targetCommunityId = partition[edge.target];
    if (!sourceCommunityId || !targetCommunityId) continue;
    const [first, second] = [sourceCommunityId, targetCommunityId].sort((a, b) => a.localeCompare(b, 'und'));
    const forward = cells.get(`${first}\u0000${second}`)!; forward.edgeCount++; forward.totalWeight += edge.weight;
    if (first !== second) { const reverse = cells.get(`${second}\u0000${first}`)!; reverse.edgeCount++; reverse.totalWeight += edge.weight; }
  }
  return communityIds.flatMap((source) => communityIds.map((target) => cells.get(`${source}\u0000${target}`)!));
}

