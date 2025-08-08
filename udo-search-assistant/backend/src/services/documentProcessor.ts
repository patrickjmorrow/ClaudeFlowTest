import { BlobServiceClient } from '@azure/storage-blob';
import { logger } from '@/utils/logger';
import { DocumentProcessingResult, DocumentMetadata, DocumentChunk, UploadedFile } from '@/types';
import openaiService from './openaiService';
import path from 'path';

class DocumentProcessor {
  private blobServiceClient: BlobServiceClient;
  private containerName: string;
  private static instance: DocumentProcessor;

  private constructor() {
    const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
    if (!connectionString) {
      throw new Error('Azure Storage connection string is required');
    }

    this.blobServiceClient = BlobServiceClient.fromConnectionString(connectionString);
    this.containerName = process.env.AZURE_STORAGE_CONTAINER_NAME || 'documents';
  }

  static getInstance(): DocumentProcessor {
    if (!DocumentProcessor.instance) {
      DocumentProcessor.instance = new DocumentProcessor();
    }
    return DocumentProcessor.instance;
  }

  /**
   * Initialize Azure Blob Storage container
   */
  async initializeContainer(): Promise<void> {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      await containerClient.createIfNotExists({
        access: 'blob'
      });
      
      logger.info('Azure Blob Storage container initialized', { containerName: this.containerName });
    } catch (error) {
      logger.error('Failed to initialize Azure Blob Storage container', error);
      throw error;
    }
  }

  /**
   * Upload file to Azure Blob Storage
   */
  async uploadFile(
    file: UploadedFile,
    municipalityId: string,
    uploadedBy: string
  ): Promise<{
    filename: string;
    blobUrl: string;
    contentType: string;
    size: number;
  }> {
    try {
      // Generate unique filename
      const timestamp = Date.now();
      const randomSuffix = Math.random().toString(36).substring(2, 8);
      const fileExtension = path.extname(file.originalname);
      const filename = `${municipalityId}/${timestamp}_${randomSuffix}${fileExtension}`;

      logger.debug('Uploading file to Azure Blob Storage', {
        originalName: file.originalname,
        filename,
        size: file.size,
        contentType: file.mimetype
      });

      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      const blobClient = containerClient.getBlockBlobClient(filename);

      // Upload file with metadata
      await blobClient.uploadData(file.buffer, {
        blobHTTPHeaders: {
          blobContentType: file.mimetype
        },
        metadata: {
          originalName: file.originalname,
          municipalityId,
          uploadedBy,
          uploadTimestamp: timestamp.toString()
        }
      });

      const blobUrl = blobClient.url;

      logger.info('File uploaded successfully', {
        filename,
        blobUrl,
        size: file.size
      });

      return {
        filename,
        blobUrl,
        contentType: file.mimetype,
        size: file.size
      };
    } catch (error) {
      logger.error('Failed to upload file', error, {
        originalName: file.originalname,
        size: file.size
      });
      throw error;
    }
  }

  /**
   * Download file from Azure Blob Storage
   */
  async downloadFile(filename: string): Promise<Buffer> {
    try {
      logger.debug('Downloading file from Azure Blob Storage', { filename });

      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      const blobClient = containerClient.getBlobClient(filename);

      const downloadResponse = await blobClient.download();
      
      if (!downloadResponse.readableStreamBody) {
        throw new Error('Failed to download file - no stream body');
      }

      const chunks: Buffer[] = [];
      for await (const chunk of downloadResponse.readableStreamBody) {
        chunks.push(chunk);
      }

      const buffer = Buffer.concat(chunks);
      
      logger.debug('File downloaded successfully', {
        filename,
        size: buffer.length
      });

      return buffer;
    } catch (error) {
      logger.error('Failed to download file', error, { filename });
      throw error;
    }
  }

  /**
   * Delete file from Azure Blob Storage
   */
  async deleteFile(filename: string): Promise<void> {
    try {
      logger.debug('Deleting file from Azure Blob Storage', { filename });

      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      const blobClient = containerClient.getBlobClient(filename);

      await blobClient.deleteIfExists();
      
      logger.info('File deleted successfully', { filename });
    } catch (error) {
      logger.error('Failed to delete file', error, { filename });
      throw error;
    }
  }

  /**
   * Extract text from different file types
   */
  async extractText(fileBuffer: Buffer, contentType: string, filename: string): Promise<string> {
    try {
      logger.debug('Extracting text from file', {
        contentType,
        filename,
        size: fileBuffer.length
      });

      let extractedText = '';

      switch (contentType) {
        case 'text/plain':
          extractedText = fileBuffer.toString('utf-8');
          break;
        
        case 'text/html':
          extractedText = this.extractTextFromHtml(fileBuffer.toString('utf-8'));
          break;
        
        case 'application/pdf':
          extractedText = await this.extractTextFromPdf(fileBuffer);
          break;
        
        case 'application/msword':
        case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
          extractedText = await this.extractTextFromWord(fileBuffer, contentType);
          break;
        
        default:
          throw new Error(`Unsupported file type: ${contentType}`);
      }

      logger.info('Text extraction completed', {
        filename,
        contentType,
        extractedLength: extractedText.length
      });

      return extractedText;
    } catch (error) {
      logger.error('Text extraction failed', error, {
        filename,
        contentType
      });
      throw error;
    }
  }

  /**
   * Extract text from HTML content
   */
  private extractTextFromHtml(html: string): string {
    // Simple HTML text extraction - remove tags and decode entities
    return html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Extract text from PDF files
   */
  private async extractTextFromPdf(buffer: Buffer): Promise<string> {
    // For now, return a placeholder
    // In a real implementation, you would use a PDF parsing library
    // like pdf-parse, pdf2pic with OCR, or Azure Document Intelligence
    
    logger.warn('PDF text extraction not yet implemented - using placeholder');
    return 'PDF content extraction would be implemented here using Azure Document Intelligence or pdf-parse library';
  }

  /**
   * Extract text from Word documents
   */
  private async extractTextFromWord(buffer: Buffer, contentType: string): Promise<string> {
    // For now, return a placeholder
    // In a real implementation, you would use libraries like mammoth.js for .docx
    // or textract for various document formats
    
    logger.warn('Word document text extraction not yet implemented - using placeholder');
    return 'Word document content extraction would be implemented here using mammoth.js or similar library';
  }

  /**
   * Process document completely
   */
  async processDocument(
    file: UploadedFile,
    municipalityId: string,
    uploadedBy: string,
    providedMetadata?: Partial<DocumentMetadata>
  ): Promise<DocumentProcessingResult> {
    try {
      logger.info('Starting document processing', {
        originalName: file.originalname,
        contentType: file.mimetype,
        size: file.size,
        municipalityId
      });

      // Step 1: Extract text content
      const extractedText = await this.extractText(file.buffer, file.mimetype, file.originalname);
      
      if (!extractedText || extractedText.length < 10) {
        throw new Error('Failed to extract meaningful text from document');
      }

      // Step 2: Analyze document with AI
      const aiAnalysis = await openaiService.analyzeDocument(extractedText);
      
      // Step 3: Create document chunks
      const chunks = openaiService.createDocumentChunks(extractedText);
      
      // Step 4: Generate embeddings for chunks
      const chunksWithEmbeddings: DocumentChunk[] = [];
      
      for (const chunk of chunks) {
        try {
          const embedding = await openaiService.generateEmbedding(chunk.content);
          chunksWithEmbeddings.push({
            ...chunk,
            embedding
          });
        } catch (embeddingError) {
          logger.warn('Failed to generate embedding for chunk', embeddingError, {
            chunkId: chunk.id
          });
          // Add chunk without embedding
          chunksWithEmbeddings.push(chunk);
        }
      }

      // Step 5: Combine metadata
      const metadata: DocumentMetadata = {
        title: aiAnalysis.title || providedMetadata?.title || file.originalname,
        author: providedMetadata?.author,
        subject: providedMetadata?.subject,
        keywords: [
          ...(aiAnalysis.keywords || []),
          ...(providedMetadata?.keywords || [])
        ],
        category: aiAnalysis.category || providedMetadata?.category,
        tags: providedMetadata?.tags || [],
        pageCount: this.estimatePageCount(extractedText),
        language: this.detectLanguage(extractedText)
      };

      logger.info('Document processing completed successfully', {
        filename: file.originalname,
        extractedTextLength: extractedText.length,
        chunkCount: chunksWithEmbeddings.length,
        hasTitle: !!metadata.title,
        keywordCount: metadata.keywords?.length || 0
      });

      return {
        success: true,
        extractedText,
        metadata,
        chunks: chunksWithEmbeddings
      };
    } catch (error) {
      logger.error('Document processing failed', error, {
        filename: file.originalname,
        contentType: file.mimetype,
        municipalityId
      });

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error during processing'
      };
    }
  }

  /**
   * Estimate page count based on text length
   */
  private estimatePageCount(text: string): number {
    // Rough estimation: ~500 words per page, ~5 characters per word
    const estimatedWords = text.length / 5;
    return Math.max(1, Math.ceil(estimatedWords / 500));
  }

  /**
   * Simple language detection
   */
  private detectLanguage(text: string): string {
    // Very basic language detection
    const sample = text.substring(0, 1000).toLowerCase();
    
    // Common English words
    const englishWords = ['the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by'];
    const englishCount = englishWords.reduce((count, word) => {
      return count + (sample.match(new RegExp(`\\b${word}\\b`, 'g')) || []).length;
    }, 0);
    
    // Common French words
    const frenchWords = ['le', 'la', 'les', 'et', 'ou', 'mais', 'dans', 'sur', 'pour', 'de', 'avec', 'par'];
    const frenchCount = frenchWords.reduce((count, word) => {
      return count + (sample.match(new RegExp(`\\b${word}\\b`, 'g')) || []).length;
    }, 0);
    
    if (englishCount > frenchCount) {
      return 'en';
    } else if (frenchCount > englishCount) {
      return 'fr';
    }
    
    return 'unknown';
  }

  /**
   * Get file information without downloading
   */
  async getFileInfo(filename: string): Promise<{
    size: number;
    contentType: string;
    lastModified: Date;
    metadata?: Record<string, string>;
  }> {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      const blobClient = containerClient.getBlobClient(filename);
      
      const properties = await blobClient.getProperties();
      
      return {
        size: properties.contentLength || 0,
        contentType: properties.contentType || 'application/octet-stream',
        lastModified: properties.lastModified || new Date(),
        metadata: properties.metadata
      };
    } catch (error) {
      logger.error('Failed to get file info', error, { filename });
      throw error;
    }
  }

  /**
   * Generate signed URL for file access
   */
  async generateSignedUrl(filename: string, expiresInHours: number = 1): Promise<string> {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      const blobClient = containerClient.getBlobClient(filename);
      
      const expiresOn = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
      
      const sasUrl = await blobClient.generateSasUrl({
        permissions: 'r',
        expiresOn
      });
      
      logger.debug('Generated signed URL', {
        filename,
        expiresOn,
        expiresInHours
      });
      
      return sasUrl;
    } catch (error) {
      logger.error('Failed to generate signed URL', error, { filename });
      throw error;
    }
  }
}

export default DocumentProcessor.getInstance();
