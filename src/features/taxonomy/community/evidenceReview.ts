export interface CommunityCandidateSegment { responseRecordId:string; text:string; matchedTerms:string[]; score:number }

/** Rank source responses containing terms from the selected mathematical community. */
export function rankCommunityEvidence(terms:string[],tokens:Array<{term:string;responseRecordId:string}>,records:Array<{id:string;originalText:string}>,limit=25):CommunityCandidateSegment[]{
  const selected=new Set(terms.map(term=>term.normalize('NFC').toLocaleLowerCase()));
  const matches=new Map<string,Set<string>>();
  for(const token of tokens){if(!selected.has(token.term.normalize('NFC').toLocaleLowerCase()))continue;const found=matches.get(token.responseRecordId)??new Set<string>();found.add(token.term);matches.set(token.responseRecordId,found)}
  const byId=new Map(records.map(record=>[record.id,record]));
  return [...matches.entries()].flatMap(([responseRecordId,matched])=>{const record=byId.get(responseRecordId);return record?[{responseRecordId,text:record.originalText,matchedTerms:[...matched].sort((a,b)=>a.localeCompare(b)),score:matched.size}]:[]})
    .sort((a,b)=>b.score-a.score||a.responseRecordId.localeCompare(b.responseRecordId)).slice(0,Math.max(0,limit));
}

export function validateCommunityCategoryMapping(input:{communityId:string;taxonomyId:string;categoryId:string;categoryTaxonomyId?:string;reason:string}):string|null{
  if(!input.communityId.trim()||!input.taxonomyId.trim()||!input.categoryId.trim())return 'Selecione a comunidade, a taxonomia e a categoria.';
  if(input.categoryTaxonomyId!==input.taxonomyId)return 'A categoria selecionada não pertence à taxonomia escolhida.';
  if(!input.reason.trim())return 'Registre a justificativa da associação.';
  return null;
}
