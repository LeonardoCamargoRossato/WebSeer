import { useEffect, useMemo, useState } from 'react';
import type { CorpusRevision, ScientificProject } from '../../features/taxonomy/models';
import { PREPROCESSING_VERSION, TOKENIZER_VERSION } from '../../features/taxonomy/preprocessing';
import { correlation, exportCsv, METRIC_REGISTRY, selectVocabulary, summarizeMetric, type SimilarityMetric } from '../../features/taxonomy/similarity';
import { calculateSimilarityFromPreprocessing } from '../../features/taxonomy/pipeline';
import { getScientificExperiments, saveScientificExperiment, type ScientificExperiment } from '../../features/taxonomy/storage';
import InfoButton from '../../info-buttons/InfoButton';

type Props = { project: ScientificProject | null; revisions: CorpusRevision[]; en: boolean };
type PrepResult = { tokens: Array<{ term: string; unitId: string; responseRecordId: string }>; frequencies: Array<{ term: string; absolute: number; documentFrequency: number; respondentFrequency: number | null }>; unitIds: string[]; unitCount: number; tokenCount: number };
function validatePreprocessingResult(experiment?: ScientificExperiment): PrepResult | null {
  if (!experiment || !experiment.result || typeof experiment.result !== 'object') return null;
  const result = experiment.result as Partial<PrepResult>;
  if (!Array.isArray(result.tokens) || !Array.isArray(result.frequencies) || !Array.isArray(result.unitIds)) return null;
  if (!result.tokens.every((item) => item && typeof item.term === 'string' && typeof item.unitId === 'string' && typeof item.responseRecordId === 'string')) return null;
  if (!result.frequencies.every((item) => item && typeof item.term === 'string' && Number.isFinite(item.absolute) && Number.isFinite(item.documentFrequency))) return null;
  if (!result.unitIds.every((id) => typeof id === 'string')) return null;
  return result as PrepResult;
}

export function SimilarityPage({ project, revisions, en }: Props) {
  const [experiments, setExperiments] = useState<ScientificExperiment[]>([]);
  const [revisionId, setRevisionId] = useState('');
  const [preprocessingRunId, setPreprocessingRunId] = useState('');
  const [mode, setMode] = useState<'binary' | 'count'>('binary');
  const [metric, setMetric] = useState<SimilarityMetric>('jaccard');
  const [compareMetric, setCompareMetric] = useState<SimilarityMetric>('associationStrength');
  const [selectedPair, setSelectedPair] = useState('');
  const [displayLimit, setDisplayLimit] = useState(30);
  const [strategy, setStrategy] = useState<'top-absolute' | 'top-document' | 'minimum-frequency' | 'custom'>('top-absolute');
  const [vocabularyLimit, setVocabularyLimit] = useState(45);
  const [minimumFrequency, setMinimumFrequency] = useState(1);
  const [includedTerms, setIncludedTerms] = useState<string[]>([]);
  const [excludedTerms, setExcludedTerms] = useState<string[]>([]);
  const [termSearch, setTermSearch] = useState('');
  const [message, setMessage] = useState('');
  const [savedRunId, setSavedRunId] = useState('');

  useEffect(() => {
    let active = true;
    void getScientificExperiments().then((items) => { if (active) setExperiments(items.filter((item) => item.projectId === project?.id)); });
    return () => { active = false; };
  }, [project?.id, message]);

  const revision = revisions.find((item) => item.id === revisionId) ?? revisions[0];
  const preprocessingRuns = experiments.filter((item) => item.stage === 'preprocessing' && item.revisionId === revision?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const preprocessingRun = preprocessingRuns.find((item) => item.id === preprocessingRunId);
  const prep = useMemo(() => validatePreprocessingResult(preprocessingRun), [preprocessingRun]);
  const vocabulary = useMemo(() => selectVocabulary(prep?.frequencies ?? [], { strategy, limit: vocabularyLimit, minimumFrequency, includedTerms, excludedTerms }), [prep, strategy, vocabularyLimit, minimumFrequency, includedTerms, excludedTerms]);
  const matrix = useMemo(() => prep && vocabulary.terms.length >= 2 ? calculateSimilarityFromPreprocessing(prep, vocabulary.criteria, mode).similarity : null, [prep, vocabulary, mode]);
  const summary = useMemo(() => matrix ? summarizeMetric(matrix.cells.map((cell) => cell.values[metric])) : null, [matrix, metric]);
  const metricComparison = matrix ? correlation(matrix.cells, metric, compareMetric) : null;

  if (!project) return <section className="taxonomyFuture"><h2>{en ? 'Select a project' : 'Selecione um projeto'}</h2><p>{en ? 'Create or select a research project before calculating similarity.' : 'Crie ou selecione um projeto antes de calcular similaridade.'}</p></section>;

  const save = async () => {
    if (!revision || !preprocessingRun || !prep || !matrix) throw new Error(en ? 'Choose a saved preprocessing run and at least two vocabulary terms.' : 'Selecione uma execução de pré-processamento salva e pelo menos dois termos.');
    const id = crypto.randomUUID();
    const cooccurrenceUnit = preprocessingRun.cooccurrenceUnit ?? 'record';
    await saveScientificExperiment({ id, projectId: project.id, revisionId: revision.id, stage: 'similarity', createdAt: new Date().toISOString(), cooccurrenceUnit,
      config: { mode, metric, cooccurrenceUnit, preprocessingRunId: preprocessingRun.id, vocabularySelection: vocabulary.criteria, selectedTerms: vocabulary.terms, tieAtCutoff: vocabulary.tieAtCutoff, tokenizerVersion: TOKENIZER_VERSION, preprocessingVersion: PREPROCESSING_VERSION, similarityVersion: 'webseer-similarity/2.0.0', formula: METRIC_REGISTRY[metric].formula }, result: matrix });
    setSavedRunId(id); setExperiments(await getScientificExperiments()); setMessage(en ? 'Similarity run saved locally.' : 'Execução de similaridade salva localmente.');
    return id;
  };
  const applyMqnExploratoryProfile = () => {
    const candidate = preprocessingRuns.find((item) => (item.cooccurrenceUnit ?? 'record') === 'record');
    if (!candidate) { setMessage(en ? 'A response-level saved preprocessing run is required. Historical run settings are unavailable.' : 'É necessária uma execução salva por resposta. Parâmetros históricos não estão disponíveis.'); return; }
    setPreprocessingRunId(candidate.id); setStrategy('top-absolute'); setVocabularyLimit(45); setMinimumFrequency(1); setIncludedTerms([]); setExcludedTerms([]); setMode('binary'); setMetric('jaccard');
    setMessage(en ? 'Exploratory profile applied. This is not an exact historical reproduction.' : 'Perfil exploratório aplicado. Isto não é uma reprodução histórica exata.');
  };
  const download = (name: string, type: string, content: string) => { const url = URL.createObjectURL(new Blob([content], { type })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const continueToCommunity = async () => { try { const id = await save(); location.hash = `#taxonomy-lab/community?similarityRunId=${encodeURIComponent(id)}`; } catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível salvar a execução.'); } };
  const sourceRecords = (ids: string[]) => ids.map((id) => { const record = revision?.records.find((item) => item.id === id); return record ? `${record.questionId ?? record.responseId} · ${record.source[0]?.fileName ?? ''} · ${record.source[0]?.rowNumber ?? '—'}` : id; }).join('; ') || '—';

  return <section className="taxonomyFuture">
    <div className="taxonomyPageHeading"><span className="eyebrow">05 / {en ? 'B2 · Similarity Matrix' : 'B2 · Matriz de similaridade'}</span><h2>{en ? 'Similarity Matrix' : 'Matriz de similaridade'}</h2><p>{en ? 'Each matrix comes from a selected saved preprocessing run. Changes create a new experiment.' : 'Cada matriz vem de uma execução de pré-processamento selecionada. Alterações geram outro experimento.'}</p><button type="button" onClick={applyMqnExploratoryProfile}>{en ? 'Apply MQN exploratory profile' : 'Aplicar perfil exploratório MQN'}</button><p className="taxonomyHint">{en ? 'Known reference settings: 45-term selection, Jaccard, binary incidence, response unit, Louvain. Historical term list, resolution, threshold, seed and library version are unavailable; this preset is not an exact reproduction.' : 'Referência conhecida: seleção de 45 termos, Jaccard, incidência binária, unidade resposta e Louvain. Lista histórica, resolução, limiar, semente e versão da biblioteca não estão disponíveis; este perfil não é reprodução exata.'}</p></div>
    {revisions.length === 0 ? <p>{en ? 'Import a corpus revision first.' : 'Importe uma revisão do corpus primeiro.'}</p> : <>
      <div className="taxonomyFormGrid">
        <label>{en ? 'Corpus revision' : 'Revisão do corpus'}<select value={revision?.id ?? ''} onChange={(event) => { setRevisionId(event.target.value); setPreprocessingRunId(''); }}>
          {revisions.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.records.length}</option>)}</select></label>
        <label>{en ? 'Preprocessing experiment' : 'Execução de pré-processamento'}<select value={preprocessingRunId} onChange={(event) => setPreprocessingRunId(event.target.value)}><option value="">{en ? 'Choose a saved run' : 'Selecione uma execução salva'}</option>{preprocessingRuns.map((item) => <option key={item.id} value={item.id}>{new Date(item.createdAt).toLocaleString()} · {item.id.slice(0, 8)}</option>)}</select></label>
        <label>{en ? 'Incidence mode' : 'Modo de incidência'}<InfoButton group="taxonomy" topic="incidence"/><select value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}><option value="binary">Binary (0/1)</option><option value="count">Count vectors (cosine only)</option></select></label>
        <label>{en ? 'Similarity metric' : 'Métrica de similaridade'}<InfoButton group="taxonomy" topic="metrics"/><select value={metric} onChange={(event) => setMetric(event.target.value as SimilarityMetric)}>{Object.entries(METRIC_REGISTRY).map(([key, value]) => <option value={key} key={key}>{value.name}</option>)}</select></label>
        <label>{en ? 'Display limit (visual only)' : 'Limite exibido (somente visualização)'}<input type="number" min="2" max="200" value={displayLimit} onChange={(event) => setDisplayLimit(Math.min(200, Math.max(2, Number(event.target.value))))}/></label>
      </div>
      {preprocessingRun && prep && <p className="taxonomyHint">{en ? 'Saved processing run' : 'Execução salva'}: <code>{preprocessingRun.id}</code> · {en ? 'co-occurrence unit' : 'unidade de coocorrência'}: {preprocessingRun.cooccurrenceUnit ?? 'record'} · {en ? 'units' : 'unidades'}: {prep.unitCount}.</p>}
      {preprocessingRuns.length === 0 && <p className="taxonomyCallout">{en ? 'Save a preprocessing run first.' : 'Salve uma execução em Pré-processamento textual antes de calcular a matriz.'}</p>}
      {preprocessingRun && !prep && <p className="taxonomyInlineError" role="alert">{en ? 'Saved preprocessing data is incompatible. Recalculate it from the corpus.' : 'O resultado salvo é incompatível. Recalcule o pré-processamento a partir do corpus.'}</p>}
      {prep && <>
        <section className="taxonomySectionBlock"><div className="taxonomySectionTitle"><div><span className="eyebrow">{en ? 'VOCABULARY SELECTION' : 'SELEÇÃO DO VOCABULÁRIO'}</span><h3>{en ? 'Terms used in the calculation' : 'Termos usados no cálculo'}</h3></div><span>{en ? 'Corpus terms' : 'Termos no corpus'}: {vocabulary.corpusTermCount}</span></div>
          <div className="taxonomyFormGrid"><label>{en ? 'Selection rule' : 'Regra de seleção'}<select value={strategy} onChange={(event) => setStrategy(event.target.value as typeof strategy)}><option value="top-absolute">{en ? 'Top N by absolute frequency' : 'Top N por frequência absoluta'}</option><option value="top-document">{en ? 'Top N by document frequency' : 'Top N por frequência documental'}</option><option value="minimum-frequency">{en ? 'Minimum absolute frequency' : 'Frequência absoluta mínima'}</option><option value="custom">{en ? 'Custom vocabulary' : 'Vocabulário personalizado'}</option></select></label>
            {(strategy === 'top-absolute' || strategy === 'top-document') && <label>Top N<input type="number" min="1" max="1000" value={vocabularyLimit} onChange={(event) => setVocabularyLimit(Math.min(1000, Math.max(1, Number(event.target.value))))}/></label>}
            {strategy === 'minimum-frequency' && <label>{en ? 'Minimum absolute frequency' : 'Frequência absoluta mínima'}<input type="number" min="0" value={minimumFrequency} onChange={(event) => setMinimumFrequency(Math.max(0, Number(event.target.value)))}/></label>}
            <label>{en ? 'Search terms' : 'Pesquisar termos'}<input value={termSearch} onChange={(event) => setTermSearch(event.target.value)} placeholder={en ? 'Filter terms' : 'Filtrar termos'}/></label></div>
          {(strategy === 'top-absolute' || strategy === 'top-document') && <div className="taxonomyActions" aria-label={en ? 'Vocabulary presets' : 'Tamanhos predefinidos'}>{[20, 40, 45, 50, 74, 100].map((size) => <button type="button" key={size} aria-pressed={vocabularyLimit === size} onClick={() => setVocabularyLimit(size)}>{size}</button>)}</div>}
          <div className="taxonomyMetrics"><article><strong>{vocabulary.corpusTermCount}</strong><span>{en ? 'Corpus terms' : 'Termos no corpus'}</span></article><article><strong>{vocabulary.terms.length}</strong><span>{en ? 'Selected for calculation' : 'Selecionados para cálculo'}</span></article><article><strong>{vocabulary.terms.length} × {vocabulary.terms.length}</strong><span>{en ? 'Calculated matrix' : 'Matriz calculada'}</span></article><article><strong>{Math.min(displayLimit, vocabulary.terms.length)}</strong><span>{en ? 'Displayed rows' : 'Linhas exibidas'}</span></article></div>
          {vocabulary.tieAtCutoff.length > 1 && <p className="taxonomyHint">{en ? 'Tie at cutoff; alphabetical order is used.' : 'Empate no limite; ordem alfabética aplicada.'}: {vocabulary.tieAtCutoff.join(', ')}</p>}
          <div className="taxonomyTableScroll"><table><thead><tr><th>{en ? 'Include' : 'Incluir'}</th><th>{en ? 'Exclude' : 'Excluir'}</th><th>{en ? 'Term' : 'Termo'}</th><th>{en ? 'Absolute frequency' : 'Frequência absoluta'}</th><th>{en ? 'Document frequency' : 'Frequência documental'}</th></tr></thead><tbody>
            {vocabulary.rankedTerms.filter((term) => term.toLocaleLowerCase().includes(termSearch.toLocaleLowerCase())).slice(0, 250).map((term) => { const row = prep.frequencies.find((item) => item.term === term)!; return <tr key={term}><td><input aria-label={`${en ? 'Include' : 'Incluir'} ${term}`} type="checkbox" checked={includedTerms.includes(term)} onChange={(event) => setIncludedTerms((current) => event.target.checked ? [...current, term] : current.filter((item) => item !== term))}/></td><td><input aria-label={`${en ? 'Exclude' : 'Excluir'} ${term}`} type="checkbox" checked={excludedTerms.includes(term)} onChange={(event) => setExcludedTerms((current) => event.target.checked ? [...current, term] : current.filter((item) => item !== term))}/></td><td>{term}</td><td>{row.absolute}</td><td>{row.documentFrequency}</td></tr>; })}
          </tbody></table></div>
        </section>
      </>}
      {matrix && summary && <>
        <div className="taxonomyMetrics"><article><strong>{matrix.terms.length}</strong><span>{en ? 'Terms actually calculated' : 'Termos calculados'}</span></article><article><strong>{matrix.unitCount}</strong><span>{en ? 'Co-occurrence units' : 'Unidades de coocorrência'}</span></article><article><strong>{summary.count}</strong><span>{en ? 'Finite off-diagonal pairs' : 'Pares finitos fora da diagonal'}</span></article><article><strong>{summary.mean?.toFixed(4) ?? '—'}</strong><span>{en ? 'Mean' : 'Média'} · {METRIC_REGISTRY[metric].name}</span></article></div>
        <p><strong>{METRIC_REGISTRY[metric].name}:</strong> {METRIC_REGISTRY[metric].formula} · {en ? 'Range' : 'Intervalo'} {METRIC_REGISTRY[metric].range} · {METRIC_REGISTRY[metric].policy}</p>
        <div className="taxonomyFormGrid"><label>{en ? 'Comparison metric' : 'Métrica de comparação'}<select value={compareMetric} onChange={(event) => setCompareMetric(event.target.value as SimilarityMetric)}>{Object.entries(METRIC_REGISTRY).map(([key, value]) => <option key={key} value={key}>{value.name}</option>)}</select></label><p>Pearson: {metricComparison?.pearson?.toFixed(3) ?? '—'} · Spearman: {metricComparison?.spearman?.toFixed(3) ?? '—'} · n={metricComparison?.n ?? 0}</p></div>
        <div className="taxonomyTableScroll"><table><thead><tr><th>{en ? 'Term' : 'Termo'}</th>{matrix.terms.slice(0, displayLimit).map((term) => <th key={term}>{term}</th>)}</tr></thead><tbody>{matrix.terms.slice(0, displayLimit).map((term) => <tr key={term}><th>{term}</th>{matrix.terms.slice(0, displayLimit).map((other) => { const cell = matrix.cells.find((item) => item.left === term && item.right === other) ?? matrix.cells.find((item) => item.left === other && item.right === term); const value = term === other ? matrix.diagonalValues[term]?.[metric] : cell?.values[metric]; const text = value?.kind === 'finite' ? value.value.toFixed(3) : value?.kind === 'negative-infinity' ? '−∞' : '—'; return <td key={other}><button className="secondaryButton" aria-label={`${term} × ${other}: ${text}`} onClick={() => setSelectedPair(`${term}\n${other}`)}>{text}</button></td>; })}</tr>)}</tbody></table></div>
        <div className="taxonomyTableScroll"><table><thead><tr><th>{en ? 'Pair' : 'Par'}</th><th>{en ? 'Co-occurrence' : 'Coocorrência'}</th><th>{en ? 'Formula' : 'Fórmula'}</th><th>{en ? 'Value' : 'Valor'}</th></tr></thead><tbody>{matrix.cells.slice(0, 100).map((cell) => <tr key={`${cell.left}-${cell.right}`}><td><button onClick={() => setSelectedPair(`${cell.left}\n${cell.right}`)}>{cell.left} × {cell.right}</button></td><td>{cell.cooccurrence}/{cell.unitCount}</td><td>{METRIC_REGISTRY[metric].formula}</td><td>{cell.values[metric].kind === 'finite' ? cell.values[metric].value : cell.values[metric].kind}</td></tr>)}</tbody></table></div>
        {selectedPair && <dialog open className="taxonomyNotice"><strong>{en ? 'Selected terms' : 'Termos selecionados'}:</strong><p>{selectedPair.split('\n').join(' × ')}</p>{(() => { const [left, right] = selectedPair.split('\n'); const cell = matrix.cells.find((item) => item.left === left && item.right === right) ?? matrix.cells.find((item) => item.left === right && item.right === left); return cell ? <>{cell.pairEvidence.map((item) => <div key={item.unitId}><p>{en ? 'Unit' : 'Unidade'} {item.unitId}. {en ? 'Responses in unit' : 'Respostas na unidade'}: {sourceRecords(item.sourceResponseRecordIds)}</p><p>{en ? 'Responses with left term' : 'Respostas com o termo esquerdo'}: {sourceRecords(item.leftResponseRecordIds)}</p><p>{en ? 'Responses with right term' : 'Respostas com o termo direito'}: {sourceRecords(item.rightResponseRecordIds)}</p><p>{en ? 'Responses with both terms' : 'Respostas com ambos os termos'}: {sourceRecords(item.bothResponseRecordIds)}</p>{item.bothResponseRecordIds.length === 0 && <p className="taxonomyHint">{en ? 'The terms co-occur in the aggregate unit, not in the same response.' : 'Os termos coocorrem na unidade agregada, mas não na mesma resposta.'}</p>}</div>)}</> : null; })()}<button onClick={() => setSelectedPair('')}>{en ? 'Close' : 'Fechar'}</button></dialog>}
        <div className="taxonomyActions"><button className="primary" onClick={() => void save().catch((error) => setMessage(error instanceof Error ? error.message : 'Save failed'))}>{en ? 'Save similarity run' : 'Salvar execução de similaridade'}</button><button onClick={() => download('webseer-similarity.json', 'application/json', JSON.stringify({ projectId: project.id, revisionId: revision?.id, preprocessingRunId: preprocessingRun?.id, metric, mode, vocabulary, result: matrix }, null, 2))}>{en ? 'Export JSON' : 'Exportar JSON'}</button><button onClick={() => download('webseer-similarity.csv', 'text/csv;charset=utf-8', exportCsv(matrix.cells.map((cell) => ({ left: cell.left, right: cell.right, cooccurrence: cell.cooccurrence, leftCount: cell.leftCount, rightCount: cell.rightCount, metric, value: cell.values[metric].kind === 'finite' ? cell.values[metric].value : cell.values[metric].kind }))))}>{en ? 'Export CSV' : 'Exportar CSV'}</button><button className="primary" onClick={() => void continueToCommunity()}>{en ? 'Continue to Community Detection' : 'Continuar para detecção de comunidades'}</button></div>
      </>}
    </>}
    {message && <p role="status">{message}{savedRunId ? ` · ${savedRunId}` : ''}</p>}
  </section>;
}
