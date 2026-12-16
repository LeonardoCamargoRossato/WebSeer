# WebSeer Taxonomy Lab — Checkpoint D

## Implemented in this branch

- Additive IndexedDB v8 stores for taxonomies, versioned categories, codebooks, coding sessions, independent judgments, segment evidence, and consensus decisions. Existing project and corpus data remain in the database.
- Human-supervised category hierarchy, cycle prevention, category ordering and archiving, taxonomy snapshots, revision comparison, plus MQN and NDM starter templates. Template labels are historical scaffolds and definitions remain subject to researcher review.
- Versioned codebooks with operational definitions, inclusion/exclusion criteria, examples, reviewer instructions, and explicit approval status.
- Text coding against pinned corpus, taxonomy and codebook IDs; saved reviewer-level judgments; UTF-16 source offsets; unit coverage.
- Independent reviewer JSON assignments and submissions, manifest checks, duplicate submission review, and explicit warning that same-browser IndexedDB is not an access-control boundary.
- Long and wide CSV/XLSX coding-table import with researcher-selected column mapping, explicit source-value mapping, missing-cell handling, session/reviewer/code/unit validation, and duplicate rejection.
- Agreement, confusion matrix, Cohen kappa, linear/quadratic weighted kappa, nominal Krippendorff alpha, category-level kappa, multi-label unit Jaccard, disagreement review, and separate consensus decisions.
- Formula-safe CSV exports for categories, codebooks, assignments, selected-text evidence (with confirmation), reliability summaries, confusion matrices, disagreements, and consensus; taxonomy JSON, codebook JSON, nominal-alpha JSON, and a simple hierarchy SVG export are also available.
- Project package v3 includes research artifacts, verifies package digests and basic cross-references, remaps internal references on copy import, and continues to accept v1/v2 packages.
- TypeScript fixtures and an independent Python comparison against scikit-learn 1.8.0 and krippendorff 0.8.1. The CI requirements retain NetworkX 3.5 for the prior Checkpoint C validation.

## Statistical conventions

- Cohen and weighted kappa use matched, non-missing pairs from the selected reviewers. Weighted classes must follow the researcher's conceptual order.
- Nominal Krippendorff alpha uses units as rows and reviewers as columns, coincidence weighting, and supports missing ratings and multiple reviewers. Units with fewer than two ratings add no observed coincidence; undefined expected disagreement returns `null` with a reason.
- Agreement calculations use independent judgments only. Consensus never replaces or modifies them.
- Multi-label summaries use per-unit Jaccard and report the mean over units with a defined union. Empty/empty units are undefined and omitted.
- Historical MQN/NDM numbers are not embedded as observations. Templates contain only category labels from the approved planning prompt; synthetic examples are clearly labeled.

## Verification

- `npm test` — passed locally.
- `npm run build` — passed locally; Vite reports existing large-chunk warnings.
- `python scientific-validation/reference/validate_reliability.py` — passed locally.
- `python scientific-validation/reference/validate_community.py` — passed locally.
- `npm run test:taxonomy:browser` — expanded to include migration, taxonomy creation, category/codebook creation, independent session coding import, reliability and consensus persistence. Local execution is blocked because the system Chromium launcher points to a missing binary; GitHub Actions installs its own Chromium.
- Checkpoint D browser flow and CI are still awaiting the next GitHub Actions run for the updated commit.

## Remaining release work

- Add category coverage export, printable codebook/report views, and richer SVG layout with connectors and evidence labels.
- Add candidate-segment triage and explicit community-to-category mapping. Community findings must remain evidence, not automatic categories.
- XLSX worksheet selection and a mobile community workflow are covered; malformed/oversized package limits and additional consensus edge cases remain.
- Add a full synthetic demo project that can be loaded without manually importing a corpus. **Implemented in the current local tree; awaiting CI.**
- Add richer educational explanations and references in PT-BR and EN-US; verify all references before calling them vetted.
- Verify Actions, Pages deployment, and the authorized Drive project mirror. No Drive mirror was changed in this branch.

Do not report Checkpoint D as fully complete until the remaining release work and CI/deploy checks are closed.
