export type CategoryStatus='active'|'archived';
export interface TaxonomyRecord {id:string;projectId:string;name:string;description:string;createdAt:string;updatedAt:string;version:number}
export interface TaxonomyCategoryRecord {id:string;taxonomyId:string;conceptId?:string;version?:number;parentId:string|null;code:string;name:string;definition:string;order:number;status:CategoryStatus;updatedAt:string}
export interface CodebookCode {id:string;code:string;name:string;categoryId:string|null;conceptualDefinition:string;operationalDefinition:string;inclusionCriteria:string[];exclusionCriteria:string[];positiveExamples:string[];counterexamples:string[];instructions:string}
export interface CodebookRecord {id:string;taxonomyId:string;version:number;status:'draft'|'under-review'|'approved'|'archived';codes:CodebookCode[];createdAt:string;updatedAt:string;changeSummary:string}
export interface CodingSessionRecord {id:string;projectId:string;corpusRevisionId:string;taxonomyId:string;codebookId:string;unitIds:string[];reviewerIds:string[];mode:'single-label'|'multi-label'|'ordinal';classScale:string[];status:'draft'|'independent-coding'|'closed'|'completed';manifestHash:string;createdAt:string}
export interface CodingJudgmentRecord {id:string;sessionId:string;reviewerId:string;unitId:string;codeId:string;value:string;justification:string;status:'final'|'draft';createdAt:string}
export interface ConsensusDecisionRecord {id:string;sessionId:string;unitId:string;codeId:string;independentJudgmentIds:string[];value:string;justification:string;participants:string[];decisionType:'accept-a'|'accept-b'|'third-value'|'exclude'|'unresolved';createdAt:string}
export interface CodingSegmentEvidenceRecord {id:string;unitId:string;startOffset:number;endOffset:number;text:string;createdAt:string;sessionId?:string;reviewerId?:string;judgmentId?:string;codeId?:string}
export interface ReviewerCodingPackage {format:'webseer-coding-reviewer-package';schemaVersion:1;session:CodingSessionRecord;reviewerId:string;codebook:CodebookRecord;units:{id:string;text:string}[];judgments:CodingJudgmentRecord[];evidence:CodingSegmentEvidenceRecord[]}
export function assertAcyclicMove(categories:TaxonomyCategoryRecord[],categoryId:string,parentId:string|null){
 if(categoryId===parentId)throw new Error('A category cannot be its own parent.');
 const byId=new Map(categories.map(item=>[item.id,item]));if(parentId&&!byId.has(parentId))throw new Error('Parent category does not exist.');
 let cursor=parentId;const visited=new Set<string>();while(cursor){if(cursor===categoryId)throw new Error('Moving this category would create a cycle.');if(visited.has(cursor))throw new Error('The existing hierarchy contains a cycle.');visited.add(cursor);cursor=byId.get(cursor)?.parentId??null}
}
export function taxonomyCoverage(totalUnits:number,classifiedUnitIds:string[]){const classified=new Set(classifiedUnitIds);const classifiedCount=Math.min(totalUnits,classified.size);return {totalUnits,classifiedUnits:classifiedCount,unclassifiedUnits:Math.max(0,totalUnits-classifiedCount),coverage:totalUnits?classifiedCount/totalUnits:0}}
