# ADR-0009: Separate visualization from network calculation

- Status: Accepted
- Date: 2026-12-13

## Decision

D3 displays a saved graph and partition. Reordered similarity values are presentational and unchanged. Louvain runs in a cancellable Web Worker. Network evidence remains linked to source records.

## Consequences

Display coordinates and meta-network aggregation never mutate the source graph. Node and edge inspection can trace results to local text.
