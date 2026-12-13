# Scientific taxonomy domain

This folder contains browser-side scientific contracts and transformations for Taxonomy Lab.

| File | Responsibility |
|---|---|
| `models.ts` | Projects, immutable corpus revisions, source locations, response records, text segments, analysis units, mappings, and diagnostics. |
| `importers.ts` | Reads CSV/XLSX and converts text locally; XLSX formulas are never evaluated. |
| `buildCorpus.ts` | Applies explicit mappings and preserves row, column, sheet, page, and text-offset provenance. |
| `preprocessing.ts` | Versioned Unicode tokenizer, explicit preprocessing configuration, frequency measures, and run comparison. |
| `similarity.ts` | Incidence matrices, metric registry/formulas, pair summaries, correlation, and safe CSV cells. |
| `projectPackage.ts` | Version 2 canonical integrity manifest and compatible version 1 project import. |
| `storage.ts` | Local project, corpus, and experiment persistence. |

Parsing and transformation stay in the browser. Do not add production corpus fixtures, remote processing, inferred taxonomy labels, or calculations that are not explicitly implemented and validated. Synthetic tests must not be described as historical research findings.

Run `npm run test:taxonomy` for provenance, tokenization, formulas, policy, package integrity, and import compatibility.
