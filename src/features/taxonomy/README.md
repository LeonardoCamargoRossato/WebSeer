# Scientific taxonomy domain

This folder contains the browser-side scientific data contracts and transformations for Taxonomy Lab.

- `models.ts` defines projects, immutable corpus revisions, source locations, response records, text segments, analysis units, mappings, and diagnostics.
- `importers.ts` reads CSV and XLSX tables and converts plain text to table rows. XLSX formulas are never evaluated.
- `buildCorpus.ts` applies explicit field mappings, preserves row, column, sheet, page, and text-offset provenance, and creates analysis units without discarding duplicate text.
- `projectPackage.ts` creates and validates a checksummed, portable JSON backup. Import creates independent project and corpus IDs.
- `storage.ts` persists projects and corpus revisions in their own IndexedDB stores.

Parsing and transformation must remain local to the browser. Do not add production corpus fixtures, remote processing, inferred taxonomy labels, or calculations that are not explicitly implemented and validated.

Run `npm run test:taxonomy` for transformation, source-preservation, and project-package tests.
