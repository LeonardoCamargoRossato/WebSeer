import {hashBlob} from '../../storage/blobDigest';
import type {CorpusRevision,ScientificProject,SourceArtifact} from './models';
import type {ScientificExperiment} from './storage';
import {MAX_IMPORT_FILE_BYTES} from './importers';

const FORMAT='webseer-scientific-project';
const MAX_PACKAGE_BYTES=100*1024*1024;
interface EncodedRevision extends Omit<CorpusRevision,'sourceArtifact'>{sourceArtifact:Omit<SourceArtifact,'original'>&{originalBase64:string}}
export interface ScientificProjectPackage {format:typeof FORMAT;formatVersion:2;exportedAt:string;project:ScientificProject;corpusRevisions:EncodedRevision[];experiments:ScientificExperiment[];integrity:Record<string,string>}
export interface LegacyScientificProjectPackage {format:typeof FORMAT;formatVersion:1;exportedAt:string;project:ScientificProject;corpusRevisions:EncodedRevision[]}

function bytesToBase64(bytes:Uint8Array){let binary='';for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,offset+0x8000));return btoa(binary)}
function base64ToBytes(value:string){const binary=atob(value);return Uint8Array.from(binary,char=>char.charCodeAt(0))}

export async function createProjectPackage(project:ScientificProject,revisions:CorpusRevision[],experiments:ScientificExperiment[]=[]):Promise<ScientificProjectPackage>{
  const corpusRevisions:EncodedRevision[]=[];
  for(const revision of revisions){const {original,...artifact}=revision.sourceArtifact;const bytes=new Uint8Array(await original.arrayBuffer());corpusRevisions.push({...revision,sourceArtifact:{...artifact,originalBase64:bytesToBase64(bytes)}})}
  const projectExperiments=experiments.filter(experiment=>experiment.projectId===project.id);const integrity:Record<string,string>={};for(const revision of corpusRevisions)integrity[`revision:${revision.id}`]=await digestCanonical({...revision,sourceArtifact:{...revision.sourceArtifact,originalBase64:undefined}});for(const experiment of projectExperiments)integrity[`experiment:${experiment.id}`]=await digestCanonical(experiment);const result:ScientificProjectPackage={format:FORMAT,formatVersion:2,exportedAt:new Date().toISOString(),project,corpusRevisions,experiments:projectExperiments,integrity};
  const json=JSON.stringify(result);if(new Blob([json]).size>MAX_PACKAGE_BYTES)throw new Error('O pacote excede o limite de exportação de 100 MiB. Exporte menos revisões por vez.');return result;
}

function isObject(value:unknown):value is Record<string,unknown>{return typeof value==='object'&&value!==null}
async function digestCanonical(value:unknown){const canonical=(item:unknown):string=>Array.isArray(item)?`[${item.map(canonical).join(',')}]`:isObject(item)?`{${Object.keys(item).filter(key=>item[key]!==undefined).sort().map(key=>`${JSON.stringify(key)}:${canonical(item[key])}`).join(',')}}`:JSON.stringify(item);const bytes=new TextEncoder().encode(canonical(value));const digest=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('')}
export async function parseProjectPackage(file:File):Promise<{project:ScientificProject;revisions:CorpusRevision[];experiments:ScientificExperiment[]}>{
  if(file.size>MAX_PACKAGE_BYTES)throw new Error('O pacote excede o limite de importação de 100 MiB.');
  const value:unknown=JSON.parse(await file.text());
  if(!isObject(value)||value.format!==FORMAT||![1,2].includes(Number(value.formatVersion))||!isObject(value.project)||!Array.isArray(value.corpusRevisions))throw new Error('Este arquivo não é um pacote WebSeer Scientific Project compatível.');
  if(value.formatVersion===2){if(!isObject(value.integrity))throw new Error('Manifesto de integridade ausente no pacote.');for(const revision of value.corpusRevisions){if(!isObject(revision)||typeof revision.id!=='string'||typeof value.integrity[`revision:${revision.id}`]!=='string'||await digestCanonical({...revision,sourceArtifact:{...(revision.sourceArtifact as Record<string,unknown>),originalBase64:undefined}})!==value.integrity[`revision:${revision.id}`])throw new Error('Falha de integridade nos dados derivados da revisão do corpus.')}for(const experiment of Array.isArray(value.experiments)?value.experiments:[]){if(!isObject(experiment)||typeof experiment.id!=='string'||typeof value.integrity[`experiment:${experiment.id}`]!=='string'||await digestCanonical(experiment)!==value.integrity[`experiment:${experiment.id}`])throw new Error('Falha de integridade no experimento derivado.')}}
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
  const sourceExperiments=Array.isArray(value.experiments)?value.experiments as ScientificExperiment[]:[];const experimentIds=new Map(sourceExperiments.map(experiment=>[experiment.id,crypto.randomUUID()]));
  for(const experiment of sourceExperiments)if(isObject(experiment.result)&&Array.isArray(experiment.result.unitIds))for(const unitId of experiment.result.unitIds)if(typeof unitId==='string'&&!analysisUnitIds.has(unitId))analysisUnitIds.set(unitId,crypto.randomUUID());
  for(const experiment of sourceExperiments)if(isObject(experiment.result)){
    const tokenRows=Array.isArray(experiment.result.tokens)?experiment.result.tokens:[];
    for(const token of tokenRows)if(isObject(token)){if(typeof token.unitId==='string'&&!analysisUnitIds.has(token.unitId))analysisUnitIds.set(token.unitId,crypto.randomUUID());if(typeof token.responseRecordId==='string'&&!recordIds.has(token.responseRecordId))recordIds.set(token.responseRecordId,crypto.randomUUID());}
    const evidenceUnits=Array.isArray(experiment.result.cells)?experiment.result.cells:[];
    for(const cell of evidenceUnits)if(isObject(cell)&&Array.isArray(cell.pairEvidence))for(const evidence of cell.pairEvidence)if(isObject(evidence)&&typeof evidence.unitId==='string'&&!analysisUnitIds.has(evidence.unitId))analysisUnitIds.set(evidence.unitId,crypto.randomUUID());
  }
  const experiments=await Promise.all(sourceExperiments.map(async experiment=>{
    const newId=experimentIds.get(experiment.id)!;const config=remapExperimentValue(experiment.config,{projectId:newProjectId,revisionIds,experimentIds,recordIds,analysisUnitIds,artifactIds});
    let result=remapExperimentValue(experiment.result,{projectId:newProjectId,revisionIds,experimentIds,recordIds,analysisUnitIds,artifactIds});
    let nextConfig=config as Record<string,unknown>;
    if(experiment.stage==='community'&&isObject(result)&&isObject(result.graph)){
      const graph=result.graph;const graphHash=await digestCanonical({projectId:graph.projectId,corpusRevisionId:graph.corpusRevisionId,preprocessingRunId:graph.preprocessingRunId,similarityRunId:graph.similarityRunId,vocabularyHash:graph.vocabularyHash,metric:graph.metric,nodes:graph.nodes,edges:graph.edges,graphConfiguration:graph.graphConfiguration,provenance:graph.provenance});
      graph.graphHash=graphHash;graph.id=`graph:${graphHash.slice(0,24)}`;result={...result,graph,graphHash,graphId:graph.id};nextConfig={...nextConfig,graphHash};
    }
    return {...experiment,id:newId,projectId:newProjectId,revisionId:revisionIds.get(experiment.revisionId)??experiment.revisionId,config:nextConfig,result};
  }));
  const project:ScientificProject={...sourceProject,id:newProjectId,title:`${sourceProject.title} (importado)`,status:'active',corpusRevisionIds:revisions.map(revision=>revision.id),experimentIds:experiments.map(experiment=>experiment.id),taxonomyVersionIds:[],codebookVersionIds:[],codingSessionIds:[],reportIds:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  return {project,revisions,experiments};
}

type ExperimentReferenceMaps={projectId:string;revisionIds:Map<string,string>;experimentIds:Map<string,string>;recordIds:Map<string,string>;analysisUnitIds:Map<string,string>;artifactIds:Map<string,string>};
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
