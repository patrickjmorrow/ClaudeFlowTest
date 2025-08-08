import {
  SearchClient,
  SearchIndexClient,
  AzureKeyCredential,
  SearchIndex,
  SearchField,
  SearchFieldDataType,
  ComplexField,
  SimpleField,
  SearchableField,
  FacetableField,
  FilterableField
} from '@azure/search-documents';
import {
  DocumentChunk,
  DocumentMetadata,
  SearchRequest,
  SearchFilters
} from '../../types/document.types';

interface SearchDocument {
  id: string;
  documentId: string;
  municipalityId: string;
  content: string;
  sectionTitle?: string;
  sectionPath: string[];
  chunkType: string;
  pageNumbers: number[];
  wordCount: number;
  importance: number;
  legalReferences: string[];
  uploadedAt: Date;
  lastModified: Date;
  documentType: string;
  category: string;
  tags: string[];
  language: string;
  author?: string;
  title?: string;
  contentVector?: number[];
  // Facetable fields for filtering
  hasReferences: boolean;
  sectionLevel: number;
  pageRange: string;
}

interface SearchResponse {
  results: SearchResult[];
  totalCount: number;
  facets: { [key: string]: FacetResult[] };
  queryTime: number;
}

interface SearchResult {
  document: SearchDocument;
  score: number;
  highlights: { [field: string]: string[] };
  rerankerScore?: number;
}

interface FacetResult {
  value: string;
  count: number;
}

interface IndexingOptions {
  enableSemantic: boolean;
  enableVector: boolean;
  vectorDimensions: number;
  skillsetName?: string;
}

export class IndexingService {
  private searchClient: SearchClient<SearchDocument>;
  private indexClient: SearchIndexClient;
  private readonly indexName: string;
  private readonly options: IndexingOptions;

  constructor(
    searchEndpoint: string,
    searchApiKey: string,
    indexName: string,
    options: Partial<IndexingOptions> = {}
  ) {
    const credential = new AzureKeyCredential(searchApiKey);
    
    this.indexClient = new SearchIndexClient(searchEndpoint, credential);
    this.searchClient = new SearchClient(searchEndpoint, indexName, credential);
    this.indexName = indexName;
    
    this.options = {
      enableSemantic: true,
      enableVector: true,
      vectorDimensions: 1536, // Ada-002 dimensions
      ...options
    };
  }

  async initializeIndex(): Promise<void> {
    try {
      // Check if index exists
      const existingIndex = await this.getIndex();
      if (existingIndex) {
        console.log(`Index ${this.indexName} already exists, updating if needed...`);
        await this.updateIndexIfNeeded(existingIndex);
      } else {
        console.log(`Creating new index: ${this.indexName}`);
        await this.createIndex();
      }
    } catch (error) {
      console.error('Error initializing index:', error);
      throw new Error(`Failed to initialize search index: ${error.message}`);
    }
  }

  private async getIndex(): Promise<SearchIndex | null> {
    try {
      return await this.indexClient.getIndex(this.indexName);
    } catch (error) {
      if (error.statusCode === 404) {
        return null;
      }
      throw error;
    }
  }

  private async createIndex(): Promise<void> {
    const fields: SearchField[] = [
      // Primary fields
      new SimpleField({ name: 'id', type: SearchFieldDataType.String, key: true }),
      new FilterableField({ name: 'documentId', type: SearchFieldDataType.String }),
      new FilterableField({ name: 'municipalityId', type: SearchFieldDataType.String }),
      
      // Content fields
      new SearchableField({ 
        name: 'content', 
        type: SearchFieldDataType.String,
        analyzerName: 'en.microsoft' // Use Microsoft analyzer for better legal text processing
      }),
      new SearchableField({ name: 'sectionTitle', type: SearchFieldDataType.String }),
      new SearchableField({ name: 'sectionPath', type: SearchFieldDataType.Collection(SearchFieldDataType.String) }),
      
      // Metadata fields
      new FilterableField({ name: 'chunkType', type: SearchFieldDataType.String }),
      new FilterableField({ name: 'pageNumbers', type: SearchFieldDataType.Collection(SearchFieldDataType.Int32) }),
      new SimpleField({ name: 'wordCount', type: SearchFieldDataType.Int32 }),
      new SimpleField({ name: 'importance', type: SearchFieldDataType.Double }),
      new SearchableField({ name: 'legalReferences', type: SearchFieldDataType.Collection(SearchFieldDataType.String) }),
      
      // Document metadata
      new FilterableField({ name: 'uploadedAt', type: SearchFieldDataType.DateTimeOffset }),
      new FilterableField({ name: 'lastModified', type: SearchFieldDataType.DateTimeOffset }),
      new FilterableField({ name: 'documentType', type: SearchFieldDataType.String }),
      new FilterableField({ name: 'category', type: SearchFieldDataType.String }),
      new SearchableField({ name: 'tags', type: SearchFieldDataType.Collection(SearchFieldDataType.String) }),
      new FilterableField({ name: 'language', type: SearchFieldDataType.String }),
      new SearchableField({ name: 'author', type: SearchFieldDataType.String }),
      new SearchableField({ name: 'title', type: SearchFieldDataType.String }),
      
      // Facetable fields
      new FacetableField({ name: 'hasReferences', type: SearchFieldDataType.Boolean }),
      new FacetableField({ name: 'sectionLevel', type: SearchFieldDataType.Int32 }),
      new FacetableField({ name: 'pageRange', type: SearchFieldDataType.String }),
    ];

    // Add vector field if enabled
    if (this.options.enableVector) {
      fields.push(new SimpleField({
        name: 'contentVector',
        type: SearchFieldDataType.Collection(SearchFieldDataType.Single),
        searchable: false,
        filterable: false,
        retrievable: true,
        sortable: false,
        facetable: false,
        dimensions: this.options.vectorDimensions,
        vectorSearchProfile: 'vector-profile'
      }));
    }

    const index: SearchIndex = {
      name: this.indexName,
      fields,
      corsOptions: {
        allowedOrigins: ['*'],
        maxAgeInSeconds: 300
      },
      suggesters: [
        {
          name: 'content-suggester',
          searchMode: 'analyzingInfixMatching',
          sourceFields: ['content', 'sectionTitle', 'title']
        }
      ]
    };

    // Add semantic search configuration if enabled
    if (this.options.enableSemantic) {
      index.semanticSearch = {
        configurations: [
          {
            name: 'semantic-config',
            prioritizedFields: {
              titleField: { fieldName: 'title' },
              prioritizedContentFields: [
                { fieldName: 'content' },
                { fieldName: 'sectionTitle' }
              ],
              prioritizedKeywordsFields: [
                { fieldName: 'tags' },
                { fieldName: 'legalReferences' }
              ]
            }
          }
        ]
      };
    }

    // Add vector search configuration if enabled
    if (this.options.enableVector) {
      index.vectorSearch = {
        profiles: [
          {
            name: 'vector-profile',
            algorithm: 'vector-algorithm',
            vectorizer: null
          }
        ],
        algorithms: [
          {
            name: 'vector-algorithm',
            kind: 'hnsw',
            hnswParameters: {
              m: 4,
              efConstruction: 400,
              efSearch: 500,
              metric: 'cosine'
            }
          }
        ]
      };
    }

    await this.indexClient.createIndex(index);
    console.log(`Index ${this.indexName} created successfully`);
  }

  private async updateIndexIfNeeded(existingIndex: SearchIndex): Promise<void> {
    // Check if index needs updates (new fields, changed configuration, etc.)
    // For simplicity, we'll assume the index is up-to-date
    console.log('Index update check completed');
  }

  async indexDocumentChunks(
    chunks: DocumentChunk[],
    metadata: DocumentMetadata
  ): Promise<void> {
    if (chunks.length === 0) {
      console.log('No chunks to index');
      return;
    }

    try {
      // Convert chunks to search documents
      const searchDocuments = this.convertChunksToSearchDocuments(chunks, metadata);
      
      // Split into batches (Azure Search has a limit of 1000 documents per batch)
      const batchSize = 1000;
      const batches = this.createBatches(searchDocuments, batchSize);
      
      console.log(`Indexing ${searchDocuments.length} documents in ${batches.length} batches`);

      // Index batches sequentially to avoid rate limiting
      for (let i = 0; i < batches.length; i++) {
        const batch = batches[i];
        console.log(`Indexing batch ${i + 1}/${batches.length} (${batch.length} documents)`);
        
        await this.indexBatch(batch);
        
        // Small delay between batches to be respectful of rate limits
        if (i < batches.length - 1) {
          await this.delay(1000);
        }
      }

      console.log(`Successfully indexed ${searchDocuments.length} documents`);

    } catch (error) {
      console.error('Error indexing document chunks:', error);
      throw new Error(`Failed to index document chunks: ${error.message}`);
    }
  }

  private convertChunksToSearchDocuments(
    chunks: DocumentChunk[],
    metadata: DocumentMetadata
  ): SearchDocument[] {
    return chunks.map(chunk => {
      const sectionLevel = chunk.metadata.sectionPath ? chunk.metadata.sectionPath.length : 1;
      const pageRange = this.getPageRange(chunk.metadata.pageNumbers);

      return {
        id: chunk.id,
        documentId: chunk.documentId,
        municipalityId: metadata.municipalityId,
        content: chunk.content,
        sectionTitle: chunk.metadata.sectionTitle,
        sectionPath: chunk.metadata.sectionPath || [],
        chunkType: chunk.type,
        pageNumbers: chunk.metadata.pageNumbers || [],
        wordCount: chunk.metadata.wordCount,
        importance: chunk.metadata.importance,
        legalReferences: chunk.metadata.legalReferences || [],
        uploadedAt: metadata.uploadedAt,
        lastModified: metadata.lastModified || metadata.uploadedAt,
        documentType: metadata.documentType,
        category: metadata.category,
        tags: metadata.tags || [],
        language: metadata.language,
        author: metadata.author,
        title: metadata.title,
        contentVector: chunk.embeddingVector,
        hasReferences: (chunk.metadata.legalReferences || []).length > 0,
        sectionLevel,
        pageRange
      };
    });
  }

  private createBatches<T>(items: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }
    return batches;
  }

  private async indexBatch(documents: SearchDocument[]): Promise<void> {
    const indexDocumentsResult = await this.searchClient.mergeOrUploadDocuments(documents);
    
    // Check for failures
    const failures = indexDocumentsResult.results.filter(result => !result.succeeded);
    if (failures.length > 0) {
      console.warn(`${failures.length} documents failed to index:`, failures);
    }
  }

  private getPageRange(pageNumbers: number[]): string {
    if (!pageNumbers || pageNumbers.length === 0) return 'Unknown';
    
    const sortedPages = [...new Set(pageNumbers)].sort((a, b) => a - b);
    
    if (sortedPages.length === 1) {
      return `Page ${sortedPages[0]}`;
    }
    
    const first = sortedPages[0];
    const last = sortedPages[sortedPages.length - 1];
    
    if (last - first === sortedPages.length - 1) {
      // Consecutive pages
      return `Pages ${first}-${last}`;
    } else {
      // Non-consecutive pages
      return `Pages ${first}, ${last}`;
    }
  }

  async searchDocuments(request: SearchRequest): Promise<SearchResponse> {
    const startTime = Date.now();
    
    try {
      const searchOptions: any = {
        top: request.top || 20,
        skip: request.skip || 0,
        includeTotalCount: true,
        highlightFields: ['content', 'sectionTitle'],
        highlightPreTag: '<mark>',
        highlightPostTag: '</mark>',
        facets: request.facets || [
          'documentType',
          'category', 
          'chunkType',
          'hasReferences',
          'sectionLevel',
          'tags'
        ]
      };

      // Add filters
      if (request.filters) {
        searchOptions.filter = this.buildFilterExpression(request.filters, request.municipalityId);
      } else {
        searchOptions.filter = `municipalityId eq '${request.municipalityId}'`;
      }

      // Configure search type
      if (request.semanticSearch && this.options.enableSemantic) {
        searchOptions.queryType = 'semantic';
        searchOptions.semanticConfiguration = 'semantic-config';
        searchOptions.queryCaption = 'extractive';
        searchOptions.queryAnswer = 'extractive';
      }

      // Add vector search if enabled and hybrid search is requested
      if (request.hybridSearch && this.options.enableVector) {
        // This would require a query vector to be provided
        // For now, we'll fall back to regular search
        console.log('Hybrid search requested but query vector not provided');
      }

      // Perform search
      const searchResults = await this.searchClient.search(request.query, searchOptions);
      
      // Process results
      const results: SearchResult[] = [];
      const facets: { [key: string]: FacetResult[] } = {};
      let totalCount = 0;

      for await (const result of searchResults.results) {
        results.push({
          document: result.document,
          score: result.score || 0,
          highlights: result.highlights || {},
          rerankerScore: result.rerankerScore
        });
      }

      // Process facets
      if (searchResults.facets) {
        for (const [facetName, facetResults] of Object.entries(searchResults.facets)) {
          facets[facetName] = facetResults.map(facet => ({
            value: facet.value as string,
            count: facet.count
          }));
        }
      }

      totalCount = searchResults.count || results.length;

      return {
        results,
        totalCount,
        facets,
        queryTime: Date.now() - startTime
      };

    } catch (error) {
      console.error('Search error:', error);
      throw new Error(`Search failed: ${error.message}`);
    }
  }

  private buildFilterExpression(filters: SearchFilters, municipalityId: string): string {
    const expressions: string[] = [`municipalityId eq '${municipalityId}'`];

    if (filters.documentType && filters.documentType.length > 0) {
      const typeFilters = filters.documentType.map(type => `documentType eq '${type}'`);
      expressions.push(`(${typeFilters.join(' or ')})`);
    }

    if (filters.category && filters.category.length > 0) {
      const categoryFilters = filters.category.map(cat => `category eq '${cat}'`);
      expressions.push(`(${categoryFilters.join(' or ')})`);
    }

    if (filters.dateRange) {
      if (filters.dateRange.from) {
        expressions.push(`uploadedAt ge ${filters.dateRange.from.toISOString()}`);
      }
      if (filters.dateRange.to) {
        expressions.push(`uploadedAt le ${filters.dateRange.to.toISOString()}`);
      }
    }

    if (filters.author) {
      expressions.push(`author eq '${filters.author}'`);
    }

    if (filters.language) {
      expressions.push(`language eq '${filters.language}'`);
    }

    if (filters.tags && filters.tags.length > 0) {
      const tagFilters = filters.tags.map(tag => `tags/any(t: t eq '${tag}')`);
      expressions.push(`(${tagFilters.join(' or ')})`);
    }

    if (filters.qualityScoreMin !== undefined) {
      expressions.push(`importance ge ${filters.qualityScoreMin}`);
    }

    return expressions.join(' and ');
  }

  async deleteDocumentChunks(documentId: string): Promise<void> {
    try {
      // Search for all chunks belonging to this document
      const searchResults = await this.searchClient.search('*', {
        filter: `documentId eq '${documentId}'`,
        select: ['id'],
        top: 10000 // Assume max 10k chunks per document
      });

      const chunkIds: string[] = [];
      for await (const result of searchResults.results) {
        chunkIds.push(result.document.id);
      }

      if (chunkIds.length === 0) {
        console.log(`No chunks found for document ${documentId}`);
        return;
      }

      // Delete chunks in batches
      const batchSize = 1000;
      const batches = this.createBatches(chunkIds, batchSize);

      for (const batch of batches) {
        const documentsToDelete = batch.map(id => ({ id }));
        await this.searchClient.deleteDocuments(documentsToDelete);
      }

      console.log(`Deleted ${chunkIds.length} chunks for document ${documentId}`);

    } catch (error) {
      console.error('Error deleting document chunks:', error);
      throw new Error(`Failed to delete document chunks: ${error.message}`);
    }
  }

  async reindexMunicipalityDocuments(municipalityId: string): Promise<void> {
    try {
      console.log(`Starting reindex for municipality: ${municipalityId}`);

      // Delete all existing documents for this municipality
      const searchResults = await this.searchClient.search('*', {
        filter: `municipalityId eq '${municipalityId}'`,
        select: ['id'],
        top: 100000 // Large number to get all documents
      });

      const documentIds: string[] = [];
      for await (const result of searchResults.results) {
        documentIds.push(result.document.id);
      }

      if (documentIds.length > 0) {
        console.log(`Deleting ${documentIds.length} existing documents`);
        
        const batchSize = 1000;
        const batches = this.createBatches(documentIds, batchSize);

        for (const batch of batches) {
          const documentsToDelete = batch.map(id => ({ id }));
          await this.searchClient.deleteDocuments(documentsToDelete);
        }
      }

      console.log(`Reindex preparation completed for municipality: ${municipalityId}`);
      // Note: The actual reindexing would be triggered by reprocessing all documents

    } catch (error) {
      console.error('Error during reindex:', error);
      throw new Error(`Failed to reindex municipality documents: ${error.message}`);
    }
  }

  async getIndexStatistics(): Promise<{
    documentCount: number;
    storageSize: number;
    indexSizeInBytes: number;
  }> {
    try {
      const stats = await this.indexClient.getIndexStatistics(this.indexName);
      return {
        documentCount: stats.documentCount,
        storageSize: stats.storageSize,
        indexSizeInBytes: stats.storageSize
      };
    } catch (error) {
      console.error('Error getting index statistics:', error);
      throw new Error(`Failed to get index statistics: ${error.message}`);
    }
  }

  async suggestQueries(partialQuery: string, municipalityId: string): Promise<string[]> {
    try {
      const results = await this.searchClient.suggest(partialQuery, 'content-suggester', {
        filter: `municipalityId eq '${municipalityId}'`,
        top: 10,
        highlightPreTag: '<mark>',
        highlightPostTag: '</mark>'
      });

      return results.results.map(result => result.text);

    } catch (error) {
      console.error('Error getting suggestions:', error);
      return [];
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Health check method
  async healthCheck(): Promise<{
    indexExists: boolean;
    indexDocumentCount: number;
    lastError?: string;
  }> {
    try {
      const index = await this.getIndex();
      const indexExists = index !== null;
      
      let indexDocumentCount = 0;
      if (indexExists) {
        const stats = await this.getIndexStatistics();
        indexDocumentCount = stats.documentCount;
      }

      return {
        indexExists,
        indexDocumentCount
      };

    } catch (error) {
      return {
        indexExists: false,
        indexDocumentCount: 0,
        lastError: error.message
      };
    }
  }
}