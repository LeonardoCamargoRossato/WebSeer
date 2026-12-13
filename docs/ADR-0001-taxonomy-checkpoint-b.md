# ADR-0001: Build the scientific preprocessing and similarity foundation

- Status: Accepted
- Date: 2026-12-13
- Scope: WebSeer Taxonomy Lab, Checkpoint B (B1 and B2)

## Context

Checkpoint A imports local research files and preserves corpus provenance. The next step needs reproducible preprocessing and co-occurrence comparisons without publishing private corpora or conflating segmentation, co-occurrence, sampling, and inference units. The planner requires deterministic tests, explicit formulas and missing-value policies, browser-local persistence, and continued support for existing project packages.

## Decision

1. Implement Unicode tokenization and a configurable preprocessing pipeline as local TypeScript modules. Preserve original response offsets and form n-grams only inside each response.
2. Keep stopword removal disabled by default, define compound-expression behavior explicitly, and show derived frequency tables with denominators.
3. Implement binary and count incidence matrices plus Jaccard, cosine, association strength, PMI, NPMI, and positive PMI with serializable representations for undefined and infinite values.
4. Persist experiment records locally in IndexedDB. Bump the database version additively; do not remove or rewrite existing object stores.
5. Upgrade project exports to version 2 and hash canonical derived revision data. Continue to import version 1 packages.
6. Use only synthetic fixtures in public source and automated tests. Do not add or present private MQN data as recalculated results.
7. Use CSV/JSON for result export. XLSX writing remains out of scope until a safe, maintained writer is selected and reviewed.

## Consequences

- Results can be reproduced from a project revision and explicit configuration in the same browser.
- A missing respondent identifier is represented as unavailable rather than a fabricated zero.
- Derived values are checked when importing v2 project packages; v1 remains accepted without derived-data checksums.
- The interface displays a bounded matrix and formula registry. This checkpoint does not implement community detection, statistical inference, or historical MQN reproduction.

## Validation

The deterministic suite covers Unicode and offsets, source provenance, six metric formulas, zero-support policies, v1/v2 package compatibility and tamper detection. A Playwright check covers the additive IndexedDB migration, B1/B2 rendering, and mobile layout; GitHub Actions installs its own Chromium for the browser job.

Project package version 2 includes saved preprocessing and similarity experiment records alongside corpus revisions. Its integrity manifest binds each experiment to its own checksum; import creates new experiment and revision IDs and remaps their references.
