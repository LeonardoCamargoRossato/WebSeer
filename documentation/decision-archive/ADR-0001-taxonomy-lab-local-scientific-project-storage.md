# ADR-0001: Local scientific project and corpus storage

- Status: Accepted
- Date: 2026-12-12
- Scope: WebSeer Taxonomy Lab Checkpoint A

## Context

Checkpoint A needs scientific project metadata and immutable corpus revisions with source files, imported text, respondent identifiers, and granular provenance. The existing WebSeer IndexedDB database is at schema version 4 and stores unrelated product data. The prompt requires local processing and forbids transmitting research corpora to external services.

## Decision

Upgrade the existing `webseer` IndexedDB database additively to version 5 and add `scientificProjects` and `scientificCorpora` object stores. Preserve every existing store and record. Store original source files and derived records within each corpus revision. Provide a user-controlled `.webseer.json` package that includes originals, checksums, and an independent-copy import path. Do not send corpus data to a server or external processing provider.

## Alternatives considered

- A hosted database would enable synchronization but would transfer sensitive research content and add service configuration, access-control, and operating costs outside Checkpoint A.
- Reusing existing archive stores would couple scientific data to unrelated document and report lifecycles.
- Omitting the original source would reduce storage use but weaken reproducibility and provenance.

## Consequences

- Existing browser records remain available through additive migration.
- Project data is scoped to the browser profile. Cross-device transfer requires the user to export and securely move a backup package.
- The browser's available storage quota is a constraint; save failures are surfaced to the user.
- A package contains original files and extracted content, so export is preceded by a clear confirmation and users must protect the file as they would the source corpus.
- Source checksums are verified on package import. Imported projects and record references receive fresh IDs to prevent accidental collisions.
