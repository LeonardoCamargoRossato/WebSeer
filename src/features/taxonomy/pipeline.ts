import type { IncidenceInput, SimilarityResult, VocabularySelectionConfig, VocabularySelectionResult } from './similarity';
import { buildSimilarity, selectVocabulary } from './similarity';

export interface PreprocessingOutput {
  tokens: Array<{ term: string; unitId: string; responseRecordId: string }>;
  frequencies: Array<{ term: string; absolute: number; documentFrequency: number; respondentFrequency: number | null }>;
  unitIds: string[];
  unitCount: number;
  tokenCount: number;
}

export function buildIncidenceUnits(preprocessing: PreprocessingOutput): IncidenceInput[] {
  const grouped = new Map<string, { terms: string[]; responseIds: Set<string>; termResponseIds: Map<string, Set<string>> }>();
  for (const unitId of preprocessing.unitIds) grouped.set(unitId, { terms: [], responseIds: new Set(), termResponseIds: new Map() });
  for (const token of preprocessing.tokens) {
    const row = grouped.get(token.unitId);
    if (!row) throw new Error(`Token references an unknown co-occurrence unit: ${token.unitId}`);
    row.terms.push(token.term); row.responseIds.add(token.responseRecordId);
    const responseIds = row.termResponseIds.get(token.term) ?? new Set<string>();
    responseIds.add(token.responseRecordId); row.termResponseIds.set(token.term, responseIds);
  }
  return [...grouped].map(([unitId, row]) => ({
    unitId,
    terms: row.terms,
    responseRecordIds: [...row.responseIds].sort((a, b) => a.localeCompare(b, 'und')),
    termResponseRecordIds: Object.fromEntries([...row.termResponseIds].map(([term, ids]) => [term, [...ids].sort((a, b) => a.localeCompare(b, 'und'))])),
  }));
}

export function calculateSimilarityFromPreprocessing(preprocessing: PreprocessingOutput, vocabularyConfig: VocabularySelectionConfig, mode: 'binary' | 'count'):
  { vocabulary: VocabularySelectionResult; similarity: SimilarityResult } {
  const vocabulary = selectVocabulary(preprocessing.frequencies, vocabularyConfig);
  if (vocabulary.terms.length < 2) throw new Error('Select at least two terms to calculate a similarity matrix.');
  return { vocabulary, similarity: buildSimilarity(buildIncidenceUnits(preprocessing), mode, vocabulary.terms) };
}

