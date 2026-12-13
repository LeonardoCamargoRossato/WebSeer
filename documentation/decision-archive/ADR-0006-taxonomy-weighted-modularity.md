# ADR-0006: Weighted modularity as the initial objective

- Status: Accepted
- Date: 2026-12-13

## Decision

Use weighted modularity with a positive finite resolution parameter γ. Compute the reported value independently of the Louvain package and compare it against a second formula and fixed synthetic fixtures.

## Consequences

Runs with different graphs or resolution are not directly comparable as if inputs were identical. Modularity does not validate semantic categories.
