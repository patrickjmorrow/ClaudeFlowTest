// Core type definitions for the UDO and Design Manual Assistant

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  preferredMunicipalities: string[];
  settings: UserSettings;
  createdAt: Date;
  lastLoginAt: Date;
}

export type UserRole = 'citizen' | 'professional' | 'admin';

export interface UserSettings {
  theme: 'light' | 'dark' | 'system';
  language: string;
  notifications: NotificationSettings;
  searchPreferences: SearchPreferences;
}

export interface NotificationSettings {
  emailUpdates: boolean;
  documentAlerts: boolean;
  chatNotifications: boolean;
}

export interface SearchPreferences {
  defaultFilters: SearchFilters;
  resultsPerPage: number;
  sortBy: SearchSortBy;
  savedSearches: SavedSearch[];
}

export interface Municipality {
  id: string;
  name: string;
  state: string;
  population: number;
  area: number; // square miles
  description: string;
  logoUrl?: string;
  coverImageUrl?: string;
  website?: string;
  contactInfo: ContactInfo;
  documentTypes: DocumentType[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  statistics: MunicipalityStatistics;
}

export interface ContactInfo {
  phone?: string;
  email?: string;
  address?: Address;
  officialName?: string;
  department?: string;
}

export interface Address {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

export interface MunicipalityStatistics {
  totalDocuments: number;
  totalSearches: number;
  totalUsers: number;
  lastUpdated: Date;
}

export interface Document {
  id: string;
  title: string;
  description?: string;
  type: DocumentType;
  municipalityId: string;
  municipality: Municipality;
  fileUrl: string;
  fileName: string;
  fileSize: number; // bytes
  mimeType: string;
  pageCount?: number;
  version: string;
  status: DocumentStatus;
  tags: string[];
  categories: string[];
  sections: DocumentSection[];
  metadata: DocumentMetadata;
  permissions: DocumentPermissions;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy?: string;
}

export type DocumentType = 
  | 'udo' // Unified Development Ordinance
  | 'zoning'
  | 'design-manual'
  | 'subdivision'
  | 'building-code'
  | 'environmental'
  | 'transportation'
  | 'utilities'
  | 'historic-preservation'
  | 'other';

export type DocumentStatus = 'draft' | 'review' | 'published' | 'archived';

export interface DocumentSection {
  id: string;
  title: string;
  pageStart: number;
  pageEnd: number;
  level: number; // heading level
  children?: DocumentSection[];
}

export interface DocumentMetadata {
  author?: string;
  subject?: string;
  keywords: string[];
  language: string;
  effectiveDate?: Date;
  expirationDate?: Date;
  ordinanceNumber?: string;
  adoptionDate?: Date;
}

export interface DocumentPermissions {
  public: boolean;
  roles: UserRole[];
  specificUsers?: string[];
}

export interface SearchFilters {
  municipalityIds?: string[];
  documentTypes?: DocumentType[];
  categories?: string[];
  tags?: string[];
  dateRange?: DateRange;
  fileTypes?: string[];
  status?: DocumentStatus[];
}

export interface DateRange {
  start: Date;
  end: Date;
}

export type SearchSortBy = 
  | 'relevance'
  | 'date-desc'
  | 'date-asc'
  | 'title-asc'
  | 'title-desc'
  | 'size-desc'
  | 'size-asc';

export interface SearchQuery {
  query: string;
  filters: SearchFilters;
  sortBy: SearchSortBy;
  page: number;
  pageSize: number;
}

export interface SearchResult {
  document: Document;
  highlights: SearchHighlight[];
  score: number;
}

export interface SearchHighlight {
  field: string;
  fragments: string[];
  pageNumbers?: number[];
}

export interface SearchResponse {
  results: SearchResult[];
  total: number;
  page: number;
  pageSize: number;
  facets: SearchFacets;
  suggestions?: string[];
  processingTime: number;
}

export interface SearchFacets {
  municipalities: FacetItem[];
  documentTypes: FacetItem[];
  categories: FacetItem[];
  tags: FacetItem[];
  years: FacetItem[];
}

export interface FacetItem {
  value: string;
  count: number;
  selected: boolean;
}

export interface SavedSearch {
  id: string;
  name: string;
  query: SearchQuery;
  alertEnabled: boolean;
  createdAt: Date;
  lastUsed: Date;
}

export interface ChatConversation {
  id: string;
  title: string;
  municipalityId: string;
  municipality: Municipality;
  messages: ChatMessage[];
  status: ConversationStatus;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
}

export type ConversationStatus = 'active' | 'archived' | 'deleted';

export interface ChatMessage {
  id: string;
  conversationId: string;
  content: string;
  type: MessageType;
  sender: MessageSender;
  timestamp: Date;
  attachments?: MessageAttachment[];
  citations?: DocumentCitation[];
  metadata?: MessageMetadata;
}

export type MessageType = 'text' | 'document' | 'image' | 'system';

export interface MessageSender {
  id: string;
  name: string;
  type: 'user' | 'assistant' | 'system';
  avatar?: string;
}

export interface MessageAttachment {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  url: string;
}

export interface DocumentCitation {
  documentId: string;
  document: Document;
  pageNumbers: number[];
  relevantText?: string;
  confidence: number;
}

export interface MessageMetadata {
  model?: string;
  processingTime?: number;
  tokens?: {
    input: number;
    output: number;
  };
}

export interface UserActivity {
  id: string;
  userId: string;
  type: ActivityType;
  description: string;
  entityId?: string;
  entityType?: EntityType;
  metadata?: Record<string, any>;
  timestamp: Date;
}

export type ActivityType = 
  | 'search'
  | 'document-view'
  | 'document-download'
  | 'chat-start'
  | 'chat-message'
  | 'municipality-visit'
  | 'bookmark-add'
  | 'bookmark-remove';

export type EntityType = 'document' | 'municipality' | 'conversation' | 'search';

export interface Bookmark {
  id: string;
  userId: string;
  documentId: string;
  document: Document;
  pageNumber?: number;
  note?: string;
  tags: string[];
  createdAt: Date;
}

export interface MunicipalityRequest {
  id: string;
  municipalityName: string;
  state: string;
  requesterName: string;
  requesterEmail: string;
  requesterRole: string;
  organization?: string;
  justification: string;
  additionalInfo?: string;
  status: RequestStatus;
  adminNotes?: string;
  createdAt: Date;
  updatedAt: Date;
  reviewedBy?: string;
  reviewedAt?: Date;
}

export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'in-progress';

export interface ApiResponse<T> {
  data: T;
  success: boolean;
  message?: string;
  errors?: ApiError[];
}

export interface ApiError {
  field?: string;
  message: string;
  code: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationInfo;
  success: boolean;
  message?: string;
}

export interface PaginationInfo {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

// UI Component Props Types
export interface LoadingState {
  isLoading: boolean;
  error?: Error | null;
  retry?: () => void;
}

export interface TableColumn<T = any> {
  id: keyof T;
  label: string;
  sortable?: boolean;
  width?: number;
  align?: 'left' | 'center' | 'right';
  render?: (value: any, row: T) => React.ReactNode;
}

export interface DialogState {
  isOpen: boolean;
  title?: string;
  data?: any;
}

// Theme and UI Types
export interface ThemeConfig {
  mode: 'light' | 'dark';
  primaryColor: string;
  secondaryColor: string;
  fontFamily: string;
}

// Route and Navigation Types
export interface RouteConfig {
  path: string;
  element: React.ComponentType;
  requiresAuth: boolean;
  allowedRoles?: UserRole[];
  title: string;
  showInNav?: boolean;
  icon?: React.ComponentType;
}

// Environment and Configuration Types
export interface AppConfig {
  apiBaseUrl: string;
  msalConfig: any;
  features: FeatureFlags;
  limits: AppLimits;
}

export interface FeatureFlags {
  chatEnabled: boolean;
  documentUploadEnabled: boolean;
  advancedSearchEnabled: boolean;
  municipalityRequestsEnabled: boolean;
}

export interface AppLimits {
  maxFileSize: number;
  maxSearchResults: number;
  maxChatHistory: number;
  maxBookmarks: number;
}