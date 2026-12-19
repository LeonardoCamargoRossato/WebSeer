# Taxonomy Lab — Checkpoint E

Checkpoint E adds a local-first robustness workspace with six functional analysis panels: sensitivity, partition comparison, grouped bootstrap, categorical association, permutation inference and category stability. Results are appended to `scientificExperiments` with stage `robustness`; cancelled work is never stored as complete.

## Reproducibility and interpretation

- Every saved run records corpus revision, parameter differences, sampling unit, seed, requested permutation count and schema version.
- Partition comparisons use the common node universe and disclose coverage whenever universes differ.
- Respondent bootstrap samples clusters, keeping all units from a respondent together.
- Bootstrap reports the empirical Cramér V distribution, mean, valid count and percentile 95% interval. Long work yields to the interface in bounded chunks so cancellation can take effect.
- Sparse contingency tables are flagged. Monte Carlo p-values use the plus-one correction. Benjamini–Hochberg adjusted values retain their raw values.
- Association variables are selected explicitly from available record fields. Adjusted Pearson residuals and effective sample size are shown with the contingency table.
- Category stability is a descriptive frequency of explicit researcher mappings across eligible community runs; it never creates or validates a category.
- Association is exploratory and is not presented as causality, category validation or automatic taxonomy construction.
- Missing/degenerate results are stored as `null`, never fabricated as zero.

The implementation remains browser-local and exports robustness runs through the existing integrity-protected project package. Project package format 3 remains backward compatible because scientific experiments are an additive collection and their references are remapped on import.

## Methods

ARI follows Hubert and Arabie (1985); AMI follows Vinh, Epps and Bailey (2010); Variation of Information follows Meilă (2007). Cramér's V, adjusted Pearson residuals, Monte Carlo permutation and the Benjamini–Hochberg false-discovery-rate procedure are reported with assumptions and limitations in the interface.

## Validation

Run `npm run test:taxonomy`, `npm run build` and `python scientific-validation/reference/validate_robustness.py`. `tests/taxonomy-robustness.mjs` covers known and degenerate partitions, common-universe restriction, contingency calculations, sparse/missing observations, deterministic grouped resampling, cancellation, category stability, formula-safe CSV, permutation correction and Benjamini–Hochberg adjustment. The browser flow covers all six tabs, persistence and mobile overflow.
