# ADR-0008: Seeded and inspectable community runs

- Status: Accepted
- Date: 2026-12-13

## Decision

Sort nodes and edges deterministically, use a versioned seedable PRNG, and persist seed, RNG and package versions, graph hash, resolution, input order, and result partition. Annotations are new versioned experiments.

## Consequences

Repeatability applies to matching data, configuration, and software versions. Community numbers are arbitrary labels, not rankings.
