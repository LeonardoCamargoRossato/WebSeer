import {announceChange,openDatabase} from '../../storage/database';
import type {CorpusRevision,ScientificProject} from './models';

function readAll<T>(storeName:string):Promise<T[]>{return new Promise(async(resolve,reject)=>{let db:IDBDatabase;try{db=await openDatabase()}catch(error){reject(error);return}const tx=db.transaction(storeName,'readonly'),request=tx.objectStore(storeName).getAll();request.onsuccess=()=>resolve(request.result as T[]);tx.oncomplete=()=>db.close();tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error('Não foi possível ler o armazenamento científico.'))}})}
function write<T>(storeName:string,value:T,mode:IDBTransactionMode='readwrite'):Promise<void>{return new Promise(async(resolve,reject)=>{let db:IDBDatabase;try{db=await openDatabase()}catch(error){reject(error);return}const tx=db.transaction(storeName,mode);tx.objectStore(storeName).put(value);tx.oncomplete=()=>{db.close();if(mode==='readwrite')announceChange();resolve()};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error('Não foi possível salvar no armazenamento científico.'))}})}

export const listScientificProjects=()=>readAll<ScientificProject>('scientificProjects');
export const getScientificCorpora=()=>readAll<CorpusRevision>('scientificCorpora');
export async function saveScientificProject(project:ScientificProject){const saved={...project,updatedAt:new Date().toISOString()};await write('scientificProjects',saved);return saved}
export const saveCorpusRevision=(revision:CorpusRevision)=>write('scientificCorpora',revision);
export async function saveScientificProjectPackage(project:ScientificProject,revisions:CorpusRevision[]){
  const db=await openDatabase();return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(['scientificProjects','scientificCorpora'],'readwrite');tx.objectStore('scientificProjects').put(project);const store=tx.objectStore('scientificCorpora');for(const revision of revisions)store.put(revision);
    tx.oncomplete=()=>{db.close();announceChange();resolve()};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error('Não foi possível importar o projeto científico.'))};
  });
}
export async function deleteScientificProject(projectId:string){
  const db=await openDatabase();return new Promise<number>((resolve,reject)=>{
    const tx=db.transaction(['scientificProjects','scientificCorpora'],'readwrite');const projects=tx.objectStore('scientificProjects'),corpora=tx.objectStore('scientificCorpora');let removed=0;const all=corpora.getAll();
    all.onsuccess=()=>{for(const corpus of all.result as CorpusRevision[])if(corpus.projectId===projectId){corpora.delete(corpus.id);removed++}projects.delete(projectId)};
    tx.oncomplete=()=>{db.close();announceChange();resolve(removed)};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error??new Error('Não foi possível excluir o projeto.'))};
  });
}
