export type CategoryStatus='active'|'archived';
export interface TaxonomyRecord {id:string;projectId:string;name:string;description:string;createdAt:string;updatedAt:string;version:number}
export interface TaxonomyCategoryRecord {id:string;taxonomyId:string;parentId:string|null;code:string;name:string;definition:string;order:number;status:CategoryStatus;updatedAt:string}
export function assertAcyclicMove(categories:TaxonomyCategoryRecord[],categoryId:string,parentId:string|null){
 if(categoryId===parentId)throw new Error('A category cannot be its own parent.');
 const byId=new Map(categories.map(item=>[item.id,item]));if(parentId&&!byId.has(parentId))throw new Error('Parent category does not exist.');
 let cursor=parentId;const visited=new Set<string>();while(cursor){if(cursor===categoryId)throw new Error('Moving this category would create a cycle.');if(visited.has(cursor))throw new Error('The existing hierarchy contains a cycle.');visited.add(cursor);cursor=byId.get(cursor)?.parentId??null}
}
export function taxonomyCoverage(totalUnits:number,classifiedUnitIds:string[]){const classified=new Set(classifiedUnitIds);const classifiedCount=Math.min(totalUnits,classified.size);return {totalUnits,classifiedUnits:classifiedCount,unclassifiedUnits:Math.max(0,totalUnits-classifiedCount),coverage:totalUnits?classifiedCount/totalUnits:0}}
