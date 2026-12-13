# ADR-0002: Weighted lexical networks and community experiments

- Status: Accepted
- Date: 2026-12-13
- Scope: WebSeer Taxonomy Lab Checkpoint C (C0–C3)

## Context

Checkpoint B stored preprocessing and similarity experiments locally. The Planner identified that the B2 path did not always use the selected preprocessing configuration and lacked Sørensen-Dice and correct term-specific diagonal values. Community detection must consume a traceable matrix and must not claim to reproduce private MQN results or a fixed number of historical communities.

## Decisions

1. Repair the existing similarity module and connect matrix runs to a specific saved preprocessing experiment, vocabulary criteria, co-occurrence unit, and binary/count mode. Preserve old experiments; mark older matrices without the required provenance as historical and require recalculation before graph construction.
2. Construct a versioned, deterministic undirected GraphArtifact. Edges preserve the selected matrix value without silent normalization. Filtering records threshold, co-occurrence, Top-K, isolated-node, and tie-boundary diagnostics. Union and mutual symmetrization are explicit.
3. Run weighted Louvain using Graphology's pinned package version, and record resolution, integer seed and RNG version, node/edge order, graph hash, partition, and independently calculated weighted modularity.
4. Keep corpus data, experiments, annotations, and graph evidence in the existing IndexedDB stores. Run the algorithm in a Web Worker and terminate it when cancelled. User interpretation is stored as a separate versioned experiment.
5. Preserve response, analysis-unit, revision, artifact, and experiment referential integrity when importing project packages. Continue accepting v1 and v2 package formats.
6. Keep visualization coordinates separate from graph weights. Offer network, community-grouped, and meta-network views, and label cluster IDs as arbitrary.
7. Maintain a central community-algorithm registry. Louvain is functional; Leiden, spectral, and hierarchical methods are explicitly planned and have no active controls.
8. Present community-size distribution, symmetric community connection counts/weights, membership statistics, and the saved similarity matrix reordered by the computed partition. Reordering never recomputes matrix values.

## Alternatives considered

- Reconstructing the article's six historical groups would require unavailable original data and complete historical parameters; it would be scientifically misleading.
- Rewriting edge weights for visual layout would change the optimization problem and was rejected.
- Sending corpora to a hosted graph service would violate the local-data boundary and add unnecessary external processing.
- A custom Louvain implementation would add maintenance and validation risk compared with the pinned Graphology implementation.

## Consequences

- Users can reproduce a run from saved source-linked experiments and explicit parameters.
- A change to matrix, graph configuration, resolution, or seed creates a distinct run; comparisons do not equate community IDs.
- Existing Checkpoint B results remain accessible, but those without traceable inputs are not silently treated as valid graph sources.
- The current checkpoint provides exploratory comparison, not bootstrap/sensitivity inference, ARI/AMI/VI, consensus clustering, or historical MQN replication.

## Validation

The deterministic taxonomy-community suite covers all seven similarity measures, empty-unit denominators, binary/count behavior, evidence mapping, vocabulary selection, graph filtering, network statistics, two modularity formulations, and same-seed Louvain repeatability. The full repository suite and browser smoke test run in CI.
