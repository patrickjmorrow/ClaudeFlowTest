import { CosmosClient, Container, SqlQuerySpec } from '@azure/cosmos';
import {
  DocumentChunk,
  EmbeddingData
} from '../types/document.types';

interface VectorSearchOptions {
  threshold: number;
  limit: number;
  includeMetadata: boolean;
  municipalityId?: string;
  documentType?: string;
  category?: string;
}

interface VectorSearchResult {
  chunkId: string;
  documentId: string;
  content: string;
  metadata: any;
  similarity: number;
  embedding?: number[];
}

interface VectorIndex {
  id: string;
  municipalityId: string;
  chunkId: string;
  documentId: string;
  vector: number[];
  dimensions: number;
  model: string;
  createdAt: Date;
  updatedAt: Date;
  metadata: {
    documentType: string;
    category: string;
    sectionTitle?: string;
    sectionPath: string[];
    pageNumbers: number[];
    importance: number;
    legalReferences: string[];
    chunkType: string;
  };
}

export class VectorStoreManager {
  private cosmosClient: CosmosClient;
  private vectorContainer: Container;
  private chunkContainer: Container;
  
  constructor(
    cosmosEndpoint: string,
    cosmosKey: string,
    databaseId: string
  ) {
    this.cosmosClient = new CosmosClient({
      endpoint: cosmosEndpoint,
      key: cosmosKey
    });
    
    const database = this.cosmosClient.database(databaseId);
    this.vectorContainer = database.container('vector-embeddings');
    this.chunkContainer = database.container('document-chunks');
  }

  async storeVectors(chunks: DocumentChunk[], embeddings: EmbeddingData[]): Promise<void> {
    if (chunks.length !== embeddings.length) {
      throw new Error('Chunks and embeddings arrays must have the same length');
    }

    try {
      // Store chunks and their vectors in batches
      const batchSize = 25; // Cosmos DB batch size limit
      
      for (let i = 0; i < chunks.length; i += batchSize) {
        const chunkBatch = chunks.slice(i, i + batchSize);
        const embeddingBatch = embeddings.slice(i, i + batchSize);

        await Promise.all([
          this.storeChunkBatch(chunkBatch),
          this.storeVectorBatch(chunkBatch, embeddingBatch)
        ]);
      }

      console.log(`Stored ${chunks.length} vectors successfully`);

    } catch (error) {
      console.error('Error storing vectors:', error);
      throw new Error(`Failed to store vectors: ${error.message}`);
    }
  }

  private async storeChunkBatch(chunks: DocumentChunk[]): Promise<void> {
    const operations = chunks.map(chunk => ({
      operationType: 'Upsert',
      resourceBody: {
        id: chunk.id,
        documentId: chunk.documentId,
        content: chunk.content,
        type: chunk.type,
        metadata: chunk.metadata,
        position: chunk.position,
        context: chunk.context,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    }));

    await this.chunkContainer.items.bulk(operations);
  }

  private async storeVectorBatch(chunks: DocumentChunk[], embeddings: EmbeddingData[]): Promise<void> {
    const operations = chunks.map((chunk, index) => {
      const embedding = embeddings[index];
      
      const vectorIndex: VectorIndex = {
        id: chunk.id,
        municipalityId: chunk.metadata.sectionPath[0] || 'unknown', // Assuming first path element is municipality
        chunkId: chunk.id,
        documentId: chunk.documentId,
        vector: embedding.vector,
        dimensions: embedding.dimensions,
        model: embedding.model,
        createdAt: embedding.createdAt,
        updatedAt: new Date(),
        metadata: {
          documentType: this.extractDocumentType(chunk),
          category: this.extractCategory(chunk),
          sectionTitle: chunk.metadata.sectionTitle,
          sectionPath: chunk.metadata.sectionPath,
          pageNumbers: chunk.metadata.pageNumbers,
          importance: chunk.metadata.importance,
          legalReferences: chunk.metadata.legalReferences,
          chunkType: chunk.type
        }
      };

      return {
        operationType: 'Upsert',
        resourceBody: vectorIndex
      };
    });

    await this.vectorContainer.items.bulk(operations);
  }

  async searchSimilarVectors(
    queryVector: number[],
    options: VectorSearchOptions
  ): Promise<VectorSearchResult[]> {
    try {
      // Build query with filters
      let query = `SELECT * FROM c`;
      const parameters: any[] = [];

      // Add municipality filter
      if (options.municipalityId) {
        query += ` WHERE c.municipalityId = @municipalityId`;
        parameters.push({ name: '@municipalityId', value: options.municipalityId });
      }

      // Add document type filter
      if (options.documentType) {
        query += options.municipalityId ? ` AND` : ` WHERE`;
        query += ` c.metadata.documentType = @documentType`;
        parameters.push({ name: '@documentType', value: options.documentType });
      }

      // Add category filter
      if (options.category) {
        query += (options.municipalityId || options.documentType) ? ` AND` : ` WHERE`;
        query += ` c.metadata.category = @category`;
        parameters.push({ name: '@category', value: options.category });
      }

      const querySpec: SqlQuerySpec = {
        query,
        parameters
      };

      // Execute query to get candidate vectors
      const { resources: candidates } = await this.vectorContainer.items.query(querySpec).fetchAll();

      // Calculate similarities
      const similarities: VectorSearchResult[] = [];

      for (const candidate of candidates) {
        const similarity = this.calculateCosineSimilarity(queryVector, candidate.vector);
        
        if (similarity >= options.threshold) {
          // Get chunk content if metadata is requested
          let chunkContent = '';
          let chunkMetadata = {};

          if (options.includeMetadata) {
            try {
              const { resource: chunk } = await this.chunkContainer.item(candidate.chunkId).read();
              if (chunk) {
                chunkContent = chunk.content;
                chunkMetadata = chunk.metadata;
              }
            } catch (error) {
              console.warn(`Could not retrieve chunk content for ${candidate.chunkId}:`, error.message);
            }
          }

          similarities.push({
            chunkId: candidate.chunkId,
            documentId: candidate.documentId,
            content: chunkContent,
            metadata: options.includeMetadata ? chunkMetadata : candidate.metadata,
            similarity,
            embedding: candidate.vector
          });
        }
      }

      // Sort by similarity (descending) and limit results
      return similarities
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, options.limit);

    } catch (error) {
      console.error('Error searching similar vectors:', error);
      throw new Error(`Vector search failed: ${error.message}`);
    }
  }

  async searchHybrid(
    queryVector: number[],
    textQuery: string,
    options: VectorSearchOptions & { textWeight: number; vectorWeight: number }
  ): Promise<VectorSearchResult[]> {
    try {
      // Get vector similarity results
      const vectorResults = await this.searchSimilarVectors(queryVector, {
        ...options,
        limit: options.limit * 2 // Get more candidates for reranking
      });

      // Get text search results (simple keyword matching)
      const textResults = await this.searchByText(textQuery, options);

      // Combine and rerank results
      const combinedResults = this.combineSearchResults(
        vectorResults,
        textResults,
        options.vectorWeight,
        options.textWeight
      );

      return combinedResults.slice(0, options.limit);

    } catch (error) {
      console.error('Error in hybrid search:', error);
      throw new Error(`Hybrid search failed: ${error.message}`);
    }
  }

  private async searchByText(
    textQuery: string,
    options: VectorSearchOptions
  ): Promise<VectorSearchResult[]> {
    // Simple text search implementation
    // In a production system, you'd use Azure Cognitive Search or similar

    const keywords = textQuery.toLowerCase().split(/\s+/);
    const queryConditions = keywords.map((keyword, index) => 
      `CONTAINS(LOWER(c.content), @keyword${index})`
    );

    let query = `SELECT * FROM c WHERE (${queryConditions.join(' OR ')})`;
    const parameters = keywords.map((keyword, index) => ({ 
      name: `@keyword${index}`, 
      value: keyword 
    }));

    // Add filters
    if (options.municipalityId) {
      query += ` AND c.metadata.municipalityId = @municipalityId`;
      parameters.push({ name: '@municipalityId', value: options.municipalityId });
    }

    const querySpec: SqlQuerySpec = { query, parameters };
    const { resources: chunks } = await this.chunkContainer.items.query(querySpec).fetchAll();

    return chunks.map(chunk => ({
      chunkId: chunk.id,
      documentId: chunk.documentId,
      content: chunk.content,
      metadata: chunk.metadata,
      similarity: this.calculateTextSimilarity(textQuery, chunk.content),
      embedding: []
    }));
  }

  private combineSearchResults(
    vectorResults: VectorSearchResult[],
    textResults: VectorSearchResult[],
    vectorWeight: number,
    textWeight: number
  ): VectorSearchResult[] {
    const combinedMap = new Map<string, VectorSearchResult>();

    // Add vector results
    for (const result of vectorResults) {
      combinedMap.set(result.chunkId, {
        ...result,
        similarity: result.similarity * vectorWeight
      });
    }

    // Add or merge text results
    for (const result of textResults) {
      const existing = combinedMap.get(result.chunkId);
      if (existing) {
        // Combine scores
        existing.similarity += result.similarity * textWeight;
      } else {
        combinedMap.set(result.chunkId, {
          ...result,
          similarity: result.similarity * textWeight
        });
      }
    }

    return Array.from(combinedMap.values())
      .sort((a, b) => b.similarity - a.similarity);
  }

  private calculateCosineSimilarity(vector1: number[], vector2: number[]): number {
    if (vector1.length !== vector2.length) {
      throw new Error('Vectors must have the same dimensions');
    }

    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;

    for (let i = 0; i < vector1.length; i++) {
      dotProduct += vector1[i] * vector2[i];
      norm1 += vector1[i] * vector1[i];
      norm2 += vector2[i] * vector2[i];
    }

    const magnitude = Math.sqrt(norm1) * Math.sqrt(norm2);
    return magnitude === 0 ? 0 : dotProduct / magnitude;
  }

  private calculateTextSimilarity(query: string, content: string): number {
    const queryWords = query.toLowerCase().split(/\s+/);
    const contentWords = content.toLowerCase().split(/\s+/);
    const contentWordSet = new Set(contentWords);

    let matchingWords = 0;
    for (const word of queryWords) {
      if (contentWordSet.has(word)) {
        matchingWords++;
      }
    }

    return matchingWords / queryWords.length;
  }

  async deleteVectors(chunkIds: string[]): Promise<void> {
    try {
      const batchSize = 25;
      
      for (let i = 0; i < chunkIds.length; i += batchSize) {
        const batch = chunkIds.slice(i, i + batchSize);
        
        // Delete from both containers
        const vectorOperations = batch.map(chunkId => ({
          operationType: 'Delete',
          id: chunkId,
          partitionKey: chunkId
        }));

        const chunkOperations = batch.map(chunkId => ({
          operationType: 'Delete',
          id: chunkId,
          partitionKey: chunkId
        }));

        await Promise.all([
          this.vectorContainer.items.bulk(vectorOperations),
          this.chunkContainer.items.bulk(chunkOperations)
        ]);
      }

      console.log(`Deleted ${chunkIds.length} vectors`);

    } catch (error) {
      console.error('Error deleting vectors:', error);
      throw new Error(`Failed to delete vectors: ${error.message}`);
    }
  }

  async deleteVectorsByDocument(documentId: string): Promise<void> {
    try {
      // Find all chunks for this document
      const query = `SELECT c.id FROM c WHERE c.documentId = @documentId`;
      const querySpec: SqlQuerySpec = {
        query,
        parameters: [{ name: '@documentId', value: documentId }]
      };

      const { resources: chunks } = await this.chunkContainer.items.query(querySpec).fetchAll();
      const chunkIds = chunks.map(chunk => chunk.id);

      if (chunkIds.length > 0) {
        await this.deleteVectors(chunkIds);
      }

    } catch (error) {
      console.error('Error deleting vectors by document:', error);
      throw new Error(`Failed to delete vectors for document ${documentId}: ${error.message}`);
    }
  }

  async getVectorStats(): Promise<{
    totalVectors: number;
    vectorsByMunicipality: { [municipalityId: string]: number };
    vectorsByModel: { [model: string]: number };
    averageDimensions: number;
  }> {
    try {
      // Get total count and model distribution
      const countQuery = `
        SELECT 
          COUNT(1) as totalVectors,
          c.model,
          c.dimensions,
          c.municipalityId
        FROM c
      `;

      const { resources } = await this.vectorContainer.items.query(countQuery).fetchAll();

      const stats = {
        totalVectors: 0,
        vectorsByMunicipality: {} as { [key: string]: number },
        vectorsByModel: {} as { [key: string]: number },
        averageDimensions: 0
      };

      let totalDimensions = 0;

      for (const item of resources) {
        stats.totalVectors++;
        
        const municipality = item.municipalityId || 'unknown';
        const model = item.model || 'unknown';

        stats.vectorsByMunicipality[municipality] = 
          (stats.vectorsByMunicipality[municipality] || 0) + 1;
        
        stats.vectorsByModel[model] = 
          (stats.vectorsByModel[model] || 0) + 1;

        totalDimensions += item.dimensions || 0;
      }

      if (stats.totalVectors > 0) {
        stats.averageDimensions = totalDimensions / stats.totalVectors;
      }

      return stats;

    } catch (error) {
      console.error('Error getting vector stats:', error);
      throw new Error(`Failed to get vector statistics: ${error.message}`);
    }
  }

  async findSimilarDocuments(
    documentId: string,
    limit: number = 10
  ): Promise<{ documentId: string; similarity: number; commonChunks: number }[]> {
    try {
      // Get all vectors for the source document
      const sourceQuery = `SELECT * FROM c WHERE c.documentId = @documentId`;
      const { resources: sourceVectors } = await this.vectorContainer.items.query({
        query: sourceQuery,
        parameters: [{ name: '@documentId', value: documentId }]
      }).fetchAll();

      if (sourceVectors.length === 0) {
        return [];
      }

      // Calculate average vector for the document
      const avgVector = this.calculateAverageVector(sourceVectors.map(v => v.vector));

      // Find similar vectors
      const similarResults = await this.searchSimilarVectors(avgVector, {
        threshold: 0.7,
        limit: limit * 10, // Get more candidates
        includeMetadata: false
      });

      // Group by document and calculate similarity
      const documentSimilarities = new Map<string, { totalSimilarity: number; count: number }>();

      for (const result of similarResults) {
        if (result.documentId === documentId) continue; // Skip same document

        const existing = documentSimilarities.get(result.documentId);
        if (existing) {
          existing.totalSimilarity += result.similarity;
          existing.count++;
        } else {
          documentSimilarities.set(result.documentId, {
            totalSimilarity: result.similarity,
            count: 1
          });
        }
      }

      // Calculate average similarity per document and sort
      const similarDocuments = Array.from(documentSimilarities.entries())
        .map(([docId, stats]) => ({
          documentId: docId,
          similarity: stats.totalSimilarity / stats.count,
          commonChunks: stats.count
        }))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, limit);

      return similarDocuments;

    } catch (error) {
      console.error('Error finding similar documents:', error);
      throw new Error(`Failed to find similar documents: ${error.message}`);
    }
  }

  private calculateAverageVector(vectors: number[][]): number[] {
    if (vectors.length === 0) return [];

    const dimensions = vectors[0].length;
    const avgVector = new Array(dimensions).fill(0);

    for (const vector of vectors) {
      for (let i = 0; i < dimensions; i++) {
        avgVector[i] += vector[i];
      }
    }

    for (let i = 0; i < dimensions; i++) {
      avgVector[i] /= vectors.length;
    }

    return avgVector;
  }

  // Utility methods
  private extractDocumentType(chunk: DocumentChunk): string {
    // Extract from metadata or infer from content
    return chunk.metadata.sectionPath?.[1] || 'unknown';
  }

  private extractCategory(chunk: DocumentChunk): string {
    // Extract from metadata or infer from content
    return chunk.metadata.sectionPath?.[2] || 'general';
  }

  // Health check
  async healthCheck(): Promise<{
    vectorContainerExists: boolean;
    chunkContainerExists: boolean;
    canRead: boolean;
    canWrite: boolean;
    lastError?: string;
  }> {
    try {
      // Check containers exist
      const [vectorExists, chunkExists] = await Promise.all([
        this.vectorContainer.read().then(() => true).catch(() => false),
        this.chunkContainer.read().then(() => true).catch(() => false)
      ]);

      // Test read capability
      let canRead = false;
      try {
        await this.vectorContainer.items.query('SELECT TOP 1 * FROM c').fetchAll();
        canRead = true;
      } catch (error) {
        // Can't read
      }

      // Test write capability
      let canWrite = false;
      try {
        const testId = `health-check-${Date.now()}`;
        const testVector = {
          id: testId,
          municipalityId: 'test',
          chunkId: testId,
          documentId: 'test',
          vector: [0.1, 0.2, 0.3],
          dimensions: 3,
          model: 'test',
          createdAt: new Date(),
          updatedAt: new Date(),
          metadata: {
            documentType: 'test',
            category: 'test',
            sectionPath: [],
            pageNumbers: [],
            importance: 0.5,
            legalReferences: [],
            chunkType: 'test'
          }
        };

        await this.vectorContainer.items.create(testVector);
        await this.vectorContainer.item(testId).delete();
        canWrite = true;
      } catch (error) {
        // Can't write
      }

      return {
        vectorContainerExists: vectorExists,
        chunkContainerExists: chunkExists,
        canRead,
        canWrite
      };

    } catch (error) {
      return {
        vectorContainerExists: false,
        chunkContainerExists: false,
        canRead: false,
        canWrite: false,
        lastError: error.message
      };
    }
  }
}