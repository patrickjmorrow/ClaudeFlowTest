/**
 * RAG Integration Service - Connect assistants to vector databases
 */

import { 
  RAGQueryResult, 
  DocumentSource, 
  FunctionCall,
  ErrorContext 
} from '../types/assistant.types';
import { Logger } from '../utils/Logger';
import { MetricsCollector } from '../utils/MetricsCollector';
import { SearchClient, SearchIndexClient } from '@azure/search-documents';
import { DefaultAzureCredential } from '@azure/identity';

export class RAGIntegrationService {
  private searchClient: SearchClient<any>;
  private searchIndexClient: SearchIndexClient;
  private logger: Logger;
  private metricsCollector: MetricsCollector;
  private indexName: string;

  constructor(
    searchEndpoint: string,
    searchApiKey: string,
    indexName: string,
    logger: Logger,
    metricsCollector: MetricsCollector
  ) {
    this.searchClient = new SearchClient(
      searchEndpoint,
      indexName,
      new DefaultAzureCredential()
    );
    this.searchIndexClient = new SearchIndexClient(
      searchEndpoint,
      new DefaultAzureCredential()
    );
    this.indexName = indexName;
    this.logger = logger;
    this.metricsCollector = metricsCollector;
  }

  /**
   * Search documents using semantic search
   */
  async searchDocuments(
    query: string,
    municipalityId: string,
    documentTypes?: string[],
    maxResults: number = 10,
    minScore: number = 0.7
  ): Promise<RAGQueryResult> {
    const startTime = Date.now();
    
    try {
      this.logger.info('Searching documents', {
        query: query.substring(0, 100),
        municipalityId,
        documentTypes,
        maxResults,
        minScore
      });

      // Build search options
      const searchOptions: any = {
        top: maxResults,
        select: [
          'id',
          'title',
          'content',
          'section',
          'page',
          'documentType',
          'municipalityId',
          'lastModified',
          'url'
        ],
        filter: `municipalityId eq '${municipalityId}'`,
        orderBy: ['search.score() desc'],
        searchMode: 'all',
        queryType: 'semantic',
        semanticConfigurationName: 'municipal-documents-semantic-config',
        captions: 'extractive',
        highlights: 'title,content',
        scoringStatistics: 'global'
      };

      // Add document type filter if specified
      if (documentTypes && documentTypes.length > 0) {
        const typeFilter = documentTypes.map(type => `documentType eq '${type}'`).join(' or ');
        searchOptions.filter += ` and (${typeFilter})`;
      }

      // Execute search
      const searchResults = await this.searchClient.search(query, searchOptions);

      const documents: DocumentSource[] = [];
      let totalCount = 0;

      // Process results
      for await (const result of searchResults.results) {
        if (result.score && result.score >= minScore) {
          const document: DocumentSource = {
            documentId: result.document.id,
            title: result.document.title,
            section: result.document.section || 'Main Document',
            page: result.document.page,
            relevanceScore: result.score,
            excerpt: this.extractExcerpt(result.document.content, query),
            url: result.document.url
          };

          documents.push(document);
          totalCount++;
        }
      }

      const executionTime = Date.now() - startTime;

      const queryResult: RAGQueryResult = {
        documents,
        totalCount,
        searchQuery: query,
        executionTime,
        filters: {
          municipalityId,
          documentTypes,
          minScore
        }
      };

      this.logger.info('Document search completed', {
        query: query.substring(0, 50),
        resultsCount: documents.length,
        executionTime
      });

      this.metricsCollector.recordMetric('document_search', {
        municipalityId,
        queryLength: query.length,
        resultsCount: documents.length,
        executionTime
      });

      return queryResult;

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      this.logger.error('Document search failed', {
        query: query.substring(0, 50),
        municipalityId,
        error: error.message,
        executionTime
      });

      await this.recordError({
        municipalityId,
        operation: 'search_documents',
        errorType: 'search_failed',
        errorMessage: error.message,
        userContext: { query: query.substring(0, 100) },
        timestamp: new Date()
      });

      // Return empty result on error
      return {
        documents: [],
        totalCount: 0,
        searchQuery: query,
        executionTime: Date.now() - startTime,
        filters: { municipalityId, documentTypes, minScore }
      };
    }
  }

  /**
   * Get specific document section
   */
  async getDocumentSection(
    documentId: string,
    sectionId: string,
    municipalityId: string,
    includeSubsections: boolean = false,
    format: 'text' | 'structured' = 'text'
  ): Promise<any> {
    const startTime = Date.now();
    
    try {
      this.logger.info('Getting document section', {
        documentId,
        sectionId,
        municipalityId,
        includeSubsections,
        format
      });

      // Search for specific document and section
      const searchOptions = {
        filter: `municipalityId eq '${municipalityId}' and id eq '${documentId}'`,
        select: ['id', 'title', 'content', 'sections', 'structure'],
        top: 1
      };

      const searchResults = await this.searchClient.search('*', searchOptions);
      
      for await (const result of searchResults.results) {
        const document = result.document;
        
        // Find the specific section
        const section = this.findDocumentSection(
          document,
          sectionId,
          includeSubsections,
          format
        );

        if (section) {
          const executionTime = Date.now() - startTime;
          
          this.metricsCollector.recordMetric('document_section_retrieved', {
            documentId,
            sectionId,
            executionTime
          });

          return {
            content: section.content,
            title: section.title,
            documentId,
            sectionId,
            subsections: includeSubsections ? section.subsections : undefined,
            structure: format === 'structured' ? section.structure : undefined
          };
        }
      }

      throw new Error(`Section '${sectionId}' not found in document '${documentId}'`);

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      this.logger.error('Failed to get document section', {
        documentId,
        sectionId,
        municipalityId,
        error: error.message,
        executionTime
      });

      await this.recordError({
        municipalityId,
        operation: 'get_document_section',
        errorType: 'section_retrieval_failed',
        errorMessage: error.message,
        userContext: { documentId, sectionId },
        timestamp: new Date()
      });

      throw error;
    }
  }

  /**
   * Find cross-references between documents
   */
  async findCrossReferences(
    sourceDocument: string,
    municipalityId: string,
    sourceSection?: string,
    referenceType: string = 'all',
    includeAmendments: boolean = true
  ): Promise<any> {
    const startTime = Date.now();
    
    try {
      this.logger.info('Finding cross-references', {
        sourceDocument,
        sourceSection,
        municipalityId,
        referenceType,
        includeAmendments
      });

      // Build search query for cross-references
      let searchQuery = `"${sourceDocument}"`;
      if (sourceSection) {
        searchQuery += ` OR "${sourceSection}"`;
      }

      const searchOptions = {
        filter: `municipalityId eq '${municipalityId}' and id ne '${sourceDocument}'`,
        select: [
          'id',
          'title',
          'content',
          'section',
          'references',
          'amendments',
          'documentType',
          'relatedDocuments'
        ],
        top: 50,
        searchMode: 'any',
        highlight: 'content'
      };

      const searchResults = await this.searchClient.search(searchQuery, searchOptions);

      const references: any[] = [];

      for await (const result of searchResults.results) {
        const document = result.document;
        
        // Analyze the type of reference
        const referenceInfo = this.analyzeReference(
          document,
          sourceDocument,
          sourceSection,
          referenceType
        );

        if (referenceInfo && (includeAmendments || referenceInfo.type !== 'amendment')) {
          references.push({
            documentId: document.id,
            title: document.title,
            section: document.section,
            referenceType: referenceInfo.type,
            context: referenceInfo.context,
            relevanceScore: result.score || 0
          });
        }
      }

      const executionTime = Date.now() - startTime;

      this.metricsCollector.recordMetric('cross_references_found', {
        sourceDocument,
        referencesCount: references.length,
        executionTime
      });

      return {
        references,
        sourceDocument,
        sourceSection,
        totalCount: references.length
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      this.logger.error('Failed to find cross-references', {
        sourceDocument,
        municipalityId,
        error: error.message,
        executionTime
      });

      await this.recordError({
        municipalityId,
        operation: 'find_cross_references',
        errorType: 'cross_reference_search_failed',
        errorMessage: error.message,
        userContext: { sourceDocument, sourceSection },
        timestamp: new Date()
      });

      return { references: [], sourceDocument, sourceSection, totalCount: 0 };
    }
  }

  /**
   * Get permit requirements
   */
  async getPermitRequirements(
    activityType: string,
    municipalityId: string,
    permitType?: string,
    propertyDetails?: any,
    includeTimeline: boolean = true,
    includeFees: boolean = true
  ): Promise<any> {
    const startTime = Date.now();
    
    try {
      this.logger.info('Getting permit requirements', {
        activityType,
        permitType,
        municipalityId,
        includeTimeline,
        includeFees
      });

      // Build search query for permit-related documents
      let searchQuery = `"${activityType}" AND (permit OR license OR approval OR authorization)`;
      if (permitType) {
        searchQuery += ` AND "${permitType}"`;
      }

      const searchOptions = {
        filter: `municipalityId eq '${municipalityId}' and (documentType eq 'permit' or documentType eq 'ordinance' or documentType eq 'code')`,
        select: [
          'id',
          'title',
          'content',
          'section',
          'requirements',
          'fees',
          'timeline',
          'procedures',
          'forms'
        ],
        top: 20,
        orderBy: ['search.score() desc'],
        searchMode: 'all'
      };

      const searchResults = await this.searchClient.search(searchQuery, searchOptions);

      const requirements: any = {
        activityType,
        permitType,
        documents: [],
        requirements: [],
        procedures: [],
        fees: [],
        timeline: [],
        forms: [],
        additionalInfo: []
      };

      for await (const result of searchResults.results) {
        const document = result.document;
        
        requirements.documents.push({
          documentId: document.id,
          title: document.title,
          section: document.section,
          relevanceScore: result.score || 0
        });

        // Extract structured information
        if (document.requirements) {
          requirements.requirements.push(...document.requirements);
        }

        if (includeFees && document.fees) {
          requirements.fees.push(...document.fees);
        }

        if (includeTimeline && document.timeline) {
          requirements.timeline.push(...document.timeline);
        }

        if (document.procedures) {
          requirements.procedures.push(...document.procedures);
        }

        if (document.forms) {
          requirements.forms.push(...document.forms);
        }
      }

      const executionTime = Date.now() - startTime;

      this.metricsCollector.recordMetric('permit_requirements_retrieved', {
        activityType,
        permitType,
        municipalityId,
        requirementsCount: requirements.requirements.length,
        executionTime
      });

      return requirements;

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      this.logger.error('Failed to get permit requirements', {
        activityType,
        municipalityId,
        error: error.message,
        executionTime
      });

      await this.recordError({
        municipalityId,
        operation: 'get_permit_requirements',
        errorType: 'permit_requirements_failed',
        errorMessage: error.message,
        userContext: { activityType, permitType },
        timestamp: new Date()
      });

      return {
        activityType,
        permitType,
        documents: [],
        requirements: [],
        procedures: [],
        fees: [],
        timeline: [],
        forms: [],
        additionalInfo: []
      };
    }
  }

  /**
   * Update document index when new documents are added
   */
  async updateDocumentIndex(
    municipalityId: string,
    documents: any[]
  ): Promise<void> {
    try {
      this.logger.info('Updating document index', {
        municipalityId,
        documentCount: documents.length
      });

      // Prepare documents for indexing
      const indexDocuments = documents.map(doc => ({
        ...doc,
        '@search.action': 'upload',
        municipalityId,
        lastModified: new Date().toISOString()
      }));

      // Upload to search index
      const result = await this.searchClient.uploadDocuments(indexDocuments);

      this.logger.info('Document index updated', {
        municipalityId,
        successCount: result.results.filter(r => r.succeeded).length,
        errorCount: result.results.filter(r => !r.succeeded).length
      });

      this.metricsCollector.recordEvent('document_index_updated', {
        municipalityId,
        documentCount: documents.length
      });

    } catch (error) {
      this.logger.error('Failed to update document index', {
        municipalityId,
        error: error.message
      });

      await this.recordError({
        municipalityId,
        operation: 'update_document_index',
        errorType: 'index_update_failed',
        errorMessage: error.message,
        timestamp: new Date()
      });

      throw error;
    }
  }

  /**
   * Execute function call from assistant
   */
  async executeFunctionCall(
    functionName: string,
    args: any,
    municipalityId: string
  ): Promise<FunctionCall> {
    const startTime = Date.now();
    let result: any;

    try {
      this.logger.info('Executing function call', { functionName, municipalityId });

      switch (functionName) {
        case 'search_documents':
          result = await this.searchDocuments(
            args.query,
            municipalityId,
            args.documentTypes,
            args.maxResults,
            args.minScore
          );
          break;

        case 'get_document_section':
          result = await this.getDocumentSection(
            args.documentId,
            args.sectionId,
            municipalityId,
            args.includeSubsections,
            args.format
          );
          break;

        case 'find_cross_references':
          result = await this.findCrossReferences(
            args.sourceDocument,
            municipalityId,
            args.sourceSection,
            args.referenceType,
            args.includeAmendments
          );
          break;

        case 'get_permit_requirements':
          result = await this.getPermitRequirements(
            args.activityType,
            municipalityId,
            args.permitType,
            args.propertyDetails,
            args.includeTimeline,
            args.includeFees
          );
          break;

        default:
          throw new Error(`Unknown function: ${functionName}`);
      }

      const executionTime = Date.now() - startTime;

      return {
        name: functionName,
        arguments: args,
        result,
        executionTime
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      this.logger.error('Function call failed', {
        functionName,
        municipalityId,
        error: error.message,
        executionTime
      });

      return {
        name: functionName,
        arguments: args,
        result: { error: error.message },
        executionTime
      };
    }
  }

  /**
   * Extract excerpt from document content
   */
  private extractExcerpt(content: string, query: string): string {
    if (!content) return '';

    const queryWords = query.toLowerCase().split(' ');
    const sentences = content.split(/[.!?]+/);
    
    // Find sentences containing query words
    for (const sentence of sentences) {
      const lowerSentence = sentence.toLowerCase();
      if (queryWords.some(word => lowerSentence.includes(word))) {
        return sentence.trim().substring(0, 200) + (sentence.length > 200 ? '...' : '');
      }
    }

    // Return first 200 characters if no match found
    return content.substring(0, 200) + (content.length > 200 ? '...' : '');
  }

  /**
   * Find specific section within document
   */
  private findDocumentSection(
    document: any,
    sectionId: string,
    includeSubsections: boolean,
    format: 'text' | 'structured'
  ): any {
    // This would implement section finding logic based on your document structure
    // Placeholder implementation
    return {
      content: `Content for section ${sectionId}`,
      title: `Section ${sectionId}`,
      subsections: includeSubsections ? [] : undefined,
      structure: format === 'structured' ? {} : undefined
    };
  }

  /**
   * Analyze reference type and context
   */
  private analyzeReference(
    document: any,
    sourceDocument: string,
    sourceSection?: string,
    referenceType: string = 'all'
  ): any {
    // This would implement reference analysis logic
    // Placeholder implementation
    return {
      type: 'cites',
      context: `This document references ${sourceDocument}`
    };
  }

  private async recordError(error: ErrorContext): Promise<void> {
    this.logger.error('RAG integration error', error);
  }
}