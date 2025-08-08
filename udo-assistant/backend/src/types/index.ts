// Core Types for Municipality Management System

export interface Municipality {
  id: string;
  name: string;
  state: string;
  county?: string;
  population?: number;
  area?: number; // square miles
  website?: string;
  contactInfo: ContactInfo;
  geography: GeographicInfo;
  assistantConfig: AssistantConfig;
  documentCategories: DocumentCategory[];
  status: MunicipalityStatus;
  metadata: MunicipalityMetadata;
  createdAt: Date;
  updatedAt: Date;
}

export interface ContactInfo {
  primaryContact: string;
  email: string;
  phone: string;
  address: Address;
  alternateContacts?: Contact[];
}

export interface Address {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

export interface Contact {
  name: string;
  title: string;
  email: string;
  phone?: string;
  department?: string;
}

export interface GeographicInfo {
  latitude: number;
  longitude: number;
  bounds?: BoundingBox;
  timezone: string;
  zipCodes: string[];
  neighborhoods?: string[];
}

export interface BoundingBox {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface AssistantConfig {
  assistantId?: string;
  isActive: boolean;
  configuration: {
    model: string;
    instructions: string;
    tools: string[];
    vectorStoreId?: string;
  };
  performance: {
    totalQueries: number;
    avgResponseTime: number;
    satisfactionScore?: number;
  };
  lastUpdated: Date;
}

export interface DocumentCategory {
  id: string;
  name: string;
  description: string;
  documentTypes: DocumentType[];
  isRequired: boolean;
  sortOrder: number;
}

export interface DocumentType {
  id: string;
  name: string;
  description: string;
  fileExtensions: string[];
  maxSizeBytes: number;
  isRequired: boolean;
  versionControlEnabled: boolean;
}

export interface Document {
  id: string;
  municipalityId: string;
  categoryId: string;
  typeId: string;
  filename: string;
  originalFilename: string;
  version: number;
  size: number;
  mimeType: string;
  checksum: string;
  metadata: DocumentMetadata;
  status: DocumentStatus;
  workflow: DocumentWorkflow;
  searchIndex: SearchIndexInfo;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentMetadata {
  title: string;
  description?: string;
  author?: string;
  subject?: string;
  keywords: string[];
  extractedText?: string;
  pageCount?: number;
  language?: string;
  customFields: Record<string, any>;
}

export interface DocumentWorkflow {
  status: DocumentWorkflowStatus;
  submittedBy: string;
  submittedAt: Date;
  reviewedBy?: string;
  reviewedAt?: Date;
  approvedBy?: string;
  approvedAt?: Date;
  rejectionReason?: string;
  history: WorkflowEvent[];
}

export interface WorkflowEvent {
  action: string;
  performedBy: string;
  performedAt: Date;
  notes?: string;
}

export interface SearchIndexInfo {
  isIndexed: boolean;
  indexedAt?: Date;
  indexingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  indexingErrors?: string[];
  searchableFields: string[];
}

export interface MunicipalityRequest {
  id: string;
  requestType: 'new_municipality' | 'update_municipality' | 'add_documents';
  municipalityInfo: Partial<Municipality>;
  requesterInfo: RequesterInfo;
  status: RequestStatus;
  priority: RequestPriority;
  adminNotes?: string;
  documents?: RequestDocument[];
  workflow: RequestWorkflow;
  createdAt: Date;
  updatedAt: Date;
}

export interface RequesterInfo {
  name: string;
  title?: string;
  organization?: string;
  email: string;
  phone?: string;
  verificationStatus: 'pending' | 'verified' | 'rejected';
  verificationDocuments?: string[];
}

export interface RequestDocument {
  filename: string;
  category: string;
  type: string;
  size: number;
  uploadedAt: Date;
  status: 'uploaded' | 'processing' | 'approved' | 'rejected';
}

export interface RequestWorkflow {
  status: RequestWorkflowStatus;
  submittedAt: Date;
  assignedTo?: string;
  assignedAt?: Date;
  reviewedBy?: string;
  reviewedAt?: Date;
  approvedBy?: string;
  approvedAt?: Date;
  rejectionReason?: string;
  estimatedCompletion?: Date;
  history: WorkflowEvent[];
}

export interface User {
  id: string;
  username: string;
  email: string;
  name: string;
  roles: UserRole[];
  permissions: Permission[];
  municipalityAccess: string[]; // Municipality IDs the user can access
  isActive: boolean;
  lastLogin?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserRole {
  id: string;
  name: string;
  description: string;
  permissions: Permission[];
  level: number; // Hierarchy level
}

export interface Permission {
  resource: string;
  actions: string[]; // create, read, update, delete, approve, etc.
  conditions?: Record<string, any>;
}

export interface SystemStatus {
  municipalities: {
    total: number;
    active: number;
    pendingSetup: number;
  };
  documents: {
    total: number;
    indexed: number;
    pendingReview: number;
    processingErrors: number;
  };
  requests: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
  };
  assistants: {
    total: number;
    active: number;
    errors: number;
  };
  storage: {
    totalSizeBytes: number;
    documentsCount: number;
    averageSizeMB: number;
  };
  performance: {
    avgQueryResponseTime: number;
    systemUptime: number;
    errorRate: number;
  };
  lastUpdated: Date;
}

// Enums
export enum MunicipalityStatus {
  SETUP_PENDING = 'setup_pending',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
  ARCHIVED = 'archived'
}

export enum DocumentStatus {
  UPLOADED = 'uploaded',
  PROCESSING = 'processing',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  INDEXED = 'indexed',
  ARCHIVED = 'archived'
}

export enum DocumentWorkflowStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PUBLISHED = 'published'
}

export enum RequestStatus {
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled'
}

export enum RequestPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent'
}

export enum RequestWorkflowStatus {
  SUBMITTED = 'submitted',
  ASSIGNED = 'assigned',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  COMPLETED = 'completed'
}

export interface MunicipalityMetadata {
  incorporationDate?: Date;
  governmentType?: string;
  mayorName?: string;
  councilMembers?: string[];
  demographics?: {
    medianAge?: number;
    medianIncome?: number;
    populationDensity?: number;
  };
  tags: string[];
  customFields: Record<string, any>;
}

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  meta?: {
    page?: number;
    pageSize?: number;
    total?: number;
    hasMore?: boolean;
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

// Query Filters
export interface MunicipalityFilters {
  state?: string;
  status?: MunicipalityStatus;
  search?: string;
  hasAssistant?: boolean;
  populationMin?: number;
  populationMax?: number;
  tags?: string[];
  sortBy?: 'name' | 'population' | 'createdAt' | 'updatedAt';
  sortOrder?: 'asc' | 'desc';
}

export interface DocumentFilters {
  municipalityId?: string;
  categoryId?: string;
  typeId?: string;
  status?: DocumentStatus;
  search?: string;
  dateFrom?: Date;
  dateTo?: Date;
  author?: string;
  sortBy?: 'filename' | 'createdAt' | 'updatedAt' | 'size';
  sortOrder?: 'asc' | 'desc';
}

export interface RequestFilters {
  status?: RequestStatus;
  priority?: RequestPriority;
  requestType?: string;
  assignedTo?: string;
  requesterEmail?: string;
  search?: string;
  dateFrom?: Date;
  dateTo?: Date;
  sortBy?: 'createdAt' | 'priority' | 'status';
  sortOrder?: 'asc' | 'desc';
}

// Bulk Operations
export interface BulkOperation<T> {
  items: T[];
  action: 'create' | 'update' | 'delete' | 'approve' | 'reject';
  parameters?: Record<string, any>;
}

export interface BulkResult<T> {
  successful: T[];
  failed: {
    item: T;
    error: string;
  }[];
  summary: {
    total: number;
    successful: number;
    failed: number;
  };
}

// Analytics Types
export interface AnalyticsData {
  municipalityGrowth: TimeSeriesData[];
  documentUploadTrends: TimeSeriesData[];
  requestVolume: TimeSeriesData[];
  assistantPerformance: AssistantAnalytics[];
  userActivity: UserActivityData[];
  geographicDistribution: GeographicData[];
}

export interface TimeSeriesData {
  date: Date;
  value: number;
  category?: string;
}

export interface AssistantAnalytics {
  municipalityId: string;
  municipalityName: string;
  totalQueries: number;
  avgResponseTime: number;
  satisfactionScore: number;
  topQueries: QueryAnalytics[];
  errorRate: number;
  uptime: number;
}

export interface QueryAnalytics {
  query: string;
  count: number;
  avgResponseTime: number;
  satisfactionScore: number;
}

export interface UserActivityData {
  userId: string;
  username: string;
  lastActive: Date;
  actionsCount: number;
  municipalitiesAccessed: number;
  documentsModified: number;
  requestsProcessed: number;
}

export interface GeographicData {
  state: string;
  municipalityCount: number;
  totalPopulation: number;
  avgPopulation: number;
  activeAssistants: number;
}

// WebSocket Event Types
export interface WebSocketEvent {
  type: string;
  data: any;
  timestamp: Date;
  userId?: string;
}

export interface SystemStatusUpdate extends WebSocketEvent {
  type: 'system_status_update';
  data: SystemStatus;
}

export interface DocumentProcessingUpdate extends WebSocketEvent {
  type: 'document_processing_update';
  data: {
    documentId: string;
    status: DocumentStatus;
    progress?: number;
    errors?: string[];
  };
}

export interface RequestStatusUpdate extends WebSocketEvent {
  type: 'request_status_update';
  data: {
    requestId: string;
    status: RequestStatus;
    assignedTo?: string;
    notes?: string;
  };
}
