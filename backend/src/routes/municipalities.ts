import { Router } from 'express';
import multer from 'multer';
import {
  listMunicipalities,
  createMunicipality,
  getMunicipality,
  updateMunicipality,
  deleteMunicipality,
  searchMunicipalities,
  getMunicipalitiesByState,
  createOrUpdateAssistant,
  getStatistics,
  getMunicipalityHealth,
  updateStatus
} from '@/controllers/MunicipalityController';
import {
  authenticate,
  authorize,
  requirePermission,
  requireMunicipalityAccess,
  adminOnly,
  municipalityAdminOrHigher
} from '@/middleware/auth';
import {
  validateCreateMunicipality,
  validateUpdateMunicipality,
  validateMunicipalityId,
  validatePagination,
  sanitizeInput
} from '@/middleware/validation';
import { generalRateLimit, adminRateLimit } from '@/middleware/rateLimit';

const router = Router();

// Configure multer for file uploads (used by document upload endpoint)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB
    files: 1
  }
});

/**
 * Municipality CRUD Operations
 */

// GET /api/municipalities - List all municipalities
router.get(
  '/',
  generalRateLimit,
  authenticate,
  requirePermission('municipalities.read'),
  validatePagination,
  sanitizeInput,
  listMunicipalities
);

// POST /api/municipalities - Create new municipality
router.post(
  '/',
  adminRateLimit,
  authenticate,
  adminOnly,
  requirePermission('municipalities.write'),
  validateCreateMunicipality,
  sanitizeInput,
  createMunicipality
);

// GET /api/municipalities/search - Search municipalities
router.get(
  '/search',
  generalRateLimit,
  authenticate,
  requirePermission('municipalities.read'),
  sanitizeInput,
  searchMunicipalities
);

// GET /api/municipalities/statistics - Get municipality statistics
router.get(
  '/statistics',
  adminRateLimit,
  authenticate,
  adminOnly,
  requirePermission('municipalities.read'),
  getStatistics
);

// GET /api/municipalities/states/:state - Get municipalities by state
router.get(
  '/states/:state',
  generalRateLimit,
  authenticate,
  requirePermission('municipalities.read'),
  sanitizeInput,
  getMunicipalitiesByState
);

// GET /api/municipalities/:id - Get municipality by ID
router.get(
  '/:id',
  generalRateLimit,
  authenticate,
  validateMunicipalityId,
  requirePermission('municipalities.read'),
  requireMunicipalityAccess(),
  getMunicipality
);

// PUT /api/municipalities/:id - Update municipality
router.put(
  '/:id',
  adminRateLimit,
  authenticate,
  validateMunicipalityId,
  municipalityAdminOrHigher,
  requirePermission('municipalities.write'),
  requireMunicipalityAccess(),
  validateUpdateMunicipality,
  sanitizeInput,
  updateMunicipality
);

// DELETE /api/municipalities/:id - Delete municipality
router.delete(
  '/:id',
  adminRateLimit,
  authenticate,
  validateMunicipalityId,
  adminOnly,
  requirePermission('municipalities.write'),
  deleteMunicipality
);

// PATCH /api/municipalities/:id/status - Update municipality status
router.patch(
  '/:id/status',
  adminRateLimit,
  authenticate,
  validateMunicipalityId,
  adminOnly,
  requirePermission('municipalities.write'),
  sanitizeInput,
  updateStatus
);

/**
 * Assistant Management
 */

// POST /api/municipalities/:id/assistant - Create or update OpenAI Assistant
router.post(
  '/:id/assistant',
  adminRateLimit,
  authenticate,
  validateMunicipalityId,
  municipalityAdminOrHigher,
  requirePermission('municipalities.write'),
  requireMunicipalityAccess(),
  createOrUpdateAssistant
);

/**
 * Health and Monitoring
 */

// GET /api/municipalities/:id/health - Get municipality health status
router.get(
  '/:id/health',
  generalRateLimit,
  authenticate,
  validateMunicipalityId,
  requirePermission('municipalities.read'),
  requireMunicipalityAccess(),
  getMunicipalityHealth
);

/**
 * Document Management (delegated endpoints)
 */

// POST /api/municipalities/:id/documents - Document upload endpoint reference
// Note: This endpoint provides information about document upload
// Actual upload is handled by the documents router
router.post(
  '/:id/documents',
  authenticate,
  validateMunicipalityId,
  requirePermission('documents.write'),
  requireMunicipalityAccess(),
  (req, res) => {
    res.json({
      success: true,
      message: 'Use POST /api/documents/upload with municipalityId in request body',
      municipalityId: req.params.id,
      uploadEndpoint: '/api/documents/upload',
      example: {
        url: '/api/documents/upload',
        method: 'POST',
        headers: {
          'Authorization': 'Bearer <token>',
          'Content-Type': 'multipart/form-data'
        },
        formData: {
          municipalityId: req.params.id,
          documentType: 'udo|design_manual|zoning_code|building_code|subdivision_regulations|other',
          tags: '["tag1", "tag2"]',
          file: '<file>'
        }
      }
    });
  }
);

export default router;