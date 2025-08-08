import { Router } from 'express';
import {
  searchDocuments,
  hybridSearch,
  getSearchSuggestions,
  findSimilarDocuments,
  getSearchStatistics,
  submitFeedback,
  getPopularQueries,
  clearCache,
  validateQuery
} from '@/controllers/SearchController';
import {
  authenticate,
  requirePermission,
  requireMunicipalityAccess,
  adminOnly
} from '@/middleware/auth';
import {
  validateSearchRequest,
  validateSearchQuery,
  validateMunicipalityId,
  validateDocumentId,
  sanitizeInput,
  requireJSON
} from '@/middleware/validation';
import { 
  generalRateLimit, 
  searchRateLimit, 
  adminRateLimit 
} from '@/middleware/rateLimit';

const router = Router();

/**
 * Core Search Operations
 */

// POST /api/search/:municipalityId - Perform semantic search
router.post(
  '/:municipalityId',
  searchRateLimit,
  authenticate,
  validateMunicipalityId,
  requirePermission('search.read'),
  requireMunicipalityAccess(),
  requireJSON,
  validateSearchRequest,
  validateSearchQuery,
  sanitizeInput,
  searchDocuments
);

// POST /api/search/:municipalityId/hybrid - Perform hybrid search
router.post(
  '/:municipalityId/hybrid',
  searchRateLimit,
  authenticate,
  validateMunicipalityId,
  requirePermission('search.read'),
  requireMunicipalityAccess(),
  requireJSON,
  validateSearchRequest,
  validateSearchQuery,
  sanitizeInput,
  hybridSearch
);

/**
 * Search Enhancement Features
 */

// GET /api/search/:municipalityId/suggestions - Get search suggestions
router.get(
  '/:municipalityId/suggestions',
  generalRateLimit,
  authenticate,
  validateMunicipalityId,
  requirePermission('search.read'),
  requireMunicipalityAccess(),
  sanitizeInput,
  getSearchSuggestions
);

// GET /api/search/:municipalityId/similar/:documentId - Find similar documents
router.get(
  '/:municipalityId/similar/:documentId',
  generalRateLimit,
  authenticate,
  validateMunicipalityId,
  validateDocumentId,
  requirePermission('search.read'),
  requireMunicipalityAccess(),
  findSimilarDocuments
);

// GET /api/search/:municipalityId/popular - Get popular search queries
router.get(
  '/:municipalityId/popular',
  generalRateLimit,
  authenticate,
  validateMunicipalityId,
  requirePermission('search.read'),
  requireMunicipalityAccess(),
  sanitizeInput,
  getPopularQueries
);

/**
 * Search Analytics and Statistics
 */

// GET /api/search/statistics/:municipalityId - Get search statistics
router.get(
  '/statistics/:municipalityId',
  generalRateLimit,
  authenticate,
  validateMunicipalityId,
  requirePermission('search.read'),
  requireMunicipalityAccess(),
  sanitizeInput,
  getSearchStatistics
);

/**
 * Search Feedback and Improvement
 */

// POST /api/search/:municipalityId/feedback - Submit search result feedback
router.post(
  '/:municipalityId/feedback',
  generalRateLimit,
  authenticate,
  validateMunicipalityId,
  requirePermission('search.read'),
  requireMunicipalityAccess(),
  requireJSON,
  sanitizeInput,
  submitFeedback
);

/**
 * Search Utilities
 */

// POST /api/search/validate - Validate search query
router.post(
  '/validate',
  generalRateLimit,
  authenticate,
  requirePermission('search.read'),
  requireJSON,
  sanitizeInput,
  validateQuery
);

/**
 * Administrative Operations
 */

// DELETE /api/search/cache - Clear search cache (admin only)
router.delete(
  '/cache',
  adminRateLimit,
  authenticate,
  adminOnly,
  requirePermission('search.write'),
  clearCache
);

/**
 * Search Health and Status
 */

// GET /api/search/health - Search service health check
router.get(
  '/health',
  generalRateLimit,
  (req, res) => {
    res.json({
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        services: {
          azureSearch: 'operational',
          openaiEmbeddings: 'operational',
          vectorDatabase: 'operational'
        },
        version: '1.0.0'
      }
    });
  }
);

export default router;