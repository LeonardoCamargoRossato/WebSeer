import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'vite';
const vite=await createServer({server:{middlewareMode:true},appType:'custom'});
const {buildCorpusRevision}=await vite.ssrLoadModule('/src/features/taxonomy/buildCorpus.ts');
const {decodeText,parseCsv,parseXlsx}=await vite.ssrLoadModule('/src/features/taxonomy/importers.ts');
const {createProjectPackage,parseProjectPackage}=await vite.ssrLoadModule('/src/features/taxonomy/projectPackage.ts');
const {processCorpus,tokenize,DEFAULT_PREPROCESSING_CONFIG}=await vite.ssrLoadModule('/src/features/taxonomy/preprocessing.ts');
const {buildSimilarity,correlation,exportCsv}=await vite.ssrLoadModule('/src/features/taxonomy/similarity.ts');

const text=(name,content,type='text/csv')=>new File([content],name,{type});
const csv=parseCsv('respondent_id,response_id,question_a,question_b\n001,r1,"Line one\nLine two",yes\n002,r2,,no\n');
assert.deepEqual(csv.headers,['respondent_id','response_id','question_a','question_b']);
const smallCsv=parseCsv('respondent_id,text\nR1,Uma frase.\n');assert.ok(!smallCsv.diagnostics.some(item=>item.severity==='error'),'small valid CSV with trailing newline must not be blocked');
assert.equal(csv.rows[0][2],'Line one\nLine two');
assert.equal(csv.rows[0][0],'001','CSV identifiers retain leading zeroes');
assert.equal(decodeText(new Uint8Array([0xff,0xfe,0x41,0x00]).buffer),'A');
assert.ok(parseCsv('text,text\na,b').diagnostics.some(item=>item.code==='duplicate-header'));

const original=text('responses.csv','source');const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await original.arrayBuffer())),byte=>byte.toString(16).padStart(2,'0')).join('');
const artifact={id:'artifact-a',fileName:'responses.csv',mimeType:'text/csv',format:'csv',sizeBytes:original.size,sha256,original};
const revision=buildCorpusRevision({id:'revision-a',projectId:'project-a',revisionNumber:1,name:'Pilot',sourceArtifact:artifact,table:csv,fieldMapping:{respondentId:'respondent_id',responseId:'response_id',responseColumns:['question_a','question_b']},unitConfiguration:{segmentationUnit:'response',cooccurrenceUnit:'response',samplingUnit:'respondent',inferenceUnit:'respondent'},now:'2026-01-01T00:00:00.000Z'});
assert.equal(revision.records.length,3);
assert.equal(revision.records[0].questionText,'question_a');
assert.equal(revision.records[0].source[0].rowNumber,2);
assert.equal(revision.records[0].source[0].columnHeader,'question_a');
assert.equal(revision.records[1].originalText,'yes');
assert.equal(revision.respondentCount,2);
assert.equal(revision.analysisUnits.length,3);assert.equal(revision.unitConfiguration.cooccurrenceUnit,'response');
assert.ok(revision.records.every(record=>record.id!=='001'&&/^[0-9a-f-]{36}$/iu.test(record.id)),'generated record IDs are independent UUIDs, not respondent identifiers');
const respondentRevision=buildCorpusRevision({id:'revision-c',projectId:'project-a',revisionNumber:3,name:'Respondents',sourceArtifact:artifact,table:{sheetName:'CSV',headers:['respondent','text'],rows:[['R1','first'],['R1','second']],diagnostics:[]},fieldMapping:{respondentId:'respondent',responseColumns:['text']},unitConfiguration:{segmentationUnit:'respondent',cooccurrenceUnit:'response',samplingUnit:'respondent',inferenceUnit:'respondent'}});
const respondentUnit=respondentRevision.analysisUnits[0];assert.deepEqual(respondentUnit.segments.map(segment=>[segment.startOffset,segment.endOffset]),[[0,5],[6,12]]);
for(const segment of respondentUnit.segments)assert.equal(respondentUnit.text.slice(segment.startOffset,segment.endOffset),segment.text);

const sentenceRevision=buildCorpusRevision({id:'revision-b',projectId:'project-a',revisionNumber:2,name:'Text',sourceArtifact:artifact,table:{sheetName:'CSV',headers:['text'],rows:[[' One. Two! ']],diagnostics:[]},fieldMapping:{responseColumns:['text']},unitConfiguration:{segmentationUnit:'sentence',cooccurrenceUnit:'response',samplingUnit:'document',inferenceUnit:'document'}});
assert.deepEqual(sentenceRevision.analysisUnits.map(unit=>unit.text),['One.','Two!']);
for(const unit of sentenceRevision.analysisUnits){const segment=unit.segments[0];assert.equal(segment.text,' One. Two! '.slice(segment.startOffset,segment.endOffset))}

const xlsx=await parseXlsx(await readFile(new URL('./fixtures/taxonomy.xlsx',import.meta.url)));assert.equal(xlsx.sheets[0].sheetName,'Data');assert.equal(xlsx.sheets[0].rows[0][0],'0001');

const project={id:'project-a',title:'Research',description:'',researchQuestion:'',researchArea:'',language:'pt-BR',responsiblePerson:'',status:'active',corpusRevisionIds:[revision.id],experimentIds:[],taxonomyVersionIds:[],codebookVersionIds:[],codingSessionIds:[],reportIds:[],createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'};
const prepUnitId=revision.analysisUnits[0].id,prepRecordId=revision.records[0].id;const preprocessingExperiment={id:'preprocessing-a',projectId:project.id,revisionId:revision.id,stage:'preprocessing',createdAt:'2026-01-01T00:00:00.000Z',config:{},result:{unitIds:[prepUnitId],tokens:[{term:'alpha',unitId:prepUnitId,responseRecordId:prepRecordId}],frequencies:[]}};const experiment={id:'experiment-a',projectId:project.id,revisionId:revision.id,stage:'similarity',createdAt:'2026-01-01T00:00:00.000Z',config:{metric:'jaccard',preprocessingRunId:preprocessingExperiment.id},result:{terms:['alpha','beta'],unitCount:1,matrix:[[1,1],[1,1]],cells:[{left:'alpha',right:'beta',value:.5,evidenceUnitIds:[prepUnitId],evidenceResponseRecordIds:[prepRecordId],pairEvidence:[{unitId:prepUnitId,sourceResponseRecordIds:[prepRecordId],leftResponseRecordIds:[prepRecordId],rightResponseRecordIds:[prepRecordId],bothResponseRecordIds:[prepRecordId]}]}]}};const packageValue=await createProjectPackage(project,[revision],[preprocessingExperiment,experiment]);
const packageFile=text('project.webseer.json',JSON.stringify(packageValue),'application/json');
const imported=await parseProjectPackage(packageFile);
assert.notEqual(imported.project.id,project.id);assert.equal(imported.revisions[0].projectId,imported.project.id);assert.equal(imported.experiments.length,2);assert.ok(imported.experiments.every(item=>item.projectId===imported.project.id&&item.revisionId===imported.revisions[0].id));const importedPrep=imported.experiments.find(item=>item.stage==='preprocessing'),importedSimilarity=imported.experiments.find(item=>item.stage==='similarity');assert.notEqual(importedPrep.id,preprocessingExperiment.id);assert.equal(importedSimilarity.config.preprocessingRunId,importedPrep.id);const importedUnit=importedPrep.result.unitIds[0],importedRecord=imported.revisions[0].records[0].id;assert.equal(importedPrep.result.tokens[0].unitId,importedUnit);assert.equal(importedPrep.result.tokens[0].responseRecordId,importedRecord);assert.equal(importedSimilarity.result.cells[0].pairEvidence[0].unitId,importedUnit);assert.equal(importedSimilarity.result.cells[0].pairEvidence[0].bothResponseRecordIds[0],importedRecord);
assert.equal(imported.revisions[0].sourceArtifact.sha256,revision.sourceArtifact.sha256);
const importedIds=new Set(imported.revisions[0].records.map(record=>record.id));
assert.ok(imported.revisions[0].analysisUnits.every(unit=>unit.sourceRecordIds.every(id=>importedIds.has(id))));
assert.ok(imported.revisions[0].analysisUnits.every(unit=>unit.segments.every(segment=>importedIds.has(segment.responseRecordId))));
assert.equal(packageValue.formatVersion,2);
const v2Tamper=structuredClone(packageValue);v2Tamper.experiments.find(item=>item.stage==='similarity').result.cells[0].value=.9;await assert.rejects(()=>parseProjectPackage(text('derived-tampered.json',JSON.stringify(v2Tamper),'application/json')),/integridade/i);
const v1Source=structuredClone(packageValue);delete v1Source.integrity;v1Source.formatVersion=1;const v1={format:v1Source.format,formatVersion:1,exportedAt:v1Source.exportedAt,project:v1Source.project,corpusRevisions:v1Source.corpusRevisions};assert.equal((await parseProjectPackage(text('legacy-v1.json',JSON.stringify(v1),'application/json'))).revisions.length,1);
const synthetic={...revision,respondentCount:2,records:[{...revision.records[0],id:'u1',responseId:'u1',documentId:'d1',respondentId:'r1',originalText:'alpha beta'},{...revision.records[1],id:'u2',responseId:'u2',documentId:'d2',respondentId:'r2',originalText:'alpha gamma'},{...revision.records[2],id:'u3',responseId:'u3',documentId:'d3',respondentId:'r3',originalText:'alpha beta gamma'},{...revision.records[2],id:'u4',responseId:'u4',documentId:'d4',respondentId:undefined,originalText:'delta'}],analysisUnits:[]};
const prep=processCorpus(synthetic);assert.deepEqual(prep.frequencies.slice(0,3).map(row=>row.term),['alpha','beta','gamma']);assert.equal(prep.frequencies.find(row=>row.term==='alpha').documentFrequency,3);assert.equal(prep.frequencies.find(row=>row.term==='beta').percentUnits,50);
assert.deepEqual(tokenize('ação café co-operate don’t 42').map(token=>token.term),['ação','café','co-operate','don’t','42']);const offsets=tokenize('café');assert.equal('café'.slice(offsets[0].startOffset,offsets[0].endOffset),'café');
const boundaries=processCorpus({...synthetic,records:[{...synthetic.records[0],id:'r1',originalText:'alpha beta'},{...synthetic.records[0],id:'r2',originalText:'gamma'}]}, {...DEFAULT_PREPROCESSING_CONFIG,ngramSizes:[2]},'respondent');assert.ok(!boundaries.tokens.some(token=>token.term==='beta gamma'),'n-grams do not cross responses');
const similarity=buildSimilarity([{unitId:'u1',terms:['alpha','beta']},{unitId:'u2',terms:['alpha','gamma']},{unitId:'u3',terms:['alpha','beta','gamma']},{unitId:'u4',terms:['delta']}]);const alphaBeta=similarity.cells.find(cell=>cell.left==='alpha'&&cell.right==='beta');assert.equal(alphaBeta.cooccurrence,2);assert.equal(alphaBeta.values.jaccard.value,2/3);assert.equal(alphaBeta.values.cosine.value,2/Math.sqrt(6));assert.equal(alphaBeta.values.dice.value,4/5);assert.equal(alphaBeta.values.associationStrength.value,2*4/(3*2));assert.equal(alphaBeta.values.pmi.value,Math.log2(4/3));assert.equal(alphaBeta.values.npmi.value,Math.log2(4/3)/-Math.log2(.5));assert.equal(alphaBeta.values.positivePmi.value,Math.log2(4/3));assert.ok(similarity.cells.find(cell=>cell.left==='alpha'&&cell.right==='delta').values.pmi.kind==='negative-infinity');assert.equal(similarity.cells.find(cell=>cell.left==='alpha'&&cell.right==='delta').values.npmi.value,-1);assert.ok(similarity.cells.find(cell=>cell.left==='alpha'&&cell.right==='beta').values.npmi.kind==='finite');assert.equal(correlation(similarity.cells,'jaccard','cosine').n,6);assert.match(exportCsv([{term:'=1+1'}]),/"'=1\+1"/);
const countMatrix=buildSimilarity([{unitId:'a',terms:['x','x','y']},{unitId:'b',terms:['x','y','y']}],'count');assert.equal(countMatrix.cells[0].cooccurrence,2);
const withEmpty=buildSimilarity([{unitId:'u1',terms:['alpha','beta'],responseRecordIds:['r1']},{unitId:'u2',terms:['alpha','gamma'],responseRecordIds:['r2']},{unitId:'u3',terms:['alpha','beta','gamma'],responseRecordIds:['r3']},{unitId:'u4',terms:['delta'],responseRecordIds:['r4']},{unitId:'u5',terms:[]}]);const emptyAware=withEmpty.cells.find(cell=>cell.left==='alpha'&&cell.right==='beta');assert.equal(withEmpty.unitCount,5);assert.equal(emptyAware.values.associationStrength.value,5*2/(3*2));assert.deepEqual(emptyAware.evidenceUnitIds,['u1','u3']);assert.deepEqual(emptyAware.evidenceResponseRecordIds,['r1','r3']);
const tampered={...packageValue,corpusRevisions:[{...packageValue.corpusRevisions[0],sourceArtifact:{...packageValue.corpusRevisions[0].sourceArtifact,originalBase64:'cGFydGVk'}}]};
await assert.rejects(()=>parseProjectPackage(text('tampered.webseer.json',JSON.stringify(tampered),'application/json')),/integridade/i);
console.log('PASS: import provenance, unicode tokenization, preprocessing metrics, seven similarity formulas, metric policies, v1/v2 package integrity, and remapped evidence.');
await vite.close();
