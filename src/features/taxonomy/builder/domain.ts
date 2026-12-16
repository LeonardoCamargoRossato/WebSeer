import type {CodingSessionRecord,CodingJudgmentRecord,CodingSegmentEvidenceRecord,TaxonomyCategoryRecord,CodebookRecord,ReviewerCodingPackage} from './types.ts';
import {assertAcyclicMove,taxonomyCoverage} from './types.ts';

export function createSegmentEvidence(unitId:string,source:string,startOffset:number,endOffset:number):CodingSegmentEvidenceRecord{
 if(!Number.isInteger(startOffset)||!Number.isInteger(endOffset)||startOffset<0||endOffset<=startOffset||endOffset>source.length)throw new Error('Text selection offsets are outside the source unit.');
 return {id:crypto.randomUUID(),unitId,startOffset,endOffset,text:source.slice(startOffset,endOffset),createdAt:new Date().toISOString()};
}
export function validateCodingSession(session:CodingSessionRecord,validUnitIds:Set<string>,validCodeIds:Set<string>){
 if(!session.projectId||!session.taxonomyId||!session.codebookId||!session.corpusRevisionId||!session.manifestHash)throw new Error('Coding session manifest is incomplete.');
 if(session.reviewerIds.length<2||new Set(session.reviewerIds).size!==session.reviewerIds.length)throw new Error('A session requires at least two unique reviewer IDs.');
 if(new Set(session.unitIds).size!==session.unitIds.length||session.unitIds.some(id=>!validUnitIds.has(id)))throw new Error('Session unit references are duplicated or invalid.');
 if(session.mode==='ordinal'&&session.classScale.length<2)throw new Error('Ordinal coding requires an ordered scale with at least two classes.');
 return true;
}
export function validateJudgment(judgment:CodingJudgmentRecord,session:CodingSessionRecord,validCodeIds:Set<string>){
 if(judgment.sessionId!==session.id||!session.reviewerIds.includes(judgment.reviewerId))throw new Error('Judgment reviewer or session does not match the session manifest.');
 if(!session.unitIds.includes(judgment.unitId)||!validCodeIds.has(judgment.codeId))throw new Error('Judgment unit or code is not part of this session.');
 return true;
}
export function getTaxonomyCoverage(totalUnits:number,judgments:CodingJudgmentRecord[]){return taxonomyCoverage(totalUnits,judgments.filter(item=>item.status==='final').map(item=>item.unitId))}
export function moveCategory(categories:TaxonomyCategoryRecord[],categoryId:string,parentId:string|null){assertAcyclicMove(categories,categoryId,parentId);return categories.map(item=>item.id===categoryId?{...item,parentId,updatedAt:new Date().toISOString()}:item)}
export function compareTaxonomyCategories(before:TaxonomyCategoryRecord[],after:TaxonomyCategoryRecord[]){
 const key=(item:TaxonomyCategoryRecord)=>item.conceptId??item.id,b=new Map(before.map(item=>[key(item),item])),a=new Map(after.map(item=>[key(item),item]));
 return {added:after.filter(item=>!b.has(key(item))),removed:before.filter(item=>!a.has(key(item))),renamed:after.flatMap(item=>{const prior=b.get(key(item));return prior&&prior.name!==item.name?[{before:prior,after:item}]:[]}),reparented:after.flatMap(item=>{const prior=b.get(key(item));return prior&&prior.parentId!==item.parentId?[{before:prior,after:item}]:[]})};
}
export function multilabelJaccard(a:string[],b:string[]){const left=new Set(a),right=new Set(b),union=new Set([...left,...right]);if(!union.size)return {value:null,reason:'Both label sets are empty; the configured policy is undefined.'};let intersection=0;for(const value of left)if(right.has(value))intersection++;return {value:intersection/union.size};}
export function buildReviewerPackage(session:CodingSessionRecord,reviewerId:string,codebook:CodebookRecord,units:{id:string;text:string}[],judgments:CodingJudgmentRecord[],evidence:CodingSegmentEvidenceRecord[]):ReviewerCodingPackage{
 if(!session.reviewerIds.includes(reviewerId)||session.codebookId!==codebook.id)throw new Error('Reviewer or codebook does not belong to this session.');
 const available=new Set(units.map(unit=>unit.id));if(session.unitIds.some(id=>!available.has(id)))throw new Error('Some session units are unavailable for export.');
 const reviewerJudgments=judgments.filter(item=>item.sessionId===session.id&&item.reviewerId===reviewerId);const judgmentIds=new Set(reviewerJudgments.map(item=>item.id));return {format:'webseer-coding-reviewer-package',schemaVersion:1,session,reviewerId,codebook,units:session.unitIds.map(id=>{const unit=units.find(candidate=>candidate.id===id)!;return {id,text:unit.text}}),judgments:reviewerJudgments,evidence:evidence.filter(item=>item.sessionId===session.id&&item.reviewerId===reviewerId&&item.judgmentId&&judgmentIds.has(item.judgmentId))};
}
export function parseReviewerSubmission(value:unknown,session:CodingSessionRecord,reviewerId:string,existing:CodingJudgmentRecord[],expectedCodebook:CodebookRecord,authorizedUnits:{id:string;text:string}[]){
 if(typeof value!=='object'||value===null)throw new Error('Reviewer package must be a JSON object.');const pkg=value as Partial<ReviewerCodingPackage>;
 if(pkg.format!=='webseer-coding-reviewer-package'||pkg.schemaVersion!==1||pkg.session?.id!==session.id||pkg.session.manifestHash!==session.manifestHash||pkg.reviewerId!==reviewerId||pkg.codebook?.id!==expectedCodebook.id||!Array.isArray(pkg.judgments)||!Array.isArray(pkg.units)||!Array.isArray(pkg.evidence))throw new Error('Reviewer package does not match this session manifest, codebook, and reviewer.');
 const packageUnits=pkg.units as ReviewerCodingPackage['units'],packageJudgments=pkg.judgments as ReviewerCodingPackage['judgments'],packageEvidence=pkg.evidence as ReviewerCodingPackage['evidence'];const units=new Set(session.unitIds),codes=new Set(expectedCodebook.codes.map(code=>code.id)),authorized=new Map(authorizedUnits.map(unit=>[unit.id,unit.text]));if(packageUnits.length!==session.unitIds.length||packageUnits.some(unit=>!units.has(unit.id)||authorized.get(unit.id)!==unit.text)||new Set(packageUnits.map(unit=>unit.id)).size!==session.unitIds.length)throw new Error('Reviewer package contains altered or unauthorized source units.');const seen=new Set<string>(),judgmentIds=new Map<string,string>(),conflicts:string[]=[];const judgments=packageJudgments.map(item=>{if(item.sessionId!==session.id||item.reviewerId!==reviewerId||!units.has(item.unitId)||!codes.has(item.codeId)||seen.has(`${item.unitId}\u0000${item.codeId}`))throw new Error('Submission contains an invalid or duplicate judgment.');seen.add(`${item.unitId}\u0000${item.codeId}`);const conflict=existing.some(old=>old.sessionId===session.id&&old.reviewerId===reviewerId&&old.unitId===item.unitId&&old.codeId===item.codeId);if(conflict)conflicts.push(`${item.unitId}:${item.codeId}`);const id=crypto.randomUUID();judgmentIds.set(item.id,id);return {...item,id,status:conflict?'draft' as const:item.status}});
 const incomingIds=new Set(packageJudgments.map(item=>item.id));const evidence=packageEvidence.map(item=>{if(!incomingIds.has(item.judgmentId??'')||!units.has(item.unitId)||authorized.get(item.unitId)!==packageUnits.find(unit=>unit.id===item.unitId)?.text||item.startOffset<0||item.endOffset<=item.startOffset||item.text!==authorized.get(item.unitId)?.slice(item.startOffset,item.endOffset))throw new Error('Reviewer submission contains invalid text evidence.');return {...item,id:crypto.randomUUID(),judgmentId:judgmentIds.get(item.judgmentId!)!,reviewerId,sessionId:session.id}});
 return {judgments,conflicts,evidence};
}
