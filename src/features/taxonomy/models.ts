export type ResearchLanguage='pt-BR'|'en-US'|'other';
export type ScientificProjectStatus='active'|'archived';
export type AnalysisUnitKind='document'|'page'|'response'|'sentence'|'segment'|'respondent';

export interface ScientificProject {
  id:string;
  title:string;
  description:string;
  researchQuestion:string;
  researchArea:string;
  language:ResearchLanguage;
  responsiblePerson:string;
  status:ScientificProjectStatus;
  corpusRevisionIds:string[];
  experimentIds:string[];
  taxonomyVersionIds:string[];
  codebookVersionIds:string[];
  codingSessionIds:string[];
  reportIds:string[];
  createdAt:string;
  updatedAt:string;
}

export interface SourceArtifact {
  id:string;
  fileName:string;
  mimeType:string;
  format:'csv'|'xlsx'|'txt'|'md'|'docx'|'pdf';
  sizeBytes:number;
  sha256:string;
  original:Blob;
}

export interface SourceLocation {
  fileName:string;
  format:SourceArtifact['format'];
  rowNumber?:number;
  sheetName?:string;
  columnHeader?:string;
  columnIndex?:number;
  pageNumber?:number;
  startOffset?:number;
  endOffset?:number;
}

export interface ResponseRecord {
  id:string;
  respondentId?:string;
  responseId:string;
  documentId:string;
  questionId?:string;
  questionText?:string;
  originalText:string;
  language?:string;
  date?:string;
  group?:string;
  externalReference?:string;
  pageNumber?:number;
  metadata:Record<string,string>;
  source:SourceLocation[];
}

export interface TextSegment {
  id:string;
  responseRecordId:string;
  text:string;
  startOffset:number;
  endOffset:number;
}

export interface AnalysisUnit {
  id:string;
  kind:AnalysisUnitKind;
  text:string;
  respondentId?:string;
  sourceRecordIds:string[];
  sourceLocations:SourceLocation[];
  segments:TextSegment[];
}

export interface UnitConfiguration {
  segmentationUnit:AnalysisUnitKind;
  cooccurrenceUnit:AnalysisUnitKind;
  samplingUnit:AnalysisUnitKind;
  inferenceUnit:AnalysisUnitKind;
}

export interface ImportColumnMapping {
  respondentId?:string;
  responseId?:string;
  documentId?:string;
  questionId?:string;
  questionText?:string;
  date?:string;
  language?:string;
  group?:string;
  externalReference?:string;
  pageNumber?:string;
  responseColumns:string[];
}

export interface ImportDiagnostic {
  code:string;
  severity:'error'|'warning'|'info';
  message:string;
  rowNumber?:number;
  columnHeader?:string;
  count?:number;
}

export interface CorpusRevision {
  id:string;
  projectId:string;
  revisionNumber:number;
  name:string;
  schemaVersion:1;
  sourceArtifact:SourceArtifact;
  sourceSheet?:string;
  importedAt:string;
  fieldMapping:ImportColumnMapping;
  unitConfiguration:UnitConfiguration;
  records:ResponseRecord[];
  analysisUnits:AnalysisUnit[];
  diagnostics:ImportDiagnostic[];
  respondentCount:number;
}

export const ANALYSIS_UNIT_OPTIONS:AnalysisUnitKind[]=['document','page','response','sentence','segment','respondent'];
