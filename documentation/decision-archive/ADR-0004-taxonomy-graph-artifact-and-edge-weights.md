# ADR-0004: Versioned lexical graph artifact

- Status: Accepted
- Date: 2026-12-13

## Decision

The graph is an undirected, weighted, simple graph. Node IDs derive from terms. Edge weights are copied from the selected metric without rescaling. Filtering rules are explicit and included in the graph hash.

## Consequences

Visual layouts cannot alter the mathematical graph. Invalid and filtered edges are recorded in diagnostics; GraphArtifact can be rebuilt independently of React.
