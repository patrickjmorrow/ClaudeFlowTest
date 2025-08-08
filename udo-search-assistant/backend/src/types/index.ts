import { Request } from 'express';
import { JwtPayload } from 'jsonwebtoken';

// User Types
export interface IUser {
  _id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  municipalityId?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  MUNICIPALITY_ADMIN = 'municipality_admin',
  USER = 'user'
}

// Municipality Types
export interface IMunicipality {
  _id: string;
  name: string;
  code: string;
  region: string;
  population?: number;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
  status: MunicipalityStatus;
  requestedBy?: string;
  approvedBy?: string;
  requestedAt: Date;
  approvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export enum MunicipalityStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  SUSPENDED = 'suspended'
}

// Document Types
export interface IDocument {
  _id: string;
  filename: string;
  originalName: string;
  contentType: string;
  size: number;
  municipalityId: string;
  uploadedBy: string;
  azureBlobUrl: string;
  searchIndexId?: string;
  processingStatus: DocumentStatus;
  extractedText?: string;
  metadata: DocumentMetadata;
  chunks?: DocumentChunk[];
  createdAt: Date;
  updatedAt: Date;
}

export enum DocumentStatus {
  UPLOADED = 'uploaded',
  PROCESSING = 'processing',
  PROCESSED = 'processed',
  INDEXED = 'indexed',
  FAILED = 'failed'
}

export interface DocumentMetadata {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string[];
  pageCount?: number;
  language?: string;
  category?: string;
  tags?: string[];
}

export interface DocumentChunk {
  id: string;
  content: string;
  startPage?: number;
  endPage?: number;
  embedding?: number[];
  metadata: Record<string, any>;
}

// Search Types
export interface SearchRequest {
  query: string;
  municipalityIds?: string[];
  filters?: SearchFilters;
  options?: SearchOptions;
}

export interface SearchFilters {
  documentTypes?: string[];
  dateRange?: {
    start: Date;
    end: Date;
  };
  categories?: string[];
  tags?: string[];
}

export interface SearchOptions {
  limit?: number;
  offset?: number;
  includeContent?: boolean;
  highlightResults?: boolean;
}

export interface SearchResult {
  documentId: string;
  title: string;
  content: string;
  municipality: string;
  score: number;
  highlights?: string[];
  metadata: DocumentMetadata;
  url?: string;
}

export interface SearchResponse {
  results: SearchResult[];
  total: number;
  query: string;
  executionTime: number;
  suggestions?: string[];
}

// API Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  errors?: string[];
  metadata?: {
    total?: number;
    page?: number;
    limit?: number;
    hasNext?: boolean;
    hasPrevious?: boolean;
  };
}

export interface PaginationQuery {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface AuthenticatedRequest extends Request {
  user: IUser;
  token: string;
}

export interface JWTPayload extends JwtPayload {
  userId: string;
  email: string;
  role: UserRole;
  municipalityId?: string;
}

// Service Types
export interface OpenAIServiceConfig {
  apiKey: string;
  endpoint: string;
  deploymentId: string;
  apiVersion: string;
}

export interface AzureSearchConfig {
  endpoint: string;
  apiKey: string;
  indexName: string;
}

export interface DocumentProcessingResult {
  success: boolean;
  extractedText?: string;
  metadata?: DocumentMetadata;
  chunks?: DocumentChunk[];
  error?: string;
}

// Error Types
export class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;

  constructor(message: string, statusCode: number, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;

    Object.setPrototypeOf(this, AppError.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

// Validation Types
export interface ValidationError {
  field: string;
  message: string;
  value?: any;
}

// File Upload Types
export interface UploadedFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

// Rate Limiting Types
export interface RateLimitConfig {
  windowMs: number;
  max: number;
  message?: string;
  standardHeaders?: boolean;
  legacyHeaders?: boolean;
}

// Logging Types
export enum LogLevel {
  ERROR = 'error',
  WARN = 'warn',
  INFO = 'info',
  HTTP = 'http',
  VERBOSE = 'verbose',
  DEBUG = 'debug',
  SILLY = 'silly'
}

export interface LogContext {
  userId?: string;
  requestId?: string;
  method?: string;
  url?: string;
  userAgent?: string;
  ip?: string;
  correlationId?: string;
}
