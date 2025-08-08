import OpenAI from 'openai';
import { logger } from '@/utils/logger';
import { SearchRequest, SearchResult, DocumentChunk } from '@/types';

class OpenAIService {
  private client: OpenAI;
  private static instance: OpenAIService;

  private constructor() {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OpenAI API key is required');
    }

    this.client = new OpenAI({
      apiKey,
      baseURL: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    });
  }

  static getInstance(): OpenAIService {
    if (!OpenAIService.instance) {
      OpenAIService.instance = new OpenAIService();
    }
    return OpenAIService.instance;
  }

  /**
   * Generate embeddings for text content
   */
  async generateEmbedding(text: string): Promise<number[]> {
    try {
      logger.debug('Generating embedding for text', { textLength: text.length });
      
      const response = await this.client.embeddings.create({
        model: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
        input: text.trim(),
        encoding_format: 'float',
      });

      const embedding = response.data[0]?.embedding;
      if (!embedding) {
        throw new Error('No embedding received from OpenAI');
      }

      logger.debug('Embedding generated successfully', { 
        dimensions: embedding.length,
        tokens: response.usage?.total_tokens
      });

      return embedding;
    } catch (error) {
      logger.error('Failed to generate embedding', error, { textLength: text.length });
      throw error;
    }
  }

  /**
   * Generate embeddings for multiple texts
   */
  async generateBatchEmbeddings(texts: string[]): Promise<number[][]> {
    try {
      logger.debug('Generating batch embeddings', { count: texts.length });
      
      const response = await this.client.embeddings.create({
        model: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
        input: texts.map(text => text.trim()),
        encoding_format: 'float',
      });

      const embeddings = response.data.map(item => item.embedding);
      
      logger.debug('Batch embeddings generated successfully', { 
        count: embeddings.length,
        dimensions: embeddings[0]?.length,
        tokens: response.usage?.total_tokens
      });

      return embeddings;
    } catch (error) {
      logger.error('Failed to generate batch embeddings', error, { count: texts.length });
      throw error;
    }
  }

  /**
   * Create chunks from document text
   */
  createDocumentChunks(text: string, chunkSize: number = 1000, overlap: number = 200): DocumentChunk[] {
    const chunks: DocumentChunk[] = [];
    const sentences = text.split(/[.!?]+\s+/);
    
    let currentChunk = '';
    let chunkIndex = 0;
    
    for (let i = 0; i < sentences.length; i++) {
      const sentence = sentences[i].trim();
      if (!sentence) continue;
      
      // Check if adding this sentence would exceed chunk size
      if (currentChunk.length + sentence.length + 2 > chunkSize && currentChunk.length > 0) {
        // Save current chunk
        chunks.push({
          id: `chunk_${chunkIndex}`,
          content: currentChunk.trim(),
          metadata: {
            index: chunkIndex,
            wordCount: currentChunk.split(/\s+/).length
          }
        });
        
        // Start new chunk with overlap
        const overlapText = this.getOverlapText(currentChunk, overlap);
        currentChunk = overlapText + (overlapText ? ' ' : '') + sentence;
        chunkIndex++;
      } else {
        currentChunk += (currentChunk ? ' ' : '') + sentence;
      }
    }
    
    // Add final chunk if it has content
    if (currentChunk.trim()) {
      chunks.push({
        id: `chunk_${chunkIndex}`,
        content: currentChunk.trim(),
        metadata: {
          index: chunkIndex,
          wordCount: currentChunk.split(/\s+/).length
        }
      });
    }
    
    logger.debug('Document chunks created', { 
      totalChunks: chunks.length,
      avgChunkSize: chunks.reduce((sum, chunk) => sum + chunk.content.length, 0) / chunks.length
    });
    
    return chunks;
  }

  /**
   * Get overlap text from the end of a chunk
   */
  private getOverlapText(text: string, overlapSize: number): string {
    if (text.length <= overlapSize) return text;
    
    const overlapText = text.slice(-overlapSize);
    // Try to find a word boundary
    const lastSpaceIndex = overlapText.lastIndexOf(' ');
    
    if (lastSpaceIndex > overlapSize / 2) {
      return overlapText.slice(lastSpaceIndex + 1);
    }
    
    return overlapText;
  }

  /**
   * Enhance search query using GPT
   */
  async enhanceSearchQuery(query: string, context?: string): Promise<string> {
    try {
      logger.debug('Enhancing search query', { originalQuery: query });
      
      const systemPrompt = `You are a search query optimizer for a municipal document search system. 
Your task is to enhance search queries to be more effective for finding relevant municipal documents.
Return only the enhanced query without explanations.`;
      
      const userPrompt = `Original query: "${query}"
${context ? `Context: ${context}` : ''}

Enhanced query:`;
      
      const response = await this.client.chat.completions.create({
        model: process.env.OPENAI_CHAT_MODEL || 'gpt-3.5-turbo',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        max_tokens: 100,
        temperature: 0.1,
      });

      const enhancedQuery = response.choices[0]?.message?.content?.trim() || query;
      
      logger.debug('Query enhanced successfully', { 
        originalQuery: query,
        enhancedQuery,
        tokens: response.usage?.total_tokens
      });

      return enhancedQuery;
    } catch (error) {
      logger.error('Failed to enhance search query', error, { query });
      return query; // Return original query on error
    }
  }

  /**
   * Generate search suggestions
   */
  async generateSearchSuggestions(query: string, results: SearchResult[]): Promise<string[]> {
    try {
      if (results.length === 0) {
        return [];
      }

      const resultSummary = results.slice(0, 3).map(r => r.title).join(', ');
      
      const systemPrompt = `You are a helpful assistant that generates search suggestions for municipal document search.
Provide 3-5 related search suggestions based on the query and results found.
Return suggestions as a JSON array of strings.`;
      
      const userPrompt = `Query: "${query}"
Top results found: ${resultSummary}

Related suggestions:`;
      
      const response = await this.client.chat.completions.create({
        model: process.env.OPENAI_CHAT_MODEL || 'gpt-3.5-turbo',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        max_tokens: 150,
        temperature: 0.3,
      });

      const content = response.choices[0]?.message?.content?.trim();
      if (!content) return [];

      try {
        const suggestions = JSON.parse(content);
        return Array.isArray(suggestions) ? suggestions : [];
      } catch (parseError) {
        // Fallback: extract suggestions from text
        return content.split('\n')
          .map(s => s.replace(/^[\d.-]\s*/, '').trim())
          .filter(s => s.length > 0)
          .slice(0, 5);
      }
    } catch (error) {
      logger.error('Failed to generate search suggestions', error, { query });
      return [];
    }
  }

  /**
   * Analyze document content and extract metadata
   */
  async analyzeDocument(text: string): Promise<{
    title?: string;
    category?: string;
    keywords: string[];
    summary: string;
  }> {
    try {
      logger.debug('Analyzing document content', { textLength: text.length });
      
      const systemPrompt = `You are a document analysis assistant for municipal documents.
Analyze the given text and extract:
1. A suitable title (if not clearly stated)
2. Document category (e.g., "Policy", "Regulation", "Report", "Minutes", "Notice")
3. 5-10 relevant keywords
4. A brief summary (2-3 sentences)

Return the analysis as JSON with keys: title, category, keywords, summary`;
      
      const userPrompt = `Please analyze this document text:\n\n${text.substring(0, 2000)}${text.length > 2000 ? '...' : ''}`;
      
      const response = await this.client.chat.completions.create({
        model: process.env.OPENAI_CHAT_MODEL || 'gpt-3.5-turbo',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        max_tokens: 400,
        temperature: 0.1,
      });

      const content = response.choices[0]?.message?.content?.trim();
      if (!content) {
        throw new Error('No analysis received from OpenAI');
      }

      try {
        const analysis = JSON.parse(content);
        
        logger.debug('Document analysis completed', {
          hasTitle: !!analysis.title,
          category: analysis.category,
          keywordCount: analysis.keywords?.length || 0,
          tokens: response.usage?.total_tokens
        });

        return {
          title: analysis.title || undefined,
          category: analysis.category || undefined,
          keywords: Array.isArray(analysis.keywords) ? analysis.keywords : [],
          summary: analysis.summary || ''
        };
      } catch (parseError) {
        logger.warn('Failed to parse document analysis JSON', parseError);
        return {
          keywords: [],
          summary: content.substring(0, 200) + (content.length > 200 ? '...' : '')
        };
      }
    } catch (error) {
      logger.error('Failed to analyze document', error, { textLength: text.length });
      return {
        keywords: [],
        summary: ''
      };
    }
  }

  /**
   * Calculate similarity between two embeddings
   */
  calculateSimilarity(embedding1: number[], embedding2: number[]): number {
    if (embedding1.length !== embedding2.length) {
      throw new Error('Embeddings must have the same dimensions');
    }

    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;

    for (let i = 0; i < embedding1.length; i++) {
      dotProduct += embedding1[i] * embedding2[i];
      norm1 += embedding1[i] * embedding1[i];
      norm2 += embedding2[i] * embedding2[i];
    }

    return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
  }

  /**
   * Get token count for text
   */
  estimateTokenCount(text: string): number {
    // Rough estimation: 1 token ≈ 4 characters for English text
    return Math.ceil(text.length / 4);
  }
}

export default OpenAIService.getInstance();
