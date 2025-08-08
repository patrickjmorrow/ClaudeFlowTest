import { SearchClient, AzureKeyCredential } from '@azure/search-documents';
import { CosmosClient, Container } from '@azure/cosmos';
import { config } from '@/config';
import { 
  DocumentChunk, 
  DocumentSource, 
  SearchResult, 
  SearchRequest,
  Municipality 
} from '@/models';
import { logger } from '@/utils/logger';
import { ServiceUnavailableError, ValidationError } from '@/utils/errors';
import { OpenAIAssistantService } from './OpenAIAssistantService';
import { generateId, extractSnippet, highlightText } from '@/utils/helpers';

export class RAGSearchService {
  private searchClient: SearchClient<any>;
  private cosmosClient: CosmosClient;
  private chunksContainer: Container;
  private municipalitiesContainer: Container;
  private assistantService: OpenAIAssistantService;
  private searchCache = new Map<string, SearchResult>();

  constructor() {
    this.searchClient = new SearchClient(
      config.azure.aiSearch.endpoint,
      config.azure.aiSearch.indexName,
      new AzureKeyCredential(process.env.AZURE_AI_SEARCH_KEY!)
    );

    this.cosmosClient = new CosmosClient({
      endpoint: config.azure.cosmosDb.endpoint,
      key: process.env.AZURE_COSMOS_KEY!
    });

    const database = this.cosmosClient.database(config.azure.cosmosDb.databaseName);
    this.chunksContainer = database.container('document-chunks');
    this.municipalitiesContainer = database.container('municipalities');
    
    this.assistantService = new OpenAIAssistantService();
  }

  /**
   * Perform semantic search using Azure AI Search
   */
  async searchDocuments(request: SearchRequest): Promise<SearchResult> {
    const startTime = Date.now();

    try {
      // Validate request
      this.validateSearchRequest(request);

      // Check cache
      const cacheKey = this.createCacheKey(request);
      const cached = this.searchCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp.getTime() < 300000) { // 5 minutes
        return cached;
      }

      // Get municipality for search context
      const municipality = await this.getMunicipality(request.municipalityId);

      // Generate query embedding
      const queryEmbedding = await this.assistantService.generateEmbeddings(
        request.query,
        municipality.ragConfig.embeddingModel
      );

      // Perform vector search
      const searchResults = await this.performVectorSearch(
        request,
        queryEmbedding,
        municipality
      );

      // Process and rank results
      const documentSources = await this.processSearchResults(
        searchResults,
        request.query,
        municipality
      );

      const result: SearchResult = {
        query: request.query,
        municipalityId: request.municipalityId,
        results: documentSources,
        totalResults: documentSources.length,
        searchTime: Date.now() - startTime,
        timestamp: new Date()
      };

      // Cache result
      this.searchCache.set(cacheKey, result);

      logger.info('Document search completed', {
        municipalityId: request.municipalityId,
        query: request.query,
        resultCount: documentSources.length,
        searchTime: result.searchTime
      });

      return result;

    } catch (error) {
      logger.error('Document search failed', error, {
        municipalityId: request.municipalityId,
        query: request.query
      });
      throw error;
    }
  }

  /**
   * Perform hybrid search (vector + keyword)
   */
  async hybridSearch(request: SearchRequest): Promise<SearchResult> {
    const startTime = Date.now();

    try {
      const municipality = await this.getMunicipality(request.municipalityId);

      // Perform both vector and keyword searches in parallel
      const [vectorResults, keywordResults] = await Promise.all([
        this.searchDocuments(request),
        this.performKeywordSearch(request, municipality)
      ]);

      // Merge and re-rank results
      const mergedResults = this.mergeSearchResults(
        vectorResults.results,
        keywordResults,
        request.query
      );

      const result: SearchResult = {
        query: request.query,
        municipalityId: request.municipalityId,
        results: mergedResults,
        totalResults: mergedResults.length,
        searchTime: Date.now() - startTime,
        timestamp: new Date()
      };

      logger.info('Hybrid search completed', {
        municipalityId: request.municipalityId,
        query: request.query,
        resultCount: mergedResults.length,
        searchTime: result.searchTime
      });

      return result;

    } catch (error) {
      logger.error('Hybrid search failed', error, {
        municipalityId: request.municipalityId,
        query: request.query
      });
      throw error;
    }
  }

  /**
   * Get similar documents based on content
   */
  async findSimilarDocuments(
    documentId: string,
    municipalityId: string,
    limit: number = 5
  ): Promise<DocumentSource[]> {
    try {
      // Get a representative chunk from the document
      const querySpec = {
        query: 'SELECT TOP 1 * FROM c WHERE c.documentId = @documentId ORDER BY LENGTH(c.content) DESC',
        parameters: [{ name: '@documentId', value: documentId }]
      };

      const { resources: chunks } = await this.chunksContainer.items.query(querySpec).fetchAll();
      
      if (chunks.length === 0) {
        return [];
      }

      const representativeChunk = chunks[0] as DocumentChunk;
      
      // Use chunk content as search query
      const searchRequest: SearchRequest = {
        query: representativeChunk.content.substring(0, 500), // Use first 500 chars
        municipalityId,
        limit
      };

      const searchResult = await this.searchDocuments(searchRequest);
      
      // Filter out the source document
      return searchResult.results.filter(result => result.documentId !== documentId);

    } catch (error) {
      logger.error('Failed to find similar documents', error, { documentId, municipalityId });
      throw error;
    }
  }

  /**
   * Index document chunks for search
   */
  async indexDocument(documentId: string, chunks: DocumentChunk[]): Promise<void> {
    try {
      // Prepare documents for indexing
      const searchDocuments = chunks.map(chunk => ({
        id: chunk.id,
        documentId: chunk.documentId,
        municipalityId: chunk.municipalityId,
        content: chunk.content,
        chunkIndex: chunk.chunkIndex,
        contentVector: chunk.embedding,
        documentType: chunk.metadata.documentType,
        filename: chunk.metadata.filename,
        pageNumber: chunk.pageNumber,
        sectionTitle: chunk.sectionTitle,
        tags: chunk.metadata.tags || []
      }));

      // Upload to search index
      const uploadResult = await this.searchClient.uploadDocuments(searchDocuments);
      
      const successCount = uploadResult.results.filter(r => r.succeeded).length;
      const failCount = uploadResult.results.filter(r => !r.succeeded).length;

      if (failCount > 0) {
        logger.warn('Some chunks failed to index', {
          documentId,
          successCount,
          failCount,
          failures: uploadResult.results.filter(r => !r.succeeded)
        });
      }

      logger.info('Document indexed for search', {
        documentId,
        chunkCount: chunks.length,
        indexedCount: successCount
      });

    } catch (error) {
      logger.error('Failed to index document', error, { documentId });
      throw new ServiceUnavailableError('Azure AI Search');
    }
  }

  /**
   * Remove document from search index
   */
  async deleteDocumentFromIndex(documentId: string): Promise<void> {
    try {
      // Find all chunks for the document
      const searchResults = await this.searchClient.search('*', {
        filter: `documentId eq '${documentId}'`,
        select: ['id'],
        top: 1000
      });

      const documentsToDelete: any[] = [];
      for await (const result of searchResults.results) {
        documentsToDelete.push({ id: result.document.id });
      }

      if (documentsToDelete.length > 0) {
        await this.searchClient.deleteDocuments(documentsToDelete);
        
        logger.info('Document removed from search index', {
          documentId,
          chunksRemoved: documentsToDelete.length
        });
      }

    } catch (error) {
      logger.error('Failed to remove document from search index', error, { documentId });
      throw error;
    }
  }

  /**
   * Reindex all documents for a municipality
   */
  async reindexMunicipality(municipalityId: string): Promise<void> {
    try {
      // Get all chunks for municipality
      const querySpec = {
        query: 'SELECT * FROM c WHERE c.municipalityId = @municipalityId',
        parameters: [{ name: '@municipalityId', value: municipalityId }]
      };

      const { resources: chunks } = await this.chunksContainer.items.query(querySpec).fetchAll();
      
      if (chunks.length === 0) {
        logger.info('No documents to reindex', { municipalityId });
        return;
      }

      // Group chunks by document
      const chunksByDocument = new Map<string, DocumentChunk[]>();
      chunks.forEach(chunk => {
        const documentChunks = chunksByDocument.get(chunk.documentId) || [];
        documentChunks.push(chunk);
        chunksByDocument.set(chunk.documentId, documentChunks);
      });

      // Reindex each document
      const promises = Array.from(chunksByDocument.entries()).map(([documentId, docChunks]) =>
        this.indexDocument(documentId, docChunks)
      );

      await Promise.all(promises);

      logger.info('Municipality reindex completed', {
        municipalityId,
        documentCount: chunksByDocument.size,
        chunkCount: chunks.length
      });

    } catch (error) {
      logger.error('Failed to reindex municipality', error, { municipalityId });
      throw error;
    }
  }

  /**
   * Get search suggestions based on query
   */
  async getSearchSuggestions(
    query: string,
    municipalityId: string,
    limit: number = 5
  ): Promise<string[]> {
    try {
      const searchResults = await this.searchClient.search(query, {
        searchMode: 'any',
        queryType: 'simple',
        filter: `municipalityId eq '${municipalityId}'`,
        select: ['content'],
        top: limit * 3, // Get more to extract better suggestions
        highlightFields: ['content']
      });

      const suggestions = new Set<string>();
      
      for await (const result of searchResults.results) {
        const content = result.document.content as string;
        
        // Extract potential query suggestions from content
        const sentences = content.split(/[.!?]+/).map(s => s.trim());
        sentences.forEach(sentence => {
          if (sentence.length > 10 && sentence.length < 100) {
            // Simple heuristic to find relevant phrases
            if (sentence.toLowerCase().includes(query.toLowerCase().split(' ')[0])) {
              suggestions.add(sentence);
            }
          }
        });

        if (suggestions.size >= limit) break;
      }

      return Array.from(suggestions).slice(0, limit);

    } catch (error) {
      logger.error('Failed to get search suggestions', error, { query, municipalityId });
      return [];
    }
  }

  /**
   * Perform vector search using Azure AI Search
   */
  private async performVectorSearch(
    request: SearchRequest,
    queryEmbedding: number[],
    municipality: Municipality
  ): Promise<any[]> {
    try {
      const searchOptions: any = {
        top: request.limit || municipality.ragConfig.maxResults,
        skip: request.offset || 0,
        vectorQueries: [{
          kind: 'vector',
          vector: queryEmbedding,
          k: (request.limit || municipality.ragConfig.maxResults) * 2, // Get more for better filtering
          fields: ['contentVector']
        }],
        filter: this.buildFilter(request, municipality),
        select: [
          'id',
          'documentId',
          'content',
          'chunkIndex',
          'filename',
          'documentType',
          'pageNumber',
          'sectionTitle',
          'tags'
        ]
      };

      const searchResults = await this.searchClient.search('*', searchOptions);
      
      const results: any[] = [];
      for await (const result of searchResults.results) {
        if (result.score && result.score >= municipality.ragConfig.similarityThreshold) {
          results.push({
            ...result.document,
            score: result.score
          });
        }
      }

      return results;

    } catch (error) {
      logger.error('Vector search failed', error);
      throw new ServiceUnavailableError('Azure AI Search');
    }
  }

  /**
   * Perform keyword search
   */
  private async performKeywordSearch(
    request: SearchRequest,
    municipality: Municipality
  ): Promise<DocumentSource[]> {
    try {
      const searchResults = await this.searchClient.search(request.query, {
        searchMode: 'all',
        queryType: 'simple',
        top: request.limit || municipality.ragConfig.maxResults,
        skip: request.offset || 0,
        filter: this.buildFilter(request, municipality),
        select: [
          'id',
          'documentId',
          'content',
          'filename',
          'documentType',
          'pageNumber',
          'sectionTitle'
        ],
        highlightFields: ['content']
      });

      const results: DocumentSource[] = [];
      for await (const result of searchResults.results) {
        const source: DocumentSource = {
          documentId: result.document.documentId,
          filename: result.document.filename,
          pageNumber: result.document.pageNumber,
          sectionTitle: result.document.sectionTitle,
          relevanceScore: result.score || 0.5,
          snippet: extractSnippet(result.document.content, request.query, 200)
        };
        results.push(source);
      }

      return results;

    } catch (error) {
      logger.error('Keyword search failed', error);
      throw new ServiceUnavailableError('Azure AI Search');
    }
  }

  /**
   * Process search results into DocumentSource format
   */
  private async processSearchResults(
    searchResults: any[],
    query: string,
    municipality: Municipality
  ): Promise<DocumentSource[]> {
    const sources: DocumentSource[] = [];

    for (const result of searchResults) {
      const source: DocumentSource = {
        documentId: result.documentId,
        filename: result.filename,
        pageNumber: result.pageNumber,
        sectionTitle: result.sectionTitle,
        relevanceScore: result.score,
        snippet: extractSnippet(result.content, query, 200)
      };

      sources.push(source);
    }

    // Sort by relevance score
    sources.sort((a, b) => b.relevanceScore - a.relevanceScore);

    // Remove duplicates by document + page
    const uniqueSources = new Map<string, DocumentSource>();
    sources.forEach(source => {
      const key = `${source.documentId}-${source.pageNumber || 0}`;
      if (!uniqueSources.has(key) || uniqueSources.get(key)!.relevanceScore < source.relevanceScore) {
        uniqueSources.set(key, source);
      }
    });

    return Array.from(uniqueSources.values()).slice(0, municipality.ragConfig.maxResults);
  }

  /**
   * Merge vector and keyword search results
   */
  private mergeSearchResults(
    vectorResults: DocumentSource[],
    keywordResults: DocumentSource[],
    query: string
  ): DocumentSource[] {
    const merged = new Map<string, DocumentSource>();

    // Add vector results with boosted scores
    vectorResults.forEach(result => {
      const key = `${result.documentId}-${result.pageNumber || 0}`;
      merged.set(key, {
        ...result,
        relevanceScore: result.relevanceScore * 1.2 // Boost semantic similarity
      });
    });

    // Add keyword results, combining scores if already present
    keywordResults.forEach(result => {
      const key = `${result.documentId}-${result.pageNumber || 0}`;
      const existing = merged.get(key);
      
      if (existing) {
        // Combine scores using harmonic mean
        existing.relevanceScore = 2 * existing.relevanceScore * result.relevanceScore / 
          (existing.relevanceScore + result.relevanceScore);
        
        // Use the better snippet
        if (result.snippet.toLowerCase().includes(query.toLowerCase())) {
          existing.snippet = result.snippet;
        }
      } else {
        merged.set(key, result);
      }
    });

    // Sort by combined relevance score
    return Array.from(merged.values())
      .sort((a, b) => b.relevanceScore - a.relevanceScore);
  }

  /**
   * Build search filter
   */
  private buildFilter(request: SearchRequest, municipality: Municipality): string {
    const filters: string[] = [
      `municipalityId eq '${request.municipalityId}'`
    ];

    if (request.filters?.documentTypes && request.filters.documentTypes.length > 0) {
      const typeFilters = request.filters.documentTypes
        .map(type => `documentType eq '${type}'`)
        .join(' or ');
      filters.push(`(${typeFilters})`);
    }

    if (request.filters?.tags && request.filters.tags.length > 0) {
      const tagFilters = request.filters.tags
        .map(tag => `tags/any(t: t eq '${tag}')`)
        .join(' and ');
      filters.push(`(${tagFilters})`);
    }

    return filters.join(' and ');
  }

  /**
   * Get municipality
   */
  private async getMunicipality(municipalityId: string): Promise<Municipality> {
    const { resource } = await this.municipalitiesContainer
      .item(municipalityId, municipalityId)
      .read<Municipality>();
    
    if (!resource) {
      throw new ValidationError('Municipality not found');
    }

    return resource;
  }

  /**
   * Validate search request
   */
  private validateSearchRequest(request: SearchRequest): void {
    if (!request.query || request.query.trim().length === 0) {
      throw new ValidationError('Search query cannot be empty');
    }

    if (request.query.length > 500) {
      throw new ValidationError('Search query is too long (maximum 500 characters)');
    }

    if (request.limit && (request.limit < 1 || request.limit > 50)) {
      throw new ValidationError('Limit must be between 1 and 50');
    }

    if (request.offset && request.offset < 0) {
      throw new ValidationError('Offset must be non-negative');
    }
  }

  /**
   * Create cache key for search request
   */
  private createCacheKey(request: SearchRequest): string {
    const key = `${request.municipalityId}:${request.query}:${request.limit || 10}:${request.offset || 0}`;
    
    if (request.filters) {
      key + ':' + JSON.stringify(request.filters);
    }

    return key;
  }

  /**
   * Clear search cache
   */
  clearCache(): void {
    this.searchCache.clear();
  }

  /**
   * Get search statistics
   */
  async getSearchStatistics(
    municipalityId: string,
    timeframe: '24h' | '7d' | '30d' = '30d'
  ): Promise<{
    totalSearches: number;
    avgResponseTime: number;
    popularQueries: Array<{ query: string; count: number }>;
    avgResultsPerSearch: number;
  }> {
    // This would typically query a search analytics store
    // For now, return mock data structure
    return {
      totalSearches: 0,
      avgResponseTime: 0,
      popularQueries: [],
      avgResultsPerSearch: 0
    };
  }
}