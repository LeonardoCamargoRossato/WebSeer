# Taxonomy Lab — Checkpoint C

Checkpoint C builds a weighted lexical graph from an explicitly selected, saved Checkpoint B similarity run. Its prerequisites are a saved preprocessing experiment and a matrix whose manifest identifies that preprocessing run, vocabulary, co-occurrence unit, incidence mode, metric, and formula version. Older experiments remain accessible but are not silently reinterpreted.

## Reproducibility and interpretation

- The graph is undirected and has no self-loops or parallel edges. Its edge weight is the selected metric value; layouts do not change it.
- Threshold, minimum co-occurrence, optional Top K, Union/Mutual tie-breaking, isolated-node handling, negative-weight policy, metric, and input run IDs are included in graph provenance/hash.
- Graphology Louvain runs with weighted modularity. The manifest records the pinned implementation version, resolution, integer seed, RNG version, stable node/edge order, graph hash, and partition.
- Community identifiers are arbitrary. Labels added by a researcher are annotations, not algorithmic classifications. The historic MQN reference does not require the software to return six groups.
- A local Community Detection Demo can create a labeled synthetic educational corpus with multiple lexical patterns, bridge terms, rare terms, and repeated fictional respondents. It contains no MQN data.
- The optional MQN exploratory profile applies known reference settings only (45-term top selection, Jaccard, binary incidence, response co-occurrence). Historical term list, seed, resolution, threshold, and library version are unavailable, so this profile is not an exact reproduction.
- The algorithm registry marks Louvain functional and Leiden, spectral clustering, and hierarchical clustering planned.
- Network layout positions are visual only. Force, community-grouped, and community meta-network views are available. SVG, GraphML, JSON, and CSV exports describe the saved graph/run.
- Project packages remain local and preserve compatible v1/v2 import behavior while generating new IDs for copied project data and experiment references.

The checkpoint does not implement bootstrap stability or ARI/AMI/VI/consensus analysis, which are reserved for a later robustness checkpoint. It does not reproduce private historical corpora.

## Validation

Run `npm run test:taxonomy` and `npm run build`. The taxonomy workflow also executes the browser smoke test in `.github/workflows/pages.yml`.
