// User and Authentication Types
export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  municipalities: string[];
  preferences: UserPreferences;
  createdAt: string;
  updatedAt: string;
}

export type UserRole = 'planner' | 'developer' | 'citizen' | 'admin';

export interface UserPreferences {
  theme: 'light' | 'dark' | 'system';
  language: string;
  notifications: {
    email: boolean;
    browser: boolean;
  };
  searchDefaults: {
    municipality?: string;
    documentTypes: string[];
  };
}

// Municipality Types
export interface Municipality {
  id: string;
  name: string;
  state: string;
  region: string;
  population: number;
  websiteUrl?: string;
  contactEmail?: string;
  udoDocument?: UDODocument;
  searchEnabled: boolean;
  lastUpdated: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  documentStats: {
    totalSections: number;
    lastIndexed: string;
  };
}

export interface MunicipalityRequest {
  id?: string;
  municipalityName: string;
  state: string;
  contactName: string;
  contactEmail: string;
  contactPhone?: string;
  requestReason: string;
  udoDocumentUrl?: string;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'processing' | 'completed' | 'rejected';
  submittedAt: string;
  processedAt?: string;
  notes?: string;
}

// Document Types
export interface UDODocument {
  id: string;
  municipalityId: string;
  title: string;
  sections: DocumentSection[];
  metadata: DocumentMetadata;
  searchIndex: SearchIndex;
  version: string;
  effectiveDate: string;
  lastModified: string;
}

export interface DocumentSection {
  id: string;
  title: string;
  content: string;
  sectionNumber: string;
  parentSectionId?: string;
  childSections: string[];
  tags: string[];
  searchableContent: string;
}

export interface DocumentMetadata {
  totalPages: number;
  fileSize: number;
  originalFormat: 'pdf' | 'docx' | 'html';
  processingNotes: string[];
  extractionQuality: number;
  language: string;
}

export interface SearchIndex {
  keywords: string[];
  topics: string[];
  entities: NamedEntity[];
  lastIndexed: string;
}

export interface NamedEntity {
  text: string;
  type: 'PERSON' | 'ORGANIZATION' | 'LOCATION' | 'REGULATION' | 'DATE';
  confidence: number;
}

// Search Types
export interface SearchQuery {
  query: string;
  municipalityId?: string;
  filters: SearchFilters;
  pagination: {
    page: number;
    limit: number;
  };
  sortBy: 'relevance' | 'date' | 'section';
  sortOrder: 'asc' | 'desc';
}

export interface SearchFilters {
  documentTypes: string[];
  sections: string[];
  dateRange?: {
    from: string;
    to: string;
  };
  tags: string[];
  entities: string[];
}

export interface SearchResult {
  id: string;
  documentId: string;
  sectionId: string;
  title: string;
  content: string;
  snippet: string;
  relevanceScore: number;
  municipalityName: string;
  sectionNumber: string;
  tags: string[];
  highlightedContent: string;
  metadata: {
    documentTitle: string;
    lastModified: string;
    wordCount: number;
  };
}

export interface SearchResponse {
  results: SearchResult[];
  totalCount: number;
  page: number;
  totalPages: number;
  searchTime: number;
  suggestions: string[];
  facets: SearchFacets;
}

export interface SearchFacets {
  municipalities: Array<{ name: string; count: number }>;
  documentTypes: Array<{ type: string; count: number }>;
  sections: Array<{ section: string; count: number }>;
  tags: Array<{ tag: string; count: number }>;
}

// API Types
export interface ApiResponse<T> {
  data: T;
  message?: string;
  success: boolean;
  timestamp: string;
}

export interface ApiError {
  message: string;
  code: string;
  details?: Record<string, any>;
  timestamp: string;
}

// Search History
export interface SearchHistoryItem {
  id: string;
  query: string;
  municipalityId: string;
  municipalityName: string;
  filters: SearchFilters;
  resultCount: number;
  timestamp: string;
}

export interface SavedSearch {
  id: string;
  name: string;
  query: string;
  municipalityId: string;
  filters: SearchFilters;
  notifications: boolean;
  createdAt: string;
  lastExecuted?: string;
}

// Component Props Types
export interface BaseComponentProps {
  className?: string;
  children?: React.ReactNode;
}

export interface LoadingState {
  isLoading: boolean;
  error?: string | null;
}

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
}

// Form Types
export interface FormField {
  name: string;
  label: string;
  type: 'text' | 'email' | 'select' | 'textarea' | 'checkbox' | 'radio';
  required: boolean;
  options?: Array<{ label: string; value: string }>;
  placeholder?: string;
  validation?: Record<string, any>;
}

// Notification Types
export interface Notification {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
  duration?: number;
  actions?: Array<{
    label: string;
    action: () => void;
  }>;
}