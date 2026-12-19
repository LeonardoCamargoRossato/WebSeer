import {announceChange,openDatabase} from '../../storage/database';
import type {CorpusRevision,ScientificProject} from './models';
import type {TaxonomyRecord,TaxonomyCategoryRecord,CodebookRecord,CodingSessionRecord,CodingJudgmentRecord,ConsensusDecisionRecord,CodingSegmentEvidenceRecord} from './builder/types';
import type {ScientificResearchArtifacts} from './projectPackage';
export interface ScientificExperiment {id:string;projectId:string;revisionId:string;stage:'preprocessing'|'similarity'|'community'|'robustness'|'report';createdAt:string;config:Record<string,unknown>;cooccurrenceUnit?:string;result:unknown;schemaVersion?:number;status?:'complete'|'cancelled'|'failed'}

function readAll<T>(storeName:string):Promise<T[]>{return new Promise(async(resolve,reject)=>{let db:IDBDatabase;try{db=await openDatabase()}catch(error){reject(error);return}const tx=db.transaction(storeName,'readonly'),request=tx.objectStore(storeName).getAll();request.onsuccess=()=>resolve(request.result as T[]);tx.oncomplete=()=>db.close();tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error('Não foi possível ler o armazenamento científico.'))}})}
function write<T>(storeName:string,value:T,mode:IDBTransactionMode='readwrite'):Promise<void>{return new Promise(async(resolve,reject)=>{let db:IDBDatabase;try{db=await openDatabase()}catch(error){reject(error);return}const tx=db.transaction(storeName,mode);tx.objectStore(storeName).put(value);tx.oncomplete=()=>{db.close();if(mode==='readwrite')announceChange();resolve()};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error('Não foi possível salvar no armazenamento científico.'))}})}

export const listScientificProjects=()=>readAll<ScientificProject>('scientificProjects');
export const getScientificCorpora=()=>readAll<CorpusRevision>('scientificCorpora');
export const getScientificExperiments=()=>readAll<ScientificExperiment>('scientificExperiments');
export const getTaxonomies=()=>readAll<TaxonomyRecord>('scientificTaxonomies');
export const getTaxonomyCategories=()=>readAll<TaxonomyCategoryRecord>('scientificCategories');
export const getCodebooks=()=>readAll<CodebookRecord>('scientificCodebooks');
export const getCodingSessions=()=>readAll<CodingSessionRecord>('scientificCodingSessions');
export const getCodingJudgments=()=>readAll<CodingJudgmentRecord>('scientificJudgments');
export const getConsensusDecisions=()=>readAll<ConsensusDecisionRecord>('scientificConsensus');
export const getCodingEvidence=()=>readAll<CodingSegmentEvidenceRecord>('scientificCodingEvidence');
export const saveTaxonomy=(value:TaxonomyRecord)=>write('scientificTaxonomies',value);
export const saveTaxonomyCategory=(value:TaxonomyCategoryRecord)=>write('scientificCategories',value);
export const saveCodebook=(value:CodebookRecord)=>write('scientificCodebooks',value);
export const saveCodingSession=(value:CodingSessionRecord)=>write('scientificCodingSessions',value);
export const saveCodingJudgment=(value:CodingJudgmentRecord)=>write('scientificJudgments',value);
export const saveConsensusDecision=(value:ConsensusDecisionRecord)=>write('scientificConsensus',value);
export const saveCodingEvidence=(value:CodingSegmentEvidenceRecord)=>write('scientificCodingEvidence',value);
export const saveScientificExperiment=(experiment:ScientificExperiment)=>write('scientificExperiments',experiment);
export async function saveScientificProject(project:ScientificProject){const saved={...project,updatedAt:new Date().toISOString()};await write('scientificProjects',saved);return saved}
export const saveCorpusRevision=(revision:CorpusRevision)=>write('scientificCorpora',revision);
export async function saveScientificProjectPackage(project:ScientificProject,revisions:CorpusRevision[],experiments:ScientificExperiment[]=[],artifacts:ScientificResearchArtifacts={taxonomies:[],categories:[],codebooks:[],codingSessions:[],judgments:[],consensus:[],codingEvidence:[]} ){
  const db=await openDatabase();return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(['scientificProjects','scientificCorpora','scientificExperiments','scientificTaxonomies','scientificCategories','scientificCodebooks','scientificCodingSessions','scientificJudgments','scientificConsensus','scientificCodingEvidence'],'readwrite');tx.objectStore('scientificProjects').put(project);const store=tx.objectStore('scientificCorpora'),experimentStore=tx.objectStore('scientificExperiments');for(const revision of revisions)store.put(revision);for(const experiment of experiments)experimentStore.put(experiment);for(const item of artifacts.taxonomies)tx.objectStore('scientificTaxonomies').put(item);for(const item of artifacts.categories)tx.objectStore('scientificCategories').put(item);for(const item of artifacts.codebooks)tx.objectStore('scientificCodebooks').put(item);for(const item of artifacts.codingSessions)tx.objectStore('scientificCodingSessions').put(item);for(const item of artifacts.judgments)tx.objectStore('scientificJudgments').put(item);for(const item of artifacts.consensus)tx.objectStore('scientificConsensus').put(item);for(const item of artifacts.codingEvidence)tx.objectStore('scientificCodingEvidence').put(item);
    tx.oncomplete=()=>{db.close();announceChange();resolve()};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error('Não foi possível importar o projeto científico.'))};
  });
}
export async function deleteScientificProject(projectId:string){
  const db=await openDatabase();return new Promise<number>((resolve,reject)=>{
    const names=['scientificProjects','scientificCorpora','scientificExperiments','scientificTaxonomies','scientificCategories','scientificCodebooks','scientificCodingSessions','scientificJudgments','scientificConsensus','scientificCodingEvidence'];const tx=db.transaction(names,'readwrite');const projects=tx.objectStore('scientificProjects'),corpora=tx.objectStore('scientificCorpora'),experiments=tx.objectStore('scientificExperiments'),taxonomies=tx.objectStore('scientificTaxonomies'),categories=tx.objectStore('scientificCategories'),codebooks=tx.objectStore('scientificCodebooks'),sessions=tx.objectStore('scientificCodingSessions'),judgments=tx.objectStore('scientificJudgments'),consensus=tx.objectStore('scientificConsensus'),evidence=tx.objectStore('scientificCodingEvidence');let removed=0;const all=corpora.getAll(),runs=experiments.getAll(),tax=taxonomies.getAll(),cats=categories.getAll(),books=codebooks.getAll(),coding=sessions.getAll(),ratings=judgments.getAll(),decisions=consensus.getAll(),segments=evidence.getAll();
    let sessionIds=new Set<string>(),unitIds=new Set<string>();all.onsuccess=()=>{for(const corpus of all.result as CorpusRevision[])if(corpus.projectId===projectId){corpora.delete(corpus.id);removed++}};runs.onsuccess=()=>{for(const experiment of runs.result as ScientificExperiment[])if(experiment.projectId===projectId)experiments.delete(experiment.id)};tax.onsuccess=()=>{const ids=new Set((tax.result as {id:string;projectId:string}[]).filter(item=>item.projectId===projectId).map(item=>item.id));for(const id of ids)taxonomies.delete(id);for(const category of cats.result as {id:string;taxonomyId:string}[])if(ids.has(category.taxonomyId))categories.delete(category.id);for(const book of books.result as {id:string;taxonomyId:string}[])if(ids.has(book.taxonomyId))codebooks.delete(book.id)};coding.onsuccess=()=>{const owned=(coding.result as {id:string;projectId:string;unitIds:string[]}[]).filter(item=>item.projectId===projectId);sessionIds=new Set(owned.map(item=>item.id));unitIds=new Set(owned.flatMap(item=>item.unitIds));for(const id of sessionIds)sessions.delete(id)};ratings.onsuccess=()=>{for(const item of ratings.result as {id:string;sessionId:string}[])if(sessionIds.has(item.sessionId))judgments.delete(item.id)};decisions.onsuccess=()=>{for(const item of decisions.result as {id:string;sessionId:string}[])if(sessionIds.has(item.sessionId))consensus.delete(item.id)};segments.onsuccess=()=>{for(const item of segments.result as {id:string;unitId:string}[])if(unitIds.has(item.unitId))evidence.delete(item.id)};projects.delete(projectId);
    tx.oncomplete=()=>{db.close();announceChange();resolve(removed)};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error('Não foi possível excluir o projeto.'))};
  });
}
