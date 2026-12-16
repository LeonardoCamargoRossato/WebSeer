import {hashBlob} from '../../../storage/blobDigest';
import type {AnalysisUnit,CorpusRevision,ResponseRecord,ScientificProject,SourceArtifact} from '../models';
import type {TaxonomyRecord,TaxonomyCategoryRecord,CodebookRecord,CodingSessionRecord,CodingJudgmentRecord,ConsensusDecisionRecord,CodingSegmentEvidenceRecord} from './types';
import {saveScientificProjectPackage} from '../storage';

const uid=()=>crypto.randomUUID();
async function sha256(value:string){const bytes=new TextEncoder().encode(value),hash=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash),item=>item.toString(16).padStart(2,'0')).join('')}

/** Creates only synthetic records and persists the complete demonstration atomically. */
export async function createSyntheticTaxonomyDemo(){
 const now=new Date().toISOString(),projectId=uid(),revisionId=uid(),artifactId=uid(),taxonomyId=uid(),axisId=uid(),opportunityId=uid(),riskId=uid(),bookId=uid(),sessionId=uid();
 const rows=[
  {respondentId:'SYN-R1',text:'The team sees quantum computing as a future opportunity for specialized optimization.'},
  {respondentId:'SYN-R2',text:'Unstable funding and a long development cycle make adoption difficult.'},
  {respondentId:'SYN-R3',text:'Partnerships between universities and companies could build local expertise.'},
  {respondentId:'SYN-R4',text:'The organization needs a security review before testing a new technology.'}
 ];
 const csv=['respondent_id,response_text',...rows.map(row=>`${row.respondentId},"${row.text}"`)].join('\n'),original=new Blob([csv],{type:'text/csv'}),artifact:SourceArtifact={id:artifactId,fileName:'synthetic-taxonomy-demo.csv',mimeType:'text/csv',format:'csv',sizeBytes:original.size,sha256:await hashBlob(original),original};
 const records:ResponseRecord[]=rows.map((row,index)=>({id:uid(),respondentId:row.respondentId,responseId:`SYN-RESP-${index+1}`,documentId:artifactId,originalText:row.text,language:'en-US',metadata:{dataset:'synthetic'},source:[{fileName:artifact.fileName,format:'csv',rowNumber:index+2,columnHeader:'response_text',columnIndex:1}]}));
 const analysisUnits:AnalysisUnit[]=records.map((record,index)=>({id:uid(),kind:'response',text:record.originalText,respondentId:record.respondentId,sourceRecordIds:[record.id],sourceLocations:record.source,segments:[{id:uid(),responseRecordId:record.id,text:record.originalText,startOffset:0,endOffset:record.originalText.length}]}));
 const revision:CorpusRevision={id:revisionId,projectId,revisionNumber:1,name:'Synthetic educational corpus',schemaVersion:1,sourceArtifact:artifact,importedAt:now,fieldMapping:{respondentId:'respondent_id',responseColumns:['response_text']},unitConfiguration:{segmentationUnit:'response',cooccurrenceUnit:'response',samplingUnit:'respondent',inferenceUnit:'respondent'},records,analysisUnits,diagnostics:[],respondentCount:rows.length};
 const taxonomy:TaxonomyRecord={id:taxonomyId,projectId,name:'Synthetic adoption taxonomy',description:'Synthetic categories for workflow demonstration only.',createdAt:now,updatedAt:now,version:1};
 const categories:TaxonomyCategoryRecord[]=[
  {id:axisId,conceptId:axisId,version:1,taxonomyId,parentId:null,code:'AX1',name:'Technology adoption considerations',definition:'Synthetic top-level axis.',order:0,status:'active',updatedAt:now},
  {id:opportunityId,conceptId:opportunityId,version:1,taxonomyId,parentId:axisId,code:'C1',name:'Perceived opportunity',definition:'Synthetic indication of potential organizational or societal benefit.',order:1,status:'active',updatedAt:now},
  {id:riskId,conceptId:riskId,version:1,taxonomyId,parentId:axisId,code:'C2',name:'Implementation constraint',definition:'Synthetic mention of an organizational, financial, security, or timing barrier.',order:2,status:'active',updatedAt:now}
 ];
 const book:CodebookRecord={id:bookId,taxonomyId,version:1,status:'approved',createdAt:now,updatedAt:now,changeSummary:'Synthetic demonstration codebook',codes:categories.slice(1).map(item=>({id:uid(),code:item.code,name:item.name,categoryId:item.id,conceptualDefinition:item.definition,operationalDefinition:item.definition,inclusionCriteria:['Text explicitly expresses this concept.'],exclusionCriteria:['Do not infer the concept from topic mention alone.'],positiveExamples:[],counterexamples:[],instructions:'Use only the visible text; record a reason.'}))};
 const reviewerIds=['Synthetic Reviewer A','Synthetic Reviewer B'],unitIds=analysisUnits.map(item=>item.id),classScale=['present','absent'],manifest={projectId,corpusRevisionId:revisionId,taxonomyId,codebookId:bookId,unitIds,reviewerIds,mode:'single-label' as const,classScale},manifestHash=await sha256(JSON.stringify(manifest));
 const session:CodingSessionRecord={id:sessionId,...manifest,status:'independent-coding',manifestHash,createdAt:now};const targetCode=book.codes.find(item=>item.code==='C1')!;
 const judgments:CodingJudgmentRecord[]=unitIds.flatMap((unitId,index)=>{const aValue=index===1?'absent':'present',bValue=index===1?'present':aValue;return reviewerIds.map((reviewerId,rater)=>({id:uid(),sessionId,reviewerId,unitId,codeId:targetCode.id,value:rater===0?aValue:bValue,justification:'Synthetic demonstration judgment.',status:'final' as const,createdAt:now}))});
 const disagreement=judgments.filter(item=>item.unitId===unitIds[1]);const consensus:ConsensusDecisionRecord[]=[{id:uid(),sessionId,unitId:unitIds[1],codeId:targetCode.id,independentJudgmentIds:disagreement.map(item=>item.id),value:'absent',justification:'Synthetic demonstration decision; independent ratings remain unchanged.',participants:reviewerIds,decisionType:'third-value',createdAt:now}];
 const source=analysisUnits[0].text,startOffset=source.indexOf('opportunity'),codingEvidence:CodingSegmentEvidenceRecord[]=[{id:uid(),unitId:unitIds[0],sessionId,reviewerId:reviewerIds[0],judgmentId:judgments[0].id,codeId:targetCode.id,startOffset,endOffset:startOffset+'opportunity'.length,text:'opportunity',createdAt:now}];
 const project:ScientificProject={id:projectId,title:'Scientific Taxonomy & Coding Demo',description:'Synthetic educational dataset. Contains no real respondent data.',researchQuestion:'How can a research team organize synthetic technology-adoption statements?',researchArea:'Research methods demonstration',language:'en-US',responsiblePerson:'Synthetic demonstration',status:'active',corpusRevisionIds:[revisionId],experimentIds:[],taxonomyVersionIds:[taxonomyId],codebookVersionIds:[bookId],codingSessionIds:[sessionId],reportIds:[],createdAt:now,updatedAt:now};
 await saveScientificProjectPackage(project,[revision],[],{taxonomies:[taxonomy],categories,codebooks:[book],codingSessions:[session],judgments,consensus,codingEvidence});return project;
}
