import { SearchClient, SearchIndexClient, AzureKeyCredential } from '@azure/search-documents';
import { logger } from '@/utils/logger';
import { SearchRequest, SearchResult, SearchResponse, DocumentMetadata } from '@/types';

interface SearchDocument {
  id: string;
  documentId: string;
  municipalityId: string;
  municipalityName: string;
  title: string;
  content: string;
  filename: string;
  category?: string;
  tags?: string[];
  author?: string;
  createdAt: string;
  pageCount?: number;
  fileSize: number;
  contentVector?: number[];
}

class AzureSearchService {
  private searchClient: SearchClient<SearchDocument>;
  private indexClient: SearchIndexClient;
  private static instance: AzureSearchService;
  private indexName: string;

  private constructor() {
    const endpoint = process.env.AZURE_SEARCH_ENDPOINT;
    const apiKey = process.env.AZURE_SEARCH_API_KEY;
    this.indexName = process.env.AZURE_SEARCH_INDEX_NAME || 'documents-index';

    if (!endpoint || !apiKey) {
      throw new Error('Azure Search credentials are required');
    }

    const credential = new AzureKeyCredential(apiKey);
    this.searchClient = new SearchClient<SearchDocument>(endpoint, this.indexName, credential);
    this.indexClient = new SearchIndexClient(endpoint, credential);
  }

  static getInstance(): AzureSearchService {
    if (!AzureSearchService.instance) {
      AzureSearchService.instance = new AzureSearchService();
    }
    return AzureSearchService.instance;
  }

  /**
   * Initialize or update search index
   */
  async initializeIndex(): Promise<void> {
    try {
      logger.info('Initializing Azure Search index', { indexName: this.indexName });

      const indexDefinition = {
        name: this.indexName,
        fields: [
          {
            name: 'id',
            type: 'Edm.String',
            key: true,
            searchable: false,
            filterable: false,
            sortable: false,
            facetable: false
          },
          {
            name: 'documentId',
            type: 'Edm.String',
            searchable: false,
            filterable: true,
            sortable: false,
            facetable: false
          },
          {
            name: 'municipalityId',
            type: 'Edm.String',
            searchable: false,
            filterable: true,
            sortable: false,
            facetable: true
          },
          {
            name: 'municipalityName',
            type: 'Edm.String',
            searchable: true,
            filterable: true,
            sortable: true,
            facetable: true
          },
          {
            name: 'title',
            type: 'Edm.String',
            searchable: true,
            filterable: false,
            sortable: true,
            facetable: false,
            analyzer: 'standard.lucene'
          },
          {
            name: 'content',
            type: 'Edm.String',
            searchable: true,
            filterable: false,
            sortable: false,
            facetable: false,
            analyzer: 'standard.lucene'
          },
          {
            name: 'filename',
            type: 'Edm.String',
            searchable: true,
            filterable: false,
            sortable: true,
            facetable: false
          },
          {
            name: 'category',
            type: 'Edm.String',
            searchable: false,
            filterable: true,
            sortable: false,
            facetable: true
          },
          {
            name: 'tags',
            type: 'Collection(Edm.String)',
            searchable: true,
            filterable: true,
            sortable: false,
            facetable: true
          },
          {
            name: 'author',
            type: 'Edm.String',
            searchable: true,
            filterable: true,
            sortable: false,
            facetable: true
          },
          {
            name: 'createdAt',
            type: 'Edm.DateTimeOffset',
            searchable: false,
            filterable: true,
            sortable: true,
            facetable: false
          },
          {
            name: 'pageCount',
            type: 'Edm.Int32',
            searchable: false,
            filterable: true,
            sortable: true,
            facetable: true
          },
          {
            name: 'fileSize',
            type: 'Edm.Int64',
            searchable: false,
            filterable: true,
            sortable: true,
            facetable: false
          },
          {
            name: 'contentVector',
            type: 'Collection(Edm.Single)',
            searchable: true,
            filterable: false,
            sortable: false,
            facetable: false,
            dimensions: 1536,
            vectorSearchProfile: 'default-vector-profile'
          }
        ],
        vectorSearch: {
          profiles: [
            {
              name: 'default-vector-profile',
              algorithm: 'default-algorithm'
            }
          ],
          algorithms: [
            {
              name: 'default-algorithm',
              kind: 'hnsw',
              hnswParameters: {
                metric: 'cosine',
                m: 4,
                efConstruction: 400,
                efSearch: 500
              }
            }
          ]
        },
        scoringProfiles: [
          {
            name: 'relevance-boost',
            textWeights: {
              weights: {
                title: 3,
                content: 1.5,
                tags: 2,
                filename: 1
              }
            },
            functionAggregation: 'sum',
            functions: [
              {
                type: 'freshness',
                fieldName: 'createdAt',
                boost: 1.2,
                parameters: {
                  boostingDuration: 'P30D' // Boost documents from last 30 days
                }
              }
            ]
          }
        ],
        suggesters: [
          {
            name: 'document-suggester',
            searchMode: 'analyzingInfixMatching',
            sourceFields: ['title', 'tags', 'filename']
          }
        ]
      };

      // Check if index exists
      try {
        await this.indexClient.getIndex(this.indexName);
        logger.info('Index already exists, updating if necessary');
        await this.indexClient.createOrUpdateIndex(indexDefinition);
      } catch (error) {
        // Index doesn't exist, create it
        logger.info('Creating new search index');
        await this.indexClient.createIndex(indexDefinition);
      }

      logger.info('Azure Search index initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Azure Search index', error);
      throw error;
    }
  }

  /**
   * Index a document
   */
  async indexDocument(
    documentId: string,
    municipalityId: string,
    municipalityName: string,
    title: string,
    content: string,
    filename: string,
    metadata: DocumentMetadata,
    fileSize: number,
    contentVector?: number[]
  ): Promise<string> {
    try {
      const searchDocument: SearchDocument = {
        id: `doc_${documentId}_${Date.now()}`,
        documentId,
        municipalityId,
        municipalityName,
        title: title || filename,
        content: content.substring(0, 50000), // Limit content size
        filename,
        category: metadata.category,
        tags: metadata.tags,
        author: metadata.author,
        createdAt: new Date().toISOString(),
        pageCount: metadata.pageCount,
        fileSize,
        contentVector
      };

      logger.debug('Indexing document', {
        documentId,
        municipalityId,
        contentLength: content.length,
        hasVector: !!contentVector
      });

      const result = await this.searchClient.uploadDocuments([searchDocument]);
      
      if (result.results?.[0]?.succeeded) {
        logger.info('Document indexed successfully', {
          documentId,
          searchDocumentId: searchDocument.id
        });
        return searchDocument.id;
      } else {
        throw new Error(`Failed to index document: ${result.results?.[0]?.errorMessage}`);
      }
    } catch (error) {
      logger.error('Failed to index document', error, {
        documentId,
        municipalityId
      });
      throw error;
    }
  }

  /**
   * Search documents
   */
  async searchDocuments(searchRequest: SearchRequest): Promise<SearchResponse> {
    try {
      const startTime = Date.now();
      logger.debug('Performing search', { query: searchRequest.query });

      const {
        query,
        municipalityIds,
        filters,
        options = {}
      } = searchRequest;

      const {
        limit = 10,
        offset = 0,
        includeContent = false,
        highlightResults = true
      } = options;

      // Build search options
      const searchOptions: any = {
        top: limit,
        skip: offset,
        scoringProfile: 'relevance-boost',
        queryType: 'full',
        searchMode: 'any',
        includeTotalCount: true,
        select: includeContent 
          ? ['id', 'documentId', 'municipalityName', 'title', 'content', 'filename', 'category', 'tags', 'author', 'createdAt', 'pageCount', 'fileSize']
          : ['id', 'documentId', 'municipalityName', 'title', 'filename', 'category', 'tags', 'author', 'createdAt', 'pageCount', 'fileSize']
      };

      // Add highlighting
      if (highlightResults) {
        searchOptions.highlightFields = 'title,content,tags';
        searchOptions.highlightPreTag = '<mark>';
        searchOptions.highlightPostTag = '</mark>';
      }

      // Build filter expression
      const filterExpressions: string[] = [];
      
      if (municipalityIds && municipalityIds.length > 0) {
        const municipalityFilter = municipalityIds
          .map(id => `municipalityId eq '${id}'`)
          .join(' or ');
        filterExpressions.push(`(${municipalityFilter})`);
      }

      if (filters?.categories && filters.categories.length > 0) {
        const categoryFilter = filters.categories
          .map(cat => `category eq '${cat}'`)
          .join(' or ');
        filterExpressions.push(`(${categoryFilter})`);
      }

      if (filters?.tags && filters.tags.length > 0) {
        const tagFilter = filters.tags
          .map(tag => `tags/any(t: t eq '${tag}')`)
          .join(' or ');
        filterExpressions.push(`(${tagFilter})`);
      }

      if (filters?.dateRange) {
        if (filters.dateRange.start) {
          filterExpressions.push(`createdAt ge ${filters.dateRange.start.toISOString()}`);
        }
        if (filters.dateRange.end) {
          filterExpressions.push(`createdAt le ${filters.dateRange.end.toISOString()}`);
        }
      }

      if (filterExpressions.length > 0) {
        searchOptions.filter = filterExpressions.join(' and ');
      }

      // Perform search
      const searchResults = await this.searchClient.search(query, searchOptions);
      
      const results: SearchResult[] = [];
      let totalCount = 0;

      for await (const result of searchResults.results) {
        const highlights = highlightResults && result.highlights 
          ? Object.values(result.highlights).flat() 
          : undefined;

        results.push({
          documentId: result.document.documentId,
          title: result.document.title,
          content: includeContent ? result.document.content : '',
          municipality: result.document.municipalityName,
          score: result.score || 0,
          highlights,
          metadata: {
            category: result.document.category,
            tags: result.document.tags,
            author: result.document.author,
            pageCount: result.document.pageCount
          },
          url: `/documents/${result.document.documentId}`
        });
      }

      totalCount = searchResults.count || 0;
      const executionTime = Date.now() - startTime;

      logger.info('Search completed', {
        query,
        resultCount: results.length,
        totalCount,
        executionTime: `${executionTime}ms`
      });

      return {
        results,
        total: totalCount,
        query,
        executionTime
      };
    } catch (error) {
      logger.error('Search failed', error, { query: searchRequest.query });
      throw error;
    }
  }

  /**
   * Vector search with embeddings
   */
  async vectorSearch(
    queryVector: number[],
    municipalityIds?: string[],
    limit: number = 10,
    threshold: number = 0.7
  ): Promise<SearchResult[]> {
    try {
      logger.debug('Performing vector search', {
        vectorDimensions: queryVector.length,
        municipalityCount: municipalityIds?.length || 0
      });

      const searchOptions: any = {
        top: limit,
        vectors: [
          {
            value: queryVector,
            kNearestNeighborsCount: limit,
            fields: 'contentVector'
          }
        ],
        select: ['id', 'documentId', 'municipalityName', 'title', 'filename', 'category', 'tags', 'author', 'createdAt']
      };

      // Add municipality filter if provided
      if (municipalityIds && municipalityIds.length > 0) {
        const municipalityFilter = municipalityIds
          .map(id => `municipalityId eq '${id}'`)
          .join(' or ');
        searchOptions.filter = `(${municipalityFilter})`;
      }

      const searchResults = await this.searchClient.search('*', searchOptions);
      
      const results: SearchResult[] = [];

      for await (const result of searchResults.results) {
        // Filter by similarity threshold
        if ((result.score || 0) >= threshold) {
          results.push({
            documentId: result.document.documentId,
            title: result.document.title,
            content: '',
            municipality: result.document.municipalityName,
            score: result.score || 0,
            metadata: {
              category: result.document.category,
              tags: result.document.tags,
              author: result.document.author
            },
            url: `/documents/${result.document.documentId}`
          });
        }
      }

      logger.debug('Vector search completed', {
        resultCount: results.length,
        avgScore: results.reduce((sum, r) => sum + r.score, 0) / results.length
      });

      return results;
    } catch (error) {
      logger.error('Vector search failed', error, {
        vectorDimensions: queryVector.length
      });
      throw error;
    }
  }

  /**
   * Get search suggestions
   */
  async getSuggestions(query: string, suggesterName: string = 'document-suggester'): Promise<string[]> {
    try {
      const result = await this.searchClient.suggest(query, suggesterName, {
        top: 5,
        fuzzy: true
      });

      const suggestions = result.results.map(r => r.text);
      
      logger.debug('Suggestions generated', {
        query,
        suggestionCount: suggestions.length
      });

      return suggestions;
    } catch (error) {
      logger.error('Failed to get suggestions', error, { query });
      return [];
    }
  }

  /**
   * Delete document from index
   */
  async deleteDocument(searchDocumentId: string): Promise<void> {
    try {
      logger.debug('Deleting document from index', { searchDocumentId });
      
      const result = await this.searchClient.deleteDocuments([{ id: searchDocumentId }]);
      
      if (result.results?.[0]?.succeeded) {
        logger.info('Document deleted from index', { searchDocumentId });
      } else {
        throw new Error(`Failed to delete document: ${result.results?.[0]?.errorMessage}`);
      }
    } catch (error) {
      logger.error('Failed to delete document from index', error, { searchDocumentId });
      throw error;
    }
  }

  /**
   * Get index statistics
   */
  async getIndexStats(): Promise<{
    documentCount: number;
    storageSize: number;
  }> {
    try {
      const stats = await this.indexClient.getIndexStatistics(this.indexName);
      
      return {
        documentCount: stats.documentCount,
        storageSize: stats.storageSize
      };
    } catch (error) {
      logger.error('Failed to get index statistics', error);
      return { documentCount: 0, storageSize: 0 };
    }
  }
}

export default AzureSearchService.getInstance();
