# ADR-0005: Community algorithm registry and Louvain adapter

- Status: Accepted
- Date: 2026-12-13

## Decision

Use the pinned Graphology Louvain implementation for weighted undirected graphs. Maintain a registry that marks Louvain functional and Leiden, spectral, and hierarchical clustering planned; do not expose controls for unimplemented algorithms.

## Consequences

The adapter validates inputs and records library versions. Louvain is a heuristic, not a guaranteed global optimum.
