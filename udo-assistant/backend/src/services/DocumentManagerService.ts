import { CosmosClient, Container, SqlQuerySpec } from '@azure/cosmos';
import { BlobServiceClient, ContainerClient } from '@azure/storage-blob';
import { SearchClient, SearchIndexClient } from '@azure/search-documents';
import {
  Document,
  DocumentCategory,
  DocumentType,
  DocumentFilters,
  DocumentStatus,
  DocumentWorkflowStatus,
  ApiResponse,
  PaginatedResponse,
  BulkOperation,
  BulkResult,
  SearchIndexInfo,
  DocumentWorkflow,
  WorkflowEvent
} from '../types';
import { Logger } from '../utils/Logger';
import { ValidationService } from '../utils/ValidationService';
import { AuditLogger } from '../utils/AuditLogger';
import { DocumentProcessor } from '../utils/DocumentProcessor';
import { EventEmitter } from 'events';

export class DocumentManagerService extends EventEmitter {
  private container: Container;
  private blobClient: ContainerClient;
  private searchClient: SearchClient<Document>;
  private searchIndexClient: SearchIndexClient;
  private logger: Logger;
  private validationService: ValidationService;
  private auditLogger: AuditLogger;
  private documentProcessor: DocumentProcessor;

  constructor(
    cosmosClient: CosmosClient,
    blobServiceClient: BlobServiceClient,
    searchClient: SearchClient<Document>,
    searchIndexClient: SearchIndexClient,
    databaseId: string,
    blobContainerName: string = 'documents',
    containerId: string = 'documents'
  ) {
    super();
    this.container = cosmosClient.database(databaseId).container(containerId);
    this.blobClient = blobServiceClient.getContainerClient(blobContainerName);
    this.searchClient = searchClient;
    this.searchIndexClient = searchIndexClient;
    this.logger = new Logger('DocumentManagerService');
    this.validationService = new ValidationService();
    this.auditLogger = new AuditLogger(cosmosClient, databaseId);
    this.documentProcessor = new DocumentProcessor();
  }

  /**
   * Upload and process a new document
   */
  async uploadDocument(
    file: Buffer,
    metadata: {
      filename: string;
      municipalityId: string;
      categoryId: string;
      typeId: string;
      title: string;
      description?: string;
      author?: string;
      customFields?: Record<string, any>;
    },
    userId: string
  ): Promise<ApiResponse<Document>> {
    try {
      this.logger.info('Uploading document', { 
        filename: metadata.filename,
        municipalityId: metadata.municipalityId,
        userId 
      });

      // Validate file and metadata
      const validation = await this.validationService.validateDocumentUpload(file, metadata);
      if (!validation.isValid) {
        return {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid document or metadata',
            details: validation.errors
          }
        };
      }

      // Generate document ID
      const documentId = this.generateDocumentId(metadata.municipalityId, metadata.filename);

      // Calculate file checksum
      const checksum = await this.documentProcessor.calculateChecksum(file);

      // Check for duplicate documents
      const existingDocument = await this.findDocumentByChecksum(checksum);
      if (existingDocument) {
        return {
          success: false,
          error: {
            code: 'DUPLICATE_DOCUMENT',
            message: 'A document with identical content already exists'
          }
        };
      }

      // Upload to blob storage
      const blobName = this.generateBlobName(metadata.municipalityId, documentId);
      const uploadResponse = await this.blobClient.uploadBlockBlob(
        blobName,
        file,
        file.length,
        {
          blobHTTPHeaders: {
            blobContentType: this.getMimeType(metadata.filename)
          },
          metadata: {
            municipalityId: metadata.municipalityId,
            originalFilename: metadata.filename,
            uploadedBy: userId
          }
        }
      );

      // Extract document content and metadata
      const extractedMetadata = await this.documentProcessor.extractMetadata(file, metadata.filename);

      // Create document record
      const document: Document = {
        id: documentId,
        municipalityId: metadata.municipalityId,
        categoryId: metadata.categoryId,
        typeId: metadata.typeId,
        filename: blobName,
        originalFilename: metadata.filename,
        version: 1,
        size: file.length,
        mimeType: this.getMimeType(metadata.filename),
        checksum,
        metadata: {
          title: metadata.title,
          description: metadata.description,
          author: metadata.author,
          subject: extractedMetadata.subject,
          keywords: extractedMetadata.keywords || [],
          extractedText: extractedMetadata.text,
          pageCount: extractedMetadata.pageCount,
          language: extractedMetadata.language || 'en',
          customFields: metadata.customFields || {}
        },
        status: DocumentStatus.PROCESSING,
        workflow: {
          status: DocumentWorkflowStatus.SUBMITTED,
          submittedBy: userId,
          submittedAt: new Date(),
          history: [{
            action: 'SUBMITTED',
            performedBy: userId,
            performedAt: new Date(),
            notes: 'Document uploaded and submitted for processing'
          }]
        },
        searchIndex: {
          isIndexed: false,
          indexingStatus: 'pending',
          searchableFields: []
        },
        createdAt: new Date(),
        updatedAt: new Date()
      };

      // Save document record
      const { resource } = await this.container.items.create(document);

      // Log audit event
      await this.auditLogger.logEvent({
        action: 'UPLOAD_DOCUMENT',
        userId,
        resourceId: documentId,
        details: {
          filename: metadata.filename,
          municipalityId: metadata.municipalityId,
          size: file.length
        }
      });

      // Start background processing
      this.processDocumentAsync(documentId, userId);

      this.logger.info('Document uploaded successfully', { documentId });

      // Emit event for real-time updates
      this.emit('document:uploaded', { documentId, userId, document: resource });

      return {
        success: true,
        data: resource as Document
      };

    } catch (error) {
      this.logger.error('Failed to upload document', error);
      return {
        success: false,
        error: {
          code: 'UPLOAD_DOCUMENT_ERROR',
          message: 'Failed to upload document',
          details: error
        }
      };
    }
  }

  /**
   * Update document metadata or replace content
   */
  async updateDocument(
    id: string,
    updateData: {
      metadata?: Partial<Document['metadata']>;
      newFile?: Buffer;
      filename?: string;
    },
    userId: string
  ): Promise<ApiResponse<Document>> {
    try {
      this.logger.info('Updating document', { id, userId });

      // Get existing document
      const existing = await this.getDocumentById(id);
      if (!existing.success || !existing.data) {
        return {
          success: false,
          error: {
            code: 'DOCUMENT_NOT_FOUND',
            message: `Document with ID ${id} not found`
          }
        };
      }

      const document = existing.data;
      let updatedDocument = { ...document };

      // Update metadata if provided
      if (updateData.metadata) {
        updatedDocument.metadata = {
          ...document.metadata,
          ...updateData.metadata
        };
      }

      // Handle file replacement
      if (updateData.newFile && updateData.filename) {
        // Create new version
        updatedDocument.version = document.version + 1;
        updatedDocument.size = updateData.newFile.length;
        updatedDocument.checksum = await this.documentProcessor.calculateChecksum(updateData.newFile);
        updatedDocument.originalFilename = updateData.filename;
        updatedDocument.mimeType = this.getMimeType(updateData.filename);
        updatedDocument.status = DocumentStatus.PROCESSING;

        // Upload new file version
        const blobName = this.generateBlobName(document.municipalityId, id, updatedDocument.version);
        await this.blobClient.uploadBlockBlob(
          blobName,
          updateData.newFile,
          updateData.newFile.length,
          {
            blobHTTPHeaders: {
              blobContentType: updatedDocument.mimeType
            }
          }
        );

        updatedDocument.filename = blobName;\n\n        // Extract new metadata\n        const extractedMetadata = await this.documentProcessor.extractMetadata(\n          updateData.newFile,\n          updateData.filename\n        );\n\n        updatedDocument.metadata = {\n          ...updatedDocument.metadata,\n          extractedText: extractedMetadata.text,\n          pageCount: extractedMetadata.pageCount,\n          keywords: extractedMetadata.keywords || []\n        };\n\n        // Reset search indexing\n        updatedDocument.searchIndex = {\n          isIndexed: false,\n          indexingStatus: 'pending',\n          searchableFields: []\n        };\n      }\n\n      // Update workflow\n      updatedDocument.workflow.history.push({\n        action: 'UPDATED',\n        performedBy: userId,\n        performedAt: new Date(),\n        notes: updateData.newFile ? 'Document content updated' : 'Document metadata updated'\n      });\n\n      updatedDocument.updatedAt = new Date();\n\n      // Save updated document\n      const { resource } = await this.container.item(id, id).replace(updatedDocument);\n\n      // Log audit event\n      await this.auditLogger.logEvent({\n        action: 'UPDATE_DOCUMENT',\n        userId,\n        resourceId: id,\n        details: {\n          hasNewContent: !!updateData.newFile,\n          version: updatedDocument.version\n        }\n      });\n\n      // Start processing if new file was uploaded\n      if (updateData.newFile) {\n        this.processDocumentAsync(id, userId);\n      }\n\n      this.logger.info('Document updated successfully', { id, version: updatedDocument.version });\n\n      // Emit event for real-time updates\n      this.emit('document:updated', { documentId: id, userId, document: resource });\n\n      return {\n        success: true,\n        data: resource as Document\n      };\n\n    } catch (error) {\n      this.logger.error('Failed to update document', error);\n      return {\n        success: false,\n        error: {\n          code: 'UPDATE_DOCUMENT_ERROR',\n          message: 'Failed to update document',\n          details: error\n        }\n      };\n    }\n  }\n\n  /**\n   * Get document by ID\n   */\n  async getDocumentById(id: string): Promise<ApiResponse<Document>> {\n    try {\n      const { resource } = await this.container.item(id, id).read<Document>();\n      \n      if (!resource) {\n        return {\n          success: false,\n          error: {\n            code: 'DOCUMENT_NOT_FOUND',\n            message: `Document with ID ${id} not found`\n          }\n        };\n      }\n\n      return {\n        success: true,\n        data: resource\n      };\n    } catch (error) {\n      if (error.code === 404) {\n        return {\n          success: false,\n          error: {\n            code: 'DOCUMENT_NOT_FOUND',\n            message: `Document with ID ${id} not found`\n          }\n        };\n      }\n\n      this.logger.error('Failed to get document', error);\n      return {\n        success: false,\n        error: {\n          code: 'GET_DOCUMENT_ERROR',\n          message: 'Failed to retrieve document',\n          details: error\n        }\n      };\n    }\n  }\n\n  /**\n   * Search documents with filters and pagination\n   */\n  async searchDocuments(\n    filters: DocumentFilters = {},\n    page: number = 1,\n    pageSize: number = 20\n  ): Promise<ApiResponse<PaginatedResponse<Document>>> {\n    try {\n      this.logger.info('Searching documents', { filters, page, pageSize });\n\n      const querySpec = this.buildDocumentSearchQuery(filters, page, pageSize);\n      const { resources } = await this.container.items.query<Document>(querySpec).fetchAll();\n\n      // Get total count\n      const countQuerySpec = this.buildDocumentCountQuery(filters);\n      const { resources: countResult } = await this.container.items.query(countQuerySpec).fetchAll();\n      const total = countResult[0]?.count || 0;\n\n      const totalPages = Math.ceil(total / pageSize);\n\n      return {\n        success: true,\n        data: {\n          items: resources,\n          pagination: {\n            page,\n            pageSize,\n            total,\n            totalPages,\n            hasNext: page < totalPages,\n            hasPrev: page > 1\n          }\n        }\n      };\n\n    } catch (error) {\n      this.logger.error('Failed to search documents', error);\n      return {\n        success: false,\n        error: {\n          code: 'SEARCH_DOCUMENTS_ERROR',\n          message: 'Failed to search documents',\n          details: error\n        }\n      };\n    }\n  }\n\n  /**\n   * Download document content\n   */\n  async downloadDocument(id: string, userId: string): Promise<ApiResponse<Buffer>> {\n    try {\n      const document = await this.getDocumentById(id);\n      if (!document.success || !document.data) {\n        return {\n          success: false,\n          error: {\n            code: 'DOCUMENT_NOT_FOUND',\n            message: 'Document not found'\n          }\n        };\n      }\n\n      const downloadResponse = await this.blobClient.getBlobClient(document.data.filename).download();\n      const buffer = await this.streamToBuffer(downloadResponse.readableStreamBody!);\n\n      // Log download event\n      await this.auditLogger.logEvent({\n        action: 'DOWNLOAD_DOCUMENT',\n        userId,\n        resourceId: id,\n        details: {\n          filename: document.data.originalFilename,\n          size: document.data.size\n        }\n      });\n\n      return {\n        success: true,\n        data: buffer\n      };\n\n    } catch (error) {\n      this.logger.error('Failed to download document', error);\n      return {\n        success: false,\n        error: {\n          code: 'DOWNLOAD_DOCUMENT_ERROR',\n          message: 'Failed to download document',\n          details: error\n        }\n      };\n    }\n  }\n\n  /**\n   * Approve or reject document in workflow\n   */\n  async updateDocumentWorkflow(\n    id: string,\n    action: 'approve' | 'reject',\n    userId: string,\n    notes?: string\n  ): Promise<ApiResponse<Document>> {\n    try {\n      const document = await this.getDocumentById(id);\n      if (!document.success || !document.data) {\n        return {\n          success: false,\n          error: {\n            code: 'DOCUMENT_NOT_FOUND',\n            message: 'Document not found'\n          }\n        };\n      }\n\n      const updatedDocument = { ...document.data };\n      const now = new Date();\n\n      if (action === 'approve') {\n        updatedDocument.status = DocumentStatus.APPROVED;\n        updatedDocument.workflow.status = DocumentWorkflowStatus.APPROVED;\n        updatedDocument.workflow.approvedBy = userId;\n        updatedDocument.workflow.approvedAt = now;\n      } else {\n        updatedDocument.status = DocumentStatus.REJECTED;\n        updatedDocument.workflow.status = DocumentWorkflowStatus.REJECTED;\n        updatedDocument.workflow.rejectionReason = notes;\n      }\n\n      updatedDocument.workflow.history.push({\n        action: action.toUpperCase(),\n        performedBy: userId,\n        performedAt: now,\n        notes\n      });\n\n      updatedDocument.updatedAt = now;\n\n      const { resource } = await this.container.item(id, id).replace(updatedDocument);\n\n      // If approved, add to search index\n      if (action === 'approve') {\n        this.indexDocumentAsync(id);\n      }\n\n      // Log audit event\n      await this.auditLogger.logEvent({\n        action: `${action.toUpperCase()}_DOCUMENT`,\n        userId,\n        resourceId: id,\n        details: { notes }\n      });\n\n      // Emit event\n      this.emit('document:workflow_updated', { \n        documentId: id, \n        action, \n        userId, \n        document: resource \n      });\n\n      return {\n        success: true,\n        data: resource as Document\n      };\n\n    } catch (error) {\n      this.logger.error('Failed to update document workflow', error);\n      return {\n        success: false,\n        error: {\n          code: 'UPDATE_WORKFLOW_ERROR',\n          message: 'Failed to update document workflow',\n          details: error\n        }\n      };\n    }\n  }\n\n  /**\n   * Delete document (soft delete)\n   */\n  async deleteDocument(id: string, userId: string): Promise<ApiResponse<void>> {\n    try {\n      const document = await this.getDocumentById(id);\n      if (!document.success || !document.data) {\n        return {\n          success: false,\n          error: {\n            code: 'DOCUMENT_NOT_FOUND',\n            message: 'Document not found'\n          }\n        };\n      }\n\n      // Soft delete by updating status\n      const updatedDocument = {\n        ...document.data,\n        status: DocumentStatus.ARCHIVED,\n        updatedAt: new Date()\n      };\n\n      await this.container.item(id, id).replace(updatedDocument);\n\n      // Remove from search index\n      try {\n        await this.searchClient.deleteDocuments([{ id }]);\n      } catch (searchError) {\n        this.logger.warn('Failed to remove document from search index', { id, error: searchError });\n      }\n\n      // Log audit event\n      await this.auditLogger.logEvent({\n        action: 'DELETE_DOCUMENT',\n        userId,\n        resourceId: id,\n        details: { filename: document.data.originalFilename }\n      });\n\n      this.logger.info('Document deleted successfully', { id });\n\n      return { success: true };\n\n    } catch (error) {\n      this.logger.error('Failed to delete document', error);\n      return {\n        success: false,\n        error: {\n          code: 'DELETE_DOCUMENT_ERROR',\n          message: 'Failed to delete document',\n          details: error\n        }\n      };\n    }\n  }\n\n  /**\n   * Get document categories for a municipality\n   */\n  async getDocumentCategories(municipalityId: string): Promise<ApiResponse<DocumentCategory[]>> {\n    try {\n      // This would typically come from a configuration or separate container\n      // For now, return default categories\n      const defaultCategories: DocumentCategory[] = [\n        {\n          id: 'udo',\n          name: 'Unified Development Ordinance',\n          description: 'Main UDO documents and amendments',\n          isRequired: true,\n          sortOrder: 1,\n          documentTypes: [\n            {\n              id: 'udo-main',\n              name: 'Main UDO Document',\n              description: 'Primary UDO document',\n              fileExtensions: ['.pdf', '.doc', '.docx'],\n              maxSizeBytes: 50 * 1024 * 1024, // 50MB\n              isRequired: true,\n              versionControlEnabled: true\n            }\n          ]\n        },\n        {\n          id: 'zoning',\n          name: 'Zoning Maps',\n          description: 'Zoning maps and related documents',\n          isRequired: true,\n          sortOrder: 2,\n          documentTypes: [\n            {\n              id: 'zoning-map',\n              name: 'Zoning Map',\n              description: 'Official zoning map',\n              fileExtensions: ['.pdf', '.jpg', '.png', '.tiff'],\n              maxSizeBytes: 100 * 1024 * 1024, // 100MB\n              isRequired: true,\n              versionControlEnabled: true\n            }\n          ]\n        },\n        {\n          id: 'building-codes',\n          name: 'Building Codes',\n          description: 'Building codes and standards',\n          isRequired: false,\n          sortOrder: 3,\n          documentTypes: [\n            {\n              id: 'building-code',\n              name: 'Building Code',\n              description: 'Municipal building code',\n              fileExtensions: ['.pdf', '.doc', '.docx'],\n              maxSizeBytes: 25 * 1024 * 1024, // 25MB\n              isRequired: false,\n              versionControlEnabled: true\n            }\n          ]\n        },\n        {\n          id: 'design-manual',\n          name: 'Design Manual',\n          description: 'Design standards and manuals',\n          isRequired: false,\n          sortOrder: 4,\n          documentTypes: [\n            {\n              id: 'design-standard',\n              name: 'Design Standard',\n              description: 'Design standards document',\n              fileExtensions: ['.pdf', '.doc', '.docx'],\n              maxSizeBytes: 25 * 1024 * 1024, // 25MB\n              isRequired: false,\n              versionControlEnabled: true\n            }\n          ]\n        }\n      ];\n\n      return {\n        success: true,\n        data: defaultCategories\n      };\n\n    } catch (error) {\n      this.logger.error('Failed to get document categories', error);\n      return {\n        success: false,\n        error: {\n          code: 'GET_CATEGORIES_ERROR',\n          message: 'Failed to retrieve document categories',\n          details: error\n        }\n      };\n    }\n  }\n\n  // Private helper methods\n\n  private generateDocumentId(municipalityId: string, filename: string): string {\n    const timestamp = Date.now();\n    const cleanFilename = filename.replace(/[^a-zA-Z0-9.-]/g, '-');\n    return `${municipalityId}-${timestamp}-${cleanFilename}`;\n  }\n\n  private generateBlobName(municipalityId: string, documentId: string, version: number = 1): string {\n    return `${municipalityId}/${documentId}/v${version}`;\n  }\n\n  private getMimeType(filename: string): string {\n    const extension = filename.toLowerCase().split('.').pop();\n    const mimeTypes: Record<string, string> = {\n      'pdf': 'application/pdf',\n      'doc': 'application/msword',\n      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',\n      'jpg': 'image/jpeg',\n      'jpeg': 'image/jpeg',\n      'png': 'image/png',\n      'tiff': 'image/tiff',\n      'txt': 'text/plain'\n    };\n    return mimeTypes[extension || ''] || 'application/octet-stream';\n  }\n\n  private async findDocumentByChecksum(checksum: string): Promise<Document | null> {\n    const query: SqlQuerySpec = {\n      query: 'SELECT * FROM c WHERE c.checksum = @checksum',\n      parameters: [{ name: '@checksum', value: checksum }]\n    };\n\n    const { resources } = await this.container.items.query<Document>(query).fetchAll();\n    return resources.length > 0 ? resources[0] : null;\n  }\n\n  private async streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {\n    const chunks: Buffer[] = [];\n    return new Promise((resolve, reject) => {\n      stream.on('data', (chunk) => chunks.push(Buffer.from(chunk)));\n      stream.on('end', () => resolve(Buffer.concat(chunks)));\n      stream.on('error', reject);\n    });\n  }\n\n  private async processDocumentAsync(documentId: string, userId: string): Promise<void> {\n    try {\n      this.logger.info('Starting document processing', { documentId });\n\n      // Update status to processing\n      const document = await this.getDocumentById(documentId);\n      if (!document.success || !document.data) {\n        throw new Error('Document not found');\n      }\n\n      const updatedDocument = {\n        ...document.data,\n        status: DocumentStatus.PROCESSING,\n        updatedAt: new Date()\n      };\n\n      await this.container.item(documentId, documentId).replace(updatedDocument);\n\n      // Emit processing started event\n      this.emit('document:processing_started', { documentId, userId });\n\n      // Simulate processing time (in real implementation, this would be actual processing)\n      await new Promise(resolve => setTimeout(resolve, 2000));\n\n      // Update to pending review\n      updatedDocument.status = DocumentStatus.PENDING_REVIEW;\n      updatedDocument.workflow.status = DocumentWorkflowStatus.UNDER_REVIEW;\n      updatedDocument.workflow.history.push({\n        action: 'PROCESSING_COMPLETED',\n        performedBy: 'system',\n        performedAt: new Date(),\n        notes: 'Document processing completed successfully'\n      });\n\n      await this.container.item(documentId, documentId).replace(updatedDocument);\n\n      // Emit processing completed event\n      this.emit('document:processing_completed', { documentId, userId, document: updatedDocument });\n\n      this.logger.info('Document processing completed', { documentId });\n\n    } catch (error) {\n      this.logger.error('Document processing failed', { documentId, error });\n\n      // Update document status to indicate error\n      try {\n        const document = await this.getDocumentById(documentId);\n        if (document.success && document.data) {\n          const errorDocument = {\n            ...document.data,\n            status: DocumentStatus.REJECTED,\n            workflow: {\n              ...document.data.workflow,\n              status: DocumentWorkflowStatus.REJECTED,\n              rejectionReason: 'Processing failed: ' + (error instanceof Error ? error.message : 'Unknown error')\n            },\n            updatedAt: new Date()\n          };\n\n          await this.container.item(documentId, documentId).replace(errorDocument);\n        }\n      } catch (updateError) {\n        this.logger.error('Failed to update document error status', updateError);\n      }\n\n      // Emit processing error event\n      this.emit('document:processing_error', { documentId, userId, error });\n    }\n  }\n\n  private async indexDocumentAsync(documentId: string): Promise<void> {\n    try {\n      this.logger.info('Starting document indexing', { documentId });\n\n      const document = await this.getDocumentById(documentId);\n      if (!document.success || !document.data) {\n        throw new Error('Document not found');\n      }\n\n      // Update indexing status\n      const updatedDocument = {\n        ...document.data,\n        searchIndex: {\n          ...document.data.searchIndex,\n          indexingStatus: 'processing' as const\n        },\n        updatedAt: new Date()\n      };\n\n      await this.container.item(documentId, documentId).replace(updatedDocument);\n\n      // Create search document\n      const searchDocument = {\n        id: documentId,\n        municipalityId: document.data.municipalityId,\n        title: document.data.metadata.title,\n        content: document.data.metadata.extractedText || '',\n        keywords: document.data.metadata.keywords.join(' '),\n        author: document.data.metadata.author || '',\n        category: document.data.categoryId,\n        type: document.data.typeId,\n        filename: document.data.originalFilename,\n        createdAt: document.data.createdAt,\n        updatedAt: document.data.updatedAt\n      };\n\n      // Upload to search index\n      await this.searchClient.uploadDocuments([searchDocument]);\n\n      // Update document with successful indexing\n      updatedDocument.searchIndex = {\n        isIndexed: true,\n        indexedAt: new Date(),\n        indexingStatus: 'completed',\n        searchableFields: ['title', 'content', 'keywords', 'author', 'filename']\n      };\n\n      await this.container.item(documentId, documentId).replace(updatedDocument);\n\n      this.logger.info('Document indexed successfully', { documentId });\n\n    } catch (error) {\n      this.logger.error('Document indexing failed', { documentId, error });\n\n      // Update document with indexing error\n      try {\n        const document = await this.getDocumentById(documentId);\n        if (document.success && document.data) {\n          const errorDocument = {\n            ...document.data,\n            searchIndex: {\n              ...document.data.searchIndex,\n              indexingStatus: 'failed' as const,\n              indexingErrors: [error instanceof Error ? error.message : 'Unknown indexing error']\n            },\n            updatedAt: new Date()\n          };\n\n          await this.container.item(documentId, documentId).replace(errorDocument);\n        }\n      } catch (updateError) {\n        this.logger.error('Failed to update indexing error status', updateError);\n      }\n    }\n  }\n\n  private buildDocumentSearchQuery(\n    filters: DocumentFilters,\n    page: number,\n    pageSize: number\n  ): SqlQuerySpec {\n    const conditions: string[] = [];\n    const parameters: any[] = [];\n\n    if (filters.municipalityId) {\n      conditions.push('c.municipalityId = @municipalityId');\n      parameters.push({ name: '@municipalityId', value: filters.municipalityId });\n    }\n\n    if (filters.categoryId) {\n      conditions.push('c.categoryId = @categoryId');\n      parameters.push({ name: '@categoryId', value: filters.categoryId });\n    }\n\n    if (filters.status) {\n      conditions.push('c.status = @status');\n      parameters.push({ name: '@status', value: filters.status });\n    }\n\n    if (filters.search) {\n      conditions.push('(CONTAINS(c.metadata.title, @search) OR CONTAINS(c.originalFilename, @search))');\n      parameters.push({ name: '@search', value: filters.search });\n    }\n\n    if (filters.dateFrom) {\n      conditions.push('c.createdAt >= @dateFrom');\n      parameters.push({ name: '@dateFrom', value: filters.dateFrom });\n    }\n\n    if (filters.dateTo) {\n      conditions.push('c.createdAt <= @dateTo');\n      parameters.push({ name: '@dateTo', value: filters.dateTo });\n    }\n\n    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';\n    const orderBy = this.buildDocumentOrderByClause(filters.sortBy, filters.sortOrder);\n    const offset = (page - 1) * pageSize;\n\n    return {\n      query: `\n        SELECT * FROM c \n        ${whereClause} \n        ${orderBy} \n        OFFSET ${offset} LIMIT ${pageSize}\n      `,\n      parameters\n    };\n  }\n\n  private buildDocumentCountQuery(filters: DocumentFilters): SqlQuerySpec {\n    const conditions: string[] = [];\n    const parameters: any[] = [];\n\n    if (filters.municipalityId) {\n      conditions.push('c.municipalityId = @municipalityId');\n      parameters.push({ name: '@municipalityId', value: filters.municipalityId });\n    }\n\n    if (filters.categoryId) {\n      conditions.push('c.categoryId = @categoryId');\n      parameters.push({ name: '@categoryId', value: filters.categoryId });\n    }\n\n    if (filters.status) {\n      conditions.push('c.status = @status');\n      parameters.push({ name: '@status', value: filters.status });\n    }\n\n    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';\n\n    return {\n      query: `SELECT VALUE COUNT(1) as count FROM c ${whereClause}`,\n      parameters\n    };\n  }\n\n  private buildDocumentOrderByClause(sortBy?: string, sortOrder?: string): string {\n    if (!sortBy) return 'ORDER BY c.createdAt DESC';\n    \n    const order = sortOrder === 'asc' ? 'ASC' : 'DESC';\n    \n    switch (sortBy) {\n      case 'filename':\n        return `ORDER BY c.originalFilename ${order}`;\n      case 'createdAt':\n        return `ORDER BY c.createdAt ${order}`;\n      case 'updatedAt':\n        return `ORDER BY c.updatedAt ${order}`;\n      case 'size':\n        return `ORDER BY c.size ${order}`;\n      default:\n        return 'ORDER BY c.createdAt DESC';\n    }\n  }\n}