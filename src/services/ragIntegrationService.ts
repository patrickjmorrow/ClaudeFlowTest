import { OpenAI } from 'openai';
import { SearchClient, SearchIndexClient, AzureKeyCredential } from '@azure/search-documents';
import { BlobServiceClient } from '@azure/storage-blob';
import azureSearchService from './azureSearchService';
import documentProcessor from './documentProcessor';
import openaiService from './openaiService';
import { Municipality } from '../models';
import { logger } from '../utils/logger';
import {
  SearchRequest,
  SearchResult,
  SearchResponse,
  DocumentProcessingResult,
  DocumentMetadata,
  UserContext
} from '../types';

interface RAGSearchRequest extends SearchRequest {
  userId: string;
  includeAssistantResponse?: boolean;
  conversationHistory?: ConversationMessage[];
}

interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

interface RAGSearchResponse extends SearchResponse {
  assistantResponse?: {
    answer: string;
    confidence: number;
    sources: string[];
    followUpQuestions: string[];
  };
  conversationId?: string;
}

interface MunicipalityRAGConfig {
  municipalityId: string;
  indexName: string;
  assistantId?: string;
  ragEnabled: boolean;
  assistantEnabled: boolean;
}

/**
 * RAG Integration Service
 * Coordinates between existing services to provide RAG capabilities
 */
class RAGIntegrationService {
  private municipalityConfigs: Map<string, MunicipalityRAGConfig> = new Map();
  private openaiClient: OpenAI;
  private ragIndexClient: SearchIndexClient;

  constructor() {
    this.openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY!,
      baseURL: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1'
    });

    this.ragIndexClient = new SearchIndexClient(
      process.env.AZURE_SEARCH_ENDPOINT!,
      new AzureKeyCredential(process.env.AZURE_SEARCH_API_KEY!)
    );

    this.initializeMunicipalityConfigs();
  }

  /**
   * Enhanced search with RAG capabilities
   */
  async ragSearch(request: RAGSearchRequest): Promise<RAGSearchResponse> {
    try {
      const startTime = Date.now();
      
      // 1. Validate access and get municipality config
      const config = await this.validateAndGetConfig(request.userId, request.municipalityIds?.[0]);
      
      if (!config.ragEnabled) {
        // Fall back to standard search
        return await this.fallbackToStandardSearch(request);
      }

      // 2. Perform hybrid search
      const searchResults = await this.performHybridSearch(request, config);

      // 3. Generate assistant response if requested
      let assistantResponse;
      if (request.includeAssistantResponse && config.assistantEnabled) {
        assistantResponse = await this.generateAssistantResponse(
          request,
          searchResults,
          config
        );
      }

      const executionTime = Date.now() - startTime;

      logger.info('RAG search completed', {
        municipalityId: config.municipalityId,
        resultCount: searchResults.length,
        hasAssistantResponse: !!assistantResponse,
        executionTime
      });

      return {
        results: searchResults,
        total: searchResults.length,
        query: request.query,
        executionTime,
        assistantResponse
      };

    } catch (error) {
      logger.error('RAG search failed', error, { 
        query: request.query,
        municipalityId: request.municipalityIds?.[0]
      });
      
      // Fall back to standard search on error
      return await this.fallbackToStandardSearch(request);
    }
  }

  /**
   * Process document with RAG indexing
   */
  async processDocumentWithRAG(
    file: Express.Multer.File,
    municipalityId: string,
    uploadedBy: string,
    providedMetadata?: Partial<DocumentMetadata>
  ): Promise<DocumentProcessingResult & { ragIndexed: boolean }> {
    
    try {
      // 1. Use existing document processor
      const baseResult = await documentProcessor.processDocument(
        file,
        municipalityId,
        uploadedBy,
        providedMetadata
      );

      if (!baseResult.success) {
        return { ...baseResult, ragIndexed: false };
      }

      // 2. Get municipality RAG config
      const config = await this.getMunicipalityConfig(municipalityId);
      if (!config.ragEnabled) {
        return { ...baseResult, ragIndexed: false };
      }

      // 3. Classify document type
      const documentType = this.classifyDocumentType(
        file.originalname,
        baseResult.extractedText!
      );

      // 4. If it's a UDO/Design Manual, process for RAG
      if (this.isRAGEligibleDocument(documentType)) {
        await this.indexDocumentForRAG(
          baseResult,
          municipalityId,
          documentType,
          config
        );

        logger.info('Document indexed for RAG', {
          documentType,
          municipalityId,
          filename: file.originalname
        });

        return { ...baseResult, ragIndexed: true };
      }

      return { ...baseResult, ragIndexed: false };

    } catch (error) {
      logger.error('RAG document processing failed', error, {
        filename: file.originalname,
        municipalityId
      });
      
      // Return base result even if RAG indexing fails
      const baseResult = await documentProcessor.processDocument(
        file,
        municipalityId,
        uploadedBy,
        providedMetadata
      );
      
      return { ...baseResult, ragIndexed: false };
    }
  }

  /**
   * Initialize or update municipality RAG configuration
   */
  async setupMunicipalityRAG(municipalityId: string): Promise<void> {
    try {
      const municipality = await Municipality.findById(municipalityId);
      if (!municipality) {
        throw new Error(`Municipality not found: ${municipalityId}`);
      }

      // 1. Create municipality-specific search index
      const indexName = `udo-rag-${municipalityId.toLowerCase()}`;
      await this.createRAGIndex(indexName);

      // 2. Create OpenAI assistant for the municipality
      const assistantId = await this.createMunicipalityAssistant(municipality);

      // 3. Save configuration
      const config: MunicipalityRAGConfig = {
        municipalityId,
        indexName,
        assistantId,
        ragEnabled: true,
        assistantEnabled: true
      };

      this.municipalityConfigs.set(municipalityId, config);

      logger.info('Municipality RAG setup completed', {
        municipalityId,
        indexName,
        assistantId
      });

    } catch (error) {
      logger.error('Failed to setup municipality RAG', error, { municipalityId });
      throw error;
    }
  }

  /**
   * Hybrid search combining keyword and vector search
   */
  private async performHybridSearch(
    request: RAGSearchRequest,
    config: MunicipalityRAGConfig
  ): Promise<SearchResult[]> {
    
    // 1. Generate query embedding
    const queryEmbedding = await openaiService.generateEmbedding(request.query);

    // 2. Create search client for municipality-specific index
    const searchClient = new SearchClient(
      process.env.AZURE_SEARCH_ENDPOINT!,
      config.indexName,
      new AzureKeyCredential(process.env.AZURE_SEARCH_API_KEY!)
    );

    // 3. Perform hybrid search
    const searchOptions = {
      searchText: request.query,
      vectors: [{
        value: queryEmbedding,
        kNearestNeighborsCount: 50,
        fields: 'contentVector'
      }],
      queryType: 'semantic' as const,
      semanticConfiguration: 'udo-semantic-config',
      select: [
        'id', 'content', 'title', 'sectionNumber', 'sectionTitle',
        'articleNumber', 'chunkType', 'keywords', 'documentType',
        'municipalityId', 'effectiveDate'
      ],
      top: request.options?.limit || 10,
      highlightFields: 'content,title,keywords',
      highlightPreTag: '<mark>',
      highlightPostTag: '</mark>',
      filter: `municipalityId eq '${config.municipalityId}'`
    };

    const searchResults = await searchClient.search('*', searchOptions);

    // 4. Convert to SearchResult format
    const results: SearchResult[] = [];
    for await (const result of searchResults.results) {
      const highlights = result.highlights 
        ? Object.values(result.highlights).flat() 
        : undefined;

      results.push({
        documentId: result.document.id,
        title: result.document.title || result.document.sectionTitle,
        content: result.document.content,
        municipality: config.municipalityId, // Will be resolved to name
        score: result.score || 0,
        highlights,
        metadata: {
          sectionNumber: result.document.sectionNumber,
          articleNumber: result.document.articleNumber,
          documentType: result.document.documentType,
          chunkType: result.document.chunkType,
          keywords: result.document.keywords,
          effectiveDate: result.document.effectiveDate
        },
        url: `/documents/${result.document.id}`
      });
    }

    return results;
  }

  /**
   * Generate assistant response using OpenAI
   */
  private async generateAssistantResponse(
    request: RAGSearchRequest,
    searchResults: SearchResult[],
    config: MunicipalityRAGConfig
  ): Promise<RAGSearchResponse['assistantResponse']> {
    
    if (!config.assistantId) {
      throw new Error('Assistant not configured for municipality');
    }

    // 1. Create context from search results
    const context = this.buildContextFromResults(searchResults);

    // 2. Create or retrieve conversation thread
    const threadId = await this.getOrCreateThread(request.userId, config.municipalityId);

    // 3. Add user message
    await this.openaiClient.beta.threads.messages.create(threadId, {
      role: 'user',
      content: `Query: ${request.query}\n\nRelevant information:\n${context}`
    });

    // 4. Run assistant
    const run = await this.openaiClient.beta.threads.runs.create(threadId, {
      assistant_id: config.assistantId,
      tools: [
        {
          type: 'function',
          function: {
            name: 'search_municipality_documents',
            description: 'Search for additional municipal documents',
            parameters: {
              type: 'object',
              properties: {
                query: { type: 'string' },
                filters: { type: 'object' }
              },
              required: ['query']
            }
          }
        }
      ]
    });

    // 5. Wait for completion and handle tool calls
    const completedRun = await this.waitForRunCompletion(threadId, run.id, config);

    // 6. Get response
    const messages = await this.openaiClient.beta.threads.messages.list(threadId);
    const assistantMessage = messages.data[0];
    
    if (assistantMessage.content[0].type !== 'text') {
      throw new Error('Unexpected assistant response type');
    }

    const responseText = assistantMessage.content[0].text.value;

    // 7. Generate follow-up questions
    const followUpQuestions = await this.generateFollowUpQuestions(
      request.query,
      responseText,
      searchResults
    );

    return {
      answer: responseText,
      confidence: this.calculateConfidence(searchResults, responseText),
      sources: this.extractSources(searchResults),
      followUpQuestions
    };
  }

  /**
   * Create RAG-optimized search index for municipality
   */
  private async createRAGIndex(indexName: string): Promise<void> {
    const indexDefinition = {
      name: indexName,
      fields: [
        { name: 'id', type: 'Edm.String', key: true, searchable: false },
        { name: 'municipalityId', type: 'Edm.String', filterable: true, searchable: false },
        { name: 'documentId', type: 'Edm.String', filterable: true, searchable: false },
        { name: 'documentType', type: 'Edm.String', filterable: true, facetable: true },
        { name: 'title', type: 'Edm.String', searchable: true, analyzer: 'en.microsoft' },
        { name: 'content', type: 'Edm.String', searchable: true, analyzer: 'en.microsoft' },
        { name: 'sectionNumber', type: 'Edm.String', filterable: true, facetable: true },
        { name: 'sectionTitle', type: 'Edm.String', searchable: true },
        { name: 'articleNumber', type: 'Edm.String', filterable: true, facetable: true },
        { name: 'chunkType', type: 'Edm.String', filterable: true, facetable: true },
        { name: 'keywords', type: 'Collection(Edm.String)', searchable: true, facetable: true },
        { name: 'topics', type: 'Collection(Edm.String)', filterable: true, facetable: true },
        { name: 'effectiveDate', type: 'Edm.DateTimeOffset', filterable: true, sortable: true },
        {
          name: 'contentVector',
          type: 'Collection(Edm.Single)',
          searchable: true,
          dimensions: 1536,
          vectorSearchProfile: 'udo-vector-profile'
        }
      ],
      vectorSearch: {
        profiles: [{
          name: 'udo-vector-profile',
          algorithm: 'udo-hnsw'
        }],
        algorithms: [{
          name: 'udo-hnsw',
          kind: 'hnsw',
          hnswParameters: {
            metric: 'cosine',
            m: 4,
            efConstruction: 400,
            efSearch: 500
          }
        }]
      },
      semantic: {
        configurations: [{
          name: 'udo-semantic-config',
          prioritizedFields: {
            titleField: { fieldName: 'title' },
            contentFields: [
              { fieldName: 'content' },
              { fieldName: 'sectionTitle' }
            ],
            keywordFields: [
              { fieldName: 'keywords' },
              { fieldName: 'topics' }
            ]
          }
        }]
      }
    };

    try {
      await this.ragIndexClient.getIndex(indexName);
      logger.info('RAG index already exists', { indexName });
    } catch (error) {
      await this.ragIndexClient.createIndex(indexDefinition);
      logger.info('RAG index created', { indexName });
    }
  }

  /**
   * Create municipality-specific OpenAI assistant
   */
  private async createMunicipalityAssistant(municipality: any): Promise<string> {
    const assistant = await this.openaiClient.beta.assistants.create({
      name: `${municipality.name} UDO Assistant`,
      instructions: this.generateAssistantInstructions(municipality),
      model: 'gpt-4-1106-preview',
      tools: [{ type: 'retrieval' }]
    });

    return assistant.id;
  }

  /**
   * Fallback to standard search when RAG is not available
   */
  private async fallbackToStandardSearch(request: RAGSearchRequest): Promise<RAGSearchResponse> {
    logger.info('Falling back to standard search', { 
      reason: 'RAG not enabled',
      municipalityId: request.municipalityIds?.[0]
    });

    const standardResult = await azureSearchService.searchDocuments(request);
    
    return {
      ...standardResult,
      assistantResponse: undefined
    };
  }

  // Helper methods...
  private async validateAndGetConfig(userId: string, municipalityId?: string): Promise<MunicipalityRAGConfig> {
    if (!municipalityId) {
      throw new Error('Municipality ID is required for RAG search');
    }

    const config = this.municipalityConfigs.get(municipalityId);
    if (!config) {
      throw new Error(`RAG not configured for municipality: ${municipalityId}`);
    }

    // TODO: Add user permission validation
    return config;
  }

  private classifyDocumentType(filename: string, content: string): string {
    const lowerFilename = filename.toLowerCase();
    const lowerContent = content.toLowerCase().substring(0, 2000);

    if (lowerFilename.includes('udo') || lowerContent.includes('unified development ordinance')) {
      return 'UDO';
    }
    if (lowerFilename.includes('design manual') || lowerContent.includes('design standards')) {
      return 'DESIGN_MANUAL';
    }
    if (lowerFilename.includes('zoning') && lowerFilename.includes('code')) {
      return 'ZONING_CODE';
    }

    return 'STANDARD';
  }

  private isRAGEligibleDocument(documentType: string): boolean {
    return ['UDO', 'DESIGN_MANUAL', 'ZONING_CODE'].includes(documentType);
  }

  private async initializeMunicipalityConfigs(): Promise<void> {
    // Load existing configurations from database or config
    // This is a placeholder - implement based on your needs
    logger.info('RAG Integration Service initialized');
  }

  private generateAssistantInstructions(municipality: any): string {
    return `You are the ${municipality.name} UDO and Design Manual Assistant...`;
    // Use the detailed instructions from the design document
  }

  // Additional helper methods would be implemented here...
}

export default new RAGIntegrationService();
export { RAGIntegrationService, RAGSearchRequest, RAGSearchResponse };