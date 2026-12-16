import type {ParsedTable} from '../importers';
import type {CodingSessionRecord,CodebookRecord,CodingJudgmentRecord} from './types';

export type CodingTableFormat='long'|'wide';
export interface LongCodingColumns {unit:string;reviewer:string;code:string;value:string}
export interface CodingImportResult {judgments:CodingJudgmentRecord[];skipped:number}

/** Maps a researcher-reviewed table into session-bound independent judgments. */
export function parseCodingTable(table:ParsedTable,session:CodingSessionRecord,book:CodebookRecord,format:CodingTableFormat,valueMap:Record<string,string>,unitColumn:string,longColumns?:LongCodingColumns){
 const index=new Map(table.headers.map((header,i)=>[header,i]));
 const column=(name:string)=>{const found=index.get(name);if(found===undefined)throw new Error(`Mapped column “${name}” is not present in the selected sheet.`);return found};
 const unitIndex=column(unitColumn),reviewers=new Set(session.reviewerIds),units=new Set(session.unitIds),codes=new Map(book.codes.flatMap(code=>[[code.code,code.id] as const,[code.id,code.id] as const]));
 const mappings=new Map(Object.entries(valueMap));if(!mappings.size)throw new Error('Map source judgment values explicitly before importing.');
 const getValue=(source:string)=>{if(!mappings.has(source))throw new Error(`No explicit mapping exists for source value “${source}”.`);const mapped=mappings.get(source)!;if(!session.classScale.includes(mapped))throw new Error(`Mapped value “${mapped}” is outside this session’s class scale.`);return mapped};
 const rows:Array<{unit:string;reviewer:string;code:string;value:string;row:number}>=[];let skipped=0;
 if(format==='long'){
  if(!longColumns)throw new Error('Long-format column mapping is required.');
  const reviewerIndex=column(longColumns.reviewer),codeIndex=column(longColumns.code),valueIndex=column(longColumns.value);
  table.rows.forEach((row,i)=>{const value=(row[valueIndex]??'').trim();if(!value){skipped++;return}rows.push({unit:(row[unitIndex]??'').trim(),reviewer:(row[reviewerIndex]??'').trim(),code:(row[codeIndex]??'').trim(),value,row:i+2})});
 }else{
  const valueColumns=table.headers.flatMap((header,i)=>{if(i===unitIndex)return[];for(const reviewer of session.reviewerIds){const suffix=`_${reviewer}`;if(header.endsWith(suffix)){const code=header.slice(0,-suffix.length),codeId=codes.get(code);if(!codeId)throw new Error(`Wide-format column “${header}” does not map to a code in the frozen codebook.`);return [{header,index:i,reviewer,code,codeId}]}}return[]});
  if(!valueColumns.length)throw new Error('Wide format expects columns named <code>_<reviewer ID>, for example C1_Reviewer-A.');
  table.rows.forEach((row,i)=>{for(const item of valueColumns){const value=(row[item.index]??'').trim();if(!value){skipped++;continue}rows.push({unit:(row[unitIndex]??'').trim(),reviewer:item.reviewer,code:item.code,value,row:i+2})}});
 }
 const seen=new Set<string>(),now=new Date().toISOString();const judgments: CodingJudgmentRecord[]=rows.map(item=>{const unitId=item.unit,reviewerId=item.reviewer,codeId=codes.get(item.code);if(!unitId||!units.has(unitId))throw new Error(`Row ${item.row}: unit “${unitId}” is missing from this session.`);if(!reviewers.has(reviewerId))throw new Error(`Row ${item.row}: reviewer “${reviewerId}” is not assigned to this session.`);if(!codeId)throw new Error(`Row ${item.row}: code “${item.code}” is missing from the frozen codebook.`);const key=`${unitId}\u0000${reviewerId}\u0000${codeId}`;if(seen.has(key))throw new Error(`Duplicate unit/reviewer/code combination at row ${item.row}.`);seen.add(key);return {id:crypto.randomUUID(),sessionId:session.id,reviewerId,unitId,codeId,value:getValue(item.value),justification:'Imported from researcher-mapped coding table.',status:'final',createdAt:now}});
 return {judgments,skipped};
}
