# Taxonomy Lab — Checkpoint D progress

This branch starts the Checkpoint D implementation. It does not complete the acceptance criteria in the planning prompt.

## Delivered in this increment

- Added IndexedDB v7 stores for taxonomies, categories, codebooks, sessions, and judgments. Existing stores are retained by the additive upgrade.
- Added local taxonomy creation and top-level / nested category creation in `#taxonomy-lab/builder`.
- Added a local taxonomy overview showing corpus-unit totals and current unclassified coverage. No category coverage is fabricated.
- Added paired nominal/ordinal calculations for observed agreement, Cohen's kappa, and linear/quadratic weighted kappa.
- Added nominal Krippendorff alpha using coincidence counts and finite-population expected disagreement; the calculation accepts multiple raters and missing ratings.
- Added a synthetic interactive example at `#taxonomy-lab/reliability`.
- Added TypeScript numerical fixtures and an independent Python reference check using pinned scikit-learn and krippendorff versions.

## Scientific behavior

- Kappa and weighted kappa use matched, non-missing pairs from the first two rating columns.
- Weighted classes must be given in conceptual order.
- Alpha uses each unit with at least two valid ratings; a unit with one or zero ratings contributes no coincidence.
- Undefined denominators return `null` with a reason. Negative kappa values are retained.
- Consensus, blind portable submissions, category-level reliability, and authenticated reviewer separation are not implemented in this increment.
- The UI's example is explicitly synthetic. No MQN or NDM observations are embedded.

## Verification

- `npm test` — passed.
- `npm run build` — passed. Vite reports existing large-chunk warnings.
- `python scientific-validation/reference/validate_reliability.py` — passed against scikit-learn 1.8.0 and krippendorff 0.8.1.
- `npm run test:taxonomy:browser` — blocked because Playwright Chromium is absent; the browser download endpoint returned HTTP 403.

## Remaining Checkpoint D work

Codebook versioning, segment selection and offsets, coding and coverage records, community mapping, taxonomy comparison and templates, reviewer/session workflows, CSV/XLSX coding import, multi-label agreement, disagreement and consensus handling, complete project-package round-trip, broader migrations, security tests, responsive browser tests, release CI, Drive mirror, and user documentation are still pending. Do not describe Checkpoint D as complete or merge this branch as a complete D release until these are addressed and the full quality gate passes.
