# Database Schemas and Data Models

## CosmosDB Container Design

### Container Strategy
The system uses CosmosDB SQL API with a multi-container approach, partitioned by logical boundaries to optimize performance and costs.

### Container Structure

```typescript
interface DatabaseStructure {
  database: 'udoassistant';
  containers: {
    users: {
      partitionKey: '/id';
      throughput: 'autoscale: 400-4000 RU/s';
      ttl: 'disabled';
    };
    municipalities: {
      partitionKey: '/id';
      throughput: 'shared: 400-1000 RU/s';
      ttl: 'disabled';
    };
    documents: {
      partitionKey: '/municipalityId';
      throughput: 'autoscale: 1000-10000 RU/s';
      ttl: 'disabled';
    };
    conversations: {
      partitionKey: '/userId';
      throughput: 'autoscale: 1000-10000 RU/s';
      ttl: 'disabled';
    };
    messages: {
      partitionKey: '/conversationId';
      throughput: 'autoscale: 2000-20000 RU/s';
      ttl: 'disabled';
    };
    auditLogs: {
      partitionKey: '/date';
      throughput: 'autoscale: 1000-10000 RU/s';
      ttl: 2592000; // 30 days
    };
    municipalityRequests: {
      partitionKey: '/status';
      throughput: 'shared: 400-1000 RU/s';
      ttl: 'disabled';
    };
    systemConfig: {
      partitionKey: '/configType';
      throughput: 'shared: 400-1000 RU/s';
      ttl: 'disabled';
    };
  };
}
```

---

## User Management Schema

### User Entity

```typescript
interface User {
  // CosmosDB metadata
  id: string;                    // Primary key (UUID)
  _partition: string;            // Same as id for even distribution
  _etag?: string;               // Optimistic concurrency
  _ts?: number;                 // System timestamp
  
  // Core user information
  email: string;                // Unique identifier
  firstName: string;
  lastName: string;
  
  // Authentication
  passwordHash?: string;        // For local auth (nullable for SSO users)
  emailVerified: boolean;
  mfaEnabled: boolean;
  mfaSecret?: string;
  
  // Authorization
  role: UserRole;
  permissions: Permission[];
  municipalityAccess: MunicipalityAccess[];
  
  // Profile
  profile: UserProfile;
  preferences: UserPreferences;
  
  // Metadata
  status: 'active' | 'inactive' | 'suspended' | 'pending_verification';
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  createdBy?: string;          // Admin who created the account
}

interface UserRole {
  name: 'super_admin' | 'admin' | 'user';
  assignedAt: Date;
  assignedBy?: string;
  expiresAt?: Date;
}

interface Permission {
  name: string;                // e.g., 'documents.upload', 'municipality.config.read'
  scope?: string;              // Optional scope restriction
  grantedAt: Date;
  grantedBy?: string;
}

interface MunicipalityAccess {
  municipalityId: string;
  accessLevel: 'read' | 'write' | 'admin';
  grantedAt: Date;
  grantedBy?: string;
  expiresAt?: Date;
}

interface UserProfile {
  title?: string;              // Job title
  organization?: string;       // Organization name
  phone?: string;              // Phone number (encrypted)
  address?: Address;           // Address (encrypted)
  bio?: string;               // Biography/description
  avatar?: string;            // Avatar image URL
}

interface UserPreferences {
  theme: 'light' | 'dark' | 'auto';
  language: string;            // ISO language code
  timezone: string;            // IANA timezone
  notifications: NotificationPreferences;
  accessibility: AccessibilitySettings;
}

interface NotificationPreferences {
  email: {
    enabled: boolean;
    frequency: 'immediate' | 'daily' | 'weekly';
    types: NotificationType[];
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

## Municipality Management Schema

### Municipality Entity

```typescript
interface Municipality {
  // CosmosDB metadata
  id: string;                    // Primary key (UUID)
  _partition: string;            // Same as id
  _etag?: string;
  _ts?: number;
  
  // Basic information
  name: string;                  // Official municipality name
  displayName?: string;          // Display name if different
  state: string;                 // US state code
  county?: string;               // County name
  
  // Geographic information
  geography: {
    coordinates?: {
      latitude: number;
      longitude: number;
    };
    boundaries?: GeoJSONPolygon;   // Municipality boundaries
    timezone: string;              // IANA timezone
  };
  
  // Demographics
  demographics?: {
    population?: number;
    area?: number;               // Square miles
    density?: number;            // People per square mile
    medianIncome?: number;
  };
  
  // Contact information
  contactInfo: ContactInfo;
  
  // System configuration
  configuration: MunicipalityConfig;
  
  // Status and metadata
  status: 'active' | 'inactive' | 'pending' | 'suspended';
  statistics: MunicipalityStatistics;
  
  // Audit fields
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;            // User ID who created
  lastModifiedBy?: string;      // User ID who last modified
}

interface ContactInfo {
  website?: string;
  phone?: string;
  email?: string;
  address?: Address;
  emergencyContact?: {
    name: string;
    phone: string;
    email: string;
  };
}

interface MunicipalityConfig {
  // Document processing
  documentProcessing: {
    enabledTypes: DocumentType[];
    ocrLanguages: string[];      // Language codes for OCR
    customExtraction: boolean;   // Enable custom field extraction
    autoTagging: boolean;        // Enable automatic tagging
  };
  
  // Search configuration
  search: {
    enableSemanticSearch: boolean;
    enableFullTextSearch: boolean;
    facetFields: string[];       // Fields to create facets for
    boostFields: BoostField[];   // Fields to boost in search results
    synonyms: SynonymGroup[];    // Custom synonyms
  };
  
  // AI assistant configuration
  aiAssistant: {
    model: 'gpt-3.5-turbo' | 'gpt-4' | 'gpt-4-turbo';
    temperature: number;         // 0-1 creativity level
    maxTokens: number;          // Max response length
    systemPrompt?: string;       // Custom system prompt
    enableCitations: boolean;    // Include source citations
    confidenceThreshold: number; // Minimum confidence for responses
  };
  
  // Access control
  accessControl: {
    requireApproval: boolean;    // Require admin approval for new users
    allowSelfRegistration: boolean;
    defaultPermissions: Permission[];
    ipWhitelist?: string[];      // IP addresses/ranges with access
  };
  
  // Branding
  branding?: {
    logo?: string;               // Logo image URL
    primaryColor?: string;       // Hex color code
    secondaryColor?: string;     // Hex color code
    customCSS?: string;         // Custom CSS overrides
  };
}

interface MunicipalityStatistics {
  users: {
    total: number;
    active: number;
    lastMonth: number;
  };
  documents: {
    total: number;
    processed: number;
    pending: number;
    totalSize: number;          // Bytes
  };
  searches: {
    totalQueries: number;
    avgResponseTime: number;
    popularQueries: string[];
  };
  conversations: {
    total: number;
    avgLength: number;          // Messages per conversation
    satisfaction?: number;       // 1-5 rating average
  };
  lastUpdated: Date;
}
```

---

## Document Management Schema

### Document Entity

```typescript
interface Document {
  // CosmosDB metadata
  id: string;                    // Primary key (UUID)
  _partition: string;            // municipalityId for even distribution
  _etag?: string;
  _ts?: number;
  
  // Basic document information
  filename: string;              // Original filename
  title?: string;               // Document title (extracted or manual)
  description?: string;          // Document description
  
  // Classification
  documentType: DocumentType;
  category?: string;            // Custom category
  tags: string[];               // Searchable tags
  
  // File information
  file: {
    originalName: string;
    mimeType: string;
    size: number;               // Bytes
    hash: string;               // SHA-256 hash for deduplication
    encoding?: string;          // File encoding
  };
  
  // Storage information
  storage: {
    blobUrl: string;            // Azure Blob Storage URL
    containerName: string;      // Storage container
    blobPath: string;          // Path within container
    accessTier: 'hot' | 'cool' | 'cold';
  };
  
  // Processing information
  processing: DocumentProcessing;
  
  // Content and metadata
  content: {
    extractedText?: string;     // Full extracted text
    summary?: string;           // AI-generated summary
    keyPoints?: string[];       // Key points extracted
    entities?: NamedEntity[];   // Named entities found
  };
  
  // Document metadata
  metadata: DocumentMetadata;
  
  // Relationships
  municipalityId: string;       // Partition key
  uploadedBy: string;          // User ID who uploaded
  
  // Status and audit
  status: DocumentStatus;
  version: number;             // Document version
  createdAt: Date;
  updatedAt: Date;
  processedAt?: Date;
  
  // Search optimization
  searchBoost?: number;        // Manual boost factor (0-10)
  lastAccessedAt?: Date;       // Track document popularity
  accessCount: number;         // Access frequency
}

interface DocumentProcessing {
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'retrying';
  stage?: ProcessingStage;
  progress: number;            // 0-100 percentage
  startedAt?: Date;
  completedAt?: Date;
  
  // Processing results
  results?: {
    ocrResults?: OCRResult[];
    extractedMetadata?: ExtractedMetadata;
    chunks?: DocumentChunk[];
    embeddings?: EmbeddingInfo[];
    errors?: ProcessingError[];
  };
  
  // Processing configuration
  config: {
    enableOCR: boolean;
    enableSummary: boolean;
    enableEntityExtraction: boolean;
    enableChunking: boolean;
    chunkSize: number;
    overlapSize: number;
  };
}

interface DocumentMetadata {
  // Document properties
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string[];
  creator?: string;
  producer?: string;
  
  // Dates
  creationDate?: Date;
  modificationDate?: Date;
  effectiveDate?: Date;        // When document becomes effective
  expirationDate?: Date;       // When document expires
  
  // Document structure
  pageCount?: number;
  wordCount?: number;
  language?: string;
  
  // Legal/regulatory
  ordinanceNumber?: string;
  sectionNumber?: string;
  amendmentOf?: string;        // Reference to previous version
  supersedes?: string[];       // Documents this replaces
  relatedDocuments?: string[]; // Related document IDs
  
  // Custom fields (municipality-specific)
  customFields?: Record<string, any>;
}

enum DocumentType {
  UDO = 'udo',
  DESIGN_MANUAL = 'design_manual',
  ORDINANCE = 'ordinance',
  POLICY = 'policy',
  PROCEDURE = 'procedure',
  FORM = 'form',
  MAP = 'map',
  PLAN = 'plan',
  REPORT = 'report',
  OTHER = 'other'
}

enum DocumentStatus {
  UPLOADED = 'uploaded',
  PROCESSING = 'processing',
  READY = 'ready',
  ERROR = 'error',
  ARCHIVED = 'archived'
}
```

---

## Chat and Conversation Schema

### Conversation Entity

```typescript
interface Conversation {
  // CosmosDB metadata
  id: string;                    // Primary key (UUID)
  _partition: string;            // userId for user-based queries
  _etag?: string;
  _ts?: number;
  
  // Basic information
  title: string;                 // Conversation title
  description?: string;          // Optional description
  
  // Participants
  userId: string;               // Primary user (partition key)
  municipalityId: string;       // Municipality context
  
  // Conversation metadata
  messageCount: number;         // Total messages in conversation
  totalTokens: number;          // Total tokens used
  
  // AI context
  aiContext: {
    model: string;              // AI model used
    systemPrompt: string;       // System prompt used
    temperature: number;        // Temperature setting
    maxTokens: number;         // Max tokens per response
    lastContextWindow: string[]; // Recent message IDs for context
  };
  
  // Status
  status: 'active' | 'archived' | 'deleted';
  isStarred: boolean;           // User favorite
  
  // Statistics
  statistics: {
    avgResponseTime: number;    // Average AI response time
    satisfactionRating?: number; // 1-5 user rating
    feedbackCount: number;      // Number of feedback items
    lastActivity: Date;         // Last message timestamp
  };
  
  // Audit
  createdAt: Date;
  updatedAt: Date;
  archivedAt?: Date;
}

interface Message {
  // CosmosDB metadata
  id: string;                    // Primary key (UUID)
  _partition: string;            // conversationId for conversation-based queries
  _etag?: string;
  _ts?: number;
  
  // Message identification
  conversationId: string;       // Partition key
  sequenceNumber: number;       // Message order within conversation
  
  // Content
  role: 'user' | 'assistant' | 'system';
  content: string;              // Message content
  
  // AI-specific fields (for assistant messages)
  aiMetadata?: {
    model: string;              // Model used for generation
    promptTokens: number;       // Tokens in prompt
    completionTokens: number;   // Tokens in response
    totalTokens: number;        // Total tokens used
    finishReason: string;       // Why generation stopped
    temperature: number;        // Generation temperature
    sources?: DocumentSource[]; // Sources used for RAG
    confidence?: number;        // Response confidence (0-1)
    processingTime: number;     // Generation time in ms
  };
  
  // User feedback
  feedback?: {
    rating: 'helpful' | 'not_helpful' | 'partially_helpful';
    comment?: string;
    reportedAt: Date;
  };
  
  // Message metadata
  attachments?: MessageAttachment[];
  metadata?: {
    ipAddress?: string;         // User's IP (hashed for privacy)
    userAgent?: string;        // User's browser
    searchQuery?: string;      // Original search that led to chat
  };
  
  // Status
  status: 'sent' | 'delivered' | 'read' | 'error';
  isEdited: boolean;
  editHistory?: MessageEdit[];
  
  // Audit
  createdAt: Date;
  updatedAt?: Date;
}

interface DocumentSource {
  documentId: string;
  title: string;
  chunkId?: string;
  relevanceScore: number;       // 0-1 relevance to query
  content: string;              // Relevant content snippet
  pageNumber?: number;
  context?: string;             // Surrounding context
}

interface MessageAttachment {
  id: string;
  type: 'document' | 'image' | 'file';
  name: string;
  url: string;
  size: number;
  mimeType: string;
}
```

---

## Request Management Schema

### Municipality Request Entity

```typescript
interface MunicipalityRequest {
  // CosmosDB metadata
  id: string;                    // Primary key (UUID)
  _partition: string;            // status for admin workflow queries
  _etag?: string;
  _ts?: number;
  
  // Request information
  municipalityName: string;
  state: string;
  county?: string;
  
  // Requestor information
  requestor: {
    userId?: string;            // If user is registered
    name: string;
    email: string;
    title?: string;
    organization?: string;
    phone?: string;
  };
  
  // Request details
  justification: string;        // Why this municipality is needed
  urgency: 'low' | 'medium' | 'high' | 'critical';
  estimatedDocumentCount?: number;
  preferredTimeline?: string;
  additionalNotes?: string;
  
  // Workflow
  status: RequestStatus;        // Partition key for admin queries
  workflow: RequestWorkflow;
  
  // Admin response
  adminResponse?: {
    assignedTo?: string;        // Admin user ID
    estimatedCompletion?: Date;
    notes?: string;
    internalNotes?: string;     // Not visible to requestor
  };
  
  // Results
  results?: {
    municipalityId?: string;    // Created municipality ID
    documentsAdded?: number;
    setupCompleted?: Date;
    userNotified?: Date;
  };
  
  // Audit
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
}

enum RequestStatus {
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  IN_PROGRESS = 'in_progress',
  TESTING = 'testing',
  COMPLETED = 'completed',
  REJECTED = 'rejected',
  ON_HOLD = 'on_hold'
}

interface RequestWorkflow {
  submitted: {
    timestamp: Date;
    userId: string;
  };
  reviewed?: {
    timestamp: Date;
    adminId: string;
    notes?: string;
  };
  approved?: {
    timestamp: Date;
    adminId: string;
    eta?: Date;
  };
  inProgress?: {
    timestamp: Date;
    assignedTo: string;
    progress?: number;        // 0-100
  };
  testing?: {
    timestamp: Date;
    testResults?: TestResult[];
  };
  completed?: {
    timestamp: Date;
    municipalityId: string;
    adminId: string;
  };
  rejected?: {
    timestamp: Date;
    adminId: string;
    reason: string;
  };
}
```

---

## Audit and System Schema

### Audit Log Entity

```typescript
interface AuditLog {
  // CosmosDB metadata
  id: string;                    // Primary key (UUID)
  _partition: string;            // date (YYYY-MM-DD) for time-based queries
  _etag?: string;
  _ts?: number;
  _ttl?: number;                // TTL in seconds (30 days = 2592000)
  
  // Event identification
  eventType: string;            // e.g., 'user.login', 'document.upload'
  eventCategory: 'authentication' | 'authorization' | 'data_access' | 'system' | 'security';
  
  // Actor information
  actor: {
    userId?: string;            // User who performed action
    sessionId?: string;         // Session identifier
    ipAddress: string;          // IP address (hashed)
    userAgent?: string;         // User agent string
  };
  
  // Resource information
  resource: {
    type: string;               // Resource type (user, document, municipality)
    id?: string;               // Resource ID
    name?: string;             // Resource name
    municipalityId?: string;   // Municipality context
  };
  
  // Action details
  action: {
    type: 'create' | 'read' | 'update' | 'delete' | 'execute';
    description: string;        // Human-readable description
    result: 'success' | 'failure' | 'partial';
    errorCode?: string;        // Error code if failed
    errorMessage?: string;     // Error message if failed
  };
  
  // Additional context
  metadata: {
    requestId?: string;        // Request correlation ID
    correlationId?: string;    // Business process correlation
    changes?: Record<string, any>; // What changed (before/after)
    additionalData?: Record<string, any>; // Extra context
  };
  
  // Compliance
  compliance: {
    dataClassification: 'public' | 'internal' | 'confidential' | 'restricted';
    retentionPeriod: number;   // Days to retain
    legalHold?: boolean;       // Legal hold flag
  };
  
  // Timing
  timestamp: Date;            // When event occurred
  date: string;              // Partition key (YYYY-MM-DD)
}
```

### System Configuration Entity

```typescript
interface SystemConfig {
  // CosmosDB metadata
  id: string;                    // Primary key (config name)
  _partition: string;            // configType for grouping
  _etag?: string;
  _ts?: number;
  
  // Configuration identification
  configType: string;          // Partition key (e.g., 'global', 'security', 'ai')
  name: string;                // Configuration name
  description?: string;        // Configuration description
  
  // Configuration value
  value: any;                  // Configuration value (any type)
  defaultValue?: any;          // Default value
  
  // Validation
  schema?: JSONSchema;         // JSON schema for validation
  constraints?: {
    required?: boolean;
    min?: number;
    max?: number;
    pattern?: string;
    enum?: any[];
  };
  
  // Metadata
  category: string;            // Configuration category
  tags?: string[];            // Tags for organization
  isSecret: boolean;          // Whether value is sensitive
  isOverridable: boolean;     // Can municipalities override
  
  // Change tracking
  version: number;            // Configuration version
  changeLog: ConfigChange[];  // Change history
  
  // Audit
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;          // User ID
  lastModifiedBy?: string;    // User ID
}

interface ConfigChange {
  version: number;
  previousValue?: any;
  newValue: any;
  reason?: string;
  changedBy: string;          // User ID
  changedAt: Date;
}
```

---

## Azure AI Search Schema

### Search Index Structure

```typescript
interface SearchIndex {
  name: string;                 // Format: documents-{municipalityId}
  fields: [
    {
      name: 'id';
      type: 'Edm.String';
      key: true;
      searchable: false;
      filterable: true;
      sortable: false;
    },
    {
      name: 'title';
      type: 'Edm.String';
      searchable: true;
      filterable: true;
      sortable: true;
      analyzer: 'en.microsoft';
    },
    {
      name: 'content';
      type: 'Edm.String';
      searchable: true;
      filterable: false;
      sortable: false;
      analyzer: 'en.microsoft';
    },
    {
      name: 'contentVector';
      type: 'Collection(Edm.Single)';
      searchable: true;
      dimensions: 1536;          // OpenAI ada-002 dimensions
      vectorSearchProfile: 'default-vector-config';
    },
    {
      name: 'documentType';
      type: 'Edm.String';
      searchable: false;
      filterable: true;
      facetable: true;
    },
    {
      name: 'tags';
      type: 'Collection(Edm.String)';
      searchable: true;
      filterable: true;
      facetable: true;
    },
    {
      name: 'uploadDate';
      type: 'Edm.DateTimeOffset';
      searchable: false;
      filterable: true;
      sortable: true;
      facetable: true;
    },
    {
      name: 'municipalityId';
      type: 'Edm.String';
      searchable: false;
      filterable: true;
      retrievable: true;
    }
  ];
  
  vectorSearch: {
    profiles: [
      {
        name: 'default-vector-config';
        algorithm: 'hnsw';
        vectorizer: null;        // Use external vectorization
      }
    ];
    algorithms: [
      {
        name: 'hnsw';
        kind: 'hnsw';
        hnswParameters: {
          metric: 'cosine';
          m: 16;
          efConstruction: 200;
          efSearch: 100;
        };
      }
    ];
  };
  
  semantic: {
    configurations: [
      {
        name: 'semantic-config';
        prioritizedFields: {
          titleField: 'title';
          contentFields: ['content'];
          keywordFields: ['tags'];
        };
      }
    ];
  };
  
  suggesters: [
    {
      name: 'document-suggester';
      searchMode: 'analyzingInfixMatching';
      sourceFields: ['title', 'tags'];
    }
  ];
}

interface SearchDocument {
  id: string;                   // Document ID
  title: string;
  content: string;              // Full text content
  contentVector: number[];      // Vector embedding
  documentType: string;
  category?: string;
  tags: string[];
  municipalityId: string;
  filename: string;
  uploadDate: Date;
  pageCount?: number;
  fileSize: number;
  
  // Chunk information for retrieval
  chunks?: {
    id: string;
    content: string;
    vector: number[];
    pageNumber?: number;
    startOffset: number;
    endOffset: number;
  }[];
  
  // Metadata for search result enhancement
  metadata: {
    author?: string;
    effectiveDate?: Date;
    ordinanceNumber?: string;
    relatedDocuments?: string[];
    customFields?: Record<string, any>;
  };
}
```

This comprehensive database schema design ensures efficient querying, proper data organization, and scalability while maintaining data integrity and supporting all application features.