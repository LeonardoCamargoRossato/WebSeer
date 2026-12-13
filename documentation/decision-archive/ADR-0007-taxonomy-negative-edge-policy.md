# ADR-0007: Negative and non-finite edge policy

- Status: Accepted
- Date: 2026-12-13

## Decision

The Louvain adapter accepts finite positive weights only. The default keeps positive edges and records exclusions. A blocking policy rejects negative finite values. Values are never shifted or normalized to force eligibility.

## Consequences

PMI may be useful for comparison while producing no Louvain edges under the positive-only policy. The UI exposes this limitation.
