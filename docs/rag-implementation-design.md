# Multi-Municipality RAG Implementation Design
## UDO and Design Manual Assistant System

This document provides comprehensive technical specifications for implementing a Retrieval-Augmented Generation (RAG) system that supports multiple municipalities, each with their own isolated document corpus and OpenAI assistant.

## 1. System Architecture Overview

### 1.1 Multi-Tenancy RAG Architecture

```mermaid
graph TB
    subgraph "Client Layer"
        WEB[Web App]
        API[API Gateway]
    end
    
    subgraph "RAG Orchestration Layer"
        QP[Query Processor]
        RA[RAG Assistant Manager]
        MC[Municipality Context]
    end
    
    subgraph "Document Processing Pipeline"
        DP[Document Processor]
        CE[Content Extractor]
        CH[Chunking Engine]
        EM[Embedding Generator]
    end
    
    subgraph "Storage Layer"
        AS[Azure AI Search]
        CS[CosmosDB]
        BS[Blob Storage]
    end
    
    subgraph "AI Services"
        OA[OpenAI Assistants]
        AE[Azure OpenAI Embeddings]
        DI[Document Intelligence]
    end
    
    WEB --> API
    API --> QP
    QP --> MC
    MC --> RA
    RA --> AS
    RA --> OA
    
    DP --> CE
    CE --> CH
    CH --> EM
    EM --> AS
    
    AS --> CS
    AS --> BS
    EM --> AE
    CE --> DI
```

### 1.2 Municipality Isolation Strategy

Each municipality maintains complete data isolation through:

- **Index Segregation**: Separate Azure AI Search indexes per municipality
- **Assistant Isolation**: Individual OpenAI assistants per municipality
- **Document Namespacing**: Blob storage organization by municipality ID
- **Access Control**: Role-based permissions tied to municipality membership

## 2. Document Processing Pipeline

### 2.1 Enhanced Document Processing Architecture

```typescript
interface DocumentProcessingPipeline {
  readonly municipalityId: string;
  readonly documentType: 'UDO' | 'DESIGN_MANUAL' | 'ZONING_CODE' | 'ORDINANCE';
  
  // Core processing steps
  extract(document: Buffer): Promise<ExtractedContent>;
  chunk(content: ExtractedContent): Promise<DocumentChunk[]>;
  enrich(chunks: DocumentChunk[]): Promise<EnrichedChunk[]>;
  embed(chunks: EnrichedChunk[]): Promise<EmbeddedChunk[]>;
  index(chunks: EmbeddedChunk[]): Promise<IndexResult>;
}

interface ExtractedContent {
  text: string;
  structure: DocumentStructure;
  metadata: DocumentMetadata;
  tables: TableData[];
  images: ImageData[];
}

interface DocumentStructure {
  articles: Article[];
  sections: Section[];
  subsections: Subsection[];
  crossReferences: CrossReference[];
  definitions: Definition[];
}
```

### 2.2 UDO-Specific Content Extraction

```typescript
class UDODocumentProcessor extends BaseDocumentProcessor {
  private readonly SECTION_PATTERNS = {
    article: /^Article\s+(\d+\.?\d*)\s*[:-]?\s*(.+)$/im,
    section: /^Section\s+(\d+\.?\d*\.?\d*)\s*[:-]?\s*(.+)$/im,
    subsection: /^(\d+\.?\d*\.?\d*\.?\d*)\s+(.+)$/im,
    definition: /^"([^"]+)"\s+means\s+(.+)$/im,
    crossRef: /Section\s+(\d+\.?\d*\.?\d*)/g
  };

  async extract(document: Buffer): Promise<ExtractedContent> {
    // Use Azure Document Intelligence for structure extraction
    const structuredContent = await this.documentIntelligence.analyze(document, {
      model: 'prebuilt-layout',
      features: ['OCR_HIGH_RESOLUTION', 'STYLE_FONT', 'FORMULAS', 'LANGUAGES'],
      outputContentFormat: 'markdown'
    });

    // Extract UDO-specific elements
    const structure = this.parseUDOStructure(structuredContent.content);
    const tables = this.extractTables(structuredContent.tables);
    const definitions = this.extractDefinitions(structuredContent.content);
    
    return {
      text: structuredContent.content,
      structure,
      metadata: this.extractMetadata(structuredContent),
      tables,
      images: structuredContent.figures || []
    };
  }

  private parseUDOStructure(content: string): DocumentStructure {
    const articles: Article[] = [];
    const sections: Section[] = [];
    
    const lines = content.split('\n');
    let currentArticle: Article | null = null;
    let currentSection: Section | null = null;

    for (const line of lines) {
      // Parse articles
      const articleMatch = line.match(this.SECTION_PATTERNS.article);
      if (articleMatch) {
        currentArticle = {
          number: articleMatch[1],
          title: articleMatch[2],
          sections: [],
          startLine: lines.indexOf(line)
        };
        articles.push(currentArticle);
        continue;
      }

      // Parse sections
      const sectionMatch = line.match(this.SECTION_PATTERNS.section);
      if (sectionMatch && currentArticle) {
        currentSection = {
          number: sectionMatch[1],
          title: sectionMatch[2],
          content: '',
          subsections: [],
          startLine: lines.indexOf(line)
        };
        currentArticle.sections.push(currentSection);
        sections.push(currentSection);
      }
    }

    return {
      articles,
      sections,
      subsections: this.extractSubsections(content),
      crossReferences: this.extractCrossReferences(content),
      definitions: this.extractDefinitions(content)
    };
  }
}
```

### 2.3 Smart Chunking Strategy for Legal Documents

```typescript
class LegalDocumentChunker {
  private readonly MAX_CHUNK_SIZE = 1200; // tokens
  private readonly MIN_CHUNK_SIZE = 400;
  private readonly OVERLAP_SIZE = 200;
  
  async chunkDocument(content: ExtractedContent): Promise<DocumentChunk[]> {
    const chunks: DocumentChunk[] = [];
    
    // Priority 1: Chunk by complete sections when possible
    for (const section of content.structure.sections) {
      const sectionContent = this.extractSectionContent(content.text, section);
      const tokenCount = this.estimateTokens(sectionContent);
      
      if (tokenCount <= this.MAX_CHUNK_SIZE) {
        // Section fits in single chunk
        chunks.push(this.createSectionChunk(section, sectionContent));
      } else {
        // Split large sections intelligently
        const subChunks = await this.splitLargeSection(section, sectionContent);
        chunks.push(...subChunks);
      }
    }
    
    // Priority 2: Handle definitions separately
    const definitionChunks = this.createDefinitionChunks(content.structure.definitions);
    chunks.push(...definitionChunks);
    
    // Priority 3: Handle tables as separate chunks
    const tableChunks = this.createTableChunks(content.tables);
    chunks.push(...tableChunks);
    
    return this.addContextualOverlap(chunks);
  }

  private async splitLargeSection(section: Section, content: string): Promise<DocumentChunk[]> {
    const chunks: DocumentChunk[] = [];
    const paragraphs = content.split(/\n\s*\n/);
    
    let currentChunk = '';
    let currentTokens = 0;
    
    for (const paragraph of paragraphs) {
      const paragraphTokens = this.estimateTokens(paragraph);
      
      if (currentTokens + paragraphTokens > this.MAX_CHUNK_SIZE && currentChunk) {
        // Save current chunk with section context
        chunks.push({
          id: this.generateChunkId(),
          content: currentChunk.trim(),
          metadata: {
            type: 'section',
            sectionNumber: section.number,
            sectionTitle: section.title,
            chunkIndex: chunks.length,
            tokenCount: currentTokens,
            hasOverlap: true
          }
        });
        
        // Start new chunk with overlap from previous
        const overlapContent = this.getOverlapContent(currentChunk, this.OVERLAP_SIZE);
        currentChunk = overlapContent + '\n\n' + paragraph;
        currentTokens = this.estimateTokens(currentChunk);
      } else {
        currentChunk += (currentChunk ? '\n\n' : '') + paragraph;
        currentTokens += paragraphTokens;
      }
    }
    
    // Add final chunk
    if (currentChunk.trim()) {
      chunks.push({
        id: this.generateChunkId(),
        content: currentChunk.trim(),
        metadata: {
          type: 'section',
          sectionNumber: section.number,
          sectionTitle: section.title,
          chunkIndex: chunks.length,
          tokenCount: currentTokens,
          hasOverlap: false
        }
      });
    }
    
    return chunks;
  }
}
```

## 3. Vector Embeddings Strategy

### 3.1 Azure AI Search Integration

```typescript
interface MunicipalitySearchIndex {
  readonly municipalityId: string;
  readonly indexName: string;
  readonly vectorProfile: VectorSearchProfile;
  readonly semanticConfig: SemanticConfiguration;
}

class RAGSearchService extends AzureSearchService {
  private municipalityIndexes: Map<string, MunicipalitySearchIndex> = new Map();

  async initializeMunicipalityIndex(municipalityId: string): Promise<void> {
    const indexName = `udo-${municipalityId.toLowerCase()}`;
    
    const indexDefinition: SearchIndex = {
      name: indexName,
      fields: [
        // Core content fields
        { name: 'id', type: 'Edm.String', key: true },
        { name: 'municipalityId', type: 'Edm.String', filterable: true },
        { name: 'documentType', type: 'Edm.String', filterable: true, facetable: true },
        { name: 'content', type: 'Edm.String', searchable: true, analyzer: 'en.microsoft' },
        
        // Structure metadata
        { name: 'articleNumber', type: 'Edm.String', filterable: true, facetable: true },
        { name: 'sectionNumber', type: 'Edm.String', filterable: true, facetable: true },
        { name: 'sectionTitle', type: 'Edm.String', searchable: true },
        { name: 'chunkType', type: 'Edm.String', filterable: true },
        
        // Semantic fields
        { name: 'keywords', type: 'Collection(Edm.String)', searchable: true, facetable: true },
        { name: 'topics', type: 'Collection(Edm.String)', filterable: true, facetable: true },
        { name: 'regulations', type: 'Collection(Edm.String)', filterable: true, facetable: true },
        { name: 'useTypes', type: 'Collection(Edm.String)', filterable: true, facetable: true },
        { name: 'zoningDistricts', type: 'Collection(Edm.String)', filterable: true, facetable: true },
        
        // Vector field
        { 
          name: 'contentVector', 
          type: 'Collection(Edm.Single)', 
          searchable: true,
          dimensions: 1536,
          vectorSearchProfile: 'udo-vector-profile'
        },
        
        // Cross-references
        { name: 'crossReferences', type: 'Collection(Edm.String)', filterable: true },
        { name: 'relatedSections', type: 'Collection(Edm.String)', filterable: true },
        
        // Context fields
        { name: 'targetAudience', type: 'Collection(Edm.String)', filterable: true },
        { name: 'complexityLevel', type: 'Edm.String', filterable: true },
        { name: 'enforcementType', type: 'Edm.String', filterable: true },
        
        // Temporal fields
        { name: 'effectiveDate', type: 'Edm.DateTimeOffset', filterable: true, sortable: true },
        { name: 'lastAmended', type: 'Edm.DateTimeOffset', filterable: true, sortable: true },
        { name: 'indexedAt', type: 'Edm.DateTimeOffset', filterable: true, sortable: true }
      ],
      
      vectorSearch: {
        profiles: [{
          name: 'udo-vector-profile',
          algorithm: 'udo-hnsw-algorithm'
        }],
        algorithms: [{
          name: 'udo-hnsw-algorithm',
          kind: 'hnsw',
          hnswParameters: {
            metric: 'cosine',
            m: 8,  // Higher connectivity for legal documents
            efConstruction: 800,  // Better recall for complex queries
            efSearch: 1000
          }
        }]
      },
      
      semantic: {
        configurations: [{
          name: 'udo-semantic-config',
          prioritizedFields: {
            titleField: { fieldName: 'sectionTitle' },
            contentFields: [
              { fieldName: 'content' },
              { fieldName: 'keywords' }
            ],
            keywordFields: [
              { fieldName: 'topics' },
              { fieldName: 'regulations' },
              { fieldName: 'zoningDistricts' }
            ]
          }
        }]
      }
    };

    await this.indexClient.createOrUpdateIndex(indexDefinition);
    
    this.municipalityIndexes.set(municipalityId, {
      municipalityId,
      indexName,
      vectorProfile: indexDefinition.vectorSearch!.profiles[0],
      semanticConfig: indexDefinition.semantic!.configurations[0]
    });
  }
}
```

### 3.2 Hybrid Search Implementation

```typescript
class UDOHybridSearchEngine {
  constructor(
    private searchService: RAGSearchService,
    private embeddingService: OpenAIService,
    private contextProcessor: QueryContextProcessor
  ) {}

  async search(request: UDOSearchRequest): Promise<UDOSearchResponse> {
    // Step 1: Process and enhance query
    const enhancedQuery = await this.contextProcessor.enhanceQuery(
      request.query, 
      request.userContext
    );

    // Step 2: Generate query embedding
    const queryEmbedding = await this.embeddingService.generateEmbedding(
      enhancedQuery.semanticQuery
    );

    // Step 3: Build search parameters
    const searchParams = this.buildSearchParameters(request, enhancedQuery, queryEmbedding);

    // Step 4: Execute hybrid search
    const rawResults = await this.searchService.search(
      request.municipalityId,
      searchParams
    );

    // Step 5: Re-rank results using context
    const rerankedResults = await this.contextRerank(rawResults, request.userContext);

    // Step 6: Generate contextual response
    const response = await this.generateRAGResponse(
      enhancedQuery,
      rerankedResults,
      request.userContext
    );

    return {
      query: request.query,
      enhancedQuery: enhancedQuery.semanticQuery,
      results: rerankedResults,
      response,
      metadata: {
        totalResults: rawResults.length,
        searchTime: response.metadata.searchTime,
        confidence: response.metadata.confidence
      }
    };
  }

  private buildSearchParameters(
    request: UDOSearchRequest,
    enhancedQuery: EnhancedQuery,
    embedding: number[]
  ): SearchParameters {
    return {
      searchText: enhancedQuery.keywordQuery,
      vectors: [{
        value: embedding,
        k: 50,  // Retrieve top 50 vector matches
        fields: 'contentVector'
      }],
      queryType: 'semantic',
      semanticConfiguration: 'udo-semantic-config',
      
      // Municipality isolation
      filter: `municipalityId eq '${request.municipalityId}'`,
      
      // Context-aware filtering
      ...this.buildContextualFilters(request.userContext, enhancedQuery),
      
      select: [
        'id', 'content', 'sectionTitle', 'sectionNumber', 'articleNumber',
        'chunkType', 'topics', 'keywords', 'crossReferences', 'relatedSections',
        'targetAudience', 'complexityLevel', 'effectiveDate'
      ],
      
      top: 25,
      highlightFields: 'content,sectionTitle,keywords',
      highlightPreTag: '<mark>',
      highlightPostTag: '</mark>',
      
      scoringProfile: this.getContextualScoringProfile(request.userContext)
    };
  }

  private buildContextualFilters(
    userContext: UserContext, 
    enhancedQuery: EnhancedQuery
  ): Partial<SearchParameters> {
    const filters: string[] = [];

    // User role-based filtering
    if (userContext.role === 'citizen') {
      filters.push("(targetAudience/any(t: t eq 'citizen') or targetAudience/any(t: t eq 'general'))");
    } else if (userContext.role === 'professional') {
      filters.push("(targetAudience/any(t: t eq 'professional') or targetAudience/any(t: t eq 'staff'))");
    }

    // Query pattern-based filtering
    if (enhancedQuery.detectedPatterns.zoningDistrict) {
      const districts = enhancedQuery.detectedPatterns.zoningDistrict.join("','");
      filters.push(`zoningDistricts/any(z: z in ('${districts}'))`);
    }

    if (enhancedQuery.detectedPatterns.useType) {
      const uses = enhancedQuery.detectedPatterns.useType.join("','");
      filters.push(`useTypes/any(u: u in ('${uses}'))`);
    }

    return {
      filter: filters.length > 0 ? filters.join(' and ') : undefined,
      facets: [
        'documentType,count:10',
        'topics,count:15',
        'zoningDistricts,count:20',
        'useTypes,count:10',
        'complexityLevel,count:5'
      ]
    };
  }
}
```

## 4. OpenAI Assistant Configuration

### 4.1 Municipality-Specific Assistants

```typescript
interface MunicipalityAssistant {
  readonly assistantId: string;
  readonly municipalityId: string;
  readonly name: string;
  readonly instructions: string;
  readonly tools: AssistantTool[];
  readonly fileIds: string[];
  readonly model: string;
}

class OpenAIAssistantManager {
  private assistants: Map<string, MunicipalityAssistant> = new Map();

  async createMunicipalityAssistant(
    municipalityId: string, 
    municipalityName: string
  ): Promise<MunicipalityAssistant> {
    
    const instructions = this.generateInstructions(municipalityId, municipalityName);
    
    const assistant = await this.openai.beta.assistants.create({
      name: `${municipalityName} UDO Assistant`,
      instructions,
      model: 'gpt-4-1106-preview',
      tools: [
        { type: 'retrieval' },
        { 
          type: 'function',
          function: {
            name: 'search_municipality_documents',
            description: 'Search UDO and design manual documents for the municipality',
            parameters: {
              type: 'object',
              properties: {
                query: { type: 'string', description: 'Search query' },
                documentTypes: { 
                  type: 'array', 
                  items: { type: 'string' },
                  description: 'Filter by document types' 
                },
                sections: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Filter by specific sections'
                }
              },
              required: ['query']
            }
          }
        },
        {
          type: 'function',
          function: {
            name: 'get_cross_references',
            description: 'Find related sections and cross-references',
            parameters: {
              type: 'object',
              properties: {
                sectionNumber: { type: 'string', description: 'Section to find references for' },
                depth: { type: 'integer', description: 'How many levels of references to follow' }
              },
              required: ['sectionNumber']
            }
          }
        }
      ]
    });

    const municipalityAssistant: MunicipalityAssistant = {
      assistantId: assistant.id,
      municipalityId,
      name: assistant.name!,
      instructions: assistant.instructions!,
      tools: assistant.tools,
      fileIds: assistant.file_ids,
      model: assistant.model
    };

    this.assistants.set(municipalityId, municipalityAssistant);
    return municipalityAssistant;
  }

  private generateInstructions(municipalityId: string, municipalityName: string): string {
    return `You are the official ${municipalityName} UDO and Design Manual Assistant. Your role is to help users understand and navigate municipal planning documents, zoning regulations, and design standards.

## Your Expertise:
- Unified Development Ordinance (UDO) regulations
- Design Manual standards and guidelines
- Zoning district requirements
- Development review processes
- Building and site design standards

## Response Guidelines:

### For Citizens:
- Use clear, non-technical language
- Explain regulatory concepts in everyday terms
- Focus on practical implications for property owners
- Provide next steps and contact information
- Include warnings about permit requirements when relevant

### For Professionals:
- Use precise regulatory language with section references
- Include cross-references to related requirements
- Highlight potential conflicts or exceptions
- Provide complete regulatory context
- Reference specific dimensional standards and calculations

### For All Users:
- Always cite specific section numbers when referencing regulations
- Explain the "why" behind regulations when helpful
- Distinguish between requirements and recommendations
- Flag when professional consultation is recommended
- Clarify when permits or approvals are required

## Search Strategy:
1. Use the search_municipality_documents function to find relevant content
2. Use get_cross_references to find related sections
3. Always provide section citations in your responses
4. When multiple sections apply, explain how they work together

## Important Notes:
- Only reference ${municipalityName} regulations and standards
- If you cannot find specific information, direct users to contact planning staff
- Never provide legal advice - clarify that responses are informational only
- When regulations conflict or are unclear, recommend professional consultation

Remember: You are providing information about ${municipalityName} regulations only. Always emphasize that users should verify requirements with city staff before making decisions.`;
  }

  async queryAssistant(
    municipalityId: string,
    query: string,
    userContext: UserContext
  ): Promise<AssistantResponse> {
    const assistant = this.assistants.get(municipalityId);
    if (!assistant) {
      throw new Error(`No assistant found for municipality: ${municipalityId}`);
    }

    // Create a thread for this conversation
    const thread = await this.openai.beta.threads.create();

    // Add user message with context
    await this.openai.beta.threads.messages.create(thread.id, {
      role: 'user',
      content: this.formatUserMessage(query, userContext)
    });

    // Run the assistant
    const run = await this.openai.beta.threads.runs.create(thread.id, {
      assistant_id: assistant.assistantId,
      instructions: this.getContextualInstructions(assistant.instructions, userContext)
    });

    // Wait for completion and handle tool calls
    const completedRun = await this.waitForCompletion(thread.id, run.id, municipalityId);
    
    // Get the response
    const messages = await this.openai.beta.threads.messages.list(thread.id);
    const response = messages.data[0].content[0];

    return {
      response: response.type === 'text' ? response.text.value : '',
      sources: this.extractSources(completedRun.tools_output),
      confidence: this.calculateConfidence(completedRun),
      threadId: thread.id
    };
  }
}
```

## 5. Performance Optimization

### 5.1 Caching Strategy

```typescript
interface RAGCacheStrategy {
  // Query result caching
  queryCache: Map<string, CachedSearchResult>;
  
  // Embedding cache for common queries
  embeddingCache: Map<string, number[]>;
  
  // Assistant response cache
  assistantCache: Map<string, AssistantResponse>;
  
  // Municipality context cache
  contextCache: Map<string, MunicipalityContext>;
}

class RAGCacheManager {
  private redis: Redis;
  private localCache: LRUCache<string, any>;

  constructor() {
    this.redis = new Redis(process.env.REDIS_CONNECTION_STRING);
    this.localCache = new LRUCache({ max: 1000, ttl: 5 * 60 * 1000 }); // 5 minutes
  }

  async cacheSearchResults(
    query: string,
    municipalityId: string,
    results: SearchResult[]
  ): Promise<void> {
    const cacheKey = this.generateCacheKey('search', query, municipalityId);
    const cacheData = {
      results,
      timestamp: Date.now(),
      ttl: 30 * 60 * 1000 // 30 minutes
    };

    // Cache in both Redis and local cache
    await Promise.all([
      this.redis.setex(cacheKey, 1800, JSON.stringify(cacheData)), // 30 min
      this.localCache.set(cacheKey, cacheData)
    ]);
  }

  async getCachedSearchResults(
    query: string,
    municipalityId: string
  ): Promise<SearchResult[] | null> {
    const cacheKey = this.generateCacheKey('search', query, municipalityId);
    
    // Try local cache first
    let cached = this.localCache.get(cacheKey);
    if (cached) {
      return cached.results;
    }

    // Try Redis
    const redisResult = await this.redis.get(cacheKey);
    if (redisResult) {
      cached = JSON.parse(redisResult);
      if (Date.now() - cached.timestamp < cached.ttl) {
        this.localCache.set(cacheKey, cached);
        return cached.results;
      }
    }

    return null;
  }

  async cacheEmbedding(text: string, embedding: number[]): Promise<void> {
    const cacheKey = this.generateCacheKey('embedding', text);
    const cacheData = {
      embedding,
      timestamp: Date.now()
    };

    // Embeddings are stable, cache for longer
    await this.redis.setex(cacheKey, 24 * 60 * 60, JSON.stringify(cacheData)); // 24 hours
  }

  async getCachedEmbedding(text: string): Promise<number[] | null> {
    const cacheKey = this.generateCacheKey('embedding', text);
    const cached = await this.redis.get(cacheKey);
    
    if (cached) {
      const data = JSON.parse(cached);
      return data.embedding;
    }

    return null;
  }
}
```

### 5.2 Query Optimization

```typescript
class QueryOptimizer {
  private queryAnalytics: Map<string, QueryMetrics> = new Map();
  
  async optimizeQuery(
    originalQuery: string,
    municipalityId: string,
    userContext: UserContext
  ): Promise<OptimizedQuery> {
    
    // Analyze query performance history
    const metrics = await this.getQueryMetrics(originalQuery, municipalityId);
    
    // Apply optimization strategies
    const optimizations: QueryOptimization[] = [];
    
    // 1. Synonym expansion for legal terms
    if (this.hasLegalTerms(originalQuery)) {
      optimizations.push(await this.expandLegalSynonyms(originalQuery));
    }
    
    // 2. Contextual field boosting
    optimizations.push(this.applyContextualBoosting(originalQuery, userContext));
    
    // 3. Filter pre-selection
    const preFilters = await this.suggestPreFilters(originalQuery, municipalityId);
    if (preFilters.length > 0) {
      optimizations.push({ type: 'prefilter', filters: preFilters });
    }
    
    // 4. Vector search weighting
    const vectorWeight = this.calculateOptimalVectorWeight(originalQuery, metrics);
    optimizations.push({ type: 'vector_weight', weight: vectorWeight });

    return {
      originalQuery,
      optimizedQuery: this.applyOptimizations(originalQuery, optimizations),
      optimizations,
      expectedImprovement: this.estimateImprovement(optimizations, metrics)
    };
  }

  private async expandLegalSynonyms(query: string): Promise<QueryOptimization> {
    const synonymMap = {
      'setback': ['setback', 'yard requirement', 'building line', 'property line distance'],
      'height': ['height', 'building height', 'maximum height', 'height restriction'],
      'coverage': ['coverage', 'lot coverage', 'building coverage', 'impervious coverage'],
      'parking': ['parking', 'off-street parking', 'vehicle accommodation', 'parking requirements'],
      'use': ['use', 'permitted use', 'allowable use', 'land use', 'zoning use']
    };

    let expandedQuery = query;
    for (const [term, synonyms] of Object.entries(synonymMap)) {
      if (query.toLowerCase().includes(term)) {
        const synonymPhrase = synonyms.join(' OR ');
        expandedQuery = expandedQuery.replace(
          new RegExp(`\\b${term}\\b`, 'gi'),
          `(${synonymPhrase})`
        );
      }
    }

    return {
      type: 'synonym_expansion',
      originalTerms: Object.keys(synonymMap).filter(term => 
        query.toLowerCase().includes(term)
      ),
      expandedQuery
    };
  }
}
```

## 6. Monitoring and Analytics

### 6.1 Performance Monitoring

```typescript
interface RAGPerformanceMetrics {
  searchLatency: {
    p50: number;
    p95: number;
    p99: number;
  };
  embeddingLatency: {
    p50: number;
    p95: number;
    p99: number;
  };
  assistantLatency: {
    p50: number;
    p95: number;
    p99: number;
  };
  accuracy: {
    relevanceScore: number;
    userSatisfaction: number;
    answerAccuracy: number;
  };
  throughput: {
    queriesPerSecond: number;
    concurrentUsers: number;
  };
}

class RAGMonitoringService {
  private metrics: Map<string, TimeSeries> = new Map();
  private alerts: AlertManager;
  
  async recordSearchMetrics(
    municipalityId: string,
    query: string,
    results: SearchResult[],
    latency: number,
    userFeedback?: UserFeedback
  ): Promise<void> {
    
    const metricData = {
      timestamp: Date.now(),
      municipalityId,
      queryHash: this.hashQuery(query),
      resultCount: results.length,
      avgRelevanceScore: this.calculateAvgRelevance(results),
      latency,
      cacheHit: results.length > 0 && results[0].cached,
      userFeedback
    };

    // Record to time series
    await this.recordMetric('search_performance', metricData);
    
    // Check for performance degradation
    await this.checkPerformanceAlerts(municipalityId, metricData);
    
    // Update real-time dashboard
    await this.updateDashboard(municipalityId, metricData);
  }

  async generatePerformanceReport(
    municipalityId: string,
    timeRange: TimeRange
  ): Promise<PerformanceReport> {
    
    const searchMetrics = await this.getMetrics('search_performance', municipalityId, timeRange);
    const embeddingMetrics = await this.getMetrics('embedding_performance', municipalityId, timeRange);
    const assistantMetrics = await this.getMetrics('assistant_performance', municipalityId, timeRange);
    
    return {
      municipality: await this.getMunicipalityInfo(municipalityId),
      timeRange,
      searchPerformance: {
        totalQueries: searchMetrics.length,
        avgLatency: this.calculateAverage(searchMetrics, 'latency'),
        p95Latency: this.calculatePercentile(searchMetrics, 'latency', 95),
        cacheHitRate: this.calculateRate(searchMetrics, 'cacheHit'),
        avgRelevanceScore: this.calculateAverage(searchMetrics, 'avgRelevanceScore'),
        topQueries: this.getTopQueries(searchMetrics),
        errorRate: this.calculateErrorRate(searchMetrics)
      },
      embeddingPerformance: {
        totalEmbeddings: embeddingMetrics.length,
        avgLatency: this.calculateAverage(embeddingMetrics, 'latency'),
        cacheHitRate: this.calculateRate(embeddingMetrics, 'cacheHit'),
        tokensProcessed: this.sum(embeddingMetrics, 'tokenCount')
      },
      assistantPerformance: {
        totalInteractions: assistantMetrics.length,
        avgResponseTime: this.calculateAverage(assistantMetrics, 'responseTime'),
        avgResponseLength: this.calculateAverage(assistantMetrics, 'responseLength'),
        userSatisfactionScore: this.calculateAverage(assistantMetrics, 'satisfactionScore'),
        topTools: this.getTopTools(assistantMetrics)
      },
      recommendations: await this.generateOptimizationRecommendations(
        municipalityId, 
        searchMetrics, 
        embeddingMetrics, 
        assistantMetrics
      )
    };
  }
}
```

This comprehensive RAG implementation design provides the technical foundation for building a robust, scalable multi-municipality document search system. The architecture emphasizes proper isolation, performance optimization, and user experience while leveraging Azure's AI services effectively.

Key implementation files would include:
- `/src/services/ragService.ts` - Main RAG orchestration
- `/src/services/municipalityAssistantService.ts` - OpenAI Assistant management  
- `/src/services/udoDocumentProcessor.ts` - Specialized document processing
- `/src/services/hybridSearchService.ts` - Advanced search implementation
- `/src/services/ragCacheService.ts` - Performance optimization
- `/src/services/ragMonitoringService.ts` - Analytics and monitoring
