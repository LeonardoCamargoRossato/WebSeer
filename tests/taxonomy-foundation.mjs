import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'vite';
const vite=await createServer({server:{middlewareMode:true},appType:'custom'});
const {buildCorpusRevision}=await vite.ssrLoadModule('/src/features/taxonomy/buildCorpus.ts');
const {decodeText,parseCsv,parseXlsx}=await vite.ssrLoadModule('/src/features/taxonomy/importers.ts');
const {createProjectPackage,parseProjectPackage}=await vite.ssrLoadModule('/src/features/taxonomy/projectPackage.ts');

const text=(name,content,type='text/csv')=>new File([content],name,{type});
const csv=parseCsv('respondent_id,response_id,question_a,question_b\n001,r1,"Line one\nLine two",yes\n002,r2,,no\n');
assert.deepEqual(csv.headers,['respondent_id','response_id','question_a','question_b']);
assert.equal(csv.rows[0][2],'Line one\nLine two');
assert.equal(csv.rows[0][0],'001','CSV identifiers retain leading zeroes');
assert.equal(decodeText(new Uint8Array([0xff,0xfe,0x41,0x00]).buffer),'A');
assert.ok(parseCsv('text,text\na,b').diagnostics.some(item=>item.code==='duplicate-header'));

const original=text('responses.csv','source');const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await original.arrayBuffer())),byte=>byte.toString(16).padStart(2,'0')).join('');
const artifact={id:'artifact-a',fileName:'responses.csv',mimeType:'text/csv',format:'csv',sizeBytes:original.size,sha256,original};
const revision=buildCorpusRevision({id:'revision-a',projectId:'project-a',revisionNumber:1,name:'Pilot',sourceArtifact:artifact,table:csv,fieldMapping:{respondentId:'respondent_id',responseId:'response_id',responseColumns:['question_a','question_b']},unitConfiguration:{segmentationUnit:'response',samplingUnit:'respondent',inferenceUnit:'respondent'},now:'2026-01-01T00:00:00.000Z'});
assert.equal(revision.records.length,3);
assert.equal(revision.records[0].questionText,'question_a');
assert.equal(revision.records[0].source[0].rowNumber,2);
assert.equal(revision.records[0].source[0].columnHeader,'question_a');
assert.equal(revision.records[1].originalText,'yes');
assert.equal(revision.respondentCount,2);
assert.equal(revision.analysisUnits.length,3);
assert.ok(!revision.records.some(record=>record.id.includes('001')),'generated record IDs do not encode respondent IDs');
const respondentRevision=buildCorpusRevision({id:'revision-c',projectId:'project-a',revisionNumber:3,name:'Respondents',sourceArtifact:artifact,table:{sheetName:'CSV',headers:['respondent','text'],rows:[['R1','first'],['R1','second']],diagnostics:[]},fieldMapping:{respondentId:'respondent',responseColumns:['text']},unitConfiguration:{segmentationUnit:'respondent',samplingUnit:'respondent',inferenceUnit:'respondent'}});
const respondentUnit=respondentRevision.analysisUnits[0];assert.deepEqual(respondentUnit.segments.map(segment=>[segment.startOffset,segment.endOffset]),[[0,5],[6,12]]);
for(const segment of respondentUnit.segments)assert.equal(respondentUnit.text.slice(segment.startOffset,segment.endOffset),segment.text);

const sentenceRevision=buildCorpusRevision({id:'revision-b',projectId:'project-a',revisionNumber:2,name:'Text',sourceArtifact:artifact,table:{sheetName:'CSV',headers:['text'],rows:[[' One. Two! ']],diagnostics:[]},fieldMapping:{responseColumns:['text']},unitConfiguration:{segmentationUnit:'sentence',samplingUnit:'document',inferenceUnit:'document'}});
assert.deepEqual(sentenceRevision.analysisUnits.map(unit=>unit.text),['One.','Two!']);
for(const unit of sentenceRevision.analysisUnits){const segment=unit.segments[0];assert.equal(segment.text,' One. Two! '.slice(segment.startOffset,segment.endOffset))}

const xlsx=await parseXlsx(await readFile(new URL('./fixtures/taxonomy.xlsx',import.meta.url)));assert.equal(xlsx.sheets[0].sheetName,'Data');assert.equal(xlsx.sheets[0].rows[0][0],'0001');

const project={id:'project-a',title:'Research',description:'',researchQuestion:'',researchArea:'',language:'pt-BR',responsiblePerson:'',status:'active',corpusRevisionIds:[revision.id],experimentIds:[],taxonomyVersionIds:[],codebookVersionIds:[],codingSessionIds:[],reportIds:[],createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'};
const packageValue=await createProjectPackage(project,[revision]);
const packageFile=text('project.webseer.json',JSON.stringify(packageValue),'application/json');
const imported=await parseProjectPackage(packageFile);
assert.notEqual(imported.project.id,project.id);assert.equal(imported.revisions[0].projectId,imported.project.id);
assert.equal(imported.revisions[0].sourceArtifact.sha256,revision.sourceArtifact.sha256);
const importedIds=new Set(imported.revisions[0].records.map(record=>record.id));
assert.ok(imported.revisions[0].analysisUnits.every(unit=>unit.sourceRecordIds.every(id=>importedIds.has(id))));
assert.ok(imported.revisions[0].analysisUnits.every(unit=>unit.segments.every(segment=>importedIds.has(segment.responseRecordId))));
const tampered={...packageValue,corpusRevisions:[{...packageValue.corpusRevisions[0],sourceArtifact:{...packageValue.corpusRevisions[0].sourceArtifact,originalBase64:'cGFydGVk'}}]};
await assert.rejects(()=>parseProjectPackage(text('tampered.webseer.json',JSON.stringify(tampered),'application/json')),/integridade/i);
console.log('PASS: CSV/encoding, XLSX display values, wide-format provenance, sentence offsets, respondent privacy, and checksummed project package round-trip.');
await vite.close();
