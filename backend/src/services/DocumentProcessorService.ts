import { BlobServiceClient, ContainerClient, BlockBlobClient } from '@azure/storage-blob';
import { DefaultAzureCredential } from '@azure/identity';
import * as pdfParse from 'pdf-parse';
import * as mammoth from 'mammoth';
import * as fs from 'fs';
import * as path from 'path';
import { CosmosClient, Container } from '@azure/cosmos';
import { config } from '@/config';
import { 
  Document, 
  DocumentChunk, 
  DocumentProcessingStatus, 
  DocumentType,
  Municipality 
} from '@/models';
import { generateId, sanitizeFilename, formatFileSize } from '@/utils/helpers';
import { logger } from '@/utils/logger';
import { DocumentProcessingError, ValidationError } from '@/utils/errors';
import { OpenAIAssistantService } from './OpenAIAssistantService';
import { RAGSearchService } from './RAGSearchService';

export class DocumentProcessorService {
  private blobServiceClient: BlobServiceClient;
  private cosmosClient: CosmosClient;
  private documentsContainer: Container;
  private chunksContainer: Container;
  private assistantService: OpenAIAssistantService;
  private ragService: RAGSearchService;

  constructor() {
    this.blobServiceClient = new BlobServiceClient(
      `https://${config.azure.blobStorage.accountName}.blob.core.windows.net`,
      new DefaultAzureCredential()
    );

    this.cosmosClient = new CosmosClient({
      endpoint: config.azure.cosmosDb.endpoint,
      key: process.env.AZURE_COSMOS_KEY!
    });

    const database = this.cosmosClient.database(config.azure.cosmosDb.databaseName);
    this.documentsContainer = database.container('documents');
    this.chunksContainer = database.container('document-chunks');

    this.assistantService = new OpenAIAssistantService();
    this.ragService = new RAGSearchService();
  }

  /**
   * Process uploaded document
   */
  async processDocument(
    municipalityId: string,
    file: Express.Multer.File,
    documentType: DocumentType,
    tags?: string[],
    metadata?: Record<string, any>
  ): Promise<Document> {
    let document: Document | null = null;

    try {
      // Validate file
      this.validateFile(file);

      // Create document record
      document = await this.createDocumentRecord(
        municipalityId,
        file,
        documentType,
        tags,
        metadata
      );

      // Upload to blob storage
      const blobUrl = await this.uploadToBlob(document, file);
      
      // Update document with blob URL
      document.blobUrl = blobUrl;
      await this.updateDocumentStatus(document.id, {
        blobUrl,
        processingStatus: DocumentProcessingStatus.PROCESSING
      });

      // Process document content asynchronously
      this.processDocumentAsync(document).catch(error => {
        logger.error('Async document processing failed', error, { documentId: document.id });
      });

      logger.info('Document upload initiated', {
        documentId: document.id,
        filename: file.originalname,
        municipalityId
      });

      return document;

    } catch (error) {
      // Clean up on error
      if (document?.id) {
        await this.markDocumentFailed(document.id, error as Error);
      }
      
      logger.error('Document processing failed', error, {
        filename: file.originalname,
        municipalityId
      });
      
      throw error;
    }
  }

  /**
   * Get document by ID
   */
  async getDocument(documentId: string): Promise<Document> {
    try {
      const { resource } = await this.documentsContainer.item(documentId, documentId).read<Document>();
      
      if (!resource) {
        throw new DocumentProcessingError('Document not found');
      }

      return resource;

    } catch (error) {
      logger.error('Failed to get document', error, { documentId });
      throw error;
    }
  }

  /**
   * List documents for municipality
   */
  async listDocuments(
    municipalityId: string,
    page: number = 1,
    limit: number = 20,
    filters?: {
      documentType?: DocumentType;
      status?: DocumentProcessingStatus;
      tags?: string[];
    }
  ): Promise<{ documents: Document[]; total: number }> {
    try {
      let query = 'SELECT * FROM c WHERE c.municipalityId = @municipalityId';
      const parameters: { name: string; value: any }[] = [
        { name: '@municipalityId', value: municipalityId }
      ];

      if (filters?.documentType) {
        query += ' AND c.documentType = @documentType';
        parameters.push({ name: '@documentType', value: filters.documentType });
      }

      if (filters?.status) {
        query += ' AND c.processingStatus = @status';
        parameters.push({ name: '@status', value: filters.status });
      }

      if (filters?.tags && filters.tags.length > 0) {
        query += ' AND ARRAY_CONTAINS(c.tags, @tag)';
        parameters.push({ name: '@tag', value: filters.tags[0] }); // Simplified for single tag
      }

      query += ' ORDER BY c.uploadedAt DESC';

      // Get documents
      const offset = (page - 1) * limit;
      const itemsQuery = `${query} OFFSET ${offset} LIMIT ${limit}`;
      const countQuery = query.replace('SELECT *', 'SELECT VALUE COUNT(1)');

      const [itemsResult, countResult] = await Promise.all([
        this.documentsContainer.items.query({
          query: itemsQuery,
          parameters
        }).fetchAll(),
        this.documentsContainer.items.query({
          query: countQuery,
          parameters
        }).fetchAll()
      ]);

      return {
        documents: itemsResult.resources as Document[],
        total: countResult.resources[0] || 0
      };

    } catch (error) {
      logger.error('Failed to list documents', error, { municipalityId });
      throw error;
    }
  }

  /**
   * Delete document
   */
  async deleteDocument(documentId: string): Promise<void> {
    try {
      const document = await this.getDocument(documentId);

      // Delete from blob storage
      if (document.blobUrl) {
        try {
          await this.deleteFromBlob(document.blobUrl);
        } catch (error) {
          logger.warn('Failed to delete blob', error, { documentId, blobUrl: document.blobUrl });
        }
      }

      // Delete document chunks
      await this.deleteDocumentChunks(documentId);

      // Delete document record
      await this.documentsContainer.item(documentId, documentId).delete();

      // Remove from search index
      try {
        await this.ragService.deleteDocumentFromIndex(documentId);
      } catch (error) {
        logger.warn('Failed to remove document from search index', error, { documentId });
      }

      logger.info('Document deleted successfully', { documentId });

    } catch (error) {
      logger.error('Failed to delete document', error, { documentId });
      throw error;
    }
  }

  /**
   * Reprocess document
   */
  async reprocessDocument(documentId: string): Promise<Document> {
    try {
      const document = await this.getDocument(documentId);
      
      // Reset processing status
      await this.updateDocumentStatus(documentId, {
        processingStatus: DocumentProcessingStatus.PROCESSING,
        processingError: undefined,
        processedAt: undefined
      });

      // Delete existing chunks
      await this.deleteDocumentChunks(documentId);

      // Reprocess asynchronously
      this.processDocumentAsync(document).catch(error => {
        logger.error('Async document reprocessing failed', error, { documentId });
      });

      logger.info('Document reprocessing initiated', { documentId });

      return await this.getDocument(documentId);

    } catch (error) {
      logger.error('Failed to reprocess document', error, { documentId });
      throw error;
    }
  }

  /**
   * Get processing status
   */
  async getProcessingStatus(documentId: string): Promise<{
    status: DocumentProcessingStatus;
    progress?: number;
    error?: string;
    processedAt?: Date;
  }> {
    try {
      const document = await this.getDocument(documentId);
      
      return {
        status: document.processingStatus,
        error: document.processingError,
        processedAt: document.processedAt
      };

    } catch (error) {
      logger.error('Failed to get processing status', error, { documentId });
      throw error;
    }
  }

  /**
   * Create document record
   */
  private async createDocumentRecord(
    municipalityId: string,
    file: Express.Multer.File,
    documentType: DocumentType,
    tags?: string[],
    metadata?: Record<string, any>
  ): Promise<Document> {
    const now = new Date();
    const filename = sanitizeFilename(file.originalname);

    const document: Document = {
      id: generateId(),
      municipalityId,
      filename,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      blobUrl: '', // Will be set after upload
      processingStatus: DocumentProcessingStatus.PENDING,
      uploadedAt: now,
      updatedAt: now,
      documentType,
      tags: tags || [],
      metadata: metadata || {}
    };

    const { resource } = await this.documentsContainer.items.create(document);
    return resource!;
  }

  /**
   * Upload file to blob storage
   */
  private async uploadToBlob(document: Document, file: Express.Multer.File): Promise<string> {
    try {
      const containerName = `docs-${document.municipalityId}`;
      const blobName = `${document.id}/${document.filename}`;

      // Ensure container exists
      const containerClient = this.blobServiceClient.getContainerClient(containerName);
      await containerClient.createIfNotExists({ access: 'private' });

      // Upload file
      const blockBlobClient = containerClient.getBlockBlobClient(blobName);
      await blockBlobClient.uploadData(file.buffer, {
        blobHTTPHeaders: {
          blobContentType: file.mimetype
        },
        metadata: {
          originalName: file.originalname,
          documentId: document.id,
          municipalityId: document.municipalityId,
          uploadedAt: new Date().toISOString()
        }
      });

      return blockBlobClient.url;

    } catch (error) {
      logger.error('Failed to upload to blob storage', error, { documentId: document.id });
      throw new DocumentProcessingError('Failed to upload document to storage', error);
    }
  }

  /**
   * Process document content asynchronously
   */
  private async processDocumentAsync(document: Document): Promise<void> {
    try {
      // Download content from blob
      const content = await this.downloadFromBlob(document.blobUrl);
      
      // Extract text based on file type
      const extractedText = await this.extractText(content, document.mimeType);
      
      // Create chunks
      const chunks = await this.createChunks(document, extractedText);
      
      // Generate embeddings and store chunks
      await this.storeChunks(chunks);
      
      // Update document status
      await this.updateDocumentStatus(document.id, {
        processingStatus: DocumentProcessingStatus.COMPLETED,
        processedAt: new Date(),
        extractedText: extractedText.substring(0, 5000), // Store first 5k chars
        chunkCount: chunks.length,
        processingError: undefined
      });

      // Add to search index
      await this.ragService.indexDocument(document.id, chunks);

      logger.info('Document processing completed', {
        documentId: document.id,
        chunkCount: chunks.length
      });

    } catch (error) {
      await this.markDocumentFailed(document.id, error as Error);
      throw error;
    }
  }

  /**
   * Extract text from different file types
   */
  private async extractText(content: Buffer, mimeType: string): Promise<string> {
    try {
      switch (mimeType) {
        case 'application/pdf':
          const pdfData = await pdfParse(content);
          return pdfData.text;

        case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        case 'application/msword':
          const docResult = await mammoth.extractRawText({ buffer: content });
          return docResult.value;

        case 'text/plain':
          return content.toString('utf-8');

        case 'text/html':
          // Simple HTML to text conversion (could be enhanced)
          return content.toString('utf-8').replace(/<[^>]*>/g, '').trim();

        default:
          throw new DocumentProcessingError(`Unsupported file type: ${mimeType}`);
      }
    } catch (error) {
      logger.error('Text extraction failed', error, { mimeType });
      throw new DocumentProcessingError('Failed to extract text from document', error);
    }
  }

  /**
   * Create document chunks
   */
  private async createChunks(document: Document, text: string): Promise<DocumentChunk[]> {
    // Get municipality RAG config
    const municipalityResponse = await this.cosmosClient
      .database(config.azure.cosmosDb.databaseName)
      .container('municipalities')
      .item(document.municipalityId, document.municipalityId)
      .read();

    const municipality = municipalityResponse.resource as Municipality;
    if (!municipality) {
      throw new DocumentProcessingError('Municipality not found');
    }

    const chunkSize = municipality.ragConfig.chunkSize;
    const chunkOverlap = municipality.ragConfig.chunkOverlap;

    const chunks: DocumentChunk[] = [];
    const textLength = text.length;
    let chunkIndex = 0;

    for (let i = 0; i < textLength; i += (chunkSize - chunkOverlap)) {
      const end = Math.min(i + chunkSize, textLength);
      const chunkContent = text.substring(i, end).trim();
      
      if (chunkContent.length < 50) continue; // Skip very short chunks

      const chunk: DocumentChunk = {
        id: generateId(),
        documentId: document.id,
        municipalityId: document.municipalityId,
        chunkIndex: chunkIndex++,
        content: chunkContent,
        metadata: {
          documentType: document.documentType,
          filename: document.filename,
          tags: document.tags
        }
      };

      chunks.push(chunk);
    }

    return chunks;
  }

  /**
   * Store chunks with embeddings
   */
  private async storeChunks(chunks: DocumentChunk[]): Promise<void> {
    const batchSize = 25; // Cosmos DB batch limit
    
    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);
      
      // Generate embeddings for batch
      const embeddings = await Promise.all(
        batch.map(chunk => this.assistantService.generateEmbeddings(chunk.content))
      );

      // Add embeddings to chunks
      batch.forEach((chunk, index) => {
        chunk.embedding = embeddings[index];
      });

      // Store batch
      await Promise.all(
        batch.map(chunk => this.chunksContainer.items.create(chunk))
      );
    }
  }

  /**
   * Update document status
   */
  private async updateDocumentStatus(
    documentId: string,
    updates: Partial<Document>
  ): Promise<void> {
    try {
      const { resource: existing } = await this.documentsContainer.item(documentId, documentId).read<Document>();
      
      if (existing) {
        const updated = {
          ...existing,
          ...updates,
          updatedAt: new Date()
        };

        await this.documentsContainer.item(documentId, documentId).replace(updated);
      }

    } catch (error) {
      logger.error('Failed to update document status', error, { documentId, updates });
      throw error;
    }
  }

  /**
   * Mark document as failed
   */
  private async markDocumentFailed(documentId: string, error: Error): Promise<void> {
    try {
      await this.updateDocumentStatus(documentId, {
        processingStatus: DocumentProcessingStatus.FAILED,
        processingError: error.message,
        updatedAt: new Date()
      });

      logger.error('Document marked as failed', error, { documentId });

    } catch (updateError) {
      logger.error('Failed to mark document as failed', updateError, { documentId });
    }
  }

  /**
   * Download content from blob
   */
  private async downloadFromBlob(blobUrl: string): Promise<Buffer> {
    try {
      const url = new URL(blobUrl);
      const pathParts = url.pathname.split('/');
      const containerName = pathParts[1];
      const blobName = pathParts.slice(2).join('/');

      const containerClient = this.blobServiceClient.getContainerClient(containerName);
      const blobClient = containerClient.getBlobClient(blobName);
      
      const downloadResponse = await blobClient.download();
      const chunks: Buffer[] = [];
      
      for await (const chunk of downloadResponse.readableStreamBody!) {
        chunks.push(chunk);
      }
      
      return Buffer.concat(chunks);

    } catch (error) {
      logger.error('Failed to download from blob', error, { blobUrl });
      throw new DocumentProcessingError('Failed to download document content', error);
    }
  }

  /**
   * Delete from blob storage
   */
  private async deleteFromBlob(blobUrl: string): Promise<void> {
    try {
      const url = new URL(blobUrl);
      const pathParts = url.pathname.split('/');
      const containerName = pathParts[1];
      const blobName = pathParts.slice(2).join('/');

      const containerClient = this.blobServiceClient.getContainerClient(containerName);
      const blobClient = containerClient.getBlobClient(blobName);
      
      await blobClient.deleteIfExists();

    } catch (error) {
      logger.error('Failed to delete from blob', error, { blobUrl });
      throw error;
    }
  }

  /**
   * Delete all chunks for a document
   */
  private async deleteDocumentChunks(documentId: string): Promise<void> {
    try {
      const querySpec = {
        query: 'SELECT c.id FROM c WHERE c.documentId = @documentId',
        parameters: [{ name: '@documentId', value: documentId }]
      };

      const { resources: chunks } = await this.chunksContainer.items.query(querySpec).fetchAll();
      
      await Promise.all(
        chunks.map(chunk => 
          this.chunksContainer.item(chunk.id, chunk.id).delete()
        )
      );

      logger.info('Document chunks deleted', { documentId, chunkCount: chunks.length });

    } catch (error) {
      logger.error('Failed to delete document chunks', error, { documentId });
      throw error;
    }
  }

  /**
   * Validate uploaded file
   */
  private validateFile(file: Express.Multer.File): void {
    const allowedMimeTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'text/plain',
      'text/html'
    ];

    const maxFileSize = 50 * 1024 * 1024; // 50MB

    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new ValidationError(`File type ${file.mimetype} is not supported`);
    }

    if (file.size > maxFileSize) {
      throw new ValidationError(`File size ${formatFileSize(file.size)} exceeds maximum allowed size of 50MB`);
    }

    if (file.originalname.length > 255) {
      throw new ValidationError('Filename is too long (maximum 255 characters)');
    }
  }

  /**
   * Get document statistics
   */
  async getDocumentStatistics(municipalityId?: string): Promise<{
    total: number;
    byType: Record<DocumentType, number>;
    byStatus: Record<DocumentProcessingStatus, number>;
    totalSizeBytes: number;
  }> {
    try {
      let baseQuery = 'FROM c';
      const parameters: { name: string; value: any }[] = [];

      if (municipalityId) {
        baseQuery += ' WHERE c.municipalityId = @municipalityId';
        parameters.push({ name: '@municipalityId', value: municipalityId });
      }

      const queries = [
        `SELECT VALUE COUNT(1) ${baseQuery}`,
        `SELECT c.documentType ${baseQuery}`,
        `SELECT c.processingStatus ${baseQuery}`,
        `SELECT VALUE SUM(c.size) ${baseQuery}`
      ];

      const results = await Promise.all(
        queries.map(query =>
          this.documentsContainer.items.query({ query, parameters }).fetchAll()
        )
      );

      const [totalResult, typeResult, statusResult, sizeResult] = results;

      const total = totalResult.resources[0] || 0;
      const totalSizeBytes = sizeResult.resources[0] || 0;

      // Count by type
      const byType: Record<DocumentType, number> = {} as any;
      typeResult.resources.forEach((item: any) => {
        const type = item.documentType;
        byType[type] = (byType[type] || 0) + 1;
      });

      // Count by status
      const byStatus: Record<DocumentProcessingStatus, number> = {} as any;
      statusResult.resources.forEach((item: any) => {
        const status = item.processingStatus;
        byStatus[status] = (byStatus[status] || 0) + 1;
      });

      return {
        total,
        byType,
        byStatus,
        totalSizeBytes
      };

    } catch (error) {
      logger.error('Failed to get document statistics', error, { municipalityId });
      throw error;
    }
  }
}