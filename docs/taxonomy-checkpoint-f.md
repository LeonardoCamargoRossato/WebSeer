# Taxonomy Lab — Checkpoint F Final

Checkpoint F consolidates the local scientific workflow into an integrated status panel, reproducible HTML/JSON report, execution comparison and integrity-protected reproduction package.

## Reproduction

The outer `webseer-taxonomy-reproduction` v1 envelope contains the existing Scientific Project package v3, a frozen report snapshot, reopening instructions and a SHA-256 manifest. Validation occurs before any imported record is written. Existing v1–v3 project packages remain supported by the original importer.

## Privacy and interpretation

The standalone report excludes identifiable source text. The full reproduction package can contain the original corpus and is exported only after an explicit warning. Mathematical communities, researcher-defined categories and causal conclusions remain distinct.

## Validation

Run `npm ci`, `npm test`, `npm run build` and the Taxonomy Lab browser test. The finalization fixture covers report escaping, workflow state, run compatibility, SHA-256 manifests, corruption detection and package reimport.
