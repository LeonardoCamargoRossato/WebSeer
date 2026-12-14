import type { SimilarityCell, SimilarityMetric, SimilarityResult } from '../similarity';

export interface GraphNode {
  id: string;
  termId: string;
  label: string;
  absoluteFrequency: number;
  documentFrequency: number;
  respondentFrequency: number | null;
  metadata: Record<string, string | number | null>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  weight: number;
  cooccurrence: number;
  similarityMetric: SimilarityMetric;
  evidenceReference: Pick<SimilarityCell, 'evidenceUnitIds' | 'evidenceResponseRecordIds' | 'pairEvidence'>;
}

export interface GraphConfiguration {
  similarityThreshold: number;
  minimumCooccurrence: number;
  topKNeighbors: number | null;
  symmetrization: 'union' | 'mutual';
  keepIsolatedNodes: boolean;
  negativeWeightPolicy: 'positive-only' | 'block';
}

export interface GraphArtifact {
  id: string;
  projectId: string;
  corpusRevisionId: string;
  preprocessingRunId: string;
  similarityRunId: string;
  vocabularyHash: string;
  metric: SimilarityMetric;
  nodes: GraphNode[];
  edges: GraphEdge[];
  graphConfiguration: GraphConfiguration;
  graphHash: string;
  createdAt: string;
  schemaVersion: 1;
  diagnostics: {
    excludedBelowThreshold: number;
    excludedBelowCooccurrence: number;
    excludedUndefinedOrNonFinite: number;
    excludedNonPositive: number;
    excludedByTopK: number;
    topKTieBoundaryNodeIds: string[];
    removedIsolatedNodeIds: string[];
  };
  provenance: {
    incidenceMode: SimilarityResult['incidenceMode'];
    cooccurrenceUnit: string;
    similarityVersion: string;
  };
}

export const DEFAULT_GRAPH_CONFIGURATION: GraphConfiguration = {
  similarityThreshold: 0,
  minimumCooccurrence: 1,
  topKNeighbors: null,
  symmetrization: 'union',
  keepIsolatedNodes: true,
  negativeWeightPolicy: 'positive-only',
};

export interface GraphBuildInput {
  projectId: string;
  corpusRevisionId: string;
  preprocessingRunId: string;
  similarityRunId: string;
  vocabularyHash: string;
  metric: SimilarityMetric;
  similarity: SimilarityResult;
  frequencies: Array<{ term: string; absolute: number; documentFrequency: number; respondentFrequency: number | null }>;
  cooccurrenceUnit: string;
  similarityVersion: string;
  configuration?: Partial<GraphConfiguration>;
}

