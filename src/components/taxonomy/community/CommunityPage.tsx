import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CorpusRevision, ScientificProject } from '../../../features/taxonomy/models';
import { getScientificExperiments, saveScientificExperiment, type ScientificExperiment } from '../../../features/taxonomy/storage';
import { exportCsv, METRIC_REGISTRY, type SimilarityMetric, type SimilarityResult } from '../../../features/taxonomy/similarity';
import { buildGraphArtifact } from '../../../features/taxonomy/graph/graphBuilder';
import { calculateCommunityConnectionMatrix, calculateNetworkStatistics } from '../../../features/taxonomy/graph/metrics';
import { DEFAULT_GRAPH_CONFIGURATION, type GraphArtifact, type GraphConfiguration } from '../../../features/taxonomy/graph/types';
import { runLouvainInWorker } from '../../../features/taxonomy/community/runInWorker';
import type { CommunityRun } from '../../../features/taxonomy/community/types';
import { COMMUNITY_ALGORITHMS } from '../../../features/taxonomy/community/registry';
import { NetworkVisualization, type LayoutMode } from './NetworkVisualization';
import { buildCorpusRevision } from '../../../features/taxonomy/buildCorpus';
import { DEFAULT_PREPROCESSING_CONFIG, PREPROCESSING_VERSION, processCorpus, TOKENIZER_VERSION } from '../../../features/taxonomy/preprocessing';
import { saveCorpusRevision } from '../../../features/taxonomy/storage';
import { hashBlob } from '../../../storage/blobDigest';
import '../../../components/taxonomy/taxonomyLab.css';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
function asSimilarity(experiment?: ScientificExperiment): SimilarityResult | null {
  if (!experiment || !isRecord(experiment.result)) return null;
  const value = experiment.result;
  if (!Array.isArray(value.terms) || !Array.isArray(value.cells) || !Array.isArray(value.matrix) || !Number.isInteger(value.unitCount)) return null;
  if (!value.terms.every((term: unknown) => typeof term === 'string') || !value.cells.every((cell: unknown) => isRecord(cell) && typeof cell.left === 'string' && typeof cell.right === 'string' && isRecord(cell.values))) return null;
  const termCount = value.terms.length;
  if (!value.matrix.every((row: unknown) => Array.isArray(row) && row.length === termCount)) return null;
  return value as unknown as SimilarityResult;
}
function asPreprocessing(experiment?: ScientificExperiment) {
  if (!experiment || !isRecord(experiment.result)) return null;
  const result = experiment.result;
  if (!Array.isArray(result.tokens) || !Array.isArray(result.frequencies) || !Array.isArray(result.unitIds)) return null;
  if (!result.frequencies.every((row) => isRecord(row) && typeof row.term === 'string' && Number.isFinite(row.absolute) && Number.isFinite(row.documentFrequency))) return null;
  return result as { frequencies: Array<{ term: string; absolute: number; documentFrequency: number; respondentFrequency: number | null }>; tokens: Array<{ term: string; unitId: string; responseRecordId: string }>; unitIds: string[] };
}
export function CommunityPage({ project, revisions, en }: { project: ScientificProject | null; revisions: CorpusRevision[]; en: boolean }) {
  const queryRunId = new URLSearchParams(location.hash.split('?')[1] ?? '').get('similarityRunId') ?? '';
  const [experiments, setExperiments] = useState<ScientificExperiment[]>([]);
  const [similarityRunId, setSimilarityRunId] = useState(queryRunId);
  const [communityRunId, setCommunityRunId] = useState('');
  const [communityRun, setCommunityRun] = useState<CommunityRun | null>(null);
  const [configuration, setConfiguration] = useState<GraphConfiguration>(DEFAULT_GRAPH_CONFIGURATION);
  const [resolution, setResolution] = useState(1);
  const [seed, setSeed] = useState(42);
  const [layout, setLayout] = useState<LayoutMode>('force');
  const [aggregateBy, setAggregateBy] = useState<'count' | 'weight'>('weight');
  const [showLabels, setShowLabels] = useState(true);
  const [graph, setGraph] = useState<GraphArtifact | null>(null);
  const [graphError, setGraphError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [demoBusy, setDemoBusy] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState('');
  const [selectedEdgeId, setSelectedEdgeId] = useState('');
  const [selectedCommunityId, setSelectedCommunityId] = useState('');
  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => { let active = true; void getScientificExperiments().then((items) => { if (active) setExperiments(items.filter((item) => item.projectId === project?.id)); }); return () => { active = false; abortRef.current?.abort(); }; }, [project?.id, message]);
  const revisionsById = useMemo(() => new Map(revisions.map((revision) => [revision.id, revision])), [revisions]);
  const similarityRuns = experiments.filter((item) => item.stage === 'similarity').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const similarityExperiment = similarityRuns.find((item) => item.id === similarityRunId);
  const similarity = asSimilarity(similarityExperiment);
  const similarityConfig = isRecord(similarityExperiment?.config) ? similarityExperiment.config : null;
  const preprocessingRunId = typeof similarityConfig?.preprocessingRunId === 'string' ? similarityConfig.preprocessingRunId : '';
  const preprocessingRun = experiments.find((item) => item.id === preprocessingRunId && item.stage === 'preprocessing');
  const preprocessing = asPreprocessing(preprocessingRun);
  const revision = similarityExperiment ? revisionsById.get(similarityExperiment.revisionId) : undefined;
  const metric = typeof similarityConfig?.metric === 'string' && similarityConfig.metric in METRIC_REGISTRY ? similarityConfig.metric as SimilarityMetric : null;
  const similarityIsLegacy = !similarityConfig?.preprocessingRunId || !similarityConfig?.similarityVersion || !similarity?.diagonalValues;

  useEffect(() => {
    let active = true;
    setGraph(null); setGraphError('');
    if (!project || !similarity || !similarityExperiment || !metric || !preprocessing || !revision || similarityIsLegacy) return () => { active = false; };
    const vocabularyHash = typeof similarityExperiment.config === 'object' && isRecord(similarityExperiment.config) && Array.isArray(similarityExperiment.config.selectedTerms) ? JSON.stringify(similarityExperiment.config.selectedTerms) : JSON.stringify(similarity.terms);
    void buildGraphArtifact({ projectId: project.id, corpusRevisionId: revision.id, preprocessingRunId, similarityRunId: similarityExperiment.id, vocabularyHash,
      metric, similarity, frequencies: preprocessing.frequencies, cooccurrenceUnit: similarityExperiment.cooccurrenceUnit ?? 'record', similarityVersion: String(similarityConfig.similarityVersion), configuration })
      .then((built) => { if (active) setGraph(built); }).catch((error) => { if (active) setGraphError(error instanceof Error ? error.message : 'Graph construction failed.'); });
    return () => { active = false; };
  }, [project, similarity, similarityExperiment, metric, preprocessing, revision, preprocessingRunId, similarityIsLegacy, configuration, similarityConfig]);

  const networkStats = graph ? calculateNetworkStatistics(graph) : null;
  const communityConnectionCells = communityRun ? calculateCommunityConnectionMatrix(communityRun.graph, communityRun.partition) : [];
  const louvainMetadata = COMMUNITY_ALGORITHMS.find((item) => item.id === 'louvain')!;
  const savedCommunityRuns = experiments.filter((item) => item.stage === 'community').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const selectedNode = graph?.nodes.find((node) => node.id === selectedNodeId);
  const selectedEdge = graph?.edges.find((edge) => edge.id === selectedEdgeId);
  const selectedCommunity = communityRun?.communityStatistics.find((item) => item.communityId === selectedCommunityId);
  const compareRun = (id: string) => savedCommunityRuns.find((item) => item.id === id)?.result as CommunityRun | undefined;
  const comparisonA = compareRun(compareA); const comparisonB = compareRun(compareB);
  const currentResult = communityRun && graph && communityRun.graphHash === graph.graphHash && communityRun.resolution === resolution && communityRun.seed === seed;

  const run = async () => {
    if (!graph || graph.edges.length === 0) return;
    abortRef.current?.abort(); const controller = new AbortController(); abortRef.current = controller; setBusy(true); setMessage('');
    try {
      const result = await runLouvainInWorker(graph, { resolution, seed }, controller.signal);
      if (controller.signal.aborted) return;
      await saveScientificExperiment({ id: result.id, projectId: result.projectId, revisionId: result.corpusRevisionId, stage: 'community', createdAt: result.createdAt,
        cooccurrenceUnit: graph.provenance.cooccurrenceUnit, config: { algorithm: result.algorithm, algorithmVersion: result.algorithmVersion, objectiveFunction: result.objectiveFunction, resolution, seed, rngVersion: result.rngVersion, graphConfiguration: graph.graphConfiguration, graphHash: graph.graphHash, similarityRunId: result.similarityRunId, preprocessingRunId: result.preprocessingRunId }, result });
      setCommunityRun(result); setCommunityRunId(result.id); setExperiments(await getScientificExperiments()); setMessage(en ? 'Community run saved locally.' : 'Execução de comunidades salva localmente.');
    } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setGraphError(error instanceof Error ? error.message : 'Community detection failed.'); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  };
  const cancel = () => { abortRef.current?.abort(); setBusy(false); setMessage(en ? 'Execution cancelled. No result was saved.' : 'Execução cancelada. Nenhum resultado foi salvo.'); };
  const createDemo = async () => {
    if (!project) return;
    setDemoBusy(true); setGraphError('');
    try {
      const patterns = [
        'quantum qubit circuit gate measurement', 'qubit circuit quantum gate measurement', 'quantum circuit gate qubit measurement',
        'industry market company adoption strategy', 'market company industry strategy adoption', 'industry adoption market company strategy',
        'quantum market innovation bridge research', 'industry quantum innovation bridge research', 'quantum industry market collaboration',
        'rare frontier signal research observation',
      ];
      const rows = Array.from({ length: 30 }, (_, index) => [`demo-r${Math.floor(index / 2) + 1}`, patterns[index % patterns.length]]);
      const source = new Blob([rows.map((row) => row.join('\t')).join('\n')], { type: 'text/tab-separated-values' });
      const sourceArtifact = { id: crypto.randomUUID(), fileName: 'webseer-community-demo.tsv', mimeType: source.type, format: 'txt' as const, sizeBytes: source.size, sha256: await hashBlob(source), original: source };
      const revision = buildCorpusRevision({ id: crypto.randomUUID(), projectId: project.id, revisionNumber: Math.max(0, ...revisions.map((item) => item.revisionNumber)) + 1, name: 'Community Detection Demo · Synthetic educational corpus', sourceArtifact,
        table: { sheetName: 'Synthetic demo', headers: ['respondent', 'text'], rows, diagnostics: [] }, fieldMapping: { respondentId: 'respondent', responseColumns: ['text'] },
        unitConfiguration: { segmentationUnit: 'response', cooccurrenceUnit: 'response', samplingUnit: 'respondent', inferenceUnit: 'respondent' } });
      const preprocessing = processCorpus(revision, DEFAULT_PREPROCESSING_CONFIG, 'record'); const runId = crypto.randomUUID();
      await saveCorpusRevision(revision);
      await saveScientificExperiment({ id: runId, projectId: project.id, revisionId: revision.id, stage: 'preprocessing', createdAt: new Date().toISOString(), cooccurrenceUnit: 'record',
        config: { ...DEFAULT_PREPROCESSING_CONFIG, preprocessingVersion: PREPROCESSING_VERSION, tokenizerVersion: TOKENIZER_VERSION, profile: 'synthetic-community-demo' }, result: preprocessing, schemaVersion: 1 });
      location.hash = '#taxonomy-lab/similarity'; location.reload();
    } catch (error) { setGraphError(error instanceof Error ? error.message : 'Could not create the synthetic demonstration.'); setDemoBusy(false); }
  };
  const selectNode = useCallback((id: string) => { setSelectedNodeId(id); if (id.startsWith('community:')) setSelectedCommunityId(id); }, []);
  const selectEdge = useCallback((id: string) => setSelectedEdgeId(id), []);
  const openSavedRun = (id: string) => { const experiment = savedCommunityRuns.find((item) => item.id === id); if (!experiment || !isRecord(experiment.result)) return; const result = experiment.result as unknown as CommunityRun; setCommunityRun(result); setCommunityRunId(id); setSimilarityRunId(result.similarityRunId); setMessage(''); };
  const download = (name: string, type: string, content: string) => { const url = URL.createObjectURL(new Blob([content], { type })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const exportGraphml = () => {
    if (!communityRun) return;
    const esc = (value: unknown) => String(value).replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;').replace(/'/gu, '&apos;');
    const nodes = communityRun.graph.nodes.map((node) => `<node id="${esc(node.id)}"><data key="label">${esc(node.label)}</data><data key="community">${esc(communityRun.partition[node.id])}</data><data key="frequency">${node.absoluteFrequency}</data></node>`).join('');
    const edges = communityRun.graph.edges.map((edge) => `<edge id="${esc(edge.id)}" source="${esc(edge.source)}" target="${esc(edge.target)}"><data key="weight">${edge.weight}</data><data key="cooccurrence">${edge.cooccurrence}</data></edge>`).join('');
    download('webseer-community.graphml', 'application/graphml+xml', `<?xml version="1.0" encoding="UTF-8"?><graphml xmlns="http://graphml.graphdrawing.org/xmlns"><key id="label" for="node" attr.name="label" attr.type="string"/><key id="community" for="node" attr.name="community" attr.type="string"/><key id="frequency" for="node" attr.name="frequency" attr.type="double"/><key id="weight" for="edge" attr.name="weight" attr.type="double"/><key id="cooccurrence" for="edge" attr.name="cooccurrence" attr.type="double"/><graph id="webseer" edgedefault="undirected">${nodes}${edges}</graph></graphml>`);
  };
  const exportRunTables = () => {
    if (!communityRun) return;
    const saveTable = (name: string, rows: Array<Record<string, string | number>>) => download(name, 'text/csv;charset=utf-8', exportCsv(rows));
    saveTable('webseer-community-nodes.csv', communityRun.graph.nodes.map((node) => ({ node_id: node.id, term: node.label, community_id: communityRun.partition[node.id] ?? '', absolute_frequency: node.absoluteFrequency, document_frequency: node.documentFrequency })));
    saveTable('webseer-community-edges.csv', communityRun.graph.edges.map((edge) => ({ edge_id: edge.id, source: edge.source, target: edge.target, weight: edge.weight, cooccurrence: edge.cooccurrence, metric: edge.similarityMetric })));
    saveTable('webseer-community-statistics.csv', communityRun.communityStatistics.map((item) => ({ community_id: item.communityId, size: item.size, internal_edges: item.internalEdgeCount, internal_weight: item.internalWeight, external_edges: item.externalEdgeCount, external_weight: item.externalWeight, density: item.density ?? '' })));
    saveTable('webseer-network-statistics.csv', [Object.fromEntries(Object.entries(communityRun.networkStatistics).map(([key, value]) => [key, value ?? '']))]);
    saveTable('webseer-community-connections.csv', communityConnectionCells.map((item) => ({ source_community: item.sourceCommunityId, target_community: item.targetCommunityId, edge_count: item.edgeCount, total_weight: item.totalWeight })));
  };

  if (!project) return <section className="taxonomyFuture"><h2>{en ? 'Select a scientific project' : 'Selecione um projeto científico'}</h2><p>{en ? 'Community Detection uses saved preprocessing and similarity experiments from this project.' : 'A detecção de comunidades utiliza as execuções salvas de pré-processamento e similaridade deste projeto.'}</p></section>;
  if (similarityRuns.length === 0) return <section className="taxonomyFuture"><CommunityHeader en={en}/><div className="taxonomyCallout"><p>{en ? 'No saved similarity matrix is available. Save a preprocessing run and a similarity run first.' : 'Não há matriz de similaridade salva. Salve primeiro uma execução de pré-processamento e outra de similaridade.'}</p><a href="#taxonomy-lab/similarity">{en ? 'Open Similarity Matrix' : 'Abrir Matriz de Similaridade'}</a><button disabled={demoBusy} onClick={() => void createDemo()}>{demoBusy ? (en ? 'Preparing demo…' : 'Preparando demonstração…') : (en ? 'Load synthetic educational demo' : 'Carregar demonstração educacional sintética')}</button><p className="taxonomyHint">{en ? 'Creates a clearly labeled synthetic corpus inside this local project. It contains no MQN data.' : 'Cria um corpus sintético claramente identificado neste projeto local. Não contém dados do MQN.'}</p>{graphError&&<p className="taxonomyInlineError" role="alert">{graphError}</p>}</div></section>;

  return <section className="taxonomyFuture">
    <CommunityHeader en={en}/>
    <section className="taxonomySectionBlock"><div className="taxonomySectionTitle"><div><span className="eyebrow">01 / {en ? 'EXPERIMENT SETUP' : 'CONFIGURAÇÃO DO EXPERIMENTO'}</span><h3>{en ? 'Scientific input' : 'Entrada científica'}</h3></div></div>
      <div className="taxonomyFormGrid"><label>{en ? 'Saved similarity run' : 'Execução de similaridade salva'}<select value={similarityRunId} onChange={(event) => { setSimilarityRunId(event.target.value); setCommunityRun(null); setCommunityRunId(''); }}><option value="">{en ? 'Select a matrix' : 'Selecione uma matriz'}</option>{similarityRuns.map((item) => <option key={item.id} value={item.id}>{new Date(item.createdAt).toLocaleString()} · {item.id.slice(0, 8)}{(!isRecord(item.config) || !item.config.preprocessingRunId) ? (en ? ' · legacy' : ' · legado') : ''}</option>)}</select></label>
        <label>{en ? 'Reopen saved community run' : 'Reabrir execução salva de comunidades'}<select value={communityRunId} onChange={(event) => openSavedRun(event.target.value)}><option value="">{en ? 'Select a saved run' : 'Selecione uma execução salva'}</option>{savedCommunityRuns.map((item) => <option key={item.id} value={item.id}>{new Date(item.createdAt).toLocaleString()} · {item.id.slice(0, 8)}</option>)}</select></label>
        <div><strong>{en ? 'Corpus revision' : 'Revisão do corpus'}</strong><p>{revision?.name ?? '—'} · {revision?.id.slice(0, 8) ?? '—'}</p></div><div><strong>{en ? 'Preprocessing run' : 'Pré-processamento'}</strong><p>{preprocessingRunId || (en ? 'Historical parameter unavailable' : 'Parâmetro histórico indisponível')}</p></div>
        <div><strong>{en ? 'Vocabulary and units' : 'Vocabulário e unidades'}</strong><p>{similarity?.terms.length ?? 0} {en ? 'terms' : 'termos'} · {similarity?.unitCount ?? 0} {en ? 'units' : 'unidades'}</p></div>
        <div><strong>{en ? 'Similarity metric' : 'Métrica de similaridade'}</strong><p>{metric ? METRIC_REGISTRY[metric].name : '—'} · {similarity?.incidenceMode ?? '—'}</p></div><div><strong>{en ? 'Input hash' : 'Hash dos insumos'}</strong><p><code>{graph?.graphHash.slice(0, 20) ?? '—'}</code></p></div></div>
      {similarityIsLegacy && <p className="taxonomyCallout">{en ? 'This is a historical matrix that does not identify its preprocessing run. It remains accessible, but recalculate it from a saved preprocessing experiment before building a graph.' : 'Esta matriz histórica não identifica a execução de pré-processamento. Ela continua acessível, mas recalcule-a a partir de uma execução salva antes de construir o grafo.'}</p>}
      {similarityExperiment && !preprocessing && !similarityIsLegacy && <p className="taxonomyInlineError" role="alert">{en ? 'The linked preprocessing experiment is missing or invalid.' : 'A execução de pré-processamento vinculada está ausente ou inválida.'}</p>}
    </section>
    {similarity && !similarityIsLegacy && metric && <>
      <section className="taxonomySectionBlock"><div className="taxonomySectionTitle"><div><span className="eyebrow">02 / {en ? 'NETWORK BUILDER' : 'CONSTRUTOR DA REDE'}</span><h3>{en ? 'Structural filters' : 'Filtros estruturais'}</h3></div><p>{en ? 'Changing these controls creates a different graph hash.' : 'Alterar estes controles produz outro hash de grafo.'}</p></div>
        <div className="taxonomyFormGrid"><label>{en ? 'Similarity threshold' : 'Limiar de similaridade'}<input type="number" step="0.01" value={configuration.similarityThreshold} onChange={(event) => setConfiguration((current) => ({ ...current, similarityThreshold: Number(event.target.value) }))}/><small>{METRIC_REGISTRY[metric].range}</small></label>
          <label>{en ? 'Minimum co-occurrence units' : 'Unidades mínimas de coocorrência'}<select value={configuration.minimumCooccurrence} onChange={(event) => setConfiguration((current) => ({ ...current, minimumCooccurrence: Number(event.target.value) }))}>{[1, 2, 3, 5, 10].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label>{en ? 'Top K neighbors (optional)' : 'Vizinhos Top K (opcional)'}<input type="number" min="1" placeholder={en ? 'No limit' : 'Sem limite'} value={configuration.topKNeighbors ?? ''} onChange={(event) => setConfiguration((current) => ({ ...current, topKNeighbors: event.target.value ? Number(event.target.value) : null }))}/></label>
          {configuration.topKNeighbors !== null && <label>{en ? 'Symmetrization' : 'Simetrização'}<select value={configuration.symmetrization} onChange={(event) => setConfiguration((current) => ({ ...current, symmetrization: event.target.value as GraphConfiguration['symmetrization'] }))}><option value="union">Union</option><option value="mutual">Mutual</option></select></label>}
          <label><input type="checkbox" checked={configuration.keepIsolatedNodes} onChange={(event) => setConfiguration((current) => ({ ...current, keepIsolatedNodes: event.target.checked }))}/>{en ? 'Keep isolated nodes' : 'Manter nós isolados'}</label>
          <label>{en ? 'Negative-weight policy' : 'Política de pesos negativos'}<select value={configuration.negativeWeightPolicy} onChange={(event) => setConfiguration((current) => ({ ...current, negativeWeightPolicy: event.target.value as GraphConfiguration['negativeWeightPolicy'] }))}><option value="positive-only">{en ? 'Keep positive weights only' : 'Manter somente pesos positivos'}</option><option value="block">{en ? 'Block if negative weights occur' : 'Bloquear se houver pesos negativos'}</option></select></label>
          <label>{en ? 'Resolution' : 'Resolução'}<select value={resolution} onChange={(event) => setResolution(Number(event.target.value))}>{[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => <option key={value} value={value}>{value.toFixed(2)}</option>)}</select></label>
          <label>{en ? 'Random seed (integer)' : 'Semente aleatória (inteiro)'}<input type="number" step="1" value={seed} onChange={(event) => setSeed(Number(event.target.value))}/></label>
        </div>
        {graphError && <p className="taxonomyInlineError" role="alert">{graphError}</p>}
        {networkStats && <div className="taxonomyMetrics"><article><strong>{networkStats.nodeCount}</strong><span>{en ? 'Nodes' : 'Nós'}</span></article><article><strong>{networkStats.edgeCount}</strong><span>{en ? 'Eligible edges' : 'Arestas elegíveis'}</span></article><article><strong>{networkStats.possibleEdgeCount}</strong><span>{en ? 'Possible pairs' : 'Pares possíveis'}</span></article><article><strong>{networkStats.density?.toFixed(4) ?? '—'}</strong><span>{en ? 'Density' : 'Densidade'}</span></article><article><strong>{networkStats.isolatedNodeCount}</strong><span>{en ? 'Isolated nodes' : 'Nós isolados'}</span></article><article><strong>{networkStats.totalWeight.toFixed(4)}</strong><span>{en ? 'Total weight' : 'Peso total'}</span></article><article><strong>{networkStats.minimumWeight?.toPrecision(4) ?? '—'} / {networkStats.maximumWeight?.toPrecision(4) ?? '—'}</strong><span>{en ? 'Weight min / max' : 'Peso mínimo / máximo'}</span></article><article><strong>{Object.values(graph?.diagnostics ?? {}).filter((value) => typeof value === 'number').reduce((sum, value) => sum + value, 0)}</strong><span>{en ? 'Excluded edge cases/filters' : 'Exclusões e filtros'}</span></article></div>}
        <p className="taxonomyHint">{en ? 'Union keeps an edge if either endpoint selects it and may produce degree greater than K. Mutual keeps only reciprocal selections. Visual controls do not change this graph.' : 'Union mantém a aresta se qualquer extremidade a selecionar e pode produzir grau maior que K. Mutual exige seleção recíproca. Controles visuais não alteram este grafo.'}</p>
      </section>
      <section className="taxonomySectionBlock"><div className="taxonomySectionTitle"><div><span className="eyebrow">03 / {en ? 'COMMUNITY DETECTION' : 'DETECÇÃO DE COMUNIDADES'}</span><h3>{louvainMetadata.name} · {en ? 'weighted modularity' : 'modularidade ponderada'}</h3></div><span className="taxonomyPill">γ = {resolution.toFixed(2)} · seed {Number.isSafeInteger(seed) ? seed : '—'}</span></div>
        <p>{louvainMetadata.description} {en ? 'It is a heuristic and does not guarantee a global optimum.' : 'É uma heurística e não garante ótimo global.'}</p><details><summary>{en ? 'Community algorithms' : 'Registro de algoritmos de comunidades'}</summary>{COMMUNITY_ALGORITHMS.map((algorithm) => <article key={algorithm.id}><strong>{algorithm.name}</strong> · {algorithm.availability}<p>{algorithm.implementation ?? algorithm.description} {algorithm.implementationVersion ?? ''}</p></article>)}</details>
        <div className="taxonomyActions">{busy ? <button onClick={cancel}>{en ? 'Cancel run' : 'Cancelar execução'}</button> : <button className="primary" disabled={!graph || graph.edges.length === 0 || !Number.isSafeInteger(seed) || !Number.isFinite(resolution) || resolution <= 0} onClick={() => void run()}>{en ? 'Run Louvain and save' : 'Executar Louvain e salvar'}</button>}</div>
        {graph && graph.edges.length === 0 && <p className="taxonomyCallout">{en ? 'This graph has no positive-weight edges. Louvain is not run and modularity is undefined.' : 'O grafo não possui arestas de peso positivo. Louvain não será executado e a modularidade é indefinida.'}</p>}
        {busy && <p role="status">{en ? 'Community detection is running in a Web Worker…' : 'Detecção de comunidades em execução no Web Worker…'}</p>}
        {message && <p role="status">{message} · {communityRunId}</p>}
      </section>
      {communityRun && currentResult && <>
        <section className="taxonomySectionBlock"><div className="taxonomySectionTitle"><div><span className="eyebrow">04 / {en ? 'INTERACTIVE NETWORK' : 'REDE INTERATIVA'}</span><h3>{en ? 'Calculated partition' : 'Partição calculada'}</h3></div></div>
          <div className="taxonomyFormGrid"><label>{en ? 'Layout' : 'Layout'}<select value={layout} onChange={(event) => setLayout(event.target.value as LayoutMode)}><option value="force">Force-directed</option><option value="community">{en ? 'Community-focused' : 'Foco em comunidades'}</option><option value="meta">{en ? 'Community-level network' : 'Rede de comunidades'}</option></select></label>{layout === 'meta' && <label>{en ? 'Inter-community edge' : 'Aresta entre comunidades'}<select value={aggregateBy} onChange={(event) => setAggregateBy(event.target.value as typeof aggregateBy)}><option value="weight">{en ? 'Sum of edge weights' : 'Soma dos pesos'}</option><option value="count">{en ? 'Number of edges' : 'Quantidade de arestas'}</option></select></label>}<label><input type="checkbox" checked={showLabels} onChange={(event) => setShowLabels(event.target.checked)}/>{en ? 'Show term labels' : 'Mostrar rótulos dos termos'}</label></div>
          <NetworkVisualization graph={communityRun.graph} run={communityRun} mode={layout} aggregateBy={aggregateBy} showLabels={showLabels} selectedNodeId={selectedNodeId || selectedCommunityId} onSelectNode={selectNode} onSelectEdge={selectEdge} en={en}/>
          <p className="taxonomyHint">{en ? 'Node positions are a visual layout. They do not affect graph edges, partitions, or statistics.' : 'As posições dos nós são apenas visuais e não alteram arestas, partições ou estatísticas.'}</p>
        </section>
        <section className="taxonomySectionBlock"><div className="taxonomySectionTitle"><div><span className="eyebrow">05 / {en ? 'NETWORK STATISTICS' : 'ESTATÍSTICAS DA REDE'}</span><h3>{en ? 'Network and modularity' : 'Rede e modularidade'}</h3></div></div>
          <div className="taxonomyMetrics"><article><strong>{communityRun.networkStatistics.nodeCount}</strong><span>{en ? 'Nodes' : 'Nós'}</span></article><article><strong>{communityRun.networkStatistics.edgeCount}</strong><span>{en ? 'Edges' : 'Arestas'}</span></article><article><strong>{communityRun.networkStatistics.componentCount}</strong><span>{en ? 'Components' : 'Componentes'}</span></article><article><strong>{communityRun.communityStatistics.length}</strong><span>{en ? 'Communities' : 'Comunidades'}</span></article><article><strong>{communityRun.modularity?.toFixed(6) ?? 'Undefined'}</strong><span>{en ? 'Modularity' : 'Modularidade'} · γ={communityRun.resolution}</span></article><article><strong>{communityRun.networkStatistics.totalWeight.toFixed(5)}</strong><span>{en ? 'Total edge weight m' : 'Peso total das arestas m'}</span></article></div>
          <p><strong>Qγ = (1/2m) Σij [Aij − γki·kj/(2m)] δ(ci,cj)</strong></p><p>{en ? 'A higher modularity is not conceptual validation. Values from different graphs should not be compared as if they had identical inputs.' : 'Modularidade maior não valida conceitos. Valores de grafos com insumos distintos não devem ser comparados como equivalentes.'}</p>
          <div className="taxonomyTableScroll"><table><thead><tr><th>{en ? 'Term' : 'Termo'}</th><th>Node ID</th><th>{en ? 'Community' : 'Comunidade'}</th><th>{en ? 'Frequency' : 'Frequência'}</th><th>Degree</th><th>Strength</th><th>{en ? 'Betweenness' : 'Intermediação'}</th><th>{en ? 'Clustering' : 'Agrupamento'}</th><th>{en ? 'Internal / external strength' : 'Força interna / externa'}</th></tr></thead><tbody>{communityRun.graph.nodes.map((node) => { const stats = communityRun.nodeStatistics.find((item) => item.nodeId === node.id); return <tr key={node.id}><td><button onClick={() => { setSelectedNodeId(node.id); setSelectedEdgeId(''); }}>{node.label}</button></td><td><code>{node.id}</code></td><td>{communityRun.partition[node.id]}</td><td>{node.absoluteFrequency}</td><td>{stats?.degree ?? 0}</td><td>{stats?.strength.toFixed(4) ?? '0'}</td><td>{stats?.betweenness.toFixed(4) ?? '0'}</td><td>{stats?.clusteringCoefficient.toFixed(4) ?? '0'}</td><td>{stats?.internalStrength.toFixed(4) ?? 0} / {stats?.externalStrength.toFixed(4) ?? 0}</td></tr>; })}</tbody></table></div>
          <h3>{en ? 'Community size distribution' : 'Distribuição do tamanho das comunidades'}</h3><div className="taxonomyTableScroll"><table><thead><tr><th>{en ? 'Community' : 'Comunidade'}</th><th>{en ? 'Nodes' : 'Nós'}</th><th>{en ? 'Distribution' : 'Distribuição'}</th></tr></thead><tbody>{communityRun.communityStatistics.map((item) => <tr key={item.communityId}><th>{item.communityId}</th><td>{item.size}</td><td><progress max={communityRun.networkStatistics.nodeCount || 1} value={item.size}/></td></tr>)}</tbody></table></div>
          <h3>{en ? 'Community connection matrix' : 'Matriz de conexão entre comunidades'}</h3><p className="taxonomyHint">{en ? 'Undirected edges are counted once per cell direction; the symmetric display repeats cross-community edges. The diagonal contains internal edges.' : 'Arestas não direcionadas são contadas uma vez por direção da célula; a exibição simétrica repete arestas entre comunidades. A diagonal contém arestas internas.'}</p><div className="taxonomyTableScroll"><table><thead><tr><th>{en ? 'Community' : 'Comunidade'}</th>{communityRun.communityStatistics.map((item) => <th key={item.communityId}>{item.communityId}</th>)}</tr></thead><tbody>{communityRun.communityStatistics.map((row) => <tr key={row.communityId}><th>{row.communityId}</th>{communityRun.communityStatistics.map((column) => { const cell=communityConnectionCells.find((item)=>item.sourceCommunityId===row.communityId&&item.targetCommunityId===column.communityId);return <td key={column.communityId}>{cell?.edgeCount ?? 0} / {(cell?.totalWeight ?? 0).toFixed(4)}</td>;})}</tr>)}</tbody></table></div>
          {similarity && <><h3>{en ? 'Similarity matrix ordered by community' : 'Matriz de similaridade ordenada por comunidade'}</h3><p className="taxonomyHint">{en ? 'Only term order changes. Saved similarity values are reused unchanged; omitted graph nodes are not shown.' : 'Somente a ordem dos termos muda. Os valores salvos são reutilizados sem alteração; nós excluídos do grafo não aparecem.'}</p><div className="taxonomyTableScroll"><table><thead><tr><th>{en ? 'Term' : 'Termo'}</th>{communityRun.graph.nodes.map((node) => <th key={node.id}>{node.label}</th>)}</tr></thead><tbody>{[...communityRun.graph.nodes].sort((a,b)=>communityRun.partition[a.id].localeCompare(communityRun.partition[b.id])||a.label.localeCompare(b.label)).map((left)=> <tr key={left.id}><th>{left.label}</th>{communityRun.graph.nodes.slice().sort((a,b)=>communityRun.partition[a.id].localeCompare(communityRun.partition[b.id])||a.label.localeCompare(b.label)).map((right)=>{const cell=similarity.cells.find((item)=>item.left===left.label&&item.right===right.label)||similarity.cells.find((item)=>item.left===right.label&&item.right===left.label);const value=left.label===right.label?similarity.diagonalValues[left.label]?.[communityRun.graph.metric]:cell?.values[communityRun.graph.metric];return <td key={right.id}>{value?.kind==='finite'?value.value.toFixed(3):value?.kind==='negative-infinity'?'−∞':'—'}</td>;})}</tr>)}</tbody></table></div></>}
        </section>
        <section className="taxonomySectionBlock"><div className="taxonomySectionTitle"><div><span className="eyebrow">06 / {en ? 'COMMUNITY EXPLORER' : 'EXPLORADOR DE COMUNIDADES'}</span><h3>{en ? 'Communities and human interpretation' : 'Comunidades e interpretação humana'}</h3></div></div>
          <div className="taxonomyProjectList">{communityRun.communityStatistics.map((community) => <article className="taxonomyProjectCard" key={community.communityId}><div className="taxonomyProjectCardHead"><div><span className="taxonomyPill">{community.communityId}</span><h3>{community.interpretiveLabel?.label ?? (en ? 'Unlabeled mathematical cluster' : 'Agrupamento matemático sem rótulo')}</h3></div><button className="secondaryButton" onClick={() => { setSelectedCommunityId(community.communityId); setSelectedNodeId(''); }}>{en ? 'Inspect' : 'Inspecionar'}</button></div><p>{community.size} {en ? 'terms' : 'termos'} · {community.internalEdgeCount} {en ? 'internal edges' : 'arestas internas'} · {community.externalEdgeCount} {en ? 'external edges' : 'arestas externas'} · {en ? 'internal density' : 'densidade interna'} {community.density?.toFixed(4) ?? '—'}</p><p>{community.nodeIds.map((id) => communityRun.graph.nodes.find((node) => node.id === id)?.label).join(' · ')}</p><label>{en ? 'Researcher interpretation (optional)' : 'Rótulo interpretativo do pesquisador (opcional)'}<input key={`${community.communityId}-${community.interpretiveLabel?.version ?? 0}`} defaultValue={community.interpretiveLabel?.label ?? ''} onBlur={(event) => { const label = event.currentTarget.value.trim(); if (!label || label === community.interpretiveLabel?.label) return; const updated: CommunityRun = { ...communityRun, communityStatistics: communityRun.communityStatistics.map((item) => item.communityId === community.communityId ? { ...item, interpretiveLabel: { label, rationale: '', author: project.responsiblePerson || 'Researcher', updatedAt: new Date().toISOString(), version: (item.interpretiveLabel?.version ?? 0) + 1 } } : item) }; setCommunityRun(updated); void saveScientificExperiment({ id: crypto.randomUUID(), projectId: project.id, revisionId: updated.corpusRevisionId, stage: 'community', createdAt: new Date().toISOString(), config: { sourceCommunityRunId: updated.id, annotationVersion: (itemVersion(community.interpretiveLabel)) + 1, graphHash: updated.graphHash, resolution: updated.resolution, seed: updated.seed }, result: updated }).then(() => getScientificExperiments().then(setExperiments)); }}/></label>{community.nodeIds.map((nodeId) => <button key={nodeId} onClick={() => { setSelectedNodeId(nodeId); setSelectedCommunityId(community.communityId); }}>{communityRun.graph.nodes.find((node) => node.id === nodeId)?.label}</button>)}</article>)}</div>
          {selectedCommunity && <p role="status">{selectedCommunity.communityId} · {selectedCommunity.size} {en ? 'terms selected' : 'termos selecionados'}</p>}
        </section>
        <section className="taxonomySectionBlock"><div className="taxonomySectionTitle"><div><span className="eyebrow">07 / {en ? 'EXPERIMENT COMPARISON' : 'COMPARAÇÃO DE EXPERIMENTOS'}</span><h3>{en ? 'Compare saved runs' : 'Comparar execuções salvas'}</h3></div></div>
          <div className="taxonomyFormGrid">{[{ label: 'A', value: compareA, setter: setCompareA }, { label: 'B', value: compareB, setter: setCompareB }].map(({ label, value, setter }) => <label key={label}>Run {label}<select value={value} onChange={(event) => setter(event.target.value)}><option value="">—</option>{savedCommunityRuns.map((item) => <option key={item.id} value={item.id}>{new Date(item.createdAt).toLocaleString()} · {item.id.slice(0, 8)}</option>)}</select></label>)}</div>
          {comparisonA && comparisonB && <div className="taxonomyTableScroll"><table><thead><tr><th>{en ? 'Measure' : 'Indicador'}</th><th>A</th><th>B</th><th>{en ? 'Difference' : 'Diferença'}</th></tr></thead><tbody>{[['Nodes', comparisonA.networkStatistics.nodeCount, comparisonB.networkStatistics.nodeCount], ['Edges', comparisonA.networkStatistics.edgeCount, comparisonB.networkStatistics.edgeCount], ['Communities', comparisonA.communityStatistics.length, comparisonB.communityStatistics.length], ['Modularity', comparisonA.modularity ?? '—', comparisonB.modularity ?? '—'], ['Resolution', comparisonA.resolution, comparisonB.resolution], ['Seed', comparisonA.seed, comparisonB.seed]].map(([label, a, b]) => <tr key={String(label)}><td>{String(label)}</td><td>{String(a)}</td><td>{String(b)}</td><td>{typeof a === 'number' && typeof b === 'number' ? (b - a).toFixed(5) : '—'}</td></tr>)}</tbody></table><p>{en ? 'Community IDs are arbitrary and do not imply equivalence across runs.' : 'Os IDs de comunidade são arbitrários e não indicam equivalência entre execuções.'}</p></div>}
        </section>
        <section className="taxonomySectionBlock"><div className="taxonomySectionTitle"><div><span className="eyebrow">08 / {en ? 'SAVED EXPERIMENTS & EXPORT' : 'EXPERIMENTOS SALVOS E EXPORTAÇÃO'}</span><h3>{en ? 'Reopen and export' : 'Reabrir e exportar'}</h3></div></div>
          <div className="taxonomyFormGrid"><label>{en ? 'Saved community run' : 'Execução salva'}<select value={communityRunId} onChange={(event) => openSavedRun(event.target.value)}><option value="">{en ? 'Current result' : 'Resultado atual'}</option>{savedCommunityRuns.map((item) => <option key={item.id} value={item.id}>{new Date(item.createdAt).toLocaleString()} · {item.id.slice(0, 8)}</option>)}</select></label><p><strong>{en ? 'Implementation' : 'Implementação'}:</strong> {communityRun.algorithmVersion} · {communityRun.rngVersion}</p><p><strong>{en ? 'Graph hash' : 'Hash do grafo'}:</strong> <code>{communityRun.graphHash}</code></p></div>
          <div className="taxonomyActions"><button onClick={() => download('webseer-community-run.json', 'application/json', JSON.stringify(communityRun, null, 2))}>JSON</button><button onClick={exportRunTables}>{en ? 'Export CSV tables' : 'Exportar tabelas CSV'}</button><button onClick={exportGraphml}>GraphML</button></div>
        </section>
        <section className="taxonomySectionBlock"><div className="taxonomySectionTitle"><div><span className="eyebrow">EVIDENCE / {en ? 'TEXTUAL PROVENANCE' : 'RASTREABILIDADE TEXTUAL'}</span><h3>{en ? 'Source evidence' : 'Evidências de origem'}</h3></div></div>
          {selectedEdge ? <><p>{communityRun.graph.nodes.find((node) => node.id === selectedEdge.source)?.label} × {communityRun.graph.nodes.find((node) => node.id === selectedEdge.target)?.label} · {METRIC_REGISTRY[selectedEdge.similarityMetric].name}={selectedEdge.weight.toPrecision(6)} · {en ? 'co-occurrence' : 'coocorrência'}={selectedEdge.cooccurrence}</p>{selectedEdge.evidenceReference.pairEvidence.map((item) => <article key={item.unitId}><p>{en ? 'Unit' : 'Unidade'}: {item.unitId}</p><p>{en ? 'Responses with both terms' : 'Respostas com ambos os termos'}: {item.bothResponseRecordIds.map((id) => revision?.records.find((record) => record.id === id)?.originalText ?? id).join(' / ') || '—'}</p>{item.bothResponseRecordIds.length === 0 && <p>{en ? 'Both terms occur in the aggregate unit but not in the same response.' : 'Os termos aparecem na unidade agregada, mas não na mesma resposta.'}</p>}</article>)}</> : selectedNode ? <><p><strong>{selectedNode.label}</strong> · {en ? 'community' : 'comunidade'} {communityRun.partition[selectedNode.id]} · {en ? 'absolute frequency' : 'frequência absoluta'} {selectedNode.absoluteFrequency} · {en ? 'document frequency' : 'frequência documental'} {selectedNode.documentFrequency}</p>{preprocessing?.tokens.filter((token) => token.term === selectedNode.label).slice(0, 30).map((token, index) => <article key={`${token.responseRecordId}-${index}`}><p>{token.responseRecordId}</p><p>{revision?.records.find((record) => record.id === token.responseRecordId)?.originalText ?? '—'}</p></article>)}</> : <p>{en ? 'Select a node or edge to inspect source records.' : 'Selecione um nó ou aresta para inspecionar os registros de origem.'}</p>}
        </section>
      </>}
      {communityRun && !currentResult && <p className="taxonomyCallout">{en ? 'The graph configuration changed. This saved partition is historical; run Louvain again to update the result.' : 'A configuração do grafo mudou. Esta partição salva é histórica; execute Louvain novamente para atualizar o resultado.'}</p>}
    </>}
  </section>;
}

function itemVersion(value: CommunityRun['communityStatistics'][number]['interpretiveLabel']) { return value?.version ?? 0; }
function CommunityHeader({ en }: { en: boolean }) { return <div className="taxonomyPageHeading"><span className="eyebrow">06 / {en ? 'COMMUNITY DETECTION · NETWORK SCIENCE' : 'DETECÇÃO DE COMUNIDADES · CIÊNCIA DE REDES'}</span><h2>{en ? 'Community Detection' : 'Detecção de comunidades'}</h2><p>{en ? 'Build a weighted lexical network from a saved similarity matrix, then run Louvain before visualizing the partition.' : 'Construa uma rede lexical ponderada a partir de uma matriz salva e execute Louvain antes de visualizar a partição.'}</p></div>; }
