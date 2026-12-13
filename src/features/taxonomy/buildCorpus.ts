import type {AnalysisUnit,CorpusRevision,ImportColumnMapping,ImportDiagnostic,ResponseRecord,SourceArtifact,TextSegment,UnitConfiguration} from './models';
import type {ParsedTable} from './importers';

const valueAt=(headers:string[],row:string[],column?:string)=>column?String(row[headers.indexOf(column)]??'').trim():'';
const makeId=()=>crypto.randomUUID();

function segmentRecord(record:ResponseRecord):TextSegment{
  return {id:makeId(),responseRecordId:record.id,text:record.originalText,startOffset:0,endOffset:record.originalText.length};
}

function buildUnits(records:ResponseRecord[],kind:UnitConfiguration['segmentationUnit'],diagnostics:ImportDiagnostic[]):AnalysisUnit[]{
  if(kind==='document'||kind==='page'||kind==='respondent'){
    const groups=new Map<string,ResponseRecord[]>();
    for(const record of records){
      const key=kind==='respondent'?record.respondentId:kind==='page'?`${record.documentId}::${record.pageNumber??''}`:record.documentId;
      if(!key||kind==='page'&&record.pageNumber===undefined){diagnostics.push({code:`missing-${kind}-unit-key`,severity:'error',message:kind==='respondent'?'Selecione um identificador de respondente para agrupar por respondente.':'Selecione um identificador de documento ou página para esta unidade.',rowNumber:record.source[0]?.rowNumber});continue}
      groups.set(key,[...(groups.get(key)??[]),record]);
    }
    return [...groups].map(([key,items])=>{let offset=0;const segments=items.map((item,index)=>{const startOffset=offset;const endOffset=startOffset+item.originalText.length;offset=endOffset+(index<items.length-1?1:0);return{id:makeId(),responseRecordId:item.id,text:item.originalText,startOffset,endOffset}});return{id:`unit-${kind}-${makeId()}`,kind,text:items.map(item=>item.originalText).join('\n'),respondentId:kind==='respondent'?key:undefined,sourceRecordIds:items.map(item=>item.id),sourceLocations:items.flatMap(item=>item.source),segments}});
  }
  if(kind==='sentence'){
    return records.flatMap(record=>{
      const expression=/[^.!?]+(?:[.!?]+|$)/gu;const units:AnalysisUnit[]=[];let match:RegExpExecArray|null;
      while((match=expression.exec(record.originalText))){const leading=match[0].search(/\S/u);if(leading<0)continue;const trailing=match[0].trimEnd().length;const start=match.index+leading,end=match.index+trailing,text=record.originalText.slice(start,end);const location={...record.source[0],startOffset:start,endOffset:end};units.push({id:`sentence-${makeId()}`,kind,text,respondentId:record.respondentId,sourceRecordIds:[record.id],sourceLocations:[location],segments:[{id:`segment-${makeId()}`,responseRecordId:record.id,text,startOffset:start,endOffset:end}]})}
      return units;
    });
  }
  return records.map(record=>({id:`unit-${kind}-${makeId()}`,kind,text:record.originalText,respondentId:record.respondentId,sourceRecordIds:[record.id],sourceLocations:record.source,segments:[segmentRecord(record)]}));
}

export function buildCorpusRevision(input:{id:string;projectId:string;revisionNumber:number;name:string;sourceArtifact:SourceArtifact;sourceSheet?:string;table:ParsedTable;fieldMapping:ImportColumnMapping;unitConfiguration:UnitConfiguration;now?:string}):CorpusRevision{
  const {table,fieldMapping,sourceArtifact}=input;const diagnostics=[...table.diagnostics];const unitConfiguration={...input.unitConfiguration,cooccurrenceUnit:input.unitConfiguration.cooccurrenceUnit??input.unitConfiguration.segmentationUnit};
  if(!fieldMapping.responseColumns.length)diagnostics.push({code:'missing-response-column',severity:'error',message:'Selecione pelo menos uma coluna de resposta.'});
  const records:ResponseRecord[]=[];const responseHashes=new Map<string,number>();const repeatedTexts=new Map<string,number>();let usableRows=0;
  table.rows.forEach((row,index)=>{
    const rowNumber=index+2;
    if(row.every(value=>!String(value??'').trim()))return;
    usableRows++;
    const mappedRespondent=valueAt(table.headers,row,fieldMapping.respondentId);
    if(fieldMapping.respondentId&&!mappedRespondent)diagnostics.push({code:'missing-respondent-id',severity:'warning',message:'Linha sem identificador de respondente.',rowNumber,columnHeader:fieldMapping.respondentId});
    for(const responseColumn of fieldMapping.responseColumns){
      const columnIndex=table.headers.indexOf(responseColumn);if(columnIndex<0)continue;
      const originalText=String(row[columnIndex]??'');if(!originalText.trim()){diagnostics.push({code:'empty-response',severity:'warning',message:'Resposta vazia ignorada.',rowNumber,columnHeader:responseColumn});continue}
      const sourceResponseId=valueAt(table.headers,row,fieldMapping.responseId);
      const responseId=sourceResponseId?(fieldMapping.responseColumns.length>1?`${sourceResponseId}::${responseColumn}`:sourceResponseId):`row-${rowNumber}${fieldMapping.responseColumns.length>1?`::${responseColumn}`:''}`;
      const duplicateKey=responseId.toLocaleLowerCase();const duplicateCount=responseHashes.get(duplicateKey)??0;responseHashes.set(duplicateKey,duplicateCount+1);
      if(duplicateCount)diagnostics.push({code:'duplicate-response-id',severity:'warning',message:'Identificador de resposta repetido. Os registros foram preservados.',rowNumber,columnHeader:fieldMapping.responseId});
      const sourceLocation={fileName:sourceArtifact.fileName,format:sourceArtifact.format,rowNumber,sheetName:input.sourceSheet||table.sheetName,columnHeader:responseColumn,columnIndex:columnIndex+1,pageNumber:table.pageNumbers?.[index]??(fieldMapping.pageNumber?Number(valueAt(table.headers,row,fieldMapping.pageNumber))||undefined:undefined)};
      const mappedColumns=new Set(Object.values(fieldMapping).filter((value):value is string=>typeof value==='string'));
      const metadata=Object.fromEntries(table.headers.filter((header,column)=>!mappedColumns.has(header)&&!fieldMapping.responseColumns.includes(header)).map(header=>[header,String(row[table.headers.indexOf(header)]??'')]));
      const record:ResponseRecord={id:makeId(),respondentId:mappedRespondent||undefined,responseId,documentId:valueAt(table.headers,row,fieldMapping.documentId)||sourceArtifact.id,questionId:valueAt(table.headers,row,fieldMapping.questionId)||undefined,questionText:(fieldMapping.responseColumns.length>1?responseColumn:undefined)||valueAt(table.headers,row,fieldMapping.questionText)||undefined,originalText,language:valueAt(table.headers,row,fieldMapping.language)||undefined,date:valueAt(table.headers,row,fieldMapping.date)||undefined,group:valueAt(table.headers,row,fieldMapping.group)||undefined,externalReference:valueAt(table.headers,row,fieldMapping.externalReference)||undefined,pageNumber:sourceLocation.pageNumber,metadata,source:[sourceLocation]};
      records.push(record);
      const normalized=originalText.normalize('NFC').trim().toLocaleLowerCase();if(normalized){const n=repeatedTexts.get(normalized)??0;repeatedTexts.set(normalized,n+1)}
    }
  });
  if(usableRows===0)diagnostics.push({code:'no-data-rows',severity:'error',message:'O arquivo não possui linhas de resposta para importar.'});
  for(const [text,count] of repeatedTexts)if(count>1)diagnostics.push({code:'possible-duplicate-text',severity:'warning',message:`Texto idêntico encontrado ${count} vezes. Registros repetidos foram preservados.`,count});
  if(unitConfiguration.segmentationUnit==='respondent'&&!fieldMapping.respondentId)diagnostics.push({code:'respondent-unit-needs-mapping',severity:'error',message:'A unidade “respondente” exige o mapeamento de Respondent ID.'});
  if(unitConfiguration.segmentationUnit==='page'&&!fieldMapping.pageNumber&&!table.pageNumbers?.some(Boolean))diagnostics.push({code:'page-unit-needs-mapping',severity:'error',message:'A unidade “página” exige dados de página na origem.'});
  const analysisUnits=buildUnits(records,unitConfiguration.segmentationUnit,diagnostics);
  return {id:input.id,projectId:input.projectId,revisionNumber:input.revisionNumber,name:input.name,schemaVersion:1,sourceArtifact,sourceSheet:input.sourceSheet||undefined,importedAt:input.now??new Date().toISOString(),fieldMapping,unitConfiguration,records,analysisUnits,diagnostics,respondentCount:new Set(records.map(record=>record.respondentId).filter((value):value is string=>Boolean(value))).size};
}
