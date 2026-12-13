export interface CommunityAlgorithm {
  id: string; name: string; description: string; implementation: string | null; implementationVersion: string | null;
  objectiveFunction: string; supportedGraphTypes: string[]; parameters: string[]; references: string[]; limitations: string[]; availability: 'functional' | 'planned';
}

export const COMMUNITY_ALGORITHMS: CommunityAlgorithm[] = [
  { id: 'louvain', name: 'Louvain', description: 'Heuristic optimization of weighted modularity through local node moves and graph aggregation.', implementation: 'graphology-communities-louvain', implementationVersion: '2.0.2', objectiveFunction: 'weighted-modularity', supportedGraphTypes: ['undirected', 'weighted'], parameters: ['resolution', 'seeded RNG', 'edge weight attribute'], references: ['Blondel et al. (2008)', 'Graphology Louvain'], limitations: ['Heuristic; no global-optimum guarantee.', 'Does not support negative edge weights.'], availability: 'functional' },
  { id: 'leiden', name: 'Leiden', description: 'Planned community detection adapter.', implementation: null, implementationVersion: null, objectiveFunction: 'planned', supportedGraphTypes: [], parameters: [], references: ['Traag et al. (2019)'], limitations: ['Not implemented.'], availability: 'planned' },
  { id: 'spectral', name: 'Spectral clustering', description: 'Planned community detection adapter.', implementation: null, implementationVersion: null, objectiveFunction: 'planned', supportedGraphTypes: [], parameters: [], references: [], limitations: ['Not implemented.'], availability: 'planned' },
  { id: 'hierarchical', name: 'Hierarchical clustering', description: 'Planned community detection adapter.', implementation: null, implementationVersion: null, objectiveFunction: 'planned', supportedGraphTypes: [], parameters: [], references: [], limitations: ['Not implemented.'], availability: 'planned' },
];

export const getCommunityAlgorithm = (id: string) => COMMUNITY_ALGORITHMS.find((item) => item.id === id);
