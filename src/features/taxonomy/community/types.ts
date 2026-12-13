import type { NetworkStatistics, NodeStatistics, CommunityStatistics } from '../graph/metrics';
import type { GraphArtifact } from '../graph/types';

export interface CommunityRun {
  id: string; projectId: string; corpusRevisionId: string; preprocessingRunId: string; similarityRunId: string;
  graphId: string; graphHash: string; algorithm: 'louvain'; algorithmVersion: string;
  objectiveFunction: 'weighted-modularity'; resolution: number; seed: number; rngVersion: string;
  nodeOrder: string[]; edgeOrder: string[]; partition: Record<string, string>; modularity: number | null;
  networkStatistics: NetworkStatistics; nodeStatistics: NodeStatistics[]; communityStatistics: CommunityStatistics[];
  diagnostics: { excludedIsolatedNodeIds: string[]; warnings: string[] };
  createdAt: string; softwareVersion: string; gitCommit: string | null; schemaVersion: 1;
  graph: GraphArtifact;
}

