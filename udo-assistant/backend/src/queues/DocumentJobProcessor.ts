import {
  DocumentMetadata,
  ProcessingJob,
  ProcessingStage,
  ProcessingStatus,
  JobStatus,
  JobType
} from '../types/document.types';
import { DocumentIngestionService } from '../services/processing/DocumentIngestionService';
import { ContentExtractionService } from '../services/processing/ContentExtractionService';
import { DocumentChunkingService } from '../services/processing/DocumentChunkingService';
import { EmbeddingGenerationService } from '../services/processing/EmbeddingGenerationService';
import { IndexingService } from '../services/processing/IndexingService';
import { BlobStorageManager } from '../storage/BlobStorageManager';
import { VectorStoreManager } from '../storage/VectorStoreManager';
import { ProcessingQueue } from './ProcessingQueue';
import { CosmosClient, Container } from '@azure/cosmos';

interface ProcessorConfig {
  azureStorageConnectionString: string;
  cosmosEndpoint: string;
  cosmosKey: string;
  databaseId: string;
  documentIntelligenceEndpoint: string;
  documentIntelligenceKey: string;
  openaiEndpoint: string;
  openaiApiKey: string;
  searchEndpoint: string;
  searchApiKey: string;
  searchIndexName: string;
}

export class DocumentJobProcessor {
  private ingestionService: DocumentIngestionService;
  private extractionService: ContentExtractionService;
  private chunkingService: DocumentChunkingService;
  private embeddingService: EmbeddingGenerationService;
  private indexingService: IndexingService;
  private blobStorageManager: BlobStorageManager;
  private vectorStoreManager: VectorStoreManager;
  private processingQueue: ProcessingQueue;
  private cosmosClient: CosmosClient;
  private documentsContainer: Container;

  constructor(config: ProcessorConfig, processingQueue: ProcessingQueue) {
    this.processingQueue = processingQueue;

    // Initialize all services
    this.ingestionService = new DocumentIngestionService(
      config.azureStorageConnectionString,
      config.cosmosEndpoint,
      config.cosmosKey,
      config.databaseId
    );

    this.extractionService = new ContentExtractionService(
      config.azureStorageConnectionString,
      config.documentIntelligenceEndpoint,
      config.documentIntelligenceKey
    );

    this.chunkingService = new DocumentChunkingService();

    this.embeddingService = new EmbeddingGenerationService(
      config.openaiEndpoint,
      config.openaiApiKey,
      config.cosmosEndpoint,
      config.cosmosKey,
      config.databaseId
    );

    this.indexingService = new IndexingService(
      config.searchEndpoint,
      config.searchApiKey,
      config.searchIndexName
    );

    this.blobStorageManager = new BlobStorageManager(config.azureStorageConnectionString);
    this.vectorStoreManager = new VectorStoreManager(
      config.cosmosEndpoint,
      config.cosmosKey,
      config.databaseId
    );

    this.cosmosClient = new CosmosClient({
      endpoint: config.cosmosEndpoint,
      key: config.cosmosKey
    });
    
    const database = this.cosmosClient.database(config.databaseId);
    this.documentsContainer = database.container('documents');
  }

  async processJob(jobData: any): Promise<void> {
    const { jobId, documentId, municipalityId, jobType } = jobData;
    
    console.log(`Processing job ${jobId} for document ${documentId}`);

    try {
      switch (jobType) {
        case JobType.INITIAL_PROCESSING:
          await this.processNewDocument(documentId);
          break;
        
        case JobType.REPROCESSING:
          await this.reprocessDocument(documentId);
          break;
        
        case JobType.REINDEXING:
          await this.reindexDocument(documentId);
          break;
        
        case JobType.UPDATE_EMBEDDINGS:
          await this.updateDocumentEmbeddings(documentId);
          break;
        
        case JobType.QUALITY_CHECK:
          await this.performQualityCheck(documentId);
          break;
        
        default:
          throw new Error(`Unknown job type: ${jobType}`);
      }

      console.log(`Job ${jobId} completed successfully`);

    } catch (error) {
      console.error(`Job ${jobId} failed:`, error);
      throw error; // Re-throw to let the queue handle retry logic
    }
  }

  private async processNewDocument(documentId: string): Promise<void> {
    // Stage 1: Get document metadata
    await this.updateDocumentStatus(documentId, ProcessingStatus.EXTRACTING, ProcessingStage.EXTRACTION);
    
    const metadata = await this.ingestionService.getDocumentStatus(documentId);
    if (!metadata) {
      throw new Error(`Document ${documentId} not found`);
    }

    console.log(`Processing document: ${metadata.originalFilename}`);

    // Stage 2: Extract content
    await this.processingQueue.updateJobStatus(documentId, JobStatus.RUNNING, 'Extracting content...', 20);
    
    const blobPath = this.generateBlobPath(metadata);
    const extractionResult = await this.extractionService.extractContent(metadata, blobPath);

    if (!extractionResult.success) {
      await this.updateDocumentStatus(documentId, ProcessingStatus.FAILED, ProcessingStage.EXTRACTION);
      throw new Error(`Content extraction failed: ${extractionResult.errors.map(e => e.message).join(', ')}`);
    }

    // Stage 3: Analyze and chunk document
    await this.updateDocumentStatus(documentId, ProcessingStatus.CHUNKING, ProcessingStage.CHUNKING);
    await this.processingQueue.updateJobStatus(documentId, JobStatus.RUNNING, 'Chunking document...', 40);

    const chunks = await this.chunkingService.chunkDocument(
      documentId,
      extractionResult.structuredContent,
      extractionResult.extractedText
    );

    console.log(`Created ${chunks.length} chunks for document ${documentId}`);

    // Stage 4: Generate embeddings
    await this.updateDocumentStatus(documentId, ProcessingStatus.EMBEDDING, ProcessingStage.EMBEDDING);
    await this.processingQueue.updateJobStatus(documentId, JobStatus.RUNNING, 'Generating embeddings...', 60);

    const embeddingResult = await this.embeddingService.generateEmbeddings(chunks);
    
    if (!embeddingResult.success) {
      console.warn(`Embedding generation partially failed for document ${documentId}`);
      // Continue with available embeddings
    }

    // Stage 5: Store vectors
    await this.vectorStoreManager.storeVectors(chunks, embeddingResult.embeddings);

    // Stage 6: Index for search
    await this.updateDocumentStatus(documentId, ProcessingStatus.INDEXING, ProcessingStage.INDEXING);
    await this.processingQueue.updateJobStatus(documentId, JobStatus.RUNNING, 'Indexing for search...', 80);

    await this.indexingService.indexDocumentChunks(chunks, metadata);

    // Stage 7: Final updates
    await this.updateDocumentStatus(documentId, ProcessingStatus.COMPLETED, ProcessingStage.COMPLETION);
    await this.updateDocumentQualityMetrics(documentId, extractionResult.qualityMetrics);
    await this.processingQueue.updateJobStatus(documentId, JobStatus.RUNNING, 'Processing completed', 100);

    console.log(`Document ${documentId} processed successfully with ${chunks.length} chunks`);
  }

  private async reprocessDocument(documentId: string): Promise<void> {
    console.log(`Reprocessing document ${documentId}`);

    // Clean up existing data
    await this.cleanupExistingData(documentId);

    // Process as new document
    await this.processNewDocument(documentId);
  }

  private async reindexDocument(documentId: string): Promise<void> {
    console.log(`Reindexing document ${documentId}`);

    const metadata = await this.ingestionService.getDocumentStatus(documentId);
    if (!metadata) {
      throw new Error(`Document ${documentId} not found`);
    }

    // Get existing chunks from vector store
    const chunks = await this.getDocumentChunks(documentId);
    
    if (chunks.length === 0) {
      throw new Error(`No chunks found for document ${documentId}`);
    }

    // Delete existing search index entries
    await this.indexingService.deleteDocumentChunks(documentId);

    // Reindex chunks
    await this.indexingService.indexDocumentChunks(chunks, metadata);

    console.log(`Document ${documentId} reindexed successfully`);
  }

  private async updateDocumentEmbeddings(documentId: string): Promise<void> {
    console.log(`Updating embeddings for document ${documentId}`);

    // Get existing chunks
    const chunks = await this.getDocumentChunks(documentId);
    
    if (chunks.length === 0) {
      throw new Error(`No chunks found for document ${documentId}`);
    }

    // Regenerate embeddings
    const embeddingResult = await this.embeddingService.updateEmbeddings(chunks);
    
    if (!embeddingResult.success) {
      throw new Error(`Failed to update embeddings: ${embeddingResult.errors.map(e => e.message).join(', ')}`);
    }

    // Update vector store
    await this.vectorStoreManager.storeVectors(chunks, embeddingResult.embeddings);

    console.log(`Embeddings updated for document ${documentId}`);
  }

  private async performQualityCheck(documentId: string): Promise<void> {
    console.log(`Performing quality check for document ${documentId}`);

    const metadata = await this.ingestionService.getDocumentStatus(documentId);
    if (!metadata) {
      throw new Error(`Document ${documentId} not found`);
    }

    // Get document chunks and analyze quality
    const chunks = await this.getDocumentChunks(documentId);
    const qualityMetrics = await this.calculateQualityMetrics(chunks, metadata);

    // Update document with quality scores
    await this.updateDocumentQualityMetrics(documentId, qualityMetrics);

    // If quality is too low, potentially trigger reprocessing
    if (qualityMetrics.textExtractionQuality < 0.7 || qualityMetrics.completeness < 0.8) {
      console.warn(`Low quality detected for document ${documentId}, may need reprocessing`);
    }

    console.log(`Quality check completed for document ${documentId}`);
  }

  private async cleanupExistingData(documentId: string): Promise<void> {
    try {
      await Promise.all([
        // Delete from search index
        this.indexingService.deleteDocumentChunks(documentId),
        // Delete vectors
        this.vectorStoreManager.deleteVectorsByDocument(documentId)
      ]);

      console.log(`Cleaned up existing data for document ${documentId}`);
    } catch (error) {
      console.warn(`Error cleaning up existing data for document ${documentId}:`, error.message);
      // Continue with reprocessing even if cleanup fails
    }
  }

  private async getDocumentChunks(documentId: string): Promise<any[]> {
    // This would retrieve chunks from the vector store or chunk container
    // For now, returning empty array - implement based on your storage strategy
    return [];
  }

  private async updateDocumentStatus(
    documentId: string,
    status: ProcessingStatus,
    stage: ProcessingStage
  ): Promise<void> {
    try {
      const { resource: document } = await this.documentsContainer.item(documentId, documentId).read();
      
      if (document) {
        document.processingStatus = status;
        document.lastModified = new Date();
        
        await this.documentsContainer.item(documentId, documentId).replace(document);
      }

    } catch (error) {
      console.error(`Error updating document status for ${documentId}:`, error);
    }
  }

  private async updateDocumentQualityMetrics(
    documentId: string,
    qualityMetrics: any
  ): Promise<void> {
    try {
      const { resource: document } = await this.documentsContainer.item(documentId, documentId).read();
      
      if (document) {
        document.qualityScore = (
          qualityMetrics.textExtractionQuality +
          qualityMetrics.structurePreservation +
          qualityMetrics.completeness +
          qualityMetrics.consistency +
          qualityMetrics.legalStructureScore
        ) / 5;

        document.completenessScore = qualityMetrics.completeness;
        document.lastModified = new Date();
        
        await this.documentsContainer.item(documentId, documentId).replace(document);
      }

    } catch (error) {
      console.error(`Error updating quality metrics for ${documentId}:`, error);
    }
  }

  private async calculateQualityMetrics(chunks: any[], metadata: DocumentMetadata): Promise<any> {
    // Implement quality calculation based on chunks and metadata
    const totalChunks = chunks.length;
    const averageChunkSize = chunks.reduce((sum, chunk) => sum + chunk.content.length, 0) / totalChunks;
    const chunksWithReferences = chunks.filter(chunk => chunk.metadata.legalReferences.length > 0).length;

    return {
      textExtractionQuality: 0.9, // Would be calculated based on OCR confidence, etc.
      structurePreservation: totalChunks > 0 ? 0.8 : 0.3,
      completeness: averageChunkSize > 100 ? 0.9 : 0.6,
      consistency: 0.8,
      legalStructureScore: chunksWithReferences / totalChunks
    };
  }

  private generateBlobPath(metadata: DocumentMetadata): string {
    const date = metadata.uploadedAt.toISOString().slice(0, 10);
    const extension = metadata.originalFilename.split('.').pop();
    return `${metadata.municipalityId}/${date}/${metadata.id}.${extension}`;
  }

  // Health check and monitoring methods
  async getProcessorStats(): Promise<{
    processedDocuments: number;
    failedDocuments: number;
    averageProcessingTime: number;
    lastProcessedAt?: Date;
  }> {
    try {
      // Get stats from the last 24 hours
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      
      const query = `
        SELECT 
          COUNT(1) as totalJobs,
          c.status,
          AVG(DateTimeDiff('ms', c.startedAt, c.completedAt)) as avgProcessingTime,
          MAX(c.completedAt) as lastProcessedAt
        FROM c 
        WHERE c.createdAt >= @oneDayAgo 
        AND c.type = 'INITIAL_PROCESSING'
        GROUP BY c.status
      `;

      // This would need to be implemented in the processing queue or a separate stats service
      return {
        processedDocuments: 0,
        failedDocuments: 0,
        averageProcessingTime: 0
      };

    } catch (error) {
      console.error('Error getting processor stats:', error);
      return {
        processedDocuments: 0,
        failedDocuments: 0,
        averageProcessingTime: 0
      };
    }
  }

  async healthCheck(): Promise<{
    servicesHealthy: boolean;
    lastError?: string;
    serviceStatus: { [service: string]: boolean };
  }> {
    try {
      const checks = await Promise.all([
        this.blobStorageManager.healthCheck(),
        this.indexingService.healthCheck(),
        this.vectorStoreManager.healthCheck(),
        this.embeddingService.getEmbeddingStats().then(() => ({ status: 'healthy' })).catch(e => ({ status: 'error', error: e.message }))
      ]);

      const serviceStatus = {
        blobStorage: checks[0].containerExists && checks[0].canRead && checks[0].canWrite,
        searchIndex: checks[1].indexExists,
        vectorStore: checks[2].vectorContainerExists && checks[2].chunkContainerExists,
        embeddingService: checks[3].status === 'healthy'
      };

      const servicesHealthy = Object.values(serviceStatus).every(status => status);

      return {
        servicesHealthy,
        serviceStatus,
        lastError: servicesHealthy ? undefined : 'One or more services are unhealthy'
      };

    } catch (error) {
      return {
        servicesHealthy: false,
        serviceStatus: {
          blobStorage: false,
          searchIndex: false,
          vectorStore: false,
          embeddingService: false
        },
        lastError: error.message
      };
    }
  }
}