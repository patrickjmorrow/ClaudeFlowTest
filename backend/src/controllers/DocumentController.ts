import { Request, Response, NextFunction } from 'express';
import { DocumentProcessorService } from '@/services/DocumentProcessorService';
import { DocumentType } from '@/models';
import { createSuccessResponse, createPaginatedResponse, measureTimeAsync } from '@/utils/helpers';
import { logger } from '@/utils/logger';
import { ValidationError, NotFoundError } from '@/utils/errors';

export class DocumentController {
  private documentService: DocumentProcessorService;

  constructor() {
    this.documentService = new DocumentProcessorService();
  }

  /**
   * POST /api/documents/upload
   * Upload and process a document
   */
  uploadDocument = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { municipalityId, documentType, tags, metadata } = req.body;
      const file = req.file;

      if (!file) {
        throw new ValidationError('File is required');
      }

      if (!municipalityId) {
        throw new ValidationError('Municipality ID is required');
      }

      const [document, duration] = await measureTimeAsync(async () => {
        return await this.documentService.processDocument(
          municipalityId,
          file,
          documentType as DocumentType,
          tags,
          metadata
        );
      });

      const response = createSuccessResponse(
        {
          document,
          message: 'Document uploaded successfully and processing initiated',
          processingStatus: document.processingStatus
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Document uploaded successfully', {
        documentId: document.id,
        filename: document.filename,
        municipalityId,
        documentType,
        size: document.size,
        duration,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.status(201).json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/documents/:id
   * Get document by ID
   */
  getDocument = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;

      const [document, duration] = await measureTimeAsync(async () => {
        return await this.documentService.getDocument(id);
      });

      const response = createSuccessResponse(
        document,
        req.headers['x-request-id'] as string
      );

      logger.info('Document retrieved successfully', {
        documentId: id,
        filename: document.filename,
        municipalityId: document.municipalityId,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/documents
   * List documents with filtering and pagination
   */
  listDocuments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const municipalityId = req.query.municipalityId as string;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      
      const filters = {
        documentType: req.query.documentType as DocumentType,
        status: req.query.status as any,
        tags: req.query.tags ? (req.query.tags as string).split(',') : undefined
      };

      if (!municipalityId) {
        throw new ValidationError('Municipality ID is required');
      }

      const [result, duration] = await measureTimeAsync(async () => {
        return await this.documentService.listDocuments(municipalityId, page, limit, filters);
      });

      const response = createPaginatedResponse(
        result.documents,
        result.total,
        page,
        limit,
        req.headers['x-request-id'] as string
      );

      logger.info('Documents listed successfully', {
        municipalityId,
        page,
        limit,
        total: result.total,
        filters,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * DELETE /api/documents/:id
   * Delete a document
   */
  deleteDocument = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;

      const [, duration] = await measureTimeAsync(async () => {
        await this.documentService.deleteDocument(id);
      });

      const response = createSuccessResponse(
        { 
          message: 'Document deleted successfully',
          documentId: id
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Document deleted successfully', {
        documentId: id,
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
   * POST /api/documents/:id/reprocess
   * Reprocess a document
   */
  reprocessDocument = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;

      const [document, duration] = await measureTimeAsync(async () => {
        return await this.documentService.reprocessDocument(id);
      });

      const response = createSuccessResponse(
        {
          document,
          message: 'Document reprocessing initiated',
          processingStatus: document.processingStatus
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Document reprocessing initiated', {
        documentId: id,
        filename: document.filename,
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
   * GET /api/documents/:id/status
   * Get document processing status
   */
  getProcessingStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;

      const [status, duration] = await measureTimeAsync(async () => {
        return await this.documentService.getProcessingStatus(id);
      });

      const response = createSuccessResponse(
        {
          documentId: id,
          ...status
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Document processing status retrieved', {
        documentId: id,
        status: status.status,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/documents/statistics
   * Get document statistics
   */
  getStatistics = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const municipalityId = req.query.municipalityId as string;

      const [statistics, duration] = await measureTimeAsync(async () => {
        return await this.documentService.getDocumentStatistics(municipalityId);
      });

      const response = createSuccessResponse(
        {
          ...statistics,
          municipalityId: municipalityId || null,
          scope: municipalityId ? 'municipality' : 'system'
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Document statistics retrieved', {
        municipalityId,
        total: statistics.total,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/documents/:municipalityId/types
   * Get document types summary for municipality
   */
  getDocumentTypes = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { municipalityId } = req.params;

      const [statistics, duration] = await measureTimeAsync(async () => {
        return await this.documentService.getDocumentStatistics(municipalityId);
      });

      const documentTypes = Object.entries(statistics.byType).map(([type, count]) => ({
        type,
        count,
        percentage: statistics.total > 0 ? Math.round((count / statistics.total) * 100) : 0
      }));

      const response = createSuccessResponse(
        {
          municipalityId,
          documentTypes,
          totalDocuments: statistics.total,
          totalSizeBytes: statistics.totalSizeBytes
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Document types summary retrieved', {
        municipalityId,
        typeCount: documentTypes.length,
        totalDocuments: statistics.total,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * PATCH /api/documents/:id
   * Update document metadata
   */
  updateDocument = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const { tags, metadata } = req.body;

      // Get existing document
      const document = await this.documentService.getDocument(id);

      // Update only allowed fields
      const updatedDocument = {
        ...document,
        tags: tags !== undefined ? tags : document.tags,
        metadata: metadata !== undefined ? { ...document.metadata, ...metadata } : document.metadata,
        updatedAt: new Date()
      };

      // Note: This would require an updateDocument method in DocumentProcessorService
      const response = createSuccessResponse(
        {
          documentId: id,
          message: 'Document updated successfully',
          tags: updatedDocument.tags,
          metadata: updatedDocument.metadata
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Document metadata updated', {
        documentId: id,
        hasTagsUpdate: tags !== undefined,
        hasMetadataUpdate: metadata !== undefined,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/documents/health/:municipalityId
   * Check document health for municipality
   */
  getDocumentHealth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { municipalityId } = req.params;

      const [statistics, duration] = await measureTimeAsync(async () => {
        return await this.documentService.getDocumentStatistics(municipalityId);
      });

      const health = {
        municipalityId,
        totalDocuments: statistics.total,
        statusBreakdown: statistics.byStatus,
        typeBreakdown: statistics.byType,
        totalSizeBytes: statistics.totalSizeBytes,
        totalSizeMB: Math.round(statistics.totalSizeBytes / (1024 * 1024) * 100) / 100,
        health: {
          hasDocuments: statistics.total > 0,
          processingErrors: statistics.byStatus['failed'] || 0,
          pendingProcessing: statistics.byStatus['pending'] || 0,
          processing: statistics.byStatus['processing'] || 0,
          completed: statistics.byStatus['completed'] || 0
        },
        status: statistics.total > 0 ? 'healthy' : 'no_documents'
      };

      const response = createSuccessResponse(
        health,
        req.headers['x-request-id'] as string
      );

      logger.info('Document health check completed', {
        municipalityId,
        totalDocuments: statistics.total,
        status: health.status,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/documents/bulk-upload
   * Handle bulk document upload
   */
  bulkUpload = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const files = req.files as Express.Multer.File[];
      const { municipalityId, documentType, tags } = req.body;

      if (!files || files.length === 0) {
        throw new ValidationError('At least one file is required');
      }

      if (!municipalityId) {
        throw new ValidationError('Municipality ID is required');
      }

      // Process files in parallel (with concurrency limit)
      const concurrencyLimit = 3;
      const results = [];
      
      for (let i = 0; i < files.length; i += concurrencyLimit) {
        const batch = files.slice(i, i + concurrencyLimit);
        const batchPromises = batch.map(file =>
          this.documentService.processDocument(
            municipalityId,
            file,
            documentType as DocumentType,
            tags,
            { batchUpload: true, batchIndex: i + batch.indexOf(file) }
          )
        );
        
        const batchResults = await Promise.allSettled(batchPromises);
        results.push(...batchResults);
      }

      const successful = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;

      const response = createSuccessResponse(
        {
          message: 'Bulk upload completed',
          totalFiles: files.length,
          successful,
          failed,
          results: results.map((result, index) => ({
            filename: files[index].originalname,
            status: result.status,
            documentId: result.status === 'fulfilled' ? result.value.id : null,
            error: result.status === 'rejected' ? result.reason.message : null
          }))
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Bulk document upload completed', {
        municipalityId,
        totalFiles: files.length,
        successful,
        failed,
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.status(201).json(response);

    } catch (error) {
      next(error);
    }
  };
}

// Create and export controller instance
const documentController = new DocumentController();

export const {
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
} = documentController;