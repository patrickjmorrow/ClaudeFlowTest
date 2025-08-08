# API Design Patterns and Specifications

## API Design Principles

### 1. RESTful Design
- Resource-based URLs with clear hierarchies
- HTTP verbs for actions (GET, POST, PUT, DELETE, PATCH)
- Stateless design with JWT tokens
- Consistent error handling and status codes
- HATEOAS (Hypermedia as the Engine of Application State) where applicable

### 2. GraphQL Integration
- Single endpoint for complex queries
- Client-specified data requirements
- Real-time subscriptions for chat and updates
- Efficient batching and caching

### 3. API Versioning
- URL versioning: `/api/v1/`, `/api/v2/`
- Semantic versioning for breaking changes
- Backward compatibility for 2 versions
- Clear deprecation notices and timelines

---

## Core API Endpoints

### Authentication Service (`/api/v1/auth`)

```typescript
// POST /api/v1/auth/register
interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  organization?: string;
  requestedMunicipalities?: string[];
}

interface RegisterResponse {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: UserRole;
    status: 'active' | 'pending_verification' | 'suspended';
  };
  tokens: {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
  };
}

// POST /api/v1/auth/login
interface LoginRequest {
  email: string;
  password: string;
  rememberMe?: boolean;
}

interface LoginResponse {
  user: UserProfile;
  tokens: TokenPair;
  permissions: Permission[];
  municipalities: Municipality[];
}

// POST /api/v1/auth/refresh
interface RefreshRequest {
  refreshToken: string;
}

interface RefreshResponse {
  accessToken: string;
  expiresIn: number;
}
```

### Municipality Service (`/api/v1/municipalities`)

```typescript
// GET /api/v1/municipalities
interface GetMunicipalitiesQuery {
  page?: number;
  limit?: number;
  search?: string;
  state?: string;
  status?: 'active' | 'pending' | 'inactive';
  sortBy?: 'name' | 'population' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

interface GetMunicipalitiesResponse {
  data: Municipality[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  facets: {
    states: { name: string; count: number }[];
    statuses: { name: string; count: number }[];
  };
}

// POST /api/v1/municipalities
interface CreateMunicipalityRequest {
  name: string;
  state: string;
  county?: string;
  population?: number;
  website?: string;
  contactInfo: ContactInfo;
  configuration: MunicipalityConfig;
  documents?: FileUpload[];
}

// PUT /api/v1/municipalities/:id/config
interface UpdateConfigRequest {
  enabledDocumentTypes: DocumentType[];
  searchSettings: {
    enableSemanticSearch: boolean;
    enableFullTextSearch: boolean;
    searchResultLimit: number;
    facetFields: string[];
  };
  aiSettings: {
    model: 'gpt-3.5-turbo' | 'gpt-4' | 'gpt-4-turbo';
    temperature: number;
    maxTokens: number;
    systemPrompt?: string;
  };
  customFields: CustomField[];
}

// POST /api/v1/municipalities/request
interface MunicipalityRequestBody {
  municipalityName: string;
  state: string;
  requestorInfo: {
    name: string;
    email: string;
    title?: string;
    organization?: string;
    phone?: string;
  };
  justification: string;
  urgency: 'low' | 'medium' | 'high' | 'urgent';
  estimatedDocumentCount?: number;
  preferredTimeline?: string;
}
```

### Document Service (`/api/v1/documents`)

```typescript
// POST /api/v1/documents/upload
interface DocumentUploadRequest {
  files: File[];
  municipalityId: string;
  documentType: DocumentType;
  metadata: {
    title?: string;
    description?: string;
    category?: string;
    effectiveDate?: Date;
    tags?: string[];
  };
  processingOptions: {
    ocrEnabled: boolean;
    generateSummary: boolean;
    extractMetadata: boolean;
    createChunks: boolean;
  };
}

interface DocumentUploadResponse {
  uploadId: string;
  documents: {
    id: string;
    filename: string;
    size: number;
    status: 'uploaded' | 'processing' | 'completed' | 'failed';
    processingUrl?: string;  // WebSocket URL for real-time status
  }[];
  estimatedProcessingTime: number;  // seconds
}

// GET /api/v1/documents/:id/status
interface DocumentStatusResponse {
  id: string;
  status: 'processing' | 'completed' | 'failed';
  progress: {
    stage: ProcessingStage;
    percentage: number;
    currentStep: string;
    remainingSteps: string[];
  };
  result?: {
    extractedText: string;
    metadata: ExtractedMetadata;
    chunks: DocumentChunk[];
    processingTime: number;
  };
  error?: {
    code: string;
    message: string;
    details?: any;
  };
}

// POST /api/v1/documents/batch-upload
interface BatchUploadRequest {
  municipalityId: string;
  files: File[];
  commonMetadata: DocumentMetadata;
  processingOptions: ProcessingOptions;
  notificationWebhook?: string;
}

// GET /api/v1/documents/municipality/:municipalityId
interface GetDocumentsQuery {
  page?: number;
  limit?: number;
  type?: DocumentType;
  status?: DocumentStatus;
  dateFrom?: Date;
  dateTo?: Date;
  search?: string;
  tags?: string[];
}
```

### Search Service (`/api/v1/search`)

```typescript
// POST /api/v1/search/query
interface SearchRequest {
  query: string;
  municipalityId: string;
  searchType: 'fulltext' | 'semantic' | 'hybrid';
  filters: {
    documentTypes?: DocumentType[];
    dateRange?: {
      from: Date;
      to: Date;
    };
    tags?: string[];
    categories?: string[];
    sources?: string[];
  };
  facets: string[];  // Fields to return facet counts for
  pagination: {
    page: number;
    limit: number;  // max 100
  };
  sorting: {
    field: 'relevance' | 'date' | 'title' | 'type';
    order: 'asc' | 'desc';
  };
  highlighting: {
    enabled: boolean;
    fields: string[];
    maxSnippets: number;
  };
}

interface SearchResponse {
  query: {
    original: string;
    processed: string;
    corrected?: string;  // If spell correction was applied
  };
  results: SearchResult[];
  totalCount: number;
  processingTime: number;  // milliseconds
  facets: FacetResult[];
  suggestions: string[];  // Query suggestions
  pagination: PaginationInfo;
  searchId: string;  // For analytics and feedback
}

interface SearchResult {
  id: string;
  title: string;
  excerpt: string;
  highlights: string[];
  score: number;
  documentType: DocumentType;
  metadata: {
    filename: string;
    uploadDate: Date;
    fileSize: number;
    pageCount?: number;
    category?: string;
    tags: string[];
  };
  chunks: {
    id: string;
    content: string;
    pageNumber?: number;
    confidence: number;
  }[];
  url: string;  // Direct link to document
}

// GET /api/v1/search/suggestions
interface SuggestionsQuery {
  q: string;  // Partial query
  municipalityId: string;
  limit?: number;  // default 10
}

interface SuggestionsResponse {
  suggestions: {
    text: string;
    score: number;
    type: 'completion' | 'correction' | 'similar';
  }[];
}

// POST /api/v1/search/feedback
interface SearchFeedbackRequest {
  searchId: string;
  resultId: string;
  feedback: 'relevant' | 'not_relevant' | 'partially_relevant';
  comments?: string;
}
```

### Chat Service (`/api/v1/chat`)

```typescript
// POST /api/v1/chat/conversations
interface CreateConversationRequest {
  municipalityId: string;
  title?: string;
  initialMessage?: string;
}

interface CreateConversationResponse {
  id: string;
  title: string;
  municipalityId: string;
  createdAt: Date;
  websocketUrl: string;  // For real-time messaging
}

// GET /api/v1/chat/conversations
interface GetConversationsQuery {
  page?: number;
  limit?: number;
  municipalityId?: string;
  search?: string;
}

interface GetConversationsResponse {
  data: {
    id: string;
    title: string;
    municipalityName: string;
    lastMessage?: {
      content: string;
      timestamp: Date;
      role: 'user' | 'assistant';
    };
    messageCount: number;
    createdAt: Date;
    updatedAt: Date;
  }[];
  pagination: PaginationInfo;
}

// POST /api/v1/chat/conversations/:id/messages
interface SendMessageRequest {
  content: string;
  attachments?: {
    type: 'document' | 'image';
    id: string;
    name: string;
  }[];
  context?: {
    searchQuery?: string;
    documentIds?: string[];
  };
}

interface SendMessageResponse {
  id: string;
  conversationId: string;
  content: string;
  role: 'user';
  timestamp: Date;
  status: 'sent' | 'processing' | 'delivered';
}

// WebSocket Events for Real-time Chat
interface WebSocketEvents {
  // Client -> Server
  'join-conversation': {
    conversationId: string;
    token: string;  // JWT for authentication
  };
  
  'send-message': {
    conversationId: string;
    content: string;
    attachments?: Attachment[];
  };
  
  'typing-start': {
    conversationId: string;
  };
  
  'typing-stop': {
    conversationId: string;
  };
  
  // Server -> Client
  'message-received': {
    message: ChatMessage;
  };
  
  'ai-response': {
    message: ChatMessage;
    sources: DocumentSource[];
    processingTime: number;
  };
  
  'typing-indicator': {
    userId?: string;
    isTyping: boolean;
  };
  
  'error': {
    code: string;
    message: string;
  };
}
```

### Notification Service (`/api/v1/notifications`)

```typescript
// GET /api/v1/notifications
interface GetNotificationsQuery {
  page?: number;
  limit?: number;
  type?: NotificationType;
  status?: 'read' | 'unread';
  priority?: 'low' | 'medium' | 'high' | 'urgent';
}

interface GetNotificationsResponse {
  data: {
    id: string;
    type: NotificationType;
    title: string;
    message: string;
    priority: 'low' | 'medium' | 'high' | 'urgent';
    status: 'read' | 'unread';
    metadata?: any;
    actionUrl?: string;
    createdAt: Date;
  }[];
  unreadCount: number;
  pagination: PaginationInfo;
}

// POST /api/v1/notifications/:id/read
interface MarkReadResponse {
  success: boolean;
}

// PUT /api/v1/notifications/preferences
interface NotificationPreferencesRequest {
  email: {
    enabled: boolean;
    types: NotificationType[];
    frequency: 'immediate' | 'daily' | 'weekly';
  };
  push: {
    enabled: boolean;
    types: NotificationType[];
  };
  inApp: {
    enabled: boolean;
    types: NotificationType[];
  };
}
```

---

## GraphQL Schema Design

```graphql
type Query {
  # Municipalities
  municipalities(
    filters: MunicipalityFilters
    pagination: PaginationInput
  ): MunicipalityConnection!
  
  municipality(id: ID!): Municipality
  
  # Documents
  documents(
    municipalityId: ID!
    filters: DocumentFilters
    pagination: PaginationInput
  ): DocumentConnection!
  
  document(id: ID!): Document
  
  # Search
  search(request: SearchInput!): SearchResponse!
  
  # Chat
  conversations(
    filters: ConversationFilters
    pagination: PaginationInput
  ): ConversationConnection!
  
  conversation(id: ID!): Conversation
}

type Mutation {
  # Auth
  login(input: LoginInput!): AuthResponse!
  register(input: RegisterInput!): AuthResponse!
  
  # Municipalities
  createMunicipality(input: CreateMunicipalityInput!): Municipality!
  updateMunicipality(id: ID!, input: UpdateMunicipalityInput!): Municipality!
  requestMunicipality(input: MunicipalityRequestInput!): MunicipalityRequest!
  
  # Documents
  uploadDocuments(input: DocumentUploadInput!): DocumentUploadResponse!
  deleteDocument(id: ID!): Boolean!
  
  # Chat
  createConversation(input: CreateConversationInput!): Conversation!
  sendMessage(input: SendMessageInput!): Message!
}

type Subscription {
  # Real-time chat
  messageAdded(conversationId: ID!): Message!
  
  # Document processing updates
  documentProcessingUpdate(documentId: ID!): DocumentProcessingStatus!
  
  # Municipality request updates
  municipalityRequestUpdate(requestId: ID!): MunicipalityRequest!
  
  # Notifications
  notificationAdded: Notification!
}

# Core Types
type Municipality {
  id: ID!
  name: String!
  state: String!
  county: String
  population: Int
  status: MunicipalityStatus!
  configuration: MunicipalityConfig!
  statistics: MunicipalityStats!
  documents(filters: DocumentFilters, pagination: PaginationInput): DocumentConnection!
  createdAt: DateTime!
  updatedAt: DateTime!
}

type Document {
  id: ID!
  filename: String!
  title: String
  documentType: DocumentType!
  municipalityId: ID!
  municipality: Municipality!
  status: DocumentStatus!
  metadata: DocumentMetadata!
  chunks: [DocumentChunk!]!
  processingResults: ProcessingResults
  createdAt: DateTime!
  updatedAt: DateTime!
}

type SearchResponse {
  query: SearchQuery!
  results: [SearchResult!]!
  totalCount: Int!
  facets: [FacetResult!]!
  suggestions: [String!]!
  processingTime: Int!
  searchId: String!
}

type Conversation {
  id: ID!
  title: String!
  municipalityId: ID!
  municipality: Municipality!
  messages(pagination: PaginationInput): MessageConnection!
  messageCount: Int!
  createdAt: DateTime!
  updatedAt: DateTime!
}

type Message {
  id: ID!
  conversationId: ID!
  conversation: Conversation!
  role: MessageRole!
  content: String!
  sources: [DocumentSource!]!
  metadata: MessageMetadata
  createdAt: DateTime!
}
```

---

## Error Handling Standards

### HTTP Status Codes
```typescript
enum HttpStatus {
  // Success
  OK = 200,
  CREATED = 201,
  NO_CONTENT = 204,
  
  // Client Errors
  BAD_REQUEST = 400,
  UNAUTHORIZED = 401,
  FORBIDDEN = 403,
  NOT_FOUND = 404,
  CONFLICT = 409,
  UNPROCESSABLE_ENTITY = 422,
  TOO_MANY_REQUESTS = 429,
  
  // Server Errors
  INTERNAL_SERVER_ERROR = 500,
  SERVICE_UNAVAILABLE = 503,
  GATEWAY_TIMEOUT = 504
}

interface ApiError {
  error: {
    code: string;           // Machine-readable error code
    message: string;        // Human-readable error message
    details?: any;          // Additional error details
    timestamp: Date;
    requestId: string;      // For tracking/debugging
    path: string;          // API endpoint that failed
  };
}

interface ValidationError extends ApiError {
  error: {
    code: 'VALIDATION_ERROR';
    message: 'Request validation failed';
    details: {
      field: string;
      value: any;
      constraint: string;
      message: string;
    }[];
  };
}
```

### Error Response Examples
```json
// 400 Bad Request
{
  "error": {
    "code": "INVALID_MUNICIPALITY_ID",
    "message": "The specified municipality ID is not valid",
    "details": {
      "municipalityId": "invalid-id-123",
      "validFormat": "UUID v4"
    },
    "timestamp": "2024-01-15T10:30:00Z",
    "requestId": "req-abc123",
    "path": "/api/v1/search/query"
  }
}

// 401 Unauthorized
{
  "error": {
    "code": "INVALID_TOKEN",
    "message": "The provided authentication token is invalid or expired",
    "timestamp": "2024-01-15T10:30:00Z",
    "requestId": "req-def456",
    "path": "/api/v1/chat/conversations"
  }
}

// 429 Too Many Requests
{
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "Too many requests. Please try again later.",
    "details": {
      "limit": 100,
      "window": "1 hour",
      "resetTime": "2024-01-15T11:30:00Z"
    },
    "timestamp": "2024-01-15T10:30:00Z",
    "requestId": "req-ghi789",
    "path": "/api/v1/search/query"
  }
}
```

---

## API Security Patterns

### JWT Token Structure
```typescript
interface JWTPayload {
  sub: string;                    // User ID
  email: string;                  // User email
  role: string;                   // User role
  municipalities: string[];       // Accessible municipalities
  permissions: string[];          // Granted permissions
  iat: number;                   // Issued at
  exp: number;                   // Expires at
  aud: string;                   // Audience
  iss: string;                   // Issuer
}
```

### Rate Limiting
```typescript
interface RateLimitConfig {
  rules: {
    '/api/v1/search/**': {
      windowMs: 60000;        // 1 minute
      maxRequests: 60;        // 60 requests per minute
    };
    '/api/v1/chat/**': {
      windowMs: 60000;
      maxRequests: 30;        // 30 requests per minute
    };
    '/api/v1/documents/upload': {
      windowMs: 3600000;      // 1 hour
      maxRequests: 50;        // 50 uploads per hour
    };
  };
}
```

### Input Validation
```typescript
// Request validation middleware
interface ValidationRules {
  email: {
    required: true;
    format: 'email';
    maxLength: 255;
  };
  password: {
    required: true;
    minLength: 8;
    pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/;
  };
  municipalityId: {
    required: true;
    format: 'uuid';
  };
  query: {
    required: true;
    minLength: 1;
    maxLength: 1000;
    sanitize: true;  // HTML sanitization
  };
}
```

This comprehensive API design provides clear patterns and specifications that ensure consistency, security, and maintainability across the entire system.