// Core Types and Interfaces
export interface Municipality {
  id: string;
  name: string;
  description?: string;
  state: string;
  county?: string;
  population?: number;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
  createdAt: Date;
  updatedAt: Date;
  isActive: boolean;
  // OpenAI Assistant Configuration
  assistantId?: string;
  assistantName?: string;
  // Document Storage Configuration
  documentContainerName: string;
  searchIndexName: string;
  // RAG Configuration
  ragConfig: RAGConfiguration;
  // Metadata
  metadata?: Record<string, any>;
}

export interface RAGConfiguration {
  // Vector Search Settings
  vectorDimensions: number;
  similarityThreshold: number;
  maxResults: number;
  // Chunking Settings
  chunkSize: number;
  chunkOverlap: number;
  // OpenAI Settings
  embeddingModel: string;
  chatModel: string;
  temperature: number;
  maxTokens: number;
  systemPrompt?: string;
}

export interface Document {
  id: string;
  municipalityId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  blobUrl: string;
  // Processing Status
  processingStatus: DocumentProcessingStatus;
  processingError?: string;
  processedAt?: Date;
  // Content Metadata
  pageCount?: number;
  chunkCount?: number;
  extractedText?: string;
  // Timestamps
  uploadedAt: Date;
  updatedAt: Date;
  // Classification
  documentType: DocumentType;
  tags?: string[];
  metadata?: Record<string, any>;
}

export enum DocumentProcessingStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  DELETED = 'deleted'
}

export enum DocumentType {
  UDO = 'udo',
  DESIGN_MANUAL = 'design_manual',
  ZONING_CODE = 'zoning_code',
  BUILDING_CODE = 'building_code',
  SUBDIVISION_REGULATIONS = 'subdivision_regulations',
  OTHER = 'other'
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  municipalityId: string;
  chunkIndex: number;
  content: string;
  pageNumber?: number;
  sectionTitle?: string;
  // Vector Embeddings
  embedding?: number[];
  // Metadata for search
  metadata: {
    documentType: DocumentType;
    filename: string;
    pageNumber?: number;
    sectionTitle?: string;
    tags?: string[];
  };
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  municipalityId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  // Context Information
  sources?: DocumentSource[];
  metadata?: Record<string, any>;
}

export interface ChatSession {
  id: string;
  municipalityId: string;
  userId: string;
  title?: string;
  createdAt: Date;
  updatedAt: Date;
  lastMessageAt?: Date;
  messageCount: number;
  isActive: boolean;
  metadata?: Record<string, any>;
}

export interface DocumentSource {
  documentId: string;
  filename: string;
  pageNumber?: number;
  sectionTitle?: string;
  relevanceScore: number;
  snippet: string;
}

export interface SearchResult {
  query: string;
  municipalityId: string;
  results: DocumentSource[];
  totalResults: number;
  searchTime: number;
  timestamp: Date;
}

// User Management Types
export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  // Azure AD Integration
  azureObjectId?: string;
  tenantId?: string;
  // Permissions
  municipalityAccess: string[]; // Municipality IDs user has access to
  permissions: string[];
  // Profile
  profilePicture?: string;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  isActive: boolean;
  // Preferences
  preferences?: UserPreferences;
}

export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  ADMIN = 'admin',
  MUNICIPALITY_ADMIN = 'municipality_admin',
  USER = 'user'
}

export interface UserPreferences {
  theme?: 'light' | 'dark' | 'auto';
  language?: string;
  notifications?: {
    email: boolean;
    browser: boolean;
  };
  searchSettings?: {
    resultsPerPage: number;
    defaultMunicipality?: string;
  };
}

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: ApiError;
  metadata?: {
    timestamp: string;
    requestId: string;
    version: string;
  };
}

export interface ApiError {
  code: string;
  message: string;
  details?: any;
  stack?: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrevious: boolean;
  };
}

// Request Types
export interface CreateMunicipalityRequest {
  name: string;
  description?: string;
  state: string;
  county?: string;
  population?: number;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
  ragConfig?: Partial<RAGConfiguration>;
  metadata?: Record<string, any>;
}

export interface UpdateMunicipalityRequest extends Partial<CreateMunicipalityRequest> {
  isActive?: boolean;
}

export interface SearchRequest {
  query: string;
  municipalityId: string;
  limit?: number;
  offset?: number;
  filters?: {
    documentTypes?: DocumentType[];
    tags?: string[];
    dateRange?: {
      start: Date;
      end: Date;
    };
  };
}

export interface ChatRequest {
  message: string;
  municipalityId: string;
  sessionId?: string;
  context?: {
    includeHistory: boolean;
    maxHistoryMessages?: number;
  };
}

// OpenAI Assistant Types
export interface AssistantConfiguration {
  name: string;
  description: string;
  instructions: string;
  model: string;
  tools: AssistantTool[];
  fileIds?: string[];
  metadata?: Record<string, any>;
}

export interface AssistantTool {
  type: 'code_interpreter' | 'retrieval' | 'function';
  function?: {
    name: string;
    description: string;
    parameters: any;
  };
}

// System Statistics Types
export interface SystemStatistics {
  municipalities: {
    total: number;
    active: number;
    inactive: number;
  };
  documents: {
    total: number;
    byType: Record<DocumentType, number>;
    byStatus: Record<DocumentProcessingStatus, number>;
    totalSizeBytes: number;
  };
  users: {
    total: number;
    active: number;
    byRole: Record<UserRole, number>;
  };
  usage: {
    totalSearches: number;
    totalChatMessages: number;
    avgResponseTime: number;
    popularMunicipalities: Array<{
      municipalityId: string;
      name: string;
      searchCount: number;
      chatCount: number;
    }>;
  };
  performance: {
    avgSearchTime: number;
    avgChatResponseTime: number;
    systemUptime: number;
    errorRate: number;
  };
}

// Configuration Types
export interface AppConfig {
  server: {
    port: number;
    host: string;
    cors: {
      origin: string[];
      credentials: boolean;
    };
  };
  azure: {
    cosmosDb: {
      endpoint: string;
      databaseName: string;
    };
    blobStorage: {
      accountName: string;
      containerName: string;
    };
    aiSearch: {
      endpoint: string;
      indexName: string;
    };
    keyVault: {
      vaultUrl: string;
    };
  };
  openai: {
    baseUrl?: string;
    defaultModel: string;
    embeddingModel: string;
    maxTokens: number;
    temperature: number;
  };
  auth: {
    jwt: {
      expiresIn: string;
      refreshExpiresIn: string;
    };
    azureAd: {
      tenantId: string;
      clientId: string;
      authority: string;
    };
  };
  logging: {
    level: string;
    format: string;
  };
  rateLimit: {
    windowMs: number;
    max: number;
  };
}