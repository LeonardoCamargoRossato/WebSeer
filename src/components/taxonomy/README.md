# Taxonomy Lab interface

`TaxonomyLab.tsx` owns the Checkpoint A workspace, project lifecycle, and corpus import wizard. `taxonomyLab.css` contains isolated responsive styles.

Projects and corpus revisions are stored locally in IndexedDB. The import flow supports CSV, XLSX, TXT, Markdown, DOCX, and PDF. Future analysis stages are explicitly marked unavailable until their methods are implemented. Keep controls localized through the existing PT-BR/EN-US language state.

Browser workflow checks run with `npm run test:taxonomy:browser` after starting the Vite preview server.
