# Data Flow Diagrams

## 1. Document Processing Pipeline

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   File Upload   │    │   Validation    │    │  Blob Storage   │
│                 │───▶│                 │───▶│                 │
│ • PDF/Word/Text │    │ • Size Check    │    │ • Raw Files     │
│ • Multi-file    │    │ • Format Check  │    │ • Hot Tier      │
│ • Drag & Drop   │    │ • Virus Scan    │    │ • Versioning    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                                        │
                                                        ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│ Queue Message   │    │Document Intel.  │    │   OCR/Extract   │
│                 │◀───│                 │◀───│                 │
│ • Processing ID │    │ • Layout API    │    │ • Text Extract  │
│ • Status Update │    │ • Custom Models │    │ • Metadata      │
│ • Progress %    │    │ • Form Recog.   │    │ • Structure     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │
         ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│ Text Chunking   │    │  Vectorization  │    │ Azure AI Search │
│                 │───▶│                 │───▶│                 │
│ • Semantic      │    │ • OpenAI Embed  │    │ • Vector Index  │
│ • Sliding Window│    │ • Ada-002       │    │ • Full-text     │
│ • Overlap       │    │ • Batch Process │    │ • Metadata      │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                                        │
                                                        ▼
                                              ┌─────────────────┐
                                              │   Completion    │
                                              │                 │
                                              │ • Status Update │
                                              │ • Notifications │
                                              │ • Index Ready   │
                                              └─────────────────┘
```

### Processing Workflow Details

```typescript
// Document Processing Flow
interface ProcessingFlow {
  stages: {
    upload: {
      input: File[];
      output: { blobUrl: string; documentId: string };
      duration: "< 30s";
    };
    
    extraction: {
      input: { blobUrl: string };
      service: "Azure Document Intelligence";
      output: { text: string; layout: Layout; metadata: Metadata };
      duration: "30s - 5min";
    };
    
    chunking: {
      input: { text: string };
      algorithm: "semantic + sliding window";
      output: DocumentChunk[];
      parameters: {
        chunkSize: 1000;  // characters
        overlap: 200;     // characters
        separator: "\n\n";
      };
    };
    
    vectorization: {
      input: DocumentChunk[];
      service: "Azure OpenAI Embeddings";
      model: "text-embedding-ada-002";
      output: { vectors: number[][]; embeddings: Embedding[] };
      batchSize: 100;
    };
    
    indexing: {
      input: { chunks: DocumentChunk[]; vectors: number[][] };
      service: "Azure AI Search";
      output: { searchDocuments: SearchDocument[] };
      indexName: "documents-{municipalityId}";
    };
  };
}
```

---

## 2. Search and Retrieval Flow

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   User Query    │    │ Query Processing│    │Query Enhancement│
│                 │───▶│                 │───▶│                 │
│ • Text Input    │    │ • Tokenization  │    │ • Spell Check   │
│ • Filters       │    │ • Normalization │    │ • Synonyms      │
│ • Municipality  │    │ • Stop Words    │    │ • Expansion     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                                        │
                                                        ▼
┌─────────────────┐                              ┌─────────────────┐
│    Embedding    │                              │  Search Types   │
│                 │◀─────────────────────────────│                 │
│ • Query Vector  │                              │ • Semantic      │
│ • OpenAI API    │                              │ • Full-text     │
│ • Cache         │                              │ • Hybrid        │
└─────────────────┘                              └─────────────────┘
         │                                                │
         ▼                                                ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│Vector Search    │    │   Full-text     │    │    Hybrid       │
│                 │    │                 │    │                 │
│ • Cosine Sim.   │    │ • BM25 Scoring  │    │ • Combined      │
│ • Top K         │    │ • Phrase Match  │    │ • Re-ranking    │
│ • Threshold     │    │ • Fuzzy Match   │    │ • Score Fusion  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 ▼
                       ┌─────────────────┐
                       │   Result Merge  │
                       │                 │
                       │ • Deduplication │
                       │ • Score Fusion  │
                       │ • Ranking       │
                       └─────────────────┘
                                 │
                                 ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│  Facet Filter   │    │   Re-ranking    │    │Response Format  │
│                 │◀───│                 │───▶│                 │
│ • Type Filter   │    │ • Relevance     │    │ • Highlights    │
│ • Date Filter   │    │ • Recency       │    │ • Snippets      │
│ • Source Filter │    │ • Authority     │    │ • Metadata      │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### Search Query Pipeline

```typescript
interface SearchPipeline {
  preprocessing: {
    steps: [
      'query-cleaning',     // Remove special chars, normalize
      'spell-correction',   // Fix typos
      'synonym-expansion',  // Add related terms
      'intent-detection'    // Classify query type
    ];
  };
  
  searchExecution: {
    parallel: [
      {
        type: 'vector';
        service: 'Azure AI Search';
        config: {
          vectorField: 'contentVector';
          k: 50;
          similarityMetric: 'cosine';
        };
      },
      {
        type: 'fulltext';
        service: 'Azure AI Search';
        config: {
          searchFields: ['title', 'content', 'metadata'];
          searchMode: 'all';
          queryType: 'semantic';
        };
      }
    ];
  };
  
  postprocessing: {
    steps: [
      'result-fusion',      // Combine vector + fulltext results
      'duplicate-removal',  // Remove duplicate documents
      'relevance-scoring',  // Apply custom scoring
      'result-filtering',   // Apply user filters
      'pagination'          // Apply pagination
    ];
  };
}
```

---

## 3. RAG (Retrieval-Augmented Generation) Flow

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   User Message  │    │Context Retrieval│    │Context Ranking  │
│                 │───▶│                 │───▶│                 │
│ • Chat Input    │    │ • Search Query  │    │ • Relevance     │
│ • Conversation  │    │ • Top K Docs    │    │ • Diversity     │
│ • Municipality  │    │ • Municipality  │    │ • Recency       │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                                        │
                                                        ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│Prompt Template  │    │ Context Window  │    │ Prompt Builder  │
│                 │◀───│                 │◀───│                 │
│ • System Prompt │    │ • Token Limit   │    │ • Context Injection
│ • Municipality  │    │ • Truncation    │    │ • Format Context│
│ • Instructions  │    │ • Optimization  │    │ • Add Citations │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │
         ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│ Azure OpenAI    │    │Response Process │    │  Final Response │
│                 │───▶│                 │───▶│                 │
│ • GPT-4 Turbo   │    │ • Parse JSON    │    │ • Formatted     │
│ • Temperature   │    │ • Extract Cites │    │ • Citations     │
│ • Max Tokens    │    │ • Validate      │    │ • Source Links  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                                        │
                                                        ▼
                                              ┌─────────────────┐
                                              │  Chat Storage   │
                                              │                 │
                                              │ • Conversation  │
                                              │ • Message Pair  │
                                              │ • Sources Used │
                                              └─────────────────┘
```

### RAG Configuration

```typescript
interface RAGConfig {
  retrieval: {
    topK: 10;                    // Number of documents to retrieve
    scoreThreshold: 0.7;         // Minimum relevance score
    municipalityWeight: 1.5;     // Boost municipality-specific content
    diversityFactor: 0.3;        // Balance between relevance and diversity
  };
  
  contextWindow: {
    maxTokens: 8000;             // Maximum context tokens for GPT-4
    reserveTokens: 1000;         // Reserve for response
    chunkPrioritization: [       // How to prioritize chunks
      'exact-match',
      'semantic-similarity', 
      'document-authority',
      'recency'
    ];
  };
  
  generation: {
    model: 'gpt-4-turbo';
    temperature: 0.1;            // Low temperature for factual responses
    maxResponseTokens: 1000;
    systemPrompt: string;        // Municipality-specific system prompt
    citationFormat: 'inline';    // How to format citations
  };
}
```

---

## 4. Municipality Request Workflow

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│  User Request   │    │   Validation    │    │ Request Storage │
│                 │───▶│                 │───▶│                 │
│ • Municipality  │    │ • Duplicate     │    │ • Queue Entry   │
│ • Contact Info  │    │ • Required Data │    │ • Status Track  │
│ • Documents     │    │ • Format Check  │    │ • Timestamps    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                                        │
                                                        ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│Admin Notification    │  Admin Review   │    │ Status Update   │
│                 │◀───│                 │───▶│                 │
│ • Email Alert   │    │ • Approve/Deny  │    │ • User Notify   │
│ • Dashboard     │    │ • Set Priority  │    │ • Progress Track│
│ • Assignment    │    │ • Assign Team   │    │ • ETA Estimate  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                 │
                                 ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│Municipality     │    │  Configuration  │    │   Activation    │
│Creation         │───▶│                 │───▶│                 │
│                 │    │ • Settings      │    │ • Go Live       │
│ • Database Entry│    │ • Permissions   │    │ • User Access   │
│ • Search Index  │    │ • AI Assistant  │    │ • Final Notify  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### Request Processing States

```typescript
interface MunicipalityRequest {
  id: string;
  status: 
    | 'submitted'         // Initial submission
    | 'under-review'      // Admin reviewing
    | 'approved'          // Approved for processing
    | 'in-progress'       // Being set up
    | 'testing'           // Testing phase
    | 'completed'         // Ready for use
    | 'rejected'          // Request denied
    | 'on-hold';          // Temporarily paused
    
  workflow: {
    submitted: { timestamp: Date; userId: string };
    reviewed?: { timestamp: Date; adminId: string; notes: string };
    approved?: { timestamp: Date; adminId: string; eta: Date };
    processing?: { timestamp: Date; assignedTo: string; progress: number };
    testing?: { timestamp: Date; testResults: TestResult[] };
    completed?: { timestamp: Date; municipalityId: string };
    rejected?: { timestamp: Date; reason: string; adminId: string };
  };
  
  estimatedCompletion: Date;
  actualCompletion?: Date;
  priority: 'low' | 'medium' | 'high' | 'urgent';
}
```

---

## 5. Real-time Data Synchronization

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Client Apps   │    │   Socket.IO     │    │  Event Handler  │
│                 │◀──▶│                 │◀──▶│                 │
│ • React App     │    │ • WebSocket     │    │ • Message Route │
│ • Mobile App    │    │ • Rooms/Namespaces  │ • Broadcast     │
│ • Admin Panel   │    │ • Authentication│    │ • Persistence   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                                        │
                                                        ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Event Bus     │    │  State Updates  │    │  Notifications  │
│                 │◀───│                 │───▶│                 │
│ • Message Queue │    │ • Chat Messages │    │ • Push Notify   │
│ • Event Store   │    │ • Status Change │    │ • Email/SMS     │
│ • Pub/Sub       │    │ • Progress      │    │ • In-app Alert  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### Event-Driven Updates

```typescript
interface EventFlow {
  events: {
    'document-processed': {
      payload: { documentId: string; municipalityId: string };
      subscribers: ['search-index', 'user-notification', 'admin-dashboard'];
    };
    
    'chat-message': {
      payload: { conversationId: string; message: ChatMessage };
      subscribers: ['conversation-participants', 'admin-monitor'];
    };
    
    'municipality-status': {
      payload: { requestId: string; status: RequestStatus };
      subscribers: ['requester', 'admin-dashboard', 'metrics-collector'];
    };
    
    'search-query': {
      payload: { query: string; municipalityId: string; userId: string };
      subscribers: ['analytics', 'ai-improvement', 'usage-tracking'];
    };
  };
}
```

This comprehensive data flow documentation provides the development team with detailed understanding of how data moves through the system, enabling them to implement efficient and scalable data processing pipelines.