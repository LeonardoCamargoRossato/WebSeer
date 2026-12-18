import {hashBlob} from '../../storage/blobDigest';
import type {CorpusRevision,ScientificProject,SourceArtifact} from './models';
import type {ScientificExperiment} from './storage';
import type {TaxonomyRecord,TaxonomyCategoryRecord,CodebookRecord,CodingSessionRecord,CodingJudgmentRecord,ConsensusDecisionRecord,CodingSegmentEvidenceRecord} from './builder/types';
import {MAX_IMPORT_FILE_BYTES} from './importers';

const FORMAT='webseer-scientific-project';
const MAX_PACKAGE_BYTES=100*1024*1024;
interface EncodedRevision extends Omit<CorpusRevision,'sourceArtifact'>{sourceArtifact:Omit<SourceArtifact,'original'>&{originalBase64:string}}
export interface ScientificResearchArtifacts {taxonomies:TaxonomyRecord[];categories:TaxonomyCategoryRecord[];codebooks:CodebookRecord[];codingSessions:CodingSessionRecord[];judgments:CodingJudgmentRecord[];consensus:ConsensusDecisionRecord[];codingEvidence:CodingSegmentEvidenceRecord[]}
const EMPTY_ARTIFACTS:ScientificResearchArtifacts={taxonomies:[],categories:[],codebooks:[],codingSessions:[],judgments:[],consensus:[],codingEvidence:[]};
export interface ScientificProjectPackage {format:typeof FORMAT;formatVersion:3;exportedAt:string;project:ScientificProject;corpusRevisions:EncodedRevision[];experiments:ScientificExperiment[];researchArtifacts:ScientificResearchArtifacts;integrity:Record<string,string>}
export interface LegacyScientificProjectPackage {format:typeof FORMAT;formatVersion:1;exportedAt:string;project:ScientificProject;corpusRevisions:EncodedRevision[]}

function bytesToBase64(bytes:Uint8Array){let binary='';for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,offset+0x8000));return btoa(binary)}
function base64ToBytes(value:string){const binary=atob(value);return Uint8Array.from(binary,char=>char.charCodeAt(0))}

export async function createProjectPackage(project:ScientificProject,revisions:CorpusRevision[],experiments:ScientificExperiment[]=[],researchArtifacts:ScientificResearchArtifacts=EMPTY_ARTIFACTS):Promise<ScientificProjectPackage>{
  const corpusRevisions:EncodedRevision[]=[];
  for(const revision of revisions){const {original,...artifact}=revision.sourceArtifact;const bytes=new Uint8Array(await original.arrayBuffer());corpusRevisions.push({...revision,sourceArtifact:{...artifact,originalBase64:bytesToBase64(bytes)}})}
  const projectExperiments=experiments.filter(experiment=>experiment.projectId===project.id);const artifacts:ScientificResearchArtifacts={taxonomies:researchArtifacts.taxonomies.filter(item=>item.projectId===project.id),categories:researchArtifacts.categories.filter(item=>researchArtifacts.taxonomies.some(tax=>tax.id===item.taxonomyId&&tax.projectId===project.id)),codebooks:researchArtifacts.codebooks.filter(item=>researchArtifacts.taxonomies.some(tax=>tax.id===item.taxonomyId&&tax.projectId===project.id)),codingSessions:researchArtifacts.codingSessions.filter(item=>item.projectId===project.id),judgments:researchArtifacts.judgments.filter(item=>researchArtifacts.codingSessions.some(session=>session.id===item.sessionId&&session.projectId===project.id)),consensus:researchArtifacts.consensus.filter(item=>researchArtifacts.codingSessions.some(session=>session.id===item.sessionId&&session.projectId===project.id)),codingEvidence:researchArtifacts.codingEvidence.filter(item=>researchArtifacts.codingSessions.some(session=>session.projectId===project.id&&session.unitIds.includes(item.unitId)))};const integrity:Record<string,string>={};for(const revision of corpusRevisions)integrity[`revision:${revision.id}`]=await digestCanonical({...revision,sourceArtifact:{...revision.sourceArtifact,originalBase64:undefined}});for(const experiment of projectExperiments)integrity[`experiment:${experiment.id}`]=await digestCanonical(experiment);integrity['researchArtifacts']=await digestCanonical(artifacts);const result:ScientificProjectPackage={format:FORMAT,formatVersion:3,exportedAt:new Date().toISOString(),project,corpusRevisions,experiments:projectExperiments,researchArtifacts:artifacts,integrity};
  const json=JSON.stringify(result);if(new Blob([json]).size>MAX_PACKAGE_BYTES)throw new Error('O pacote excede o limite de exportação de 100 MiB. Exporte menos revisões por vez.');return result;
}

function isObject(value:unknown):value is Record<string,unknown>{return typeof value==='object'&&value!==null}
async function digestCanonical(value:unknown){const canonical=(item:unknown):string=>Array.isArray(item)?`[${item.map(canonical).join(',')}]`:isObject(item)?`{${Object.keys(item).filter(key=>item[key]!==undefined).sort().map(key=>`${JSON.stringify(key)}:${canonical(item[key])}`).join(',')}}`:JSON.stringify(item);const bytes=new TextEncoder().encode(canonical(value));const digest=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('')}
export async function parseProjectPackage(file:File):Promise<{project:ScientificProject;revisions:CorpusRevision[];experiments:ScientificExperiment[];researchArtifacts:ScientificResearchArtifacts}>{
  if(file.size>MAX_PACKAGE_BYTES)throw new Error('O pacote excede o limite de importação de 100 MiB.');
  const value:unknown=JSON.parse(await file.text());
  if(!isObject(value)||value.format!==FORMAT||![1,2,3,4].includes(Number(value.formatVersion))||!isObject(value.project)||!Array.isArray(value.corpusRevisions))throw new Error('Este arquivo não é um pacote WebSeer Scientific Project compatível.');
  if(value.formatVersion===2||value.formatVersion===3){if(!isObject(value.integrity))throw new Error('Manifesto de integridade ausente no pacote.');for(const revision of value.corpusRevisions){if(!isObject(revision)||typeof revision.id!=='string'||typeof value.integrity[`revision:${revision.id}`]!=='string'||await digestCanonical({...revision,sourceArtifact:{...(revision.sourceArtifact as Record<string,unknown>),originalBase64:undefined}})!==value.integrity[`revision:${revision.id}`])throw new Error('Falha de integridade nos dados derivados da revisão do corpus.')}for(const experiment of Array.isArray(value.experiments)?value.experiments:[]){if(!isObject(experiment)||typeof experiment.id!=='string'||typeof value.integrity[`experiment:${experiment.id}`]!=='string'||await digestCanonical(experiment)!==value.integrity[`experiment:${experiment.id}`])throw new Error('Falha de integridade no experimento derivado.')}if(value.formatVersion===3){if(!isObject(value.researchArtifacts)||typeof value.integrity.researchArtifacts!=='string'||await digestCanonical(value.researchArtifacts)!==value.integrity.researchArtifacts)throw new Error('Falha de integridade nos artefatos científicos do projeto.')}}
  const sourceArtifacts=value.formatVersion===3&&isObject(value.researchArtifacts)?value.researchArtifacts as unknown as ScientificResearchArtifacts:EMPTY_ARTIFACTS;
  if(!Array.isArray(sourceArtifacts.taxonomies)||!Array.isArray(sourceArtifacts.categories)||!Array.isArray(sourceArtifacts.codebooks)||!Array.isArray(sourceArtifacts.codingSessions)||!Array.isArray(sourceArtifacts.judgments)||!Array.isArray(sourceArtifacts.consensus)||!Array.isArray(sourceArtifacts.codingEvidence))throw new Error('O pacote contém coleções de pesquisa inválidas.');
  const uniqueIds=(records:Array<{id:string}>,label:string)=>{if(records.some(record=>!record||typeof record.id!=='string'||!record.id)||new Set(records.map(record=>record.id)).size!==records.length)throw new Error(`O pacote contém IDs inválidos ou duplicados em ${label}.`)};
  for(const [records,label] of [[sourceArtifacts.taxonomies,'taxonomias'],[sourceArtifacts.categories,'categorias'],[sourceArtifacts.codebooks,'codebooks'],[sourceArtifacts.codingSessions,'sessões'],[sourceArtifacts.judgments,'julgamentos'],[sourceArtifacts.consensus,'consensos'],[sourceArtifacts.codingEvidence,'evidências']] as const)uniqueIds(records,label);
  const sourceTaxonomyIds=new Set(sourceArtifacts.taxonomies.filter(item=>item.projectId===(value.project as unknown as ScientificProject).id).map(item=>item.id)),sourceCategoryIds=new Set(sourceArtifacts.categories.map(item=>item.id)),sourceConceptIds=new Set(sourceArtifacts.categories.map(item=>item.conceptId??item.id)),sourceUnits=new Set(value.corpusRevisions.flatMap(revision=>isObject(revision)&&Array.isArray(revision.analysisUnits)?revision.analysisUnits.flatMap(unit=>isObject(unit)&&typeof unit.id==='string'?[unit.id]:[]):[]));
  for(const category of sourceArtifacts.categories){const version=category.version??1;if(!sourceTaxonomyIds.has(category.taxonomyId)||!Number.isInteger(version)||version<1||category.parentId&&!sourceCategoryIds.has(category.parentId))throw new Error('O pacote contém uma categoria com taxonomia, versão ou hierarquia inválida.');}
  const categoryById=new Map(sourceArtifacts.categories.map(category=>[category.id,category]));for(const category of sourceArtifacts.categories){const visited=new Set<string>();let parent=category.parentId;while(parent){if(visited.has(parent)||parent===category.id)throw new Error('O pacote contém uma hierarquia taxonômica cíclica.');visited.add(parent);const parentCategory=categoryById.get(parent);if(!parentCategory||parentCategory.taxonomyId!==category.taxonomyId||(parentCategory.version??1)!==(category.version??1))throw new Error('A categoria pai pertence a outra taxonomia ou versão.');parent=parentCategory.parentId;}}
  const codebookById=new Map(sourceArtifacts.codebooks.map(book=>[book.id,book])),sessionById=new Map(sourceArtifacts.codingSessions.map(session=>[session.id,session])),judgmentById=new Map(sourceArtifacts.judgments.map(judgment=>[judgment.id,judgment]));
  for(const book of sourceArtifacts.codebooks){if(!sourceTaxonomyIds.has(book.taxonomyId)||!Array.isArray(book.codes)||book.codes.some(code=>!code||typeof code.id!=='string'||code.categoryId!==null&&!sourceCategoryIds.has(code.categoryId)&&!sourceConceptIds.has(code.categoryId))||new Set(book.codes.map(code=>code.id)).size!==book.codes.length)throw new Error('O pacote contém um codebook com referências inválidas.');}
  for(const session of sourceArtifacts.codingSessions){const revision=value.corpusRevisions.find(item=>isObject(item)&&item.id===session.corpusRevisionId),taxonomy=sourceArtifacts.taxonomies.find(item=>item.id===session.taxonomyId),book=codebookById.get(session.codebookId);if(session.projectId!==(value.project as unknown as ScientificProject).id||!revision||!taxonomy||!book||book.taxonomyId!==taxonomy.id||!Array.isArray(session.unitIds)||session.unitIds.some(id=>!sourceUnits.has(id))||new Set(session.unitIds).size!==session.unitIds.length||!Array.isArray(session.reviewerIds)||session.reviewerIds.length<2||new Set(session.reviewerIds).size!==session.reviewerIds.length||!Array.isArray(session.classScale)||session.classScale.length<1)throw new Error('O pacote contém uma sessão de codificação incompatível ou com referências inválidas.');}
  for(const judgment of sourceArtifacts.judgments){const session=sessionById.get(judgment.sessionId),book=session&&codebookById.get(session.codebookId);if(!session||!book||!session.unitIds.includes(judgment.unitId)||!session.reviewerIds.includes(judgment.reviewerId)||!book.codes.some(code=>code.id===judgment.codeId)||!session.classScale.includes(judgment.value))throw new Error('O pacote contém um julgamento com unidade, avaliador, código ou escala inválidos.');}
  for(const decision of sourceArtifacts.consensus){const session=sessionById.get(decision.sessionId);const independent=decision.independentJudgmentIds.map(id=>judgmentById.get(id));if(!session||!session.unitIds.includes(decision.unitId)||!Array.isArray(decision.independentJudgmentIds)||decision.independentJudgmentIds.length<2||new Set(decision.independentJudgmentIds).size!==decision.independentJudgmentIds.length||independent.some(item=>!item||item.sessionId!==session.id||item.unitId!==decision.unitId||item.codeId!==decision.codeId||item.status!=='final')||!session.reviewerIds.includes(decision.participants[0])||!session.reviewerIds.includes(decision.participants[1])||decision.participants[0]===decision.participants[1])throw new Error('O pacote contém uma decisão consensual sem pelo menos dois julgamentos independentes compatíveis.');}
  for(const evidence of sourceArtifacts.codingEvidence){if(!sourceUnits.has(evidence.unitId)||!Number.isInteger(evidence.startOffset)||!Number.isInteger(evidence.endOffset)||evidence.startOffset<0||evidence.endOffset<=evidence.startOffset||typeof evidence.text!=='string')throw new Error('O pacote contém evidência de trecho inválida.');if(evidence.judgmentId&&!judgmentById.has(evidence.judgmentId))throw new Error('A evidência aponta para um julgamento inexistente.');}
  const sourceProject=value.project as unknown as ScientificProject;
  if(typeof sourceProject.title!=='string'||!Array.isArray(sourceProject.corpusRevisionIds))throw new Error('Metadados do projeto inválidos.');
  const newProjectId=crypto.randomUUID();const revisions:CorpusRevision[]=[];const revisionIds=new Map<string,string>();const recordIds=new Map<string,string>();const analysisUnitIds=new Map<string,string>();const artifactIds=new Map<string,string>();
  for(const candidate of value.corpusRevisions){
    if(!isObject(candidate)||!isObject(candidate.sourceArtifact)||typeof candidate.sourceArtifact.originalBase64!=='string')throw new Error('Revisão de corpus inválida no pacote.');
    const encoded=candidate as unknown as EncodedRevision;if(encoded.sourceArtifact.originalBase64.length>Math.ceil(MAX_IMPORT_FILE_BYTES*4/3)+4)throw new Error(`O arquivo original “${encoded.sourceArtifact.fileName}” excede o limite de 25 MiB.`);const bytes=base64ToBytes(encoded.sourceArtifact.originalBase64);
    if(bytes.byteLength>MAX_IMPORT_FILE_BYTES)throw new Error(`O arquivo original “${encoded.sourceArtifact.fileName}” excede o limite de 25 MiB.`);
    const original=new Blob([bytes],{type:encoded.sourceArtifact.mimeType||'application/octet-stream'});const digest=await hashBlob(original);
    if(digest!==encoded.sourceArtifact.sha256)throw new Error(`Falha de integridade no arquivo original “${encoded.sourceArtifact.fileName}”.`);
    const revisionId=crypto.randomUUID();revisionIds.set(encoded.id,revisionId);const oldArtifactId=encoded.sourceArtifact.id;const newArtifactId=crypto.randomUUID();artifactIds.set(oldArtifactId,newArtifactId);const {originalBase64:_,...artifact}=encoded.sourceArtifact;
    for(const record of encoded.records)recordIds.set(record.id,crypto.randomUUID());for(const unit of encoded.analysisUnits)analysisUnitIds.set(unit.id,crypto.randomUUID());
    const records=encoded.records.map(record=>({...record,id:recordIds.get(record.id)!,documentId:record.documentId===oldArtifactId?newArtifactId:record.documentId}));
    const analysisUnits=encoded.analysisUnits.map(unit=>({
      ...unit,id:analysisUnitIds.get(unit.id)!,sourceRecordIds:unit.sourceRecordIds.map(id=>recordIds.get(id)??id),
      segments:unit.segments.map(segment=>({...segment,id:crypto.randomUUID(),responseRecordId:recordIds.get(segment.responseRecordId)??segment.responseRecordId}))
    }));
    revisions.push({...encoded,id:revisionId,projectId:newProjectId,sourceArtifact:{...artifact,id:newArtifactId,original},records,analysisUnits} as CorpusRevision);
  }
  const taxonomyIds=new Map(sourceArtifacts.taxonomies.map(item=>[item.id,crypto.randomUUID()])),categoryIds=new Map(sourceArtifacts.categories.map(item=>[item.id,crypto.randomUUID()])),conceptIds=new Map(sourceArtifacts.categories.map(item=>[item.conceptId??item.id,crypto.randomUUID()])),bookIds=new Map(sourceArtifacts.codebooks.map(item=>[item.id,crypto.randomUUID()])),sessionIds=new Map(sourceArtifacts.codingSessions.map(item=>[item.id,crypto.randomUUID()])),judgmentIds=new Map(sourceArtifacts.judgments.map(item=>[item.id,crypto.randomUUID()]));
  const sourceExperiments=Array.isArray(value.experiments)?value.experiments as ScientificExperiment[]:[];const experimentIds=new Map(sourceExperiments.map(experiment=>[experiment.id,crypto.randomUUID()]));
  for(const experiment of sourceExperiments)if(isObject(experiment.result)&&Array.isArray(experiment.result.unitIds))for(const unitId of experiment.result.unitIds)if(typeof unitId==='string'&&!analysisUnitIds.has(unitId))analysisUnitIds.set(unitId,crypto.randomUUID());
  for(const experiment of sourceExperiments)if(isObject(experiment.result)){
    const tokenRows=Array.isArray(experiment.result.tokens)?experiment.result.tokens:[];
    for(const token of tokenRows)if(isObject(token)){if(typeof token.unitId==='string'&&!analysisUnitIds.has(token.unitId))analysisUnitIds.set(token.unitId,crypto.randomUUID());if(typeof token.responseRecordId==='string'&&!recordIds.has(token.responseRecordId))recordIds.set(token.responseRecordId,crypto.randomUUID());}
    const evidenceUnits=Array.isArray(experiment.result.cells)?experiment.result.cells:[];
    for(const cell of evidenceUnits)if(isObject(cell)&&Array.isArray(cell.pairEvidence))for(const evidence of cell.pairEvidence)if(isObject(evidence)&&typeof evidence.unitId==='string'&&!analysisUnitIds.has(evidence.unitId))analysisUnitIds.set(evidence.unitId,crypto.randomUUID());
  }
  const experiments=await Promise.all(sourceExperiments.map(async experiment=>{
    const newId=experimentIds.get(experiment.id)!;const config=remapExperimentValue(experiment.config,{projectId:newProjectId,revisionIds,experimentIds,recordIds,analysisUnitIds,artifactIds,taxonomyIds,categoryIds});
    let result=remapExperimentValue(experiment.result,{projectId:newProjectId,revisionIds,experimentIds,recordIds,analysisUnitIds,artifactIds,taxonomyIds,categoryIds});
    let nextConfig=config as Record<string,unknown>;
    if(experiment.stage==='community'&&isObject(result)&&isObject(result.graph)){
      const graph=result.graph;const graphHash=await digestCanonical({projectId:graph.projectId,corpusRevisionId:graph.corpusRevisionId,preprocessingRunId:graph.preprocessingRunId,similarityRunId:graph.similarityRunId,vocabularyHash:graph.vocabularyHash,metric:graph.metric,nodes:graph.nodes,edges:graph.edges,graphConfiguration:graph.graphConfiguration,provenance:graph.provenance});
      graph.graphHash=graphHash;graph.id=`graph:${graphHash.slice(0,24)}`;result={...result,graph,graphHash,graphId:graph.id};nextConfig={...nextConfig,graphHash};
    }
    return {...experiment,id:newId,projectId:newProjectId,revisionId:revisionIds.get(experiment.revisionId)??experiment.revisionId,config:nextConfig,result};
  }));
  const taxonomies=sourceArtifacts.taxonomies.map(item=>({...item,id:taxonomyIds.get(item.id)!,projectId:newProjectId}));
  const categories=sourceArtifacts.categories.map(item=>({...item,id:categoryIds.get(item.id)!,taxonomyId:taxonomyIds.get(item.taxonomyId)??item.taxonomyId,conceptId:conceptIds.get(item.conceptId??item.id),parentId:item.parentId?categoryIds.get(item.parentId)??null:null}));
  const codeIds=new Map<string,string>();sourceArtifacts.codebooks.forEach(book=>book.codes.forEach(code=>codeIds.set(code.id,crypto.randomUUID())));const categoryConceptById=new Map(sourceArtifacts.categories.map(item=>[item.id,conceptIds.get(item.conceptId??item.id)??null]));
  const codebooks=sourceArtifacts.codebooks.map(item=>({...item,id:bookIds.get(item.id)!,taxonomyId:taxonomyIds.get(item.taxonomyId)??item.taxonomyId,codes:item.codes.map(code=>({...code,id:codeIds.get(code.id)!,categoryId:code.categoryId?categoryConceptById.get(code.categoryId)??conceptIds.get(code.categoryId)??null:null}))}));
  const codingSessions=await Promise.all(sourceArtifacts.codingSessions.map(async item=>{const corpusRevisionId=revisionIds.get(item.corpusRevisionId);const taxonomyId=taxonomyIds.get(item.taxonomyId);const codebookId=bookIds.get(item.codebookId);if(!corpusRevisionId||!taxonomyId||!codebookId)throw new Error('Sessão importada aponta para revisão, taxonomia ou livro de códigos ausente.');const unitIds=item.unitIds.map(id=>analysisUnitIds.get(id));if(unitIds.some(id=>!id))throw new Error('Sessão importada aponta para uma unidade ausente.');const normalizedUnitIds=unitIds as string[],manifest={projectId:newProjectId,corpusRevisionId,taxonomyId,codebookId,unitIds:normalizedUnitIds,reviewerIds:item.reviewerIds,mode:item.mode,classScale:item.classScale};const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(manifest))),manifestHash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');return {...item,id:sessionIds.get(item.id)!,projectId:newProjectId,corpusRevisionId,taxonomyId,codebookId,unitIds:normalizedUnitIds,manifestHash}}));
  const judgments=sourceArtifacts.judgments.map(item=>({...item,id:judgmentIds.get(item.id)!,sessionId:sessionIds.get(item.sessionId)??item.sessionId,unitId:analysisUnitIds.get(item.unitId)??item.unitId,codeId:codeIds.get(item.codeId)??item.codeId}));
  const consensus=sourceArtifacts.consensus.map(item=>({...item,id:crypto.randomUUID(),sessionId:sessionIds.get(item.sessionId)??item.sessionId,unitId:analysisUnitIds.get(item.unitId)??item.unitId,codeId:codeIds.get(item.codeId)??item.codeId,independentJudgmentIds:item.independentJudgmentIds.map(id=>judgmentIds.get(id)??id)}));
  const codingEvidence=sourceArtifacts.codingEvidence.map(item=>({...item,id:crypto.randomUUID(),unitId:analysisUnitIds.get(item.unitId)??item.unitId}));
  if(categories.some(item=>!taxonomies.some(taxonomy=>taxonomy.id===item.taxonomyId))||codebooks.some(item=>!taxonomies.some(taxonomy=>taxonomy.id===item.taxonomyId))||codingSessions.some(item=>!revisions.some(revision=>revision.id===item.corpusRevisionId)))throw new Error('Pacote contém relações taxonômicas ou sessões sem referência válida.');
  const researchArtifacts:ScientificResearchArtifacts={taxonomies,categories,codebooks,codingSessions,judgments,consensus,codingEvidence};
  const project:ScientificProject={...sourceProject,id:newProjectId,title:`${sourceProject.title} (importado)`,status:'active',corpusRevisionIds:revisions.map(revision=>revision.id),experimentIds:experiments.map(experiment=>experiment.id),taxonomyVersionIds:taxonomies.map(item=>item.id),codebookVersionIds:codebooks.map(item=>item.id),codingSessionIds:codingSessions.map(item=>item.id),reportIds:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  return {project,revisions,experiments,researchArtifacts};
}

type ExperimentReferenceMaps={projectId:string;revisionIds:Map<string,string>;experimentIds:Map<string,string>;recordIds:Map<string,string>;analysisUnitIds:Map<string,string>;artifactIds:Map<string,string>;taxonomyIds:Map<string,string>;categoryIds:Map<string,string>};
function remapExperimentValue(value:unknown,maps:ExperimentReferenceMaps,key=''):unknown{
  if(Array.isArray(value))return value.map(item=>remapExperimentValue(item,maps,key));
  if(!isObject(value)){
    if(typeof value!=='string')return value;
    if(key==='projectId')return maps.projectId;
    if(key==='revisionId'||key==='corpusRevisionId')return maps.revisionIds.get(value)??value;
    if(key==='preprocessingRunId'||key==='similarityRunId'||key==='sourceCommunityRunId')return maps.experimentIds.get(value)??value;
    if(key==='id'&&maps.experimentIds.has(value))return maps.experimentIds.get(value)!;
    if(key==='graphId'||key==='graphHash')return value;
    if(key==='responseRecordId'||key==='recordId')return maps.recordIds.get(value)??value;
    if(key==='unitId')return maps.analysisUnitIds.get(value)??value;
    if(key==='documentId')return maps.artifactIds.get(value)??value;
    if(key==='taxonomyId')return maps.taxonomyIds.get(value)??value;
    if(key==='categoryId')return maps.categoryIds.get(value)??value;
    return value;
  }
  const out:Record<string,unknown>={};
  for(const [childKey,child] of Object.entries(value)){
    if(childKey==='unitIds'&&Array.isArray(child))out[childKey]=child.map(id=>typeof id==='string'?maps.analysisUnitIds.get(id)??id:id);
    else if(childKey==='evidenceUnitIds'&&Array.isArray(child))out[childKey]=child.map(id=>typeof id==='string'?maps.analysisUnitIds.get(id)??id:id);
    else if(['evidenceResponseRecordIds','sourceResponseRecordIds','leftResponseRecordIds','rightResponseRecordIds','bothResponseRecordIds'].includes(childKey)&&Array.isArray(child))out[childKey]=child.map(id=>typeof id==='string'?maps.recordIds.get(id)??id:id);
    else out[childKey]=remapExperimentValue(child,maps,childKey);
  }
  return out;
}

export function downloadProjectPackage(value:ScientificProjectPackage){
  const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=`${value.project.title.trim().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/gu,'').toLowerCase()||'webseer-project'}.webseer.json`;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
