import { OpenAI } from '@azure/openai';
import { CosmosClient, Container } from '@azure/cosmos';
import { 
  DocumentChunk, 
  EmbeddingData,
  ProcessingError,
  ErrorType,
  ErrorSeverity
} from '../../types/document.types';

interface EmbeddingConfig {
  modelName: string;
  maxTokensPerChunk: number;
  batchSize: number;
  maxRetries: number;
  dimensions: number;
}

interface EmbeddingBatch {
  chunks: DocumentChunk[];
  totalTokens: number;
}

interface EmbeddingResult {
  success: boolean;
  embeddings: EmbeddingData[];
  errors: ProcessingError[];
  tokenUsage: number;
}

export class EmbeddingGenerationService {
  private openaiClient: OpenAI;
  private cosmosClient: CosmosClient;
  private embeddingsContainer: Container;
  
  private readonly config: EmbeddingConfig = {
    modelName: 'text-embedding-ada-002', // or text-embedding-3-large for better performance
    maxTokensPerChunk: 8000,
    batchSize: 100, // Process 100 chunks per batch
    maxRetries: 3,
    dimensions: 1536 // ada-002 dimensions
  };

  constructor(
    openaiEndpoint: string,
    openaiApiKey: string,
    cosmosEndpoint: string,
    cosmosKey: string,
    databaseId: string,
    embeddingConfig?: Partial<EmbeddingConfig>
  ) {
    this.openaiClient = new OpenAI({
      apiKey: openaiApiKey,
      baseURL: openaiEndpoint
    });

    this.cosmosClient = new CosmosClient({ 
      endpoint: cosmosEndpoint, 
      key: cosmosKey 
    });
    
    const database = this.cosmosClient.database(databaseId);
    this.embeddingsContainer = database.container('embeddings');

    if (embeddingConfig) {
      this.config = { ...this.config, ...embeddingConfig };
    }
  }

  async generateEmbeddings(chunks: DocumentChunk[]): Promise<EmbeddingResult> {
    const startTime = Date.now();
    const errors: ProcessingError[] = [];
    const embeddings: EmbeddingData[] = [];
    let totalTokenUsage = 0;

    try {
      // Step 1: Prepare chunks for embedding
      const preparedChunks = await this.prepareChunksForEmbedding(chunks);
      
      // Step 2: Create batches for efficient processing
      const batches = this.createEmbeddingBatches(preparedChunks);
      
      // Step 3: Process batches with concurrency control
      const batchResults = await this.processBatchesConcurrently(batches, 3); // Max 3 concurrent batches
      
      // Step 4: Collect results
      for (const batchResult of batchResults) {
        embeddings.push(...batchResult.embeddings);
        errors.push(...batchResult.errors);
        totalTokenUsage += batchResult.tokenUsage;
      }

      // Step 5: Store embeddings in vector database
      await this.storeEmbeddings(embeddings);

      console.log(`Generated ${embeddings.length} embeddings in ${Date.now() - startTime}ms`);
      console.log(`Token usage: ${totalTokenUsage}`);

      return {
        success: errors.length === 0,
        embeddings,
        errors,
        tokenUsage: totalTokenUsage
      };

    } catch (error) {
      errors.push({
        stage: 'EMBEDDING',
        type: ErrorType.EMBEDDING_ERROR,
        message: error.message,
        severity: ErrorSeverity.HIGH,
        timestamp: new Date(),
        recoverable: true,
        context: { chunkCount: chunks.length }
      });

      return {
        success: false,
        embeddings,
        errors,
        tokenUsage: totalTokenUsage
      };
    }
  }

  private async prepareChunksForEmbedding(chunks: DocumentChunk[]): Promise<DocumentChunk[]> {
    const preparedChunks: DocumentChunk[] = [];

    for (const chunk of chunks) {
      // Clean and optimize content for embedding
      const cleanedContent = this.cleanContentForEmbedding(chunk.content);
      
      // Check token count
      const tokenCount = this.estimateTokenCount(cleanedContent);
      
      if (tokenCount > this.config.maxTokensPerChunk) {
        // Split large chunks
        const splitChunks = await this.splitLargeChunk(chunk, cleanedContent);
        preparedChunks.push(...splitChunks);
      } else if (tokenCount > 10) { // Skip very small chunks
        preparedChunks.push({
          ...chunk,
          content: cleanedContent
        });
      }
    }

    return preparedChunks;
  }

  private cleanContentForEmbedding(content: string): string {
    return content
      // Remove excessive whitespace
      .replace(/\s+/g, ' ')
      // Remove special formatting characters
      .replace(/[\x00-\x1F\x7F]/g, '')
      // Trim
      .trim();
  }

  private estimateTokenCount(text: string): number {
    // Rough estimation: ~4 characters per token
    return Math.ceil(text.length / 4);
  }

  private async splitLargeChunk(chunk: DocumentChunk, content: string): Promise<DocumentChunk[]> {
    const maxLength = this.config.maxTokensPerChunk * 4; // Convert tokens to characters
    const chunks: DocumentChunk[] = [];
    
    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 0);
    let currentChunk = '';
    let chunkIndex = 0;

    for (const sentence of sentences) {
      if (currentChunk.length + sentence.length > maxLength && currentChunk.length > 0) {
        chunks.push({
          ...chunk,
          id: `${chunk.id}-${chunkIndex}`,
          content: currentChunk.trim(),
          metadata: {
            ...chunk.metadata,
            chunkIndex,
            totalChunks: -1, // Will be updated after all chunks are created
          }
        });
        
        currentChunk = sentence;
        chunkIndex++;
      } else {
        currentChunk += (currentChunk ? '. ' : '') + sentence;
      }
    }

    // Add final chunk
    if (currentChunk.trim().length > 0) {
      chunks.push({
        ...chunk,
        id: `${chunk.id}-${chunkIndex}`,
        content: currentChunk.trim(),
        metadata: {
          ...chunk.metadata,
          chunkIndex,
          totalChunks: -1,
        }
      });
    }

    // Update total chunk count
    chunks.forEach(c => c.metadata.totalChunks = chunks.length);

    return chunks;
  }

  private createEmbeddingBatches(chunks: DocumentChunk[]): EmbeddingBatch[] {
    const batches: EmbeddingBatch[] = [];
    let currentBatch: DocumentChunk[] = [];
    let currentTokenCount = 0;

    for (const chunk of chunks) {
      const tokenCount = this.estimateTokenCount(chunk.content);
      
      if (currentBatch.length >= this.config.batchSize || 
          (currentTokenCount + tokenCount > 100000 && currentBatch.length > 0)) {
        // Finalize current batch
        batches.push({
          chunks: [...currentBatch],
          totalTokens: currentTokenCount
        });
        
        currentBatch = [chunk];
        currentTokenCount = tokenCount;
      } else {
        currentBatch.push(chunk);
        currentTokenCount += tokenCount;
      }
    }

    // Add final batch
    if (currentBatch.length > 0) {
      batches.push({
        chunks: currentBatch,
        totalTokens: currentTokenCount
      });
    }

    return batches;
  }

  private async processBatchesConcurrently(
    batches: EmbeddingBatch[], 
    maxConcurrency: number
  ): Promise<EmbeddingResult[]> {
    const results: EmbeddingResult[] = [];
    
    // Process batches in groups to control concurrency
    for (let i = 0; i < batches.length; i += maxConcurrency) {
      const batchGroup = batches.slice(i, i + maxConcurrency);
      
      const batchPromises = batchGroup.map(batch => 
        this.processSingleBatch(batch)
      );
      
      const batchResults = await Promise.allSettled(batchPromises);
      
      for (const result of batchResults) {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          results.push({
            success: false,
            embeddings: [],
            errors: [{
              stage: 'EMBEDDING',
              type: ErrorType.EMBEDDING_ERROR,
              message: result.reason.message,
              severity: ErrorSeverity.HIGH,
              timestamp: new Date(),
              recoverable: true
            }],
            tokenUsage: 0
          });
        }
      }
    }

    return results;
  }

  private async processSingleBatch(batch: EmbeddingBatch): Promise<EmbeddingResult> {
    const errors: ProcessingError[] = [];
    const embeddings: EmbeddingData[] = [];
    
    try {
      // Prepare input texts
      const inputTexts = batch.chunks.map(chunk => 
        this.enhanceContentForEmbedding(chunk)
      );

      // Generate embeddings
      const response = await this.openaiClient.embeddings.create({
        model: this.config.modelName,
        input: inputTexts,
      });

      // Process response
      for (let i = 0; i < response.data.length; i++) {
        const embeddingVector = response.data[i].embedding;
        const chunk = batch.chunks[i];

        embeddings.push({
          chunkId: chunk.id,
          vector: embeddingVector,
          model: this.config.modelName,
          createdAt: new Date(),
          dimensions: embeddingVector.length
        });

        // Update chunk with embedding
        chunk.embeddingVector = embeddingVector;
      }

      return {
        success: true,
        embeddings,
        errors,
        tokenUsage: response.usage.total_tokens
      };

    } catch (error) {
      // Handle rate limiting
      if (error.status === 429) {
        console.log('Rate limited, waiting before retry...');
        await this.delay(5000); // Wait 5 seconds
        return await this.processSingleBatchWithRetry(batch, 1);
      }

      errors.push({
        stage: 'EMBEDDING',
        type: ErrorType.EMBEDDING_ERROR,
        message: error.message,
        severity: ErrorSeverity.MEDIUM,
        timestamp: new Date(),
        recoverable: true,
        context: { batchSize: batch.chunks.length }
      });

      return {
        success: false,
        embeddings,
        errors,
        tokenUsage: 0
      };
    }
  }

  private async processSingleBatchWithRetry(
    batch: EmbeddingBatch, 
    retryCount: number
  ): Promise<EmbeddingResult> {
    if (retryCount > this.config.maxRetries) {
      return {
        success: false,
        embeddings: [],
        errors: [{
          stage: 'EMBEDDING',
          type: ErrorType.EMBEDDING_ERROR,
          message: 'Max retries exceeded',
          severity: ErrorSeverity.HIGH,
          timestamp: new Date(),
          recoverable: false
        }],
        tokenUsage: 0
      };
    }

    try {
      return await this.processSingleBatch(batch);
    } catch (error) {
      console.log(`Retry ${retryCount}/${this.config.maxRetries} failed:`, error.message);
      await this.delay(Math.pow(2, retryCount) * 1000); // Exponential backoff
      return await this.processSingleBatchWithRetry(batch, retryCount + 1);
    }
  }

  private enhanceContentForEmbedding(chunk: DocumentChunk): string {
    let enhancedContent = chunk.content;

    // Add context information to improve embedding quality
    const contextInfo = [];

    // Add section context
    if (chunk.metadata.sectionTitle) {
      contextInfo.push(`Section: ${chunk.metadata.sectionTitle}`);
    }

    // Add document type context
    if (chunk.type) {
      contextInfo.push(`Type: ${chunk.type}`);
    }

    // Add legal references context
    if (chunk.metadata.legalReferences.length > 0) {
      contextInfo.push(`References: ${chunk.metadata.legalReferences.join(', ')}`);
    }

    // Combine context with content
    if (contextInfo.length > 0) {
      enhancedContent = `${contextInfo.join(' | ')}\n\n${enhancedContent}`;
    }

    return enhancedContent;
  }

  private async storeEmbeddings(embeddings: EmbeddingData[]): Promise<void> {
    // Store embeddings in Cosmos DB for metadata and backup
    const batchSize = 25; // Cosmos DB batch limit
    
    for (let i = 0; i < embeddings.length; i += batchSize) {
      const batch = embeddings.slice(i, i + batchSize);
      
      const operations = batch.map(embedding => ({
        operationType: 'Upsert',
        resourceBody: {
          id: embedding.chunkId,
          chunkId: embedding.chunkId,
          model: embedding.model,
          dimensions: embedding.dimensions,
          createdAt: embedding.createdAt,
          // Store vector as base64 to reduce storage size
          vectorB64: Buffer.from(new Float32Array(embedding.vector).buffer).toString('base64')
        }
      }));

      try {
        await this.embeddingsContainer.items.bulk(operations);
      } catch (error) {
        console.error('Error storing embedding batch:', error);
        // Continue with other batches
      }
    }
  }

  async getEmbedding(chunkId: string): Promise<EmbeddingData | null> {
    try {
      const { resource } = await this.embeddingsContainer.item(chunkId, chunkId).read();
      
      if (resource) {
        // Reconstruct vector from base64
        const vectorBuffer = Buffer.from(resource.vectorB64, 'base64');
        const vector = Array.from(new Float32Array(vectorBuffer.buffer));

        return {
          chunkId: resource.chunkId,
          vector,
          model: resource.model,
          createdAt: new Date(resource.createdAt),
          dimensions: resource.dimensions
        };
      }

      return null;
    } catch (error) {
      console.error('Error retrieving embedding:', error);
      return null;
    }
  }

  async deleteEmbeddings(chunkIds: string[]): Promise<void> {
    const batchSize = 25;
    
    for (let i = 0; i < chunkIds.length; i += batchSize) {
      const batch = chunkIds.slice(i, i + batchSize);
      
      const operations = batch.map(chunkId => ({
        operationType: 'Delete',
        id: chunkId,
        partitionKey: chunkId
      }));

      try {
        await this.embeddingsContainer.items.bulk(operations);
      } catch (error) {
        console.error('Error deleting embedding batch:', error);
      }
    }
  }

  async updateEmbeddings(chunks: DocumentChunk[]): Promise<EmbeddingResult> {
    // Delete existing embeddings
    const chunkIds = chunks.map(c => c.id);
    await this.deleteEmbeddings(chunkIds);

    // Generate new embeddings
    return await this.generateEmbeddings(chunks);
  }

  async calculateSimilarity(vector1: number[], vector2: number[]): Promise<number> {
    if (vector1.length !== vector2.length) {
      throw new Error('Vectors must have the same dimensions');
    }

    // Calculate cosine similarity
    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;

    for (let i = 0; i < vector1.length; i++) {
      dotProduct += vector1[i] * vector2[i];
      norm1 += vector1[i] * vector1[i];
      norm2 += vector2[i] * vector2[i];
    }

    return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
  }

  async findSimilarChunks(
    queryVector: number[],
    threshold: number = 0.8,
    limit: number = 10
  ): Promise<{ chunkId: string; similarity: number }[]> {
    // This would typically use a vector database like Pinecone, Weaviate, or Azure Cognitive Search
    // For now, we'll implement a simple similarity search using Cosmos DB

    const query = `SELECT c.chunkId, c.vectorB64 FROM c`;
    const { resources } = await this.embeddingsContainer.items.query(query).fetchAll();

    const similarities: { chunkId: string; similarity: number }[] = [];

    for (const resource of resources) {
      try {
        const vectorBuffer = Buffer.from(resource.vectorB64, 'base64');
        const vector = Array.from(new Float32Array(vectorBuffer.buffer));
        
        const similarity = await this.calculateSimilarity(queryVector, vector);
        
        if (similarity >= threshold) {
          similarities.push({
            chunkId: resource.chunkId,
            similarity
          });
        }
      } catch (error) {
        console.error(`Error processing embedding for chunk ${resource.chunkId}:`, error);
      }
    }

    return similarities
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, limit);
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Health check and monitoring methods
  async getEmbeddingStats(): Promise<{
    totalEmbeddings: number;
    modelDistribution: { [model: string]: number };
    averageDimensions: number;
  }> {
    const query = `
      SELECT 
        COUNT(1) as totalEmbeddings,
        c.model,
        c.dimensions
      FROM c
    `;
    
    const { resources } = await this.embeddingsContainer.items.query(query).fetchAll();
    
    const stats = {
      totalEmbeddings: 0,
      modelDistribution: {} as { [model: string]: number },
      averageDimensions: 0
    };

    let totalDimensions = 0;
    
    for (const resource of resources) {
      stats.totalEmbeddings++;
      
      const model = resource.model || 'unknown';
      stats.modelDistribution[model] = (stats.modelDistribution[model] || 0) + 1;
      
      totalDimensions += resource.dimensions || 0;
    }

    if (stats.totalEmbeddings > 0) {
      stats.averageDimensions = totalDimensions / stats.totalEmbeddings;
    }

    return stats;
  }
}