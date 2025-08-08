export interface DocumentMetadata {
  id: string;
  municipalityId: string;
  originalFilename: string;
  fileSize: number;
  mimeType: string;
  title?: string;
  author?: string;
  creationDate?: Date;
  lastModified?: Date;
  version?: string;
  documentType: DocumentType;
  language: string;
  hash: string;
  uploadedAt: Date;
  uploadedBy: string;
  tags: string[];
  category: DocumentCategory;
  processingStatus: ProcessingStatus;
  qualityScore?: number;
  completenessScore?: number;
}

export interface ProcessingResult {
  documentId: string;
  success: boolean;
  processingTime: number;
  extractedText: string;
  structuredContent: DocumentStructure;
  chunks: DocumentChunk[];
  embeddings: EmbeddingData[];
  errors: ProcessingError[];
  qualityMetrics: QualityMetrics;
}

export interface DocumentStructure {
  title: string;
  sections: Section[];
  tables: Table[];
  figures: Figure[];
  crossReferences: CrossReference[];
  citations: Citation[];
  glossaryTerms: GlossaryTerm[];
}

export interface Section {
  id: string;
  title: string;
  level: number;
  content: string;
  subsections: Section[];
  pageNumbers: number[];
  position: ContentPosition;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  content: string;
  type: ChunkType;
  metadata: ChunkMetadata;
  embeddingVector?: number[];
  position: ContentPosition;
  context: ChunkContext;
}

export interface ChunkMetadata {
  sectionTitle?: string;
  sectionPath: string[];
  pageNumbers: number[];
  wordCount: number;
  chunkIndex: number;
  totalChunks: number;
  overlapWith: string[];
  legalReferences: string[];
  importance: number; // 0-1 scale
}

export interface ChunkContext {
  precedingText: string;
  followingText: string;
  parentSection: string;
  relatedChunks: string[];
  legalHierarchy: string[];
}

export interface EmbeddingData {
  chunkId: string;
  vector: number[];
  model: string;
  createdAt: Date;
  dimensions: number;
}

export interface ProcessingError {
  stage: ProcessingStage;
  type: ErrorType;
  message: string;
  severity: ErrorSeverity;
  timestamp: Date;
  recoverable: boolean;
  context?: any;
}

export interface QualityMetrics {
  textExtractionQuality: number; // 0-1
  structurePreservation: number; // 0-1
  ocrAccuracy?: number; // 0-1
  completeness: number; // 0-1
  consistency: number; // 0-1
  legalStructureScore: number; // 0-1
}

export interface Table {
  id: string;
  title?: string;
  headers: string[];
  rows: string[][];
  pageNumber: number;
  position: ContentPosition;
}

export interface Figure {
  id: string;
  title?: string;
  caption?: string;
  type: FigureType;
  pageNumber: number;
  position: ContentPosition;
  extractedText?: string;
}

export interface CrossReference {
  id: string;
  sourceText: string;
  targetSection?: string;
  targetDocument?: string;
  referenceType: ReferenceType;
  validated: boolean;
}

export interface Citation {
  id: string;
  text: string;
  type: CitationType;
  source?: string;
  pageNumber: number;
  validated: boolean;
}

export interface GlossaryTerm {
  term: string;
  definition?: string;
  context: string;
  frequency: number;
  importance: number;
}

export interface ContentPosition {
  page?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  startIndex?: number;
  endIndex?: number;
}

export interface ProcessingJob {
  id: string;
  documentId: string;
  municipalityId: string;
  type: JobType;
  status: JobStatus;
  priority: JobPriority;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  progress: number; // 0-100
  currentStage: ProcessingStage;
  retryCount: number;
  maxRetries: number;
  error?: string;
  metadata: any;
}

export interface UploadRequest {
  files: File[];
  municipalityId: string;
  category: DocumentCategory;
  tags?: string[];
  metadata?: Partial<DocumentMetadata>;
}

export interface SearchRequest {
  query: string;
  municipalityId: string;
  filters?: SearchFilters;
  facets?: string[];
  top?: number;
  skip?: number;
  semanticSearch?: boolean;
  hybridSearch?: boolean;
}

export interface SearchFilters {
  documentType?: DocumentType[];
  category?: DocumentCategory[];
  dateRange?: DateRange;
  tags?: string[];
  author?: string;
  language?: string;
  qualityScoreMin?: number;
}

export interface DateRange {
  from?: Date;
  to?: Date;
}

// Enums
export enum DocumentType {
  UDO = 'UDO',
  DESIGN_MANUAL = 'DESIGN_MANUAL',
  ORDINANCE = 'ORDINANCE',
  REGULATION = 'REGULATION',
  POLICY = 'POLICY',
  PROCEDURE = 'PROCEDURE',
  GUIDELINE = 'GUIDELINE',
  FORM = 'FORM',
  OTHER = 'OTHER'
}

export enum DocumentCategory {
  ZONING = 'ZONING',
  SUBDIVISION = 'SUBDIVISION',
  BUILDING_CODES = 'BUILDING_CODES',
  ENVIRONMENTAL = 'ENVIRONMENTAL',
  TRANSPORTATION = 'TRANSPORTATION',
  UTILITIES = 'UTILITIES',
  DESIGN_STANDARDS = 'DESIGN_STANDARDS',
  PROCEDURES = 'PROCEDURES',
  FORMS = 'FORMS',
  GENERAL = 'GENERAL'
}

export enum ProcessingStatus {
  PENDING = 'PENDING',
  UPLOADING = 'UPLOADING',
  VALIDATING = 'VALIDATING',
  EXTRACTING = 'EXTRACTING',
  ANALYZING = 'ANALYZING',
  CHUNKING = 'CHUNKING',
  EMBEDDING = 'EMBEDDING',
  INDEXING = 'INDEXING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED'
}

export enum ProcessingStage {
  UPLOAD = 'UPLOAD',
  VALIDATION = 'VALIDATION',
  EXTRACTION = 'EXTRACTION',
  ANALYSIS = 'ANALYSIS',
  CHUNKING = 'CHUNKING',
  EMBEDDING = 'EMBEDDING',
  INDEXING = 'INDEXING',
  COMPLETION = 'COMPLETION'
}

export enum ChunkType {
  SECTION = 'SECTION',
  SUBSECTION = 'SUBSECTION',
  PARAGRAPH = 'PARAGRAPH',
  TABLE = 'TABLE',
  FIGURE = 'FIGURE',
  LIST = 'LIST',
  DEFINITION = 'DEFINITION',
  CITATION = 'CITATION'
}

export enum ErrorType {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  EXTRACTION_ERROR = 'EXTRACTION_ERROR',
  OCR_ERROR = 'OCR_ERROR',
  EMBEDDING_ERROR = 'EMBEDDING_ERROR',
  INDEXING_ERROR = 'INDEXING_ERROR',
  STORAGE_ERROR = 'STORAGE_ERROR',
  NETWORK_ERROR = 'NETWORK_ERROR',
  TIMEOUT_ERROR = 'TIMEOUT_ERROR',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR'
}

export enum ErrorSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL'
}

export enum FigureType {
  IMAGE = 'IMAGE',
  DIAGRAM = 'DIAGRAM',
  CHART = 'CHART',
  MAP = 'MAP',
  ILLUSTRATION = 'ILLUSTRATION'
}

export enum ReferenceType {
  SECTION = 'SECTION',
  SUBSECTION = 'SUBSECTION',
  TABLE = 'TABLE',
  FIGURE = 'FIGURE',
  APPENDIX = 'APPENDIX',
  EXTERNAL = 'EXTERNAL'
}

export enum CitationType {
  LEGAL = 'LEGAL',
  REGULATORY = 'REGULATORY',
  ACADEMIC = 'ACADEMIC',
  TECHNICAL = 'TECHNICAL',
  POLICY = 'POLICY'
}

export enum JobType {
  INITIAL_PROCESSING = 'INITIAL_PROCESSING',
  REPROCESSING = 'REPROCESSING',
  REINDEXING = 'REINDEXING',
  UPDATE_EMBEDDINGS = 'UPDATE_EMBEDDINGS',
  QUALITY_CHECK = 'QUALITY_CHECK'
}

export enum JobStatus {
  QUEUED = 'QUEUED',
  RUNNING = 'RUNNING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  RETRYING = 'RETRYING'
}

export enum JobPriority {
  LOW = 1,
  NORMAL = 2,
  HIGH = 3,
  CRITICAL = 4
}