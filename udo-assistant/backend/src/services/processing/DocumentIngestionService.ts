import { Readable } from 'stream';
import { BlobServiceClient } from '@azure/storage-blob';
import { CosmosClient, Container } from '@azure/cosmos';
import crypto from 'crypto';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import {
  DocumentMetadata,
  ProcessingJob,
  DocumentType,
  DocumentCategory,
  ProcessingStatus,
  JobType,
  JobStatus,
  JobPriority,
  UploadRequest
} from '../../types/document.types';

interface VirusScanResult {
  isClean: boolean;
  threats: string[];
  scanTime: number;
}

interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  extractedMetadata: Partial<DocumentMetadata>;
}

export class DocumentIngestionService {
  private blobService: BlobServiceClient;
  private cosmosClient: CosmosClient;
  private documentsContainer: Container;
  private jobsContainer: Container;
  private readonly containerName = 'documents';
  private readonly maxFileSize = 100 * 1024 * 1024; // 100MB
  private readonly supportedMimeTypes = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'text/html',
    'text/plain',
    'text/xml',
    'application/xml'
  ];

  constructor(
    connectionString: string,
    cosmosEndpoint: string,
    cosmosKey: string,
    databaseId: string
  ) {
    this.blobService = BlobServiceClient.fromConnectionString(connectionString);
    this.cosmosClient = new CosmosClient({ endpoint: cosmosEndpoint, key: cosmosKey });
    
    const database = this.cosmosClient.database(databaseId);
    this.documentsContainer = database.container('documents');
    this.jobsContainer = database.container('processing-jobs');
  }

  async uploadDocuments(request: UploadRequest): Promise<DocumentMetadata[]> {
    const results: DocumentMetadata[] = [];
    const errors: string[] = [];

    for (const file of request.files) {
      try {
        const metadata = await this.uploadSingleDocument(file, request);
        results.push(metadata);
      } catch (error) {
        errors.push(`Failed to upload ${file.name}: ${error.message}`);
      }
    }

    if (errors.length > 0 && results.length === 0) {
      throw new Error(`All uploads failed: ${errors.join(', ')}`);
    }

    return results;
  }

  private async uploadSingleDocument(
    file: File,
    request: UploadRequest
  ): Promise<DocumentMetadata> {
    // Step 1: Validate file
    const validation = await this.validateFile(file);
    if (!validation.isValid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }

    // Step 2: Virus scan
    const scanResult = await this.performVirusScan(file);
    if (!scanResult.isClean) {
      throw new Error(`Security scan failed: ${scanResult.threats.join(', ')}`);
    }

    // Step 3: Check for duplicates
    const fileHash = await this.calculateFileHash(file);
    const existingDoc = await this.findDuplicateDocument(fileHash, request.municipalityId);
    if (existingDoc) {
      throw new Error(`Document already exists: ${existingDoc.originalFilename}`);
    }

    // Step 4: Extract basic metadata
    const basicMetadata = await this.extractBasicMetadata(file);

    // Step 5: Create document metadata
    const documentId = uuidv4();
    const metadata: DocumentMetadata = {
      id: documentId,
      municipalityId: request.municipalityId,
      originalFilename: file.name,
      fileSize: file.size,
      mimeType: file.type,
      hash: fileHash,
      uploadedAt: new Date(),
      uploadedBy: 'system', // TODO: Get from auth context
      tags: request.tags || [],
      category: request.category,
      documentType: this.detectDocumentType(file.name, basicMetadata),
      language: 'en', // TODO: Detect language
      processingStatus: ProcessingStatus.PENDING,
      ...basicMetadata,
      ...request.metadata
    };

    // Step 6: Upload to blob storage
    const blobPath = this.generateBlobPath(metadata);
    await this.uploadToBlob(file, blobPath);

    // Step 7: Save metadata to Cosmos DB
    await this.documentsContainer.items.create(metadata);

    // Step 8: Create processing job
    await this.createProcessingJob(documentId, request.municipalityId);

    return metadata;
  }

  private async validateFile(file: File): Promise<ValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check file size
    if (file.size > this.maxFileSize) {
      errors.push(`File size exceeds maximum allowed size of ${this.maxFileSize / (1024 * 1024)}MB`);
    }

    if (file.size === 0) {
      errors.push('File is empty');
    }

    // Check file type
    if (!this.supportedMimeTypes.includes(file.type)) {
      errors.push(`Unsupported file type: ${file.type}`);
    }

    // Check file extension
    const extension = path.extname(file.name).toLowerCase();
    const expectedMimeTypes = this.getExpectedMimeTypes(extension);
    if (!expectedMimeTypes.includes(file.type)) {
      warnings.push(`File extension ${extension} doesn't match MIME type ${file.type}`);
    }

    // Extract metadata during validation
    const extractedMetadata = await this.extractBasicMetadata(file);

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      extractedMetadata
    };
  }

  private async performVirusScan(file: File): Promise<VirusScanResult> {
    const startTime = Date.now();
    
    // TODO: Integrate with actual virus scanning service
    // For now, perform basic checks
    const threats: string[] = [];
    
    // Check file signatures for known malicious patterns
    const buffer = await file.arrayBuffer();
    const signature = Array.from(new Uint8Array(buffer.slice(0, 10)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    // Basic signature checks (extend with real virus scanning)
    const maliciousSignatures = [
      '4d5a90000300000004000000', // PE executable
    ];

    for (const maliciousSignature of maliciousSignatures) {
      if (signature.startsWith(maliciousSignature)) {
        threats.push('Potential executable content detected');
        break;
      }
    }

    return {
      isClean: threats.length === 0,
      threats,
      scanTime: Date.now() - startTime
    };
  }

  private async calculateFileHash(file: File): Promise<string> {
    const buffer = await file.arrayBuffer();
    return crypto.createHash('sha256').update(Buffer.from(buffer)).digest('hex');
  }

  private async findDuplicateDocument(
    hash: string, 
    municipalityId: string
  ): Promise<DocumentMetadata | null> {
    const query = `SELECT * FROM c WHERE c.hash = @hash AND c.municipalityId = @municipalityId`;
    const { resources } = await this.documentsContainer.items.query({
      query,
      parameters: [
        { name: '@hash', value: hash },
        { name: '@municipalityId', value: municipalityId }
      ]
    }).fetchAll();

    return resources.length > 0 ? resources[0] : null;
  }

  private async extractBasicMetadata(file: File): Promise<Partial<DocumentMetadata>> {
    const metadata: Partial<DocumentMetadata> = {};

    // Extract creation date from file
    if (file.lastModified) {
      metadata.lastModified = new Date(file.lastModified);
    }

    // Try to extract title from filename
    const nameWithoutExt = path.parse(file.name).name;
    metadata.title = this.cleanTitle(nameWithoutExt);

    // TODO: Extract more metadata based on file type
    // - For PDFs: title, author, creation date from PDF metadata
    // - For Word docs: document properties
    // - For HTML: title tag, meta tags

    return metadata;
  }

  private detectDocumentType(filename: string, metadata: Partial<DocumentMetadata>): DocumentType {
    const lowerName = filename.toLowerCase();
    const title = (metadata.title || '').toLowerCase();

    if (lowerName.includes('udo') || title.includes('unified development')) {
      return DocumentType.UDO;
    }
    
    if (lowerName.includes('design') && lowerName.includes('manual')) {
      return DocumentType.DESIGN_MANUAL;
    }

    if (lowerName.includes('ordinance')) {
      return DocumentType.ORDINANCE;
    }

    if (lowerName.includes('regulation')) {
      return DocumentType.REGULATION;
    }

    if (lowerName.includes('policy')) {
      return DocumentType.POLICY;
    }

    if (lowerName.includes('procedure')) {
      return DocumentType.PROCEDURE;
    }

    if (lowerName.includes('form') || lowerName.includes('application')) {
      return DocumentType.FORM;
    }

    return DocumentType.OTHER;
  }

  private generateBlobPath(metadata: DocumentMetadata): string {
    const date = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    const extension = path.extname(metadata.originalFilename);
    return `${metadata.municipalityId}/${date}/${metadata.id}${extension}`;
  }

  private async uploadToBlob(file: File, blobPath: string): Promise<void> {
    const containerClient = this.blobService.getContainerClient(this.containerName);
    
    // Ensure container exists
    await containerClient.createIfNotExists({
      access: 'private'
    });

    const blockBlobClient = containerClient.getBlockBlobClient(blobPath);
    
    // Convert File to Buffer
    const buffer = Buffer.from(await file.arrayBuffer());
    const stream = Readable.from(buffer);

    await blockBlobClient.uploadStream(stream, buffer.length, undefined, {
      blobHTTPHeaders: {
        blobContentType: file.type
      },
      metadata: {
        originalName: file.name,
        uploadedAt: new Date().toISOString()
      }
    });
  }

  private async createProcessingJob(
    documentId: string, 
    municipalityId: string
  ): Promise<void> {
    const job: ProcessingJob = {
      id: uuidv4(),
      documentId,
      municipalityId,
      type: JobType.INITIAL_PROCESSING,
      status: JobStatus.QUEUED,
      priority: JobPriority.NORMAL,
      createdAt: new Date(),
      progress: 0,
      currentStage: null,
      retryCount: 0,
      maxRetries: 3,
      metadata: {}
    };

    await this.jobsContainer.items.create(job);
  }

  private getExpectedMimeTypes(extension: string): string[] {
    const mimeTypeMap: { [key: string]: string[] } = {
      '.pdf': ['application/pdf'],
      '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      '.doc': ['application/msword'],
      '.html': ['text/html'],
      '.htm': ['text/html'],
      '.txt': ['text/plain'],
      '.xml': ['text/xml', 'application/xml']
    };

    return mimeTypeMap[extension] || [];
  }

  private cleanTitle(title: string): string {
    return title
      .replace(/[_-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  }

  async getDocumentStatus(documentId: string): Promise<DocumentMetadata | null> {
    try {
      const { resource } = await this.documentsContainer.item(documentId, documentId).read();
      return resource || null;
    } catch (error) {
      if (error.code === 404) {
        return null;
      }
      throw error;
    }
  }

  async deleteDocument(documentId: string): Promise<void> {
    // Get document metadata first
    const document = await this.getDocumentStatus(documentId);
    if (!document) {
      throw new Error('Document not found');
    }

    // Delete from blob storage
    const blobPath = this.generateBlobPath(document);
    const containerClient = this.blobService.getContainerClient(this.containerName);
    const blockBlobClient = containerClient.getBlockBlobClient(blobPath);
    await blockBlobClient.deleteIfExists();

    // Delete from Cosmos DB
    await this.documentsContainer.item(documentId, documentId).delete();

    // Cancel any pending processing jobs
    await this.cancelProcessingJobs(documentId);
  }

  private async cancelProcessingJobs(documentId: string): Promise<void> {
    const query = `SELECT * FROM c WHERE c.documentId = @documentId AND c.status IN ('QUEUED', 'RUNNING')`;
    const { resources } = await this.jobsContainer.items.query({
      query,
      parameters: [{ name: '@documentId', value: documentId }]
    }).fetchAll();

    for (const job of resources) {
      job.status = JobStatus.CANCELLED;
      await this.jobsContainer.item(job.id, job.id).replace(job);
    }
  }

  async getDocumentsByMunicipality(
    municipalityId: string,
    skip: number = 0,
    take: number = 50
  ): Promise<DocumentMetadata[]> {
    const query = `
      SELECT * FROM c 
      WHERE c.municipalityId = @municipalityId 
      ORDER BY c.uploadedAt DESC 
      OFFSET @skip LIMIT @take
    `;
    
    const { resources } = await this.documentsContainer.items.query({
      query,
      parameters: [
        { name: '@municipalityId', value: municipalityId },
        { name: '@skip', value: skip },
        { name: '@take', value: take }
      ]
    }).fetchAll();

    return resources;
  }
}