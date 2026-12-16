# ADR-0011: Taxonomy coding and intercoder reliability

- Status: Accepted
- Date: 2026-12-16

## Decision

Keep researcher-created taxonomy, versioned codebooks, source evidence, coding sessions, reviewer judgments, and consensus as separate local records. A coding session pins the project, corpus revision, taxonomy, codebook, analysis units, reviewers, mode, and class scale. Later edits create new versions or sessions instead of rewriting historical judgments.

Independent reviewer packages are JSON files with a session manifest hash. CSV/XLSX assessment imports require explicit column mapping and explicit source-value mapping. Missing cells remain missing. This local package workflow does not authenticate researchers or isolate them inside the same browser profile; independent work requires separate authorized browser profiles or devices.

Use Cohen kappa for two selected reviewers, weighted kappa only with an ordered scale, nominal Krippendorff alpha for two or more reviewers with missing ratings, and per-unit Jaccard for multi-label comparisons. Consensus is stored separately and never feeds back into independent reliability statistics.

## Consequences

The browser can support reproducible local research without sending corpus text to third parties. Project package v3 copies and remaps taxonomy/coding references while retaining import support for package versions 1 and 2. CSV/XLSX exports, collaboration authentication, and broader reporting remain later work.
