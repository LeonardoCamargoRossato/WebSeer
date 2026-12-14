import {announceChange,openDatabase} from '../../storage/database';
import type {CorpusRevision,ScientificProject} from './models';
export interface ScientificExperiment {id:string;projectId:string;revisionId:string;stage:'preprocessing'|'similarity'|'community';createdAt:string;config:Record<string,unknown>;cooccurrenceUnit?:string;result:unknown;schemaVersion?:number}

function readAll<T>(storeName:string):Promise<T[]>{return new Promise(async(resolve,reject)=>{let db:IDBDatabase;try{db=await openDatabase()}catch(error){reject(error);return}const tx=db.transaction(storeName,'readonly'),request=tx.objectStore(storeName).getAll();request.onsuccess=()=>resolve(request.result as T[]);tx.oncomplete=()=>db.close();tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error('Não foi possível ler o armazenamento científico.'))}})}
function write<T>(storeName:string,value:T,mode:IDBTransactionMode='readwrite'):Promise<void>{return new Promise(async(resolve,reject)=>{let db:IDBDatabase;try{db=await openDatabase()}catch(error){reject(error);return}const tx=db.transaction(storeName,mode);tx.objectStore(storeName).put(value);tx.oncomplete=()=>{db.close();if(mode==='readwrite')announceChange();resolve()};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error('Não foi possível salvar no armazenamento científico.'))}})}

export const listScientificProjects=()=>readAll<ScientificProject>('scientificProjects');
export const getScientificCorpora=()=>readAll<CorpusRevision>('scientificCorpora');
export const getScientificExperiments=()=>readAll<ScientificExperiment>('scientificExperiments');
export const saveScientificExperiment=(experiment:ScientificExperiment)=>write('scientificExperiments',experiment);
export async function saveScientificProject(project:ScientificProject){const saved={...project,updatedAt:new Date().toISOString()};await write('scientificProjects',saved);return saved}
export const saveCorpusRevision=(revision:CorpusRevision)=>write('scientificCorpora',revision);
export async function saveScientificProjectPackage(project:ScientificProject,revisions:CorpusRevision[],experiments:ScientificExperiment[]=[]){
  const db=await openDatabase();return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(['scientificProjects','scientificCorpora','scientificExperiments'],'readwrite');tx.objectStore('scientificProjects').put(project);const store=tx.objectStore('scientificCorpora'),experimentStore=tx.objectStore('scientificExperiments');for(const revision of revisions)store.put(revision);for(const experiment of experiments)experimentStore.put(experiment);
    tx.oncomplete=()=>{db.close();announceChange();resolve()};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error('Não foi possível importar o projeto científico.'))};
  });
}
export async function deleteScientificProject(projectId:string){
  const db=await openDatabase();return new Promise<number>((resolve,reject)=>{
    const tx=db.transaction(['scientificProjects','scientificCorpora','scientificExperiments'],'readwrite');const projects=tx.objectStore('scientificProjects'),corpora=tx.objectStore('scientificCorpora'),experiments=tx.objectStore('scientificExperiments');let removed=0;const all=corpora.getAll(),runs=experiments.getAll();
    all.onsuccess=()=>{for(const corpus of all.result as CorpusRevision[])if(corpus.projectId===projectId){corpora.delete(corpus.id);removed++}};runs.onsuccess=()=>{for(const experiment of runs.result as ScientificExperiment[])if(experiment.projectId===projectId)experiments.delete(experiment.id);projects.delete(projectId)};
    tx.oncomplete=()=>{db.close();announceChange();resolve(removed)};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error('Não foi possível excluir o projeto.'))};
  });
}
