// Frontend types that match the backend document types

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
  uploadedAt: Date;
  uploadedBy: string;
  tags: string[];
  category: DocumentCategory;
  processingStatus: ProcessingStatus;
  qualityScore?: number;
  completenessScore?: number;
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

export interface SearchResult {
  document: {
    id: string;
    documentId: string;
    content: string;
    sectionTitle?: string;
    sectionPath: string[];
    chunkType: string;
    pageNumbers: number[];
    importance: number;
    documentType: string;
    category: string;
    tags: string[];
    title?: string;
    author?: string;
    uploadedAt: string;
  };
  score: number;
  highlights: { [field: string]: string[] };
  rerankerScore?: number;
}

export interface SearchResponse {
  results: SearchResult[];
  totalCount: number;
  facets: { [key: string]: FacetResult[] };
  queryTime: number;
}

export interface FacetResult {
  value: string;
  count: number;
}

// Upload related types
export interface UploadRequest {
  files: File[];
  municipalityId: string;
  category: DocumentCategory;
  tags?: string[];
  metadata?: Partial<DocumentMetadata>;
}

export interface UploadResponse {
  message: string;
  document?: DocumentUploadResult;
  documents?: DocumentUploadResult[];
}

export interface DocumentUploadResult {
  id: string;
  originalFilename: string;
  fileSize: number;
  documentType: DocumentType;
  category: DocumentCategory;
  processingStatus: ProcessingStatus;
  uploadedAt: string;
}

// Processing status types
export interface ProcessingJobStatus {
  status: JobStatus;
  progress: number;
  currentStage: ProcessingStage;
  error?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface DocumentStatusResponse {
  document: {
    id: string;
    originalFilename: string;
    fileSize: number;
    documentType: string;
    category: string;
    processingStatus: ProcessingStatus;
    uploadedAt: string;
    qualityScore?: number;
    completenessScore?: number;
  };
  processing: ProcessingJobStatus | null;
}

// Queue status types
export interface QueueStats {
  queue: {
    activeJobs: number;
    queuedJobs: number;
    completedJobs: number;
    failedJobs: number;
    retryingJobs: number;
  };
  timestamp: string;
}

// API Error types
export interface ApiError {
  error: string;
  details?: string;
}

// Health check types
export interface HealthCheck {
  status: 'healthy' | 'unhealthy';
  services?: {
    [serviceName: string]: {
      status: string;
      [key: string]: any;
    };
  };
  timestamp: string;
  error?: string;
}

// Component prop types
export interface DocumentListProps {
  municipalityId: string;
  documents: DocumentMetadata[];
  loading?: boolean;
  onRefresh?: () => void;
  onDelete?: (documentId: string) => void;
  onView?: (documentId: string) => void;
  onReprocess?: (documentId: string) => void;
}

export interface SearchProps {
  municipalityId: string;
  onSearch?: (results: SearchResponse) => void;
  defaultQuery?: string;
  showFilters?: boolean;
  showAdvanced?: boolean;
}

export interface DocumentViewerProps {
  documentId: string;
  highlightTerms?: string[];
  showMetadata?: boolean;
  showProcessingInfo?: boolean;
}

// Utility types
export type SortField = 'uploadedAt' | 'originalFilename' | 'fileSize' | 'qualityScore';
export type SortDirection = 'asc' | 'desc';

export interface SortOptions {
  field: SortField;
  direction: SortDirection;
}

export interface PaginationOptions {
  skip: number;
  take: number;
  hasMore: boolean;
}

// Form types
export interface DocumentFormData {
  category: DocumentCategory;
  tags: string[];
  title?: string;
  author?: string;
  notes?: string;
}

export interface SearchFormData {
  query: string;
  filters: SearchFilters;
  sortBy: SortField;
  sortDirection: SortDirection;
}

// Event types
export interface DocumentUploadEvent {
  type: 'upload-start' | 'upload-progress' | 'upload-complete' | 'upload-error';
  documentId?: string;
  filename: string;
  progress?: number;
  error?: string;
}

export interface DocumentProcessingEvent {
  type: 'processing-start' | 'processing-progress' | 'processing-complete' | 'processing-error';
  documentId: string;
  stage?: ProcessingStage;
  progress?: number;
  error?: string;
}

// State management types
export interface DocumentState {
  documents: { [id: string]: DocumentMetadata };
  searchResults: SearchResult[];
  searchQuery: string;
  filters: SearchFilters;
  loading: boolean;
  error: string | null;
  selectedDocument: string | null;
  uploadProgress: { [fileId: string]: number };
}

export interface DocumentActions {
  uploadDocument: (file: File, metadata: DocumentFormData) => Promise<void>;
  searchDocuments: (query: string, filters?: SearchFilters) => Promise<void>;
  deleteDocument: (documentId: string) => Promise<void>;
  reprocessDocument: (documentId: string) => Promise<void>;
  setSelectedDocument: (documentId: string | null) => void;
  clearSearchResults: () => void;
  setFilters: (filters: SearchFilters) => void;
}

// Context types
export interface DocumentContextValue {
  state: DocumentState;
  actions: DocumentActions;
}

// Configuration types
export interface DocumentConfig {
  maxFileSize: number;
  maxFiles: number;
  allowedTypes: string[];
  autoRefreshInterval: number;
  defaultCategory: DocumentCategory;
  defaultTags: string[];
}

export interface ApiConfig {
  baseUrl: string;
  timeout: number;
  retries: number;
  rateLimitDelay: number;
}

// Analytics types
export interface DocumentAnalytics {
  totalDocuments: number;
  documentsByType: { [type: string]: number };
  documentsByCategory: { [category: string]: number };
  processingStats: {
    completed: number;
    failed: number;
    pending: number;
  };
  averageProcessingTime: number;
  qualityDistribution: { [range: string]: number };
}

// Export utility type for component refs
export interface DocumentComponentRef {
  refresh: () => void;
  reset: () => void;
  focus: () => void;
}