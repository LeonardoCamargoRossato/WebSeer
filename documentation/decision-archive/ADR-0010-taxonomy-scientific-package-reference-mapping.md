# ADR-0010: Scientific package compatibility and reference mapping

- Status: Accepted
- Date: 2026-12-13

## Decision

Continue importing package versions 1 and 2. On copy import, create new IDs for projects, revisions, artifacts, records, analysis units, and experiments; remap lineage/evidence references; recompute graph hashes; validate integrity before remapping.

## Consequences

Imported projects are independent copies whose evidence resolves within the copy. Private research data stays local.
