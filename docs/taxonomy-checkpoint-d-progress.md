# WebSeer Taxonomy Lab — Checkpoint D

Checkpoint D delivers a human-supervised taxonomy and codebook workflow, independent coding and reliability review, auditable exports, and a standalone synthetic demo. It builds on the corpus, similarity, and graph experiments without replacing earlier project data.

## Delivered scope

- Additive IndexedDB stores for taxonomies, versioned categories, codebooks, coding sessions, independent judgments, segment evidence, and consensus decisions.
- Human-supervised category hierarchy, cycle prevention, ordering and archiving, taxonomy snapshots and revision comparison, plus MQN and NDM starter templates whose definitions remain subject to researcher review.
- Versioned codebooks with operational definitions, inclusion/exclusion criteria, examples, reviewer instructions, and explicit approval state; printable codebook HTML.
- Coding against a pinned corpus/taxonomy/codebook with source offsets, unit coverage export, reviewer JSON assignments/submissions, and explicit selected-text evidence export.
- Long/wide CSV/XLSX coding-table import, researcher-selected worksheet and column mapping, explicit source-value mapping, blank-cell handling, and validation of session/reviewer/code/unit references.
- Agreement, confusion matrix, Cohen and weighted kappa, nominal Krippendorff alpha, per-code reliability, multi-label Jaccard, disagreement review, and separately recorded consensus. The printable aggregate report excludes source text.
- Community evidence triage ranks source responses containing selected community terms. Each candidate requires a researcher decision and rationale. Explicit mappings point only to existing categories in the selected taxonomy; communities never generate categories automatically.
- Formula-safe CSVs for categories, codebooks, assignments, selected-text evidence (with confirmation), coverage, reliability, confusion matrices, disagreements, and consensus; taxonomy/codebook JSON, nominal-alpha JSON, and a hierarchy SVG with parent connectors, definitions, and evidence counts.
- Project package v3 with SHA-256 integrity, cross-reference checks, bounded 100 MiB packages and 25 MiB originals, copied-project ID remapping, malformed consensus rejection, and v1/v2 import compatibility.
- A full labeled synthetic demo project can be created locally without importing a corpus. It contains no MQN data.
- Bilingual reliability interpretation guidance and reviewed references: Cohen (1960), Krippendorff (2011), and Hayes & Krippendorff (2007). Synthetic examples and historical template labels are identified as such.

## Statistical conventions

- Cohen and weighted kappa use matched non-missing independent judgments from the selected reviewers. Weighted classes follow the researcher-defined conceptual order.
- Nominal Krippendorff alpha uses units as rows and reviewers as columns, supports missing ratings and multiple reviewers, and returns `null` with a reason when expected disagreement is undefined.
- Consensus never replaces independent judgments or enters agreement calculations.
- Multi-label summaries use per-unit Jaccard and average only units with a defined union. Empty/empty units are undefined and omitted.
- Community clusters are mathematical evidence, not automatically interpreted concepts or taxonomy categories.

## Verification

- `npm run test:taxonomy` — passed locally, including new candidate-ranking, mapping-validation, printable-report escaping, SVG connectors/evidence, oversized package, and malformed consensus cases.
- `npm run build` — passed locally; Vite still reports the pre-existing large-chunk warning.
- `python scientific-validation/reference/validate_reliability.py` and `python scientific-validation/reference/validate_community.py` — retain independent Python cross-checks from the project workflow.
- `npm run test:taxonomy:browser` — unable to launch locally because the environment lacks Playwright Chromium and the browser download endpoint returns HTTP 403. The GitHub Actions workflow is the release gate for browser validation.

## Release checklist

- [x] Category coverage export, printable codebook and aggregate reliability report, richer hierarchy SVG.
- [x] Human candidate-segment triage and explicit community-to-existing-category mapping.
- [x] XLSX worksheet choice, responsive community-review controls, and synthetic demo.
- [x] Package size/integrity/cross-reference limits and malformed consensus tests.
- [x] Bilingual educational reliability explanations and checked bibliographic links.
- [ ] GitHub Actions browser validation, Pages deployment, and authorized Drive project mirror confirmation.

Checkpoint D is complete only after the CI/browser run is green, Pages is deployed, and the authorized Drive mirror is checked.
