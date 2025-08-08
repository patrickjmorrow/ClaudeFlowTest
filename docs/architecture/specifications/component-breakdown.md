# Component Breakdown and Responsibilities

## Frontend Components (React App)

### Core Application Structure
```
src/
├── components/
│   ├── common/           # Shared UI components
│   ├── auth/            # Authentication components
│   ├── municipality/    # Municipality selection/management
│   ├── search/          # Document search interface
│   ├── chat/            # AI chat interface
│   └── admin/           # Administrative components
├── services/            # API clients and business logic
├── store/               # Redux store and slices
├── hooks/               # Custom React hooks
├── utils/               # Utility functions
└── types/               # TypeScript type definitions
```

### Key Component Responsibilities

#### 1. Municipality Components
- **MunicipalitySelector**: Dropdown/search for municipality selection
- **MunicipalityCard**: Display municipality info and stats
- **RequestMunicipalityForm**: Form for requesting new municipalities
- **MunicipalityAdmin**: Admin panel for managing municipalities

#### 2. Search Components
- **SearchInterface**: Main search input with filters and facets
- **SearchResults**: Display search results with pagination
- **DocumentViewer**: PDF/document viewer with highlighting
- **SearchFilters**: Advanced filtering and faceted search

#### 3. Chat Components
- **ChatInterface**: Real-time chat with AI assistant
- **MessageList**: Display chat messages with formatting
- **MessageInput**: Input field with file upload capabilities
- **ChatSidebar**: Chat history and conversation management

#### 4. Common Components
- **Layout**: Main application layout with navigation
- **Header**: Top navigation with user menu
- **Sidebar**: Navigation sidebar with municipality context
- **LoadingSpinner**: Consistent loading states
- **ErrorBoundary**: Error handling and fallback UI

---

## Backend Microservices

### 1. Authentication Service (`/api/auth`)

**Responsibilities**:
- User registration and login
- JWT token generation and validation
- Password reset and email verification
- Role-based access control (RBAC)
- Integration with Azure AD B2C

**API Endpoints**:
```typescript
POST /auth/register          // User registration
POST /auth/login            // User login
POST /auth/refresh          // Token refresh
POST /auth/logout           // User logout
POST /auth/forgot-password  // Password reset request
POST /auth/reset-password   // Password reset confirmation
GET  /auth/profile          // Get user profile
PUT  /auth/profile          // Update user profile
```

**Data Models**:
```typescript
interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'user' | 'admin' | 'super_admin';
  municipalities: string[];  // Access to specific municipalities
  preferences: UserPreferences;
  createdAt: Date;
  updatedAt: Date;
}

interface UserPreferences {
  theme: 'light' | 'dark';
  language: string;
  notifications: NotificationSettings;
}
```

### 2. Municipality Service (`/api/municipalities`)

**Responsibilities**:
- Municipality CRUD operations
- Configuration management per municipality
- Request queue for new municipality additions
- Municipality-specific settings and metadata

**API Endpoints**:
```typescript
GET    /municipalities              // List all municipalities
GET    /municipalities/:id          // Get specific municipality
POST   /municipalities              // Create new municipality (admin)
PUT    /municipalities/:id          // Update municipality (admin)
DELETE /municipalities/:id          // Delete municipality (admin)
POST   /municipalities/request      // Request new municipality
GET    /municipalities/:id/stats    // Municipality statistics
GET    /municipalities/:id/config   // Get municipality configuration
PUT    /municipalities/:id/config   // Update municipality configuration
```

**Data Models**:
```typescript
interface Municipality {
  id: string;
  name: string;
  state: string;
  county?: string;
  population?: number;
  website?: string;
  contactInfo: ContactInfo;
  status: 'active' | 'pending' | 'inactive';
  configuration: MunicipalityConfig;
  statistics: MunicipalityStats;
  createdAt: Date;
  updatedAt: Date;
}

interface MunicipalityConfig {
  enabledDocumentTypes: DocumentType[];
  searchSettings: SearchSettings;
  aiSettings: AISettings;
  customFields: CustomField[];
}
```

### 3. Document Processing Service (`/api/documents`)

**Responsibilities**:
- Document upload and storage
- OCR and text extraction using Azure Document Intelligence
- Text chunking and preprocessing
- Vector embedding generation
- Metadata extraction and indexing

**API Endpoints**:
```typescript
POST   /documents/upload                    // Upload document
GET    /documents/:id                       // Get document details
DELETE /documents/:id                       // Delete document
POST   /documents/:id/reprocess            // Reprocess document
GET    /documents/:id/status               // Processing status
POST   /documents/batch-upload             // Bulk upload
GET    /documents/municipality/:id         // List municipality documents
```

**Processing Pipeline**:
```typescript
interface DocumentProcessingPipeline {
  stages: [
    'upload',           // File upload to Blob Storage
    'validation',       // File type and size validation
    'extraction',       // OCR and text extraction
    'chunking',         // Text chunking for embeddings
    'vectorization',    // Generate embeddings
    'indexing',         // Index in Azure AI Search
    'completion'        // Mark as ready for search
  ];
}

interface ProcessingResult {
  documentId: string;
  status: 'processing' | 'completed' | 'failed';
  progress: number;
  extractedText: string;
  chunks: DocumentChunk[];
  metadata: DocumentMetadata;
  errors?: ProcessingError[];
}
```

### 4. Search Service (`/api/search`)

**Responsibilities**:
- Vector similarity search using Azure AI Search
- Full-text search with ranking
- Faceted search and filtering
- Search result aggregation and ranking
- Search analytics and logging

**API Endpoints**:
```typescript
POST /search/query                  // Main search endpoint
POST /search/semantic              // Semantic/vector search
GET  /search/suggestions           // Search suggestions
GET  /search/facets               // Available facets
POST /search/similar              // Find similar documents
GET  /search/history              // User search history
POST /search/feedback             // Search result feedback
```

**Search Models**:
```typescript
interface SearchRequest {
  query: string;
  municipalityId: string;
  filters: SearchFilters;
  facets: string[];
  pagination: PaginationOptions;
  sortBy?: SortOptions;
  searchType: 'fulltext' | 'semantic' | 'hybrid';
}

interface SearchResponse {
  results: SearchResult[];
  totalCount: number;
  facets: FacetResult[];
  suggestions: string[];
  processingTime: number;
  searchId: string;
}

interface SearchResult {
  documentId: string;
  title: string;
  content: string;
  highlights: string[];
  score: number;
  metadata: DocumentMetadata;
  chunks: DocumentChunk[];
}
```

### 5. Chat Service (`/api/chat`)

**Responsibilities**:
- Real-time chat interface using Socket.io
- Integration with Azure OpenAI Service
- RAG (Retrieval-Augmented Generation) implementation
- Chat history management
- Context-aware responses

**API Endpoints**:
```typescript
POST /chat/conversations           // Create new conversation
GET  /chat/conversations          // List user conversations
GET  /chat/conversations/:id      // Get conversation history
POST /chat/conversations/:id/messages  // Send message
DELETE /chat/conversations/:id    // Delete conversation
POST /chat/feedback              // Provide feedback on response
```

**WebSocket Events**:
```typescript
// Client to Server
'join-conversation'     // Join conversation room
'send-message'         // Send chat message
'typing-start'         // User started typing
'typing-stop'          // User stopped typing

// Server to Client
'message-received'     // New message received
'message-processing'   // AI is processing response
'message-response'     // AI response ready
'typing-indicator'     // Show typing indicator
'error'               // Error occurred
```

**RAG Pipeline**:
```typescript
interface RAGPipeline {
  steps: [
    'query-understanding',    // Analyze user query
    'context-retrieval',      // Search relevant documents
    'context-ranking',        // Rank retrieved contexts
    'prompt-construction',    // Build AI prompt with context
    'ai-generation',          // Generate response
    'response-post-processing' // Format and validate response
  ];
}

interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  metadata: MessageMetadata;
  sources?: DocumentSource[];
  createdAt: Date;
}
```

### 6. Notification Service (`/api/notifications`)

**Responsibilities**:
- Email notifications for various events
- In-app notification management
- Municipality request status updates
- System alerts and maintenance notifications

**API Endpoints**:
```typescript
GET    /notifications              // Get user notifications
POST   /notifications/:id/read     // Mark notification as read
DELETE /notifications/:id          // Delete notification
POST   /notifications/preferences  // Update notification preferences
```

---

## Azure Functions (Serverless Processing)

### Background Processing Functions

#### 1. Document Processing Function
```typescript
// Triggered by Blob Storage upload
export async function processDocument(
  context: Context,
  blobTrigger: any
): Promise<void> {
  // Extract text using Document Intelligence
  // Generate embeddings
  // Index in Azure AI Search
  // Update processing status
}
```

#### 2. Cleanup Function
```typescript
// Scheduled function for cleanup tasks
export async function cleanup(
  context: Context,
  timer: any
): Promise<void> {
  // Clean up expired sessions
  // Remove old logs
  // Optimize search indices
}
```

#### 3. Metrics Collection Function
```typescript
// Collect and aggregate metrics
export async function collectMetrics(
  context: Context,
  timer: any
): Promise<void> {
  // Collect usage metrics
  // Generate reports
  // Send to monitoring systems
}
```

---

## Data Access Layer

### Repository Pattern Implementation

```typescript
interface IRepository<T> {
  findById(id: string): Promise<T | null>;
  findMany(criteria: SearchCriteria): Promise<T[]>;
  create(entity: T): Promise<T>;
  update(id: string, entity: Partial<T>): Promise<T>;
  delete(id: string): Promise<void>;
}

// Implementations for each entity
class UserRepository implements IRepository<User> { }
class MunicipalityRepository implements IRepository<Municipality> { }
class DocumentRepository implements IRepository<Document> { }
class ConversationRepository implements IRepository<Conversation> { }
```

### Database Schemas

#### CosmosDB Container Structure
```typescript
// Users Container
{
  "id": "user_123",
  "partitionKey": "users",
  "type": "user",
  "email": "user@example.com",
  // ... user data
}

// Municipalities Container
{
  "id": "muni_456",
  "partitionKey": "municipalities",
  "type": "municipality",
  "name": "City of Example",
  // ... municipality data
}

// Chat Conversations Container
{
  "id": "conv_789",
  "partitionKey": "user_123", // User ID for efficient queries
  "type": "conversation",
  "municipalityId": "muni_456",
  // ... conversation data
}
```

This component breakdown provides a comprehensive foundation for the development team to implement each service with clear responsibilities, APIs, and data models.