# ADR-0003: Preprocessing-to-similarity experiment lineage

- Status: Accepted
- Date: 2026-12-13

## Decision

Similarity runs identify their saved preprocessing run, corpus revision, co-occurrence unit, selected vocabulary, incidence mode, metric, and formula version. A change creates another immutable experiment. Historical matrices without this lineage remain readable but are not silently used to create a graph.

## Consequences

The matrix uses the selected vocabulary for calculation, not only display. Project import remaps experiment, analysis-unit, and response-record references while preserving package v1/v2 compatibility.
