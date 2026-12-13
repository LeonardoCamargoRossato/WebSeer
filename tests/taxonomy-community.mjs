import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { buildSimilarity, selectVocabulary } = await vite.ssrLoadModule('/src/features/taxonomy/similarity.ts');
  const { calculateSimilarityFromPreprocessing, buildIncidenceUnits } = await vite.ssrLoadModule('/src/features/taxonomy/pipeline.ts');
  const { buildGraphArtifact, validateGraphArtifact } = await vite.ssrLoadModule('/src/features/taxonomy/graph/graphBuilder.ts');
  const { calculateCommunityConnectionMatrix, calculateNetworkStatistics, calculateNodeStatistics } = await vite.ssrLoadModule('/src/features/taxonomy/graph/metrics.ts');
  const { calculateModularity, calculateModularityByPairs } = await vite.ssrLoadModule('/src/features/taxonomy/community/modularity.ts');
  const { runLouvain, seededRandom } = await vite.ssrLoadModule('/src/features/taxonomy/community/louvainAdapter.ts');

  const binary = buildSimilarity([
    { unitId: 'u1', terms: ['alpha', 'beta', 'alpha'], responseRecordIds: ['r1'], termResponseRecordIds: { alpha: ['r1'], beta: ['r1'] } },
    { unitId: 'u2', terms: ['alpha'], responseRecordIds: ['r2'] },
    { unitId: 'u3', terms: ['beta'], responseRecordIds: ['r3'] },
    { unitId: 'u4', terms: [] },
  ], 'binary');
  const pair = binary.cells.find((cell) => cell.left === 'alpha' && cell.right === 'beta');
  assert.equal(pair.cooccurrence, 1);
  assert.equal(pair.values.jaccard.value, 1 / 3);
  assert.equal(pair.values.dice.value, 0.5);
  assert.equal(pair.values.cosine.value, 0.5);
  assert.equal(pair.values.associationStrength.value, 1);
  assert.equal(pair.pairEvidence[0].bothResponseRecordIds.length, 1);
  assert.equal(binary.diagonalValues.alpha.jaccard.value, 1);
  assert.equal(binary.diagonalValues.alpha.associationStrength.value, 2);
  assert.equal(binary.unitCount, 4, 'empty analysis units remain in the denominator');
  const count = buildSimilarity([{ unitId: 'u1', terms: ['x', 'x', 'y'] }, { unitId: 'u2', terms: ['x', 'y', 'y'] }], 'count');
  assert.equal(count.cells[0].cooccurrence, 2, 'binary co-occurrence remains distinct from token-count cosine');
  assert.equal(count.cells[0].values.cosine.value, 4 / 5);

  const vocab = selectVocabulary([{ term: 'z', absolute: 3, documentFrequency: 2 }, { term: 'a', absolute: 3, documentFrequency: 1 }, { term: 'b', absolute: 1, documentFrequency: 1 }], { strategy: 'top-absolute', limit: 1, minimumFrequency: 1, includedTerms: ['b'], excludedTerms: [] });
  assert.deepEqual(vocab.terms, ['a', 'b']);
  assert.deepEqual(vocab.tieAtCutoff, ['a', 'z']);
  const prep = { unitIds: ['u1', 'u2', 'u3'], tokens: [{ term: 'a', unitId: 'u1', responseRecordId: 'r1' }, { term: 'b', unitId: 'u1', responseRecordId: 'r1' }, { term: 'a', unitId: 'u2', responseRecordId: 'r2' }, { term: 'b', unitId: 'u3', responseRecordId: 'r3' }], frequencies: [{ term: 'a', absolute: 2, documentFrequency: 2 }, { term: 'b', absolute: 2, documentFrequency: 2 }] };
  assert.equal(buildIncidenceUnits(prep).length, 3);
  assert.equal(calculateSimilarityFromPreprocessing(prep, { strategy: 'custom', limit: 10, minimumFrequency: 1, includedTerms: ['a', 'b'], excludedTerms: [] }, 'binary').similarity.unitCount, 3);

  const metricCells = [
    { left: 'a', right: 'b', cooccurrence: 5, evidenceUnitIds: ['u1'], evidenceResponseRecordIds: ['r1'], pairEvidence: [{ unitId: 'u1', sourceResponseRecordIds: ['r1'], leftResponseRecordIds: ['r1'], rightResponseRecordIds: ['r1'], bothResponseRecordIds: ['r1'] }], values: { jaccard: { kind: 'finite', value: 0.8 } } },
    { left: 'c', right: 'd', cooccurrence: 4, evidenceUnitIds: ['u2'], evidenceResponseRecordIds: ['r2'], pairEvidence: [], values: { jaccard: { kind: 'finite', value: 0.8 } } },
  ];
  const similarity = { terms: ['a', 'b', 'c', 'd'], unitCount: 10, incidenceMode: 'binary', matrix: [], diagonalValues: {}, cells: metricCells };
  const graph = await buildGraphArtifact({ projectId: 'p', corpusRevisionId: 'rev', preprocessingRunId: 'prep', similarityRunId: 'sim', vocabularyHash: 'v', metric: 'jaccard', similarity, frequencies: similarity.terms.map((term) => ({ term, absolute: 5, documentFrequency: 3, respondentFrequency: 2 })), cooccurrenceUnit: 'response', similarityVersion: 'test/1', configuration: { keepIsolatedNodes: true } });
  assert.deepEqual(validateGraphArtifact(graph), []);
  const stats = calculateNetworkStatistics(graph);
  assert.equal(stats.nodeCount, 4); assert.equal(stats.edgeCount, 2); assert.equal(stats.componentCount, 2); assert.equal(stats.isolatedNodeCount, 0);
  const nodeStats = calculateNodeStatistics(graph); assert.ok(nodeStats.every((node) => Number.isFinite(node.betweenness)));
  const partition = Object.fromEntries(graph.nodes.map((node) => [node.id, node.label === 'a' || node.label === 'b' ? 'left' : 'right']));
  assert.ok(Math.abs(calculateModularity(graph, partition) - 0.5) < 1e-12);
  assert.ok(Math.abs(calculateModularityByPairs(graph, partition) - 0.5) < 1e-12);
  const runA = runLouvain(graph, { resolution: 1, seed: 42 }); const runB = runLouvain(graph, { resolution: 1, seed: 42 });
  assert.deepEqual(runA.partition, runB.partition); assert.ok(Math.abs(runA.modularity - 0.5) < 1e-12); assert.ok(runA.algorithmVersion.includes('2.0.2'));
  const connectionMatrix = calculateCommunityConnectionMatrix(graph, partition); assert.equal(connectionMatrix.find((item) => item.sourceCommunityId === 'left' && item.targetCommunityId === 'right').edgeCount, 0); assert.equal(connectionMatrix.length, 4);
  const randomA = seededRandom(9); const randomB = seededRandom(9); assert.deepEqual([randomA(), randomA(), randomA()], [randomB(), randomB(), randomB()]);
  assert.throws(() => runLouvain(graph, { resolution: 0, seed: 1 }), /resolução/);
  assert.throws(() => runLouvain(graph, { resolution: 1, seed: 1.5 }), /semente/);
  assert.ok(validateGraphArtifact({ nodes: graph.nodes, edges: [{ ...graph.edges[0], weight: 0 }] }).some((error) => error.includes('non-positive')));
  const fixtureGraph = async (terms, pairs) => buildGraphArtifact({ projectId: 'fixture', corpusRevisionId: 'fixture-rev', preprocessingRunId: 'fixture-prep', similarityRunId: 'fixture-sim', vocabularyHash: 'fixture-vocab', metric: 'jaccard', similarity: { terms, unitCount: 1, incidenceMode: 'binary', matrix: [], diagonalValues: {}, cells: pairs.map(([left, right, weight]) => ({ left, right, cooccurrence: 1, evidenceUnitIds: [], evidenceResponseRecordIds: [], pairEvidence: [], values: { jaccard: { kind: 'finite', value: weight } } })) }, frequencies: terms.map((term) => ({ term, absolute: 1, documentFrequency: 1, respondentFrequency: null })), cooccurrenceUnit: 'synthetic', similarityVersion: 'fixture/1' });
  const emptyGraph = await fixtureGraph([], []); assert.equal(runLouvain(emptyGraph, { resolution: 1, seed: 1 }).modularity, null);
  const singletonGraph = await fixtureGraph(['only'], []); const singletonRun = runLouvain(singletonGraph, { resolution: 1, seed: 1 }); assert.equal(Object.keys(singletonRun.partition).length, 1); assert.equal(singletonRun.communityStatistics[0].size, 1);
  const fixtureA = await fixtureGraph(['A', 'B', 'C', 'D', 'E', 'F'], [['A','B',1],['A','C',1],['B','C',1],['D','E',1],['D','F',1],['E','F',1],['C','D',1]]);
  const statsA = calculateNetworkStatistics(fixtureA); assert.equal(statsA.nodeCount, 6); assert.equal(statsA.edgeCount, 7); assert.equal(statsA.componentCount, 1); assert.ok(Math.abs(statsA.density - 7 / 15) < 1e-12); assert.ok(Math.abs(statsA.averageDegree - 14 / 6) < 1e-12);
  const partitionA = { 'term:A':'left','term:B':'left','term:C':'left','term:D':'right','term:E':'right','term:F':'right' }; assert.ok(Math.abs(calculateModularity(fixtureA, partitionA) - 5 / 14) < 1e-12);
  const detectedA = runLouvain(fixtureA, { resolution: 1, seed: 42 }); assert.equal(Object.keys(detectedA.partition).length, 6); assert.ok(detectedA.communityStatistics.reduce((sum, item) => sum + item.size, 0) === 6);
  const fixtureB = await fixtureGraph(['A','B','C','D'], [['A','B',2],['C','D',1]]); const statsB = calculateNetworkStatistics(fixtureB); assert.equal(statsB.edgeCount, 2); assert.equal(statsB.componentCount, 2); assert.equal(statsB.totalWeight, 3);
  const partitionB = { 'term:A':'left','term:B':'left','term:C':'right','term:D':'right' }; assert.ok(Math.abs(calculateModularity(fixtureB, partitionB) - 4 / 9) < 1e-12);
  assert.throws(() => calculateSimilarityFromPreprocessing(prep, { strategy: 'custom', limit: 10, minimumFrequency: 1, includedTerms: ['a'], excludedTerms: [] }, 'binary'), /two terms/);
  const tieGraph = await fixtureGraph(['A','B','C'], [['A','B',1],['A','C',1],['B','C',1]]); const topK = await buildGraphArtifact({ projectId:'p',corpusRevisionId:'r',preprocessingRunId:'pr',similarityRunId:'s',vocabularyHash:'v',metric:'jaccard',similarity:{terms:['A','B','C'],unitCount:2,incidenceMode:'binary',matrix:[],diagonalValues:{},cells:[['A','B'],['A','C'],['B','C']].map(([left,right])=>({left,right,cooccurrence:1,evidenceUnitIds:[],evidenceResponseRecordIds:[],pairEvidence:[],values:{jaccard:{kind:'finite',value:.5}}}))},frequencies:[],cooccurrenceUnit:'response',similarityVersion:'test',configuration:{topKNeighbors:1,symmetrization:'union'}}); assert.equal(topK.diagnostics.topKTieBoundaryNodeIds.length,3); assert.ok(calculateNetworkStatistics(topK).averageDegree > 1);
  const negative = { ...similarity, cells: [{ ...metricCells[0], values: { jaccard: { kind: 'finite', value: -0.2 } } }] }; const positiveOnly = await buildGraphArtifact({ projectId:'p',corpusRevisionId:'r',preprocessingRunId:'pr',similarityRunId:'s',vocabularyHash:'v',metric:'jaccard',similarity:negative,frequencies:[],cooccurrenceUnit:'response',similarityVersion:'test' }); assert.equal(positiveOnly.diagnostics.excludedBelowThreshold,1); await assert.rejects(()=>buildGraphArtifact({ projectId:'p',corpusRevisionId:'r',preprocessingRunId:'pr',similarityRunId:'s',vocabularyHash:'v',metric:'jaccard',similarity:negative,frequencies:[],cooccurrenceUnit:'response',similarityVersion:'test',configuration:{negativeWeightPolicy:'block'}}),/negativos/);
  console.log('PASS: C0 similarity/vocabulary/evidence; graph construction; weighted metrics/modularity; seeded Louvain.');
} finally { await vite.close(); }
