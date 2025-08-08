import { Router } from 'express';
import multer from 'multer';
import {
  uploadDocument,
  getDocument,
  listDocuments,
  deleteDocument,
  reprocessDocument,
  getProcessingStatus,
  getStatistics,
  getDocumentTypes,
  updateDocument,
  getDocumentHealth,
  bulkUpload
} from '@/controllers/DocumentController';
import {
  authenticate,
  requirePermission,
  requireMunicipalityAccess,
  municipalityAdminOrHigher,
  adminOnly
} from '@/middleware/auth';
import {
  validateFileUpload,
  validateDocumentUpload,
  validateDocumentId,
  validatePagination,
  sanitizeInput,
  requireJSON
} from '@/middleware/validation';
import { 
  generalRateLimit, 
  uploadRateLimit, 
  adminRateLimit 
} from '@/middleware/rateLimit';

const router = Router();

// Configure multer for single file uploads
const singleUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'text/plain',
      'text/html'
    ];
    
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} is not supported`));
    }
  }
});

// Configure multer for bulk uploads
const bulkUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB per file
    files: 10 // Maximum 10 files at once
  },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'text/plain',
      'text/html'
    ];
    
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} is not supported`));
    }
  }
});

/**
 * Document Upload Operations
 */

// POST /api/documents/upload - Upload single document
router.post(
  '/upload',
  uploadRateLimit,
  authenticate,
  requirePermission('documents.write'),
  singleUpload.single('file'),
  validateFileUpload,
  validateDocumentUpload,
  requireMunicipalityAccess('municipalityId'),
  sanitizeInput,
  uploadDocument
);

// POST /api/documents/bulk-upload - Upload multiple documents
router.post(
  '/bulk-upload',
  uploadRateLimit,
  authenticate,
  requirePermission('documents.write'),
  bulkUpload.array('files', 10),
  validateDocumentUpload,
  requireMunicipalityAccess('municipalityId'),
  sanitizeInput,
  bulkUpload
);

/**
 * Document Retrieval Operations
 */

// GET /api/documents - List documents with filtering
router.get(
  '/',
  generalRateLimit,
  authenticate,
  requirePermission('documents.read'),
  validatePagination,
  sanitizeInput,
  listDocuments
);

// GET /api/documents/:id - Get document by ID
router.get(
  '/:id',
  generalRateLimit,
  authenticate,
  validateDocumentId,
  requirePermission('documents.read'),
  getDocument
);

// PATCH /api/documents/:id - Update document metadata
router.patch(
  '/:id',
  generalRateLimit,
  authenticate,
  validateDocumentId,
  municipalityAdminOrHigher,
  requirePermission('documents.write'),
  requireJSON,
  sanitizeInput,
  updateDocument
);

// DELETE /api/documents/:id - Delete document
router.delete(
  '/:id',
  adminRateLimit,
  authenticate,
  validateDocumentId,
  municipalityAdminOrHigher,
  requirePermission('documents.write'),
  deleteDocument
);

/**
 * Document Processing Operations
 */

// POST /api/documents/:id/reprocess - Reprocess document
router.post(
  '/:id/reprocess',
  adminRateLimit,
  authenticate,
  validateDocumentId,
  municipalityAdminOrHigher,
  requirePermission('documents.write'),
  reprocessDocument
);

// GET /api/documents/:id/status - Get processing status
router.get(
  '/:id/status',
  generalRateLimit,
  authenticate,
  validateDocumentId,
  requirePermission('documents.read'),
  getProcessingStatus
);

/**
 * Document Statistics and Analytics
 */

// GET /api/documents/statistics - Get document statistics
router.get(
  '/statistics',
  generalRateLimit,
  authenticate,
  requirePermission('documents.read'),
  sanitizeInput,
  getStatistics
);

// GET /api/documents/:municipalityId/types - Get document types for municipality
router.get(
  '/:municipalityId/types',
  generalRateLimit,
  authenticate,
  requirePermission('documents.read'),
  requireMunicipalityAccess(),
  sanitizeInput,
  getDocumentTypes
);

// GET /api/documents/health/:municipalityId - Check document health for municipality
router.get(
  '/health/:municipalityId',
  generalRateLimit,
  authenticate,
  requirePermission('documents.read'),
  requireMunicipalityAccess(),
  getDocumentHealth
);

/**
 * Error handling for multer
 */
router.use((error: any, req: any, res: any, next: any) => {
  if (error instanceof multer.MulterError) {
    let message = 'File upload error';
    let statusCode = 400;

    switch (error.code) {
      case 'LIMIT_FILE_SIZE':
        message = 'File size too large (maximum 50MB)';
        statusCode = 413;
        break;
      case 'LIMIT_FILE_COUNT':
        message = 'Too many files (maximum 10 for bulk upload)';
        break;
      case 'LIMIT_UNEXPECTED_FILE':
        message = 'Unexpected file field';
        break;
    }

    return res.status(statusCode).json({
      success: false,
      error: {
        code: 'FILE_UPLOAD_ERROR',
        message,
        details: error.field
      }
    });
  }

  if (error.message && error.message.includes('File type')) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'UNSUPPORTED_FILE_TYPE',
        message: error.message,
        supportedTypes: [
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/msword',
          'text/plain',
          'text/html'
        ]
      }
    });
  }

  next(error);
});

export default router;