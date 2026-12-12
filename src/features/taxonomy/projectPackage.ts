import {hashBlob} from '../../storage/blobDigest';
import type {CorpusRevision,ScientificProject,SourceArtifact} from './models';
import {MAX_IMPORT_FILE_BYTES} from './importers';

const FORMAT='webseer-scientific-project';
const MAX_PACKAGE_BYTES=100*1024*1024;
interface EncodedRevision extends Omit<CorpusRevision,'sourceArtifact'>{sourceArtifact:Omit<SourceArtifact,'original'>&{originalBase64:string}}
export interface ScientificProjectPackage {format:typeof FORMAT;formatVersion:1;exportedAt:string;project:ScientificProject;corpusRevisions:EncodedRevision[]}

function bytesToBase64(bytes:Uint8Array){let binary='';for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,offset+0x8000));return btoa(binary)}
function base64ToBytes(value:string){const binary=atob(value);return Uint8Array.from(binary,char=>char.charCodeAt(0))}

export async function createProjectPackage(project:ScientificProject,revisions:CorpusRevision[]):Promise<ScientificProjectPackage>{
  const corpusRevisions:EncodedRevision[]=[];
  for(const revision of revisions){const {original,...artifact}=revision.sourceArtifact;const bytes=new Uint8Array(await original.arrayBuffer());corpusRevisions.push({...revision,sourceArtifact:{...artifact,originalBase64:bytesToBase64(bytes)}})}
  const result:ScientificProjectPackage={format:FORMAT,formatVersion:1,exportedAt:new Date().toISOString(),project,corpusRevisions};
  const json=JSON.stringify(result);if(new Blob([json]).size>MAX_PACKAGE_BYTES)throw new Error('O pacote excede o limite de exportação de 100 MiB. Exporte menos revisões por vez.');return result;
}

function isObject(value:unknown):value is Record<string,unknown>{return typeof value==='object'&&value!==null}
export async function parseProjectPackage(file:File):Promise<{project:ScientificProject;revisions:CorpusRevision[]}>{
  if(file.size>MAX_PACKAGE_BYTES)throw new Error('O pacote excede o limite de importação de 100 MiB.');
  const value:unknown=JSON.parse(await file.text());
  if(!isObject(value)||value.format!==FORMAT||value.formatVersion!==1||!isObject(value.project)||!Array.isArray(value.corpusRevisions))throw new Error('Este arquivo não é um pacote WebSeer Scientific Project compatível.');
  const sourceProject=value.project as unknown as ScientificProject;
  if(typeof sourceProject.title!=='string'||!Array.isArray(sourceProject.corpusRevisionIds))throw new Error('Metadados do projeto inválidos.');
  const newProjectId=crypto.randomUUID();const revisions:CorpusRevision[]=[];
  for(const candidate of value.corpusRevisions){
    if(!isObject(candidate)||!isObject(candidate.sourceArtifact)||typeof candidate.sourceArtifact.originalBase64!=='string')throw new Error('Revisão de corpus inválida no pacote.');
    const encoded=candidate as unknown as EncodedRevision;if(encoded.sourceArtifact.originalBase64.length>Math.ceil(MAX_IMPORT_FILE_BYTES*4/3)+4)throw new Error(`O arquivo original “${encoded.sourceArtifact.fileName}” excede o limite de 25 MiB.`);const bytes=base64ToBytes(encoded.sourceArtifact.originalBase64);
    if(bytes.byteLength>MAX_IMPORT_FILE_BYTES)throw new Error(`O arquivo original “${encoded.sourceArtifact.fileName}” excede o limite de 25 MiB.`);
    const original=new Blob([bytes],{type:encoded.sourceArtifact.mimeType||'application/octet-stream'});const digest=await hashBlob(original);
    if(digest!==encoded.sourceArtifact.sha256)throw new Error(`Falha de integridade no arquivo original “${encoded.sourceArtifact.fileName}”.`);
    const revisionId=crypto.randomUUID();const oldArtifactId=encoded.sourceArtifact.id;const newArtifactId=crypto.randomUUID();const {originalBase64:_,...artifact}=encoded.sourceArtifact;
    const recordIds=new Map(encoded.records.map(record=>[record.id,crypto.randomUUID()]));
    const records=encoded.records.map(record=>({...record,id:recordIds.get(record.id)!,documentId:record.documentId===oldArtifactId?newArtifactId:record.documentId}));
    const analysisUnits=encoded.analysisUnits.map(unit=>({
      ...unit,id:crypto.randomUUID(),sourceRecordIds:unit.sourceRecordIds.map(id=>recordIds.get(id)??id),
      segments:unit.segments.map(segment=>({...segment,id:crypto.randomUUID(),responseRecordId:recordIds.get(segment.responseRecordId)??segment.responseRecordId}))
    }));
    revisions.push({...encoded,id:revisionId,projectId:newProjectId,sourceArtifact:{...artifact,id:newArtifactId,original},records,analysisUnits} as CorpusRevision);
  }
  const project:ScientificProject={...sourceProject,id:newProjectId,title:`${sourceProject.title} (importado)`,status:'active',corpusRevisionIds:revisions.map(revision=>revision.id),experimentIds:[],taxonomyVersionIds:[],codebookVersionIds:[],codingSessionIds:[],reportIds:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  return {project,revisions};
}

export function downloadProjectPackage(value:ScientificProjectPackage){
  const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=`${value.project.title.trim().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/gu,'').toLowerCase()||'webseer-project'}.webseer.json`;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
