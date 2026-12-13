import Papa from 'papaparse';
import type {ImportDiagnostic,SourceArtifact} from './models';

export const MAX_IMPORT_FILE_BYTES=25*1024*1024;
export const MAX_IMPORT_ROWS=50_000;
export const MAX_IMPORT_COLUMNS=200;

export type TextEncoding='utf-8'|'utf-16le'|'utf-16be'|'windows-1252';
export interface ParsedTable {
  sheetName:string;
  headers:string[];
  rows:string[][];
  pageNumbers?:Array<number|undefined>;
  diagnostics:ImportDiagnostic[];
}
export interface ParsedWorkbook {sheets:ParsedTable[];diagnostics:ImportDiagnostic[]}

function guardDimensions(rowCount:number,columnCount:number){
  if(rowCount>MAX_IMPORT_ROWS)throw new Error(`Arquivo excede o limite de ${MAX_IMPORT_ROWS.toLocaleString()} linhas.`);
  if(columnCount>MAX_IMPORT_COLUMNS)throw new Error(`Arquivo excede o limite de ${MAX_IMPORT_COLUMNS} colunas.`);
}

export function decodeText(bytes:ArrayBuffer,encoding:TextEncoding|'auto'='auto'){
  const data=new Uint8Array(bytes);let selected:TextEncoding=encoding==='auto'?'utf-8':encoding;
  if(encoding==='auto'){
    if(data[0]===0xff&&data[1]===0xfe)selected='utf-16le';
    else if(data[0]===0xfe&&data[1]===0xff)selected='utf-16be';
  }
  return new TextDecoder(selected,{fatal:true}).decode(data).replace(/^\uFEFF/,'');
}

export function parseCsv(text:string,delimiter=''):ParsedTable{
  const parsed=Papa.parse<string[]>(text,{header:false,skipEmptyLines:false,dynamicTyping:false,delimiter,worker:false});
  const diagnostics:ImportDiagnostic[]=parsed.errors.map(error=>({code:`csv-${error.code}`,severity:error.code==='UndetectableDelimiter'?'warning':'error',message:error.message,rowNumber:(error.row??0)+1}));
  const matrix=parsed.data;
  if(!matrix.length)throw new Error('CSV não contém cabeçalho.');
  const headers=matrix[0].map(value=>String(value??'').trim());
  guardDimensions(Math.max(0,matrix.length-1),headers.length);
  if(headers.some(header=>!header))diagnostics.push({code:'empty-header',severity:'error',message:'O cabeçalho possui uma coluna sem nome.'});
  const seen=new Set<string>();
  for(const header of headers){const key=header.toLocaleLowerCase();if(seen.has(key)){diagnostics.push({code:'duplicate-header',severity:'error',message:`Cabeçalho duplicado: ${header}`,columnHeader:header})}seen.add(key)}
  const rows:string[][]=[];
  matrix.slice(1).forEach((row,index)=>{
    const values=headers.map((_,column)=>String(row[column]??''));
    const empty=values.every(value=>!value.trim());
    if(!empty&&values.length!==row.length)diagnostics.push({code:'row-width-mismatch',severity:'error',message:`Linha com ${row.length} campos; esperados ${headers.length}.`,rowNumber:index+2});
    if(empty)diagnostics.push({code:'empty-row',severity:'warning',message:'Linha vazia ignorada.',rowNumber:index+2});
    rows.push(values);
  });
  return {sheetName:'CSV',headers,rows,diagnostics};
}

export async function parseXlsx(bytes:ArrayBuffer):Promise<ParsedWorkbook>{
  if(bytes.byteLength>MAX_IMPORT_FILE_BYTES)throw new Error('Arquivo excede o limite de 25 MiB.');
  const readWorkbook=(await import('read-excel-file/browser')).default;
  const workbook=await readWorkbook(bytes,{worker:false});
  const diagnostics:ImportDiagnostic[]=[];
  if(!workbook.length)throw new Error('A planilha não contém abas legíveis.');
  const sheets=workbook.map(sheet=>{
    const rowCount=sheet.data.length,columnCount=Math.max(0,...sheet.data.map(row=>row.length));
    guardDimensions(Math.max(0,rowCount-1),columnCount);
    const headers=Array.from({length:columnCount},(_,index)=>String(sheet.data[0]?.[index]??'').trim());
    if(headers.some(header=>!header))diagnostics.push({code:'empty-header',severity:'error',message:`A aba “${sheet.sheet}” possui uma coluna sem cabeçalho.`});
    const seen=new Set<string>();for(const header of headers){const key=header.toLocaleLowerCase();if(seen.has(key))diagnostics.push({code:'duplicate-header',severity:'error',message:`Cabeçalho duplicado na aba “${sheet.sheet}”: ${header}`,columnHeader:header});seen.add(key)}
    const rows:string[][]=[];
    for(let index=1;index<rowCount;index++){
      const row=sheet.data[index];const values=headers.map((_,column)=>{const value=row[column];return value instanceof Date?value.toISOString():String(value??'')});
      const rowNumber=index+1;
      if(values.every(value=>!value.trim()))diagnostics.push({code:'empty-row',severity:'warning',message:'Linha vazia ignorada.',rowNumber});
      rows.push(values);
    }
    return {sheetName:sheet.sheet,headers,rows,diagnostics:[]};
  });
  return {sheets,diagnostics};
}

export function createTextTable(text:string,fileName:string,format:SourceArtifact['format'],pageTexts?:string[]):ParsedTable{
  if(!text.trim())throw new Error('O arquivo não contém texto legível.');
  const pages=pageTexts?.length?pageTexts:[text];
  return {sheetName:fileName,headers:['Response text'],rows:pages.map(page=>[page]),pageNumbers:pageTexts?.length?pages.map((_,index)=>index+1):undefined,diagnostics:[]};
}

export function isBlockingDiagnostic(diagnostic:ImportDiagnostic){return diagnostic.severity==='error'}
