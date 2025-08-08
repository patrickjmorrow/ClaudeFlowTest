import { Request, Response, NextFunction } from 'express';
import { RAGSearchService } from '@/services/RAGSearchService';
import { SearchRequest } from '@/models';
import { createSuccessResponse, measureTimeAsync } from '@/utils/helpers';
import { logger } from '@/utils/logger';
import { ValidationError } from '@/utils/errors';

export class SearchController {
  private searchService: RAGSearchService;

  constructor() {
    this.searchService = new RAGSearchService();
  }

  /**
   * POST /api/search/:municipalityId
   * Perform semantic search in municipality documents
   */
  searchDocuments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { municipalityId } = req.params;
      const { query, limit, offset, filters } = req.body;

      const searchRequest: SearchRequest = {
        query,
        municipalityId,
        limit,
        offset,
        filters
      };

      const [searchResult, duration] = await measureTimeAsync(async () => {
        return await this.searchService.searchDocuments(searchRequest);
      });

      const response = createSuccessResponse(
        {
          ...searchResult,
          searchTime: duration,
          metadata: {
            municipalityId,
            totalResults: searchResult.totalResults,
            searchMode: 'semantic',
            query: searchResult.query
          }
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Document search completed', {
        municipalityId,
        query: query.substring(0, 100), // Log first 100 chars
        resultCount: searchResult.results.length,
        totalResults: searchResult.totalResults,
        searchTime: searchResult.searchTime,
        duration,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/search/:municipalityId/hybrid
   * Perform hybrid search (semantic + keyword)
   */
  hybridSearch = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { municipalityId } = req.params;
      const { query, limit, offset, filters } = req.body;

      const searchRequest: SearchRequest = {
        query,
        municipalityId,
        limit,
        offset,
        filters
      };

      const [searchResult, duration] = await measureTimeAsync(async () => {
        return await this.searchService.hybridSearch(searchRequest);
      });

      const response = createSuccessResponse(
        {
          ...searchResult,
          searchTime: duration,
          metadata: {
            municipalityId,
            totalResults: searchResult.totalResults,
            searchMode: 'hybrid',
            query: searchResult.query
          }
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Hybrid search completed', {
        municipalityId,
        query: query.substring(0, 100),
        resultCount: searchResult.results.length,
        totalResults: searchResult.totalResults,
        searchTime: searchResult.searchTime,
        duration,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/search/:municipalityId/suggestions
   * Get search suggestions based on query
   */
  getSearchSuggestions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { municipalityId } = req.params;
      const query = req.query.q as string;
      const limit = parseInt(req.query.limit as string) || 5;

      if (!query || query.trim().length === 0) {
        throw new ValidationError('Query parameter is required');
      }

      if (query.length < 2) {
        // Return empty suggestions for very short queries
        const response = createSuccessResponse(
          {
            query,
            suggestions: [],
            municipalityId
          },
          req.headers['x-request-id'] as string
        );
        return res.json(response);
      }

      const [suggestions, duration] = await measureTimeAsync(async () => {
        return await this.searchService.getSearchSuggestions(query, municipalityId, limit);
      });

      const response = createSuccessResponse(
        {
          query,
          suggestions,
          municipalityId,
          count: suggestions.length
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Search suggestions generated', {
        municipalityId,
        query: query.substring(0, 50),
        suggestionCount: suggestions.length,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/search/:municipalityId/similar/:documentId
   * Find documents similar to a given document
   */
  findSimilarDocuments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { municipalityId, documentId } = req.params;
      const limit = parseInt(req.query.limit as string) || 5;

      const [similarDocuments, duration] = await measureTimeAsync(async () => {
        return await this.searchService.findSimilarDocuments(
          documentId,
          municipalityId,
          limit
        );
      });

      const response = createSuccessResponse(
        {
          documentId,
          municipalityId,
          similarDocuments,
          count: similarDocuments.length
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Similar documents found', {
        municipalityId,
        sourceDocumentId: documentId,
        similarCount: similarDocuments.length,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/search/statistics/:municipalityId
   * Get search statistics for municipality
   */
  getSearchStatistics = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { municipalityId } = req.params;
      const timeframe = (req.query.timeframe as '24h' | '7d' | '30d') || '30d';

      const [statistics, duration] = await measureTimeAsync(async () => {
        return await this.searchService.getSearchStatistics(municipalityId, timeframe);
      });

      const response = createSuccessResponse(
        {
          municipalityId,
          timeframe,
          ...statistics
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Search statistics retrieved', {
        municipalityId,
        timeframe,
        totalSearches: statistics.totalSearches,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/search/:municipalityId/feedback
   * Submit search result feedback
   */
  submitFeedback = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { municipalityId } = req.params;
      const { query, documentId, helpful, feedback, resultRank } = req.body;

      if (!query || !documentId) {
        throw new ValidationError('Query and document ID are required');
      }

      if (typeof helpful !== 'boolean') {
        throw new ValidationError('Helpful must be a boolean value');
      }

      // In a full implementation, this would be stored for improving search results
      const feedbackData = {
        query,
        documentId,
        helpful,
        feedback: feedback || null,
        resultRank: resultRank || null,
        municipalityId,
        userId: req.user?.id,
        timestamp: new Date(),
        userAgent: req.get('User-Agent'),
        ip: req.ip
      };

      const response = createSuccessResponse(
        {
          message: 'Feedback submitted successfully',
          feedbackId: `feedback_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          query: query.substring(0, 100),
          helpful
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Search feedback submitted', {
        municipalityId,
        query: query.substring(0, 100),
        documentId,
        helpful,
        hasFeedbackText: !!feedback,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/search/:municipalityId/popular
   * Get popular search queries for municipality
   */
  getPopularQueries = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { municipalityId } = req.params;
      const timeframe = (req.query.timeframe as '24h' | '7d' | '30d') || '7d';
      const limit = parseInt(req.query.limit as string) || 10;

      // This would typically query an analytics database
      // For now, return a mock response
      const popularQueries = [
        { query: 'zoning requirements', count: 45, avgResultCount: 8 },
        { query: 'building height restrictions', count: 38, avgResultCount: 6 },
        { query: 'parking standards', count: 32, avgResultCount: 12 },
        { query: 'setback requirements', count: 28, avgResultCount: 7 },
        { query: 'sign regulations', count: 25, avgResultCount: 9 }
      ].slice(0, limit);

      const response = createSuccessResponse(
        {
          municipalityId,
          timeframe,
          popularQueries,
          count: popularQueries.length,
          generatedAt: new Date().toISOString()
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Popular queries retrieved', {
        municipalityId,
        timeframe,
        queryCount: popularQueries.length,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * DELETE /api/search/cache
   * Clear search cache (admin only)
   */
  clearCache = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      this.searchService.clearCache();

      const response = createSuccessResponse(
        {
          message: 'Search cache cleared successfully',
          clearedAt: new Date().toISOString()
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Search cache cleared', {
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/search/validate
   * Validate search query before execution
   */
  validateQuery = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { query } = req.body;

      if (!query) {
        throw new ValidationError('Query is required');
      }

      // Perform basic query validation
      const validation = {
        query,
        isValid: true,
        issues: [] as string[],
        suggestions: [] as string[]
      };

      // Check query length
      if (query.length < 3) {
        validation.isValid = false;
        validation.issues.push('Query must be at least 3 characters long');
        validation.suggestions.push('Try adding more specific terms to your search');
      }

      if (query.length > 500) {
        validation.isValid = false;
        validation.issues.push('Query is too long (maximum 500 characters)');
        validation.suggestions.push('Try shortening your search query');
      }

      // Check for potentially problematic patterns
      const suspiciousPatterns = [
        { pattern: /[<>]/g, message: 'Avoid using angle brackets in search queries' },
        { pattern: /javascript:/gi, message: 'JavaScript expressions are not allowed' },
        { pattern: /['"]/g, message: 'Consider removing quotes for better results' }
      ];

      suspiciousPatterns.forEach(({ pattern, message }) => {
        if (pattern.test(query)) {
          validation.issues.push(message);
        }
      });

      // Add suggestions based on query content
      if (query.split(' ').length === 1) {
        validation.suggestions.push('Try adding related terms to get more comprehensive results');
      }

      const response = createSuccessResponse(
        validation,
        req.headers['x-request-id'] as string
      );

      logger.info('Query validation completed', {
        query: query.substring(0, 100),
        isValid: validation.isValid,
        issueCount: validation.issues.length,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };
}

// Create and export controller instance
const searchController = new SearchController();

export const {
  searchDocuments,
  hybridSearch,
  getSearchSuggestions,
  findSimilarDocuments,
  getSearchStatistics,
  submitFeedback,
  getPopularQueries,
  clearCache,
  validateQuery
} = searchController;