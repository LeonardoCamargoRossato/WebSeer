# ADR-0012 — Taxonomy Lab reproduction package

## Status

Accepted — 2026-12-18, America/Sao_Paulo.

## Context

Checkpoint F must freeze a complete scientific workflow while preserving local-first operation, package compatibility and explicit integrity verification. The existing Scientific Project package v3 already owns project import, ID remapping and legacy compatibility.

## Decision

Use a versioned outer `webseer-taxonomy-reproduction` envelope rather than changing IndexedDB or replacing Scientific Project package v3. The envelope contains the existing package, a frozen report snapshot, local reopening instructions and a SHA-256 manifest. Import validates the envelope and every logical file before delegating the inner project to the established parser and remapper.

Reports remain additive `scientificExperiments` with stage `report`. This avoids destructive database migration and ensures existing project export/import includes report history.

## Consequences

- Older project packages remain readable.
- Integrity is verified at the envelope, logical-file and original-corpus levels.
- The reproduction package can contain the original corpus and therefore requires an explicit privacy warning before export.
- The package is JSON for transparent inspection; ZIP packaging is not introduced without a later ADR.
