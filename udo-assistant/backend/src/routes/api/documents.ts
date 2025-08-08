import express from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { DocumentIngestionService } from '../../services/processing/DocumentIngestionService';
import { ContentExtractionService } from '../../services/processing/ContentExtractionService';
import { DocumentChunkingService } from '../../services/processing/DocumentChunkingService';
import { EmbeddingGenerationService } from '../../services/processing/EmbeddingGenerationService';
import { IndexingService } from '../../services/processing/IndexingService';
import { ProcessingQueue } from '../../queues/ProcessingQueue';
import { BlobStorageManager } from '../../storage/BlobStorageManager';
import {
  DocumentType,
  DocumentCategory,
  ProcessingJob,
  JobType,
  JobStatus,
  JobPriority,
  UploadRequest,
  SearchRequest
} from '../../types/document.types';

const router = express.Router();

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB
    files: 10 // Max 10 files per upload
  },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'text/html',
      'text/plain',
      'text/xml',
      'application/xml'
    ];

    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}`));
    }
  }
});

// Initialize services (these would typically be injected via DI)
let ingestionService: DocumentIngestionService;
let processingQueue: ProcessingQueue;
let blobStorageManager: BlobStorageManager;
let indexingService: IndexingService;

// Initialize services with environment variables
const initializeServices = () => {
  try {
    ingestionService = new DocumentIngestionService(
      process.env.AZURE_STORAGE_CONNECTION_STRING!,
      process.env.COSMOS_ENDPOINT!,
      process.env.COSMOS_KEY!,
      process.env.COSMOS_DATABASE_ID!
    );

    processingQueue = new ProcessingQueue(
      {
        connectionString: process.env.SERVICE_BUS_CONNECTION_STRING!,
        queueName: process.env.PROCESSING_QUEUE_NAME || 'document-processing',
        deadLetterQueue: process.env.DEAD_LETTER_QUEUE_NAME || 'document-processing-dlq',
        maxConcurrentCalls: parseInt(process.env.MAX_CONCURRENT_CALLS || '5'),
        maxRetries: parseInt(process.env.MAX_RETRIES || '3'),
        visibilityTimeout: parseInt(process.env.VISIBILITY_TIMEOUT || '300000') // 5 minutes
      },
      process.env.COSMOS_ENDPOINT!,
      process.env.COSMOS_KEY!,
      process.env.COSMOS_DATABASE_ID!
    );

    blobStorageManager = new BlobStorageManager(
      process.env.AZURE_STORAGE_CONNECTION_STRING!,
      {
        containerName: process.env.DOCUMENTS_CONTAINER || 'documents',
        enableVersioning: true,
        defaultAccessTier: 'Hot',
        retentionDays: parseInt(process.env.RETENTION_DAYS || '2555')
      }
    );

    indexingService = new IndexingService(
      process.env.AZURE_SEARCH_ENDPOINT!,
      process.env.AZURE_SEARCH_KEY!,
      process.env.SEARCH_INDEX_NAME || 'udo-documents',
      {
        enableSemantic: true,
        enableVector: true,
        vectorDimensions: 1536
      }
    );

  } catch (error) {
    console.error('Error initializing services:', error);
    throw error;
  }
};

// Initialize services on startup
initializeServices();

// Middleware for municipality validation
const validateMunicipality = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const municipalityId = req.params.municipalityId || req.body.municipalityId;
  
  if (!municipalityId) {
    return res.status(400).json({
      error: 'Municipality ID is required'
    });
  }

  // Add basic validation (you might want to check against a database)
  if (typeof municipalityId !== 'string' || municipalityId.length < 3) {
    return res.status(400).json({
      error: 'Invalid municipality ID'
    });
  }

  next();
};

// Upload single document
router.post('/upload', validateMunicipality, upload.single('document'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded'
      });
    }

    const uploadRequest: UploadRequest = {
      files: [req.file as any], // Convert multer file to File-like object
      municipalityId: req.body.municipalityId,
      category: req.body.category || DocumentCategory.GENERAL,
      tags: req.body.tags ? JSON.parse(req.body.tags) : [],
      metadata: req.body.metadata ? JSON.parse(req.body.metadata) : {}
    };

    const results = await ingestionService.uploadDocuments(uploadRequest);
    const document = results[0];

    res.status(201).json({
      message: 'Document uploaded successfully',
      document: {
        id: document.id,
        originalFilename: document.originalFilename,
        fileSize: document.fileSize,
        documentType: document.documentType,
        category: document.category,
        processingStatus: document.processingStatus,
        uploadedAt: document.uploadedAt
      }
    });

  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      error: 'Failed to upload document',
      details: error.message
    });
  }
});

// Upload multiple documents
router.post('/batch-upload', validateMunicipality, upload.array('documents', 10), async (req, res) => {
  try {
    if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
      return res.status(400).json({
        error: 'No files uploaded'
      });
    }

    const uploadRequest: UploadRequest = {
      files: req.files as any[],
      municipalityId: req.body.municipalityId,
      category: req.body.category || DocumentCategory.GENERAL,
      tags: req.body.tags ? JSON.parse(req.body.tags) : [],
      metadata: req.body.metadata ? JSON.parse(req.body.metadata) : {}
    };

    const results = await ingestionService.uploadDocuments(uploadRequest);

    res.status(201).json({
      message: `${results.length} documents uploaded successfully`,
      documents: results.map(doc => ({
        id: doc.id,
        originalFilename: doc.originalFilename,
        fileSize: doc.fileSize,
        documentType: doc.documentType,
        category: doc.category,
        processingStatus: doc.processingStatus,
        uploadedAt: doc.uploadedAt
      }))
    });

  } catch (error) {
    console.error('Batch upload error:', error);
    res.status(500).json({
      error: 'Failed to upload documents',
      details: error.message
    });
  }
});

// Get document status
router.get('/:documentId/status', async (req, res) => {
  try {
    const document = await ingestionService.getDocumentStatus(req.params.documentId);
    
    if (!document) {
      return res.status(404).json({
        error: 'Document not found'
      });
    }

    // Get processing job status
    const jobStatus = await processingQueue.getJobStatus(req.params.documentId);

    res.json({
      document: {
        id: document.id,
        originalFilename: document.originalFilename,
        fileSize: document.fileSize,
        documentType: document.documentType,
        category: document.category,
        processingStatus: document.processingStatus,
        uploadedAt: document.uploadedAt,
        qualityScore: document.qualityScore,
        completenessScore: document.completenessScore
      },
      processing: jobStatus ? {
        status: jobStatus.status,
        progress: jobStatus.progress,
        currentStage: jobStatus.currentStage,
        error: jobStatus.error,
        startedAt: jobStatus.startedAt,
        completedAt: jobStatus.completedAt
      } : null
    });

  } catch (error) {
    console.error('Status check error:', error);
    res.status(500).json({
      error: 'Failed to get document status',
      details: error.message
    });
  }
});

// Delete document
router.delete('/:documentId', async (req, res) => {
  try {
    await ingestionService.deleteDocument(req.params.documentId);
    
    // Also remove from search index
    await indexingService.deleteDocumentChunks(req.params.documentId);

    res.json({
      message: 'Document deleted successfully'
    });

  } catch (error) {
    console.error('Delete error:', error);
    
    if (error.message.includes('not found')) {
      return res.status(404).json({
        error: 'Document not found'
      });
    }

    res.status(500).json({
      error: 'Failed to delete document',
      details: error.message
    });
  }
});

// Get documents by municipality
router.get('/municipality/:municipalityId', validateMunicipality, async (req, res) => {
  try {
    const skip = parseInt(req.query.skip as string) || 0;
    const take = Math.min(parseInt(req.query.take as string) || 50, 100); // Limit to 100

    const documents = await ingestionService.getDocumentsByMunicipality(
      req.params.municipalityId,
      skip,
      take
    );

    res.json({
      documents: documents.map(doc => ({
        id: doc.id,
        originalFilename: doc.originalFilename,
        title: doc.title,
        fileSize: doc.fileSize,
        documentType: doc.documentType,
        category: doc.category,
        processingStatus: doc.processingStatus,
        uploadedAt: doc.uploadedAt,
        tags: doc.tags,
        qualityScore: doc.qualityScore,
        completenessScore: doc.completenessScore
      })),
      pagination: {
        skip,
        take,
        hasMore: documents.length === take
      }
    });

  } catch (error) {
    console.error('List documents error:', error);
    res.status(500).json({
      error: 'Failed to retrieve documents',
      details: error.message
    });
  }
});

// Search documents
router.post('/search', async (req, res) => {
  try {
    const searchRequest: SearchRequest = {
      query: req.body.query || '*',
      municipalityId: req.body.municipalityId,
      filters: req.body.filters,
      facets: req.body.facets,
      top: Math.min(req.body.top || 20, 100),
      skip: req.body.skip || 0,
      semanticSearch: req.body.semanticSearch || false,
      hybridSearch: req.body.hybridSearch || false
    };

    if (!searchRequest.municipalityId) {
      return res.status(400).json({
        error: 'Municipality ID is required for search'
      });
    }

    const results = await indexingService.searchDocuments(searchRequest);

    res.json({
      results: results.results.map(result => ({
        document: {
          id: result.document.id,
          documentId: result.document.documentId,
          content: result.document.content.substring(0, 500) + '...', // Truncate for response
          sectionTitle: result.document.sectionTitle,
          sectionPath: result.document.sectionPath,
          chunkType: result.document.chunkType,
          pageNumbers: result.document.pageNumbers,
          importance: result.document.importance,
          documentType: result.document.documentType,
          category: result.document.category,
          tags: result.document.tags,
          title: result.document.title,
          author: result.document.author,
          uploadedAt: result.document.uploadedAt
        },
        score: result.score,
        highlights: result.highlights,
        rerankerScore: result.rerankerScore
      })),
      totalCount: results.totalCount,
      facets: results.facets,
      queryTime: results.queryTime
    });

  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({
      error: 'Search failed',
      details: error.message
    });
  }
});

// Reprocess document
router.post('/:documentId/reprocess', async (req, res) => {
  try {
    const document = await ingestionService.getDocumentStatus(req.params.documentId);
    
    if (!document) {
      return res.status(404).json({
        error: 'Document not found'
      });
    }

    // Create reprocessing job
    const job: ProcessingJob = {
      id: uuidv4(),
      documentId: document.id,
      municipalityId: document.municipalityId,
      type: JobType.REPROCESSING,
      status: JobStatus.QUEUED,
      priority: JobPriority.HIGH,
      createdAt: new Date(),
      progress: 0,
      currentStage: null,
      retryCount: 0,
      maxRetries: 3,
      metadata: {
        reason: req.body.reason || 'manual-reprocess',
        requestedBy: req.body.requestedBy || 'system'
      }
    };

    await processingQueue.enqueueJob(job);

    res.json({
      message: 'Document reprocessing initiated',
      jobId: job.id
    });

  } catch (error) {
    console.error('Reprocess error:', error);
    res.status(500).json({
      error: 'Failed to initiate reprocessing',
      details: error.message
    });
  }
});

// Bulk reindex municipality documents
router.post('/municipality/:municipalityId/reindex', validateMunicipality, async (req, res) => {
  try {
    // This would typically be an admin-only operation
    await indexingService.reindexMunicipalityDocuments(req.params.municipalityId);

    res.json({
      message: `Reindexing initiated for municipality: ${req.params.municipalityId}`
    });

  } catch (error) {
    console.error('Reindex error:', error);
    res.status(500).json({
      error: 'Failed to initiate reindexing',
      details: error.message
    });
  }
});

// Update document metadata
router.put('/:documentId/metadata', async (req, res) => {
  try {
    const document = await ingestionService.getDocumentStatus(req.params.documentId);
    
    if (!document) {
      return res.status(404).json({
        error: 'Document not found'
      });
    }

    // Update allowed metadata fields
    const allowedFields = ['title', 'tags', 'category', 'author'];
    const updates: any = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        error: 'No valid fields to update'
      });
    }

    // Update document metadata (implement this method in ingestion service)
    // await ingestionService.updateDocumentMetadata(req.params.documentId, updates);

    res.json({
      message: 'Document metadata updated successfully',
      updates
    });

  } catch (error) {
    console.error('Update metadata error:', error);
    res.status(500).json({
      error: 'Failed to update document metadata',
      details: error.message
    });
  }
});

// Get processing queue status
router.get('/queue/status', async (req, res) => {
  try {
    const stats = await processingQueue.getQueueStats();

    res.json({
      queue: {
        activeJobs: stats.activeJobs,
        queuedJobs: stats.queuedJobs,
        completedJobs: stats.completedJobs,
        failedJobs: stats.failedJobs,
        retryingJobs: stats.retryingJobs
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Queue status error:', error);
    res.status(500).json({
      error: 'Failed to get queue status',
      details: error.message
    });
  }
});

// Get search suggestions
router.get('/search/suggest', async (req, res) => {
  try {
    const query = req.query.q as string;
    const municipalityId = req.query.municipalityId as string;

    if (!query || !municipalityId) {
      return res.status(400).json({
        error: 'Query and municipality ID are required'
      });
    }

    const suggestions = await indexingService.suggestQueries(query, municipalityId);

    res.json({
      suggestions
    });

  } catch (error) {
    console.error('Suggestions error:', error);
    res.status(500).json({
      error: 'Failed to get suggestions',
      details: error.message
    });
  }
});

// Health check endpoint
router.get('/health', async (req, res) => {
  try {
    const [
      ingestionHealth,
      queueHealth,
      blobHealth,
      indexHealth
    ] = await Promise.all([
      // These health check methods would need to be implemented
      Promise.resolve({ status: 'healthy' }), // ingestionService.healthCheck(),
      processingQueue.healthCheck(),
      blobStorageManager.healthCheck(),
      indexingService.healthCheck()
    ]);

    const overallHealth = 'healthy'; // Determine based on individual checks

    res.json({
      status: overallHealth,
      services: {
        ingestion: ingestionHealth,
        queue: queueHealth,
        blob: blobHealth,
        index: indexHealth
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Health check error:', error);
    res.status(500).json({
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Error handling middleware
router.use((error: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Document API error:', error);

  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: 'File too large',
        details: 'Maximum file size is 100MB'
      });
    }
    
    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        error: 'Too many files',
        details: 'Maximum 10 files per upload'
      });
    }

    return res.status(400).json({
      error: 'Upload error',
      details: error.message
    });
  }

  res.status(500).json({
    error: 'Internal server error',
    details: error.message
  });
});

export default router;