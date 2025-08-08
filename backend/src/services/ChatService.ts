import { CosmosClient, Container } from '@azure/cosmos';
import { config } from '@/config';
import { 
  ChatMessage, 
  ChatSession, 
  ChatRequest, 
  Municipality, 
  DocumentSource 
} from '@/models';
import { generateId, createCacheKey } from '@/utils/helpers';
import { logger } from '@/utils/logger';
import { NotFoundError, ValidationError, OpenAIError } from '@/utils/errors';
import { OpenAIAssistantService } from './OpenAIAssistantService';
import { RAGSearchService } from './RAGSearchService';

export class ChatService {
  private cosmosClient: CosmosClient;
  private sessionsContainer: Container;
  private messagesContainer: Container;
  private municipalitiesContainer: Container;
  private assistantService: OpenAIAssistantService;
  private ragService: RAGSearchService;
  private sessionCache = new Map<string, ChatSession>();

  constructor() {
    this.cosmosClient = new CosmosClient({
      endpoint: config.azure.cosmosDb.endpoint,
      key: process.env.AZURE_COSMOS_KEY!
    });

    const database = this.cosmosClient.database(config.azure.cosmosDb.databaseName);
    this.sessionsContainer = database.container('chat-sessions');
    this.messagesContainer = database.container('chat-messages');
    this.municipalitiesContainer = database.container('municipalities');

    this.assistantService = new OpenAIAssistantService();
    this.ragService = new RAGSearchService();
  }

  /**
   * Send a chat message and get AI response
   */
  async sendMessage(request: ChatRequest, userId: string): Promise<{
    message: ChatMessage;
    response: ChatMessage;
    sources: DocumentSource[];
    sessionId: string;
  }> {
    try {
      // Validate request
      this.validateChatRequest(request);

      // Get or create session
      const session = await this.getOrCreateSession(
        request.sessionId,
        request.municipalityId,
        userId
      );

      // Get municipality and check if assistant exists
      const municipality = await this.getMunicipality(request.municipalityId);
      if (!municipality.assistantId) {
        throw new ValidationError('Municipality does not have an AI assistant configured');
      }

      // Save user message
      const userMessage = await this.saveMessage({
        sessionId: session.id,
        municipalityId: request.municipalityId,
        role: 'user',
        content: request.message
      });

      // Perform RAG search for context
      const searchResult = await this.ragService.searchDocuments({
        query: request.message,
        municipalityId: request.municipalityId,
        limit: 5
      });

      // Get conversation history if requested
      let conversationHistory: ChatMessage[] = [];
      if (request.context?.includeHistory) {
        conversationHistory = await this.getRecentMessages(
          session.id,
          request.context.maxHistoryMessages || 10
        );
      }

      // Generate AI response using OpenAI Assistant
      const assistantResponse = await this.generateAssistantResponse(
        municipality,
        request.message,
        searchResult.results,
        conversationHistory
      );

      // Save assistant message
      const assistantMessage = await this.saveMessage({
        sessionId: session.id,
        municipalityId: request.municipalityId,
        role: 'assistant',
        content: assistantResponse,
        sources: searchResult.results
      });

      // Update session
      await this.updateSession(session.id, {
        lastMessageAt: new Date(),
        messageCount: session.messageCount + 2
      });

      logger.info('Chat message processed', {
        sessionId: session.id,
        municipalityId: request.municipalityId,
        userId,
        sourceCount: searchResult.results.length
      });

      return {
        message: userMessage,
        response: assistantMessage,
        sources: searchResult.results,
        sessionId: session.id
      };

    } catch (error) {
      logger.error('Chat message failed', error, {
        municipalityId: request.municipalityId,
        userId
      });
      throw error;
    }
  }

  /**
   * Create a new chat session
   */
  async createSession(
    municipalityId: string,
    userId: string,
    title?: string
  ): Promise<ChatSession> {
    try {
      const now = new Date();
      const session: ChatSession = {
        id: generateId(),
        municipalityId,
        userId,
        title: title || 'New Conversation',
        createdAt: now,
        updatedAt: now,
        messageCount: 0,
        isActive: true
      };

      const { resource } = await this.sessionsContainer.items.create(session);
      
      // Update cache
      this.sessionCache.set(session.id, resource!);

      logger.info('Chat session created', {
        sessionId: session.id,
        municipalityId,
        userId
      });

      return resource!;

    } catch (error) {
      logger.error('Failed to create chat session', error, { municipalityId, userId });
      throw error;
    }
  }

  /**
   * Get chat session by ID
   */
  async getSession(sessionId: string, userId: string): Promise<ChatSession> {
    try {
      // Check cache first
      const cached = this.sessionCache.get(sessionId);
      if (cached && cached.userId === userId) {
        return cached;
      }

      const { resource } = await this.sessionsContainer.item(sessionId, sessionId).read<ChatSession>();
      
      if (!resource) {
        throw new NotFoundError('Chat session');
      }

      if (resource.userId !== userId) {
        throw new ValidationError('Access denied to chat session');
      }

      // Update cache
      this.sessionCache.set(sessionId, resource);

      return resource;

    } catch (error) {
      logger.error('Failed to get chat session', error, { sessionId, userId });
      throw error;
    }
  }

  /**
   * List user's chat sessions
   */
  async listSessions(
    userId: string,
    municipalityId?: string,
    page: number = 1,
    limit: number = 20
  ): Promise<{ sessions: ChatSession[]; total: number }> {
    try {
      let query = 'SELECT * FROM c WHERE c.userId = @userId AND c.isActive = true';
      const parameters: { name: string; value: any }[] = [
        { name: '@userId', value: userId }
      ];

      if (municipalityId) {
        query += ' AND c.municipalityId = @municipalityId';
        parameters.push({ name: '@municipalityId', value: municipalityId });
      }

      query += ' ORDER BY c.updatedAt DESC';

      // Get sessions with pagination
      const offset = (page - 1) * limit;
      const itemsQuery = `${query} OFFSET ${offset} LIMIT ${limit}`;
      const countQuery = query.replace('SELECT *', 'SELECT VALUE COUNT(1)');

      const [itemsResult, countResult] = await Promise.all([
        this.sessionsContainer.items.query({
          query: itemsQuery,
          parameters
        }).fetchAll(),
        this.sessionsContainer.items.query({
          query: countQuery,
          parameters
        }).fetchAll()
      ]);

      return {
        sessions: itemsResult.resources as ChatSession[],
        total: countResult.resources[0] || 0
      };

    } catch (error) {
      logger.error('Failed to list chat sessions', error, { userId, municipalityId });
      throw error;
    }
  }

  /**
   * Update chat session
   */
  async updateSession(
    sessionId: string,
    updates: Partial<ChatSession>
  ): Promise<ChatSession> {
    try {
      const { resource: existing } = await this.sessionsContainer.item(sessionId, sessionId).read<ChatSession>();
      
      if (!existing) {
        throw new NotFoundError('Chat session');
      }

      const updated: ChatSession = {
        ...existing,
        ...updates,
        updatedAt: new Date(),
        // Preserve immutable fields
        id: existing.id,
        createdAt: existing.createdAt,
        userId: existing.userId,
        municipalityId: existing.municipalityId
      };

      const { resource } = await this.sessionsContainer.item(sessionId, sessionId).replace(updated);
      
      // Update cache
      this.sessionCache.set(sessionId, resource!);

      return resource!;

    } catch (error) {
      logger.error('Failed to update chat session', error, { sessionId });
      throw error;
    }
  }

  /**
   * Delete chat session and all messages
   */
  async deleteSession(sessionId: string, userId: string): Promise<void> {
    try {
      const session = await this.getSession(sessionId, userId);

      // Delete all messages in session
      await this.deleteSessionMessages(sessionId);

      // Mark session as inactive
      await this.updateSession(sessionId, { isActive: false });

      // Remove from cache
      this.sessionCache.delete(sessionId);

      logger.info('Chat session deleted', { sessionId, userId });

    } catch (error) {
      logger.error('Failed to delete chat session', error, { sessionId, userId });
      throw error;
    }
  }

  /**
   * Get chat messages for session
   */
  async getMessages(
    sessionId: string,
    userId: string,
    page: number = 1,
    limit: number = 50
  ): Promise<{ messages: ChatMessage[]; total: number }> {
    try {
      // Verify user has access to session
      await this.getSession(sessionId, userId);

      const offset = (page - 1) * limit;
      const query = 'SELECT * FROM c WHERE c.sessionId = @sessionId ORDER BY c.timestamp ASC';
      const countQuery = 'SELECT VALUE COUNT(1) FROM c WHERE c.sessionId = @sessionId';
      
      const parameters = [{ name: '@sessionId', value: sessionId }];

      const [messagesResult, countResult] = await Promise.all([
        this.messagesContainer.items.query({
          query: `${query} OFFSET ${offset} LIMIT ${limit}`,
          parameters
        }).fetchAll(),
        this.messagesContainer.items.query({
          query: countQuery,
          parameters
        }).fetchAll()
      ]);

      return {
        messages: messagesResult.resources as ChatMessage[],
        total: countResult.resources[0] || 0
      };

    } catch (error) {
      logger.error('Failed to get chat messages', error, { sessionId, userId });
      throw error;
    }
  }

  /**
   * Search messages in session
   */
  async searchMessages(
    sessionId: string,
    userId: string,
    query: string,
    limit: number = 20
  ): Promise<ChatMessage[]> {
    try {
      // Verify user has access to session
      await this.getSession(sessionId, userId);

      const searchQuery = `
        SELECT * FROM c 
        WHERE c.sessionId = @sessionId 
        AND CONTAINS(LOWER(c.content), LOWER(@query))
        ORDER BY c.timestamp DESC
      `;

      const { resources } = await this.messagesContainer.items.query({
        query: searchQuery,
        parameters: [
          { name: '@sessionId', value: sessionId },
          { name: '@query', value: query }
        ]
      }, { maxItemCount: limit }).fetchAll();

      return resources as ChatMessage[];

    } catch (error) {
      logger.error('Failed to search messages', error, { sessionId, userId, query });
      throw error;
    }
  }

  /**
   * Get conversation summary
   */
  async getConversationSummary(sessionId: string, userId: string): Promise<string> {
    try {
      const session = await this.getSession(sessionId, userId);
      const municipality = await this.getMunicipality(session.municipalityId);

      // Get recent messages
      const messages = await this.getRecentMessages(sessionId, 20);
      
      if (messages.length === 0) {
        return 'No messages in conversation';
      }

      // Create conversation context
      const conversationText = messages
        .map(msg => `${msg.role}: ${msg.content}`)
        .join('\n\n');

      // Use OpenAI to generate summary (simplified approach)
      if (municipality.assistantId) {
        try {
          const thread = await this.assistantService.createThread({
            sessionId: sessionId,
            municipalityId: session.municipalityId
          });

          await this.assistantService.addMessage(
            thread.id,
            `Please provide a concise summary of this conversation:\n\n${conversationText}`
          );

          const run = await this.assistantService.runAssistant(
            thread.id,
            municipality.assistantId,
            'Provide a brief summary of the key topics and decisions discussed in this conversation.'
          );

          const completedRun = await this.assistantService.waitForRunCompletion(thread.id, run.id);
          
          if (completedRun.status === 'completed') {
            const responseMessages = await this.assistantService.getMessages(thread.id, 1);
            
            if (responseMessages.length > 0) {
              const content = responseMessages[0].content;
              if (Array.isArray(content) && content[0].type === 'text') {
                return content[0].text.value;
              }
            }
          }

          // Cleanup
          await this.assistantService.deleteThread(thread.id);
        } catch (error) {
          logger.warn('Failed to generate AI summary', error, { sessionId });
        }
      }

      // Fallback to simple summary
      const topics = this.extractTopics(conversationText);
      return `Conversation covered ${topics.length} topics: ${topics.slice(0, 3).join(', ')}${topics.length > 3 ? ' and more' : ''}`;

    } catch (error) {
      logger.error('Failed to get conversation summary', error, { sessionId, userId });
      throw error;
    }
  }

  /**
   * Export conversation
   */
  async exportConversation(
    sessionId: string,
    userId: string,
    format: 'json' | 'text' | 'pdf' = 'json'
  ): Promise<Buffer> {
    try {
      const session = await this.getSession(sessionId, userId);
      const { messages } = await this.getMessages(sessionId, userId, 1, 1000);

      switch (format) {
        case 'json':
          return Buffer.from(JSON.stringify({
            session,
            messages,
            exportedAt: new Date().toISOString()
          }, null, 2));

        case 'text':
          const textContent = [
            `Conversation Export`,
            `Session: ${session.title}`,
            `Municipality: ${session.municipalityId}`,
            `Created: ${session.createdAt.toISOString()}`,
            `Messages: ${messages.length}`,
            ``,
            `--- Messages ---`,
            ``,
            ...messages.map(msg => [
              `[${msg.timestamp.toISOString()}] ${msg.role.toUpperCase()}:`,
              msg.content,
              msg.sources ? `Sources: ${msg.sources.map(s => s.filename).join(', ')}` : '',
              ``
            ].filter(Boolean).join('\n'))
          ].join('\n');

          return Buffer.from(textContent);

        default:
          throw new ValidationError('Unsupported export format');
      }

    } catch (error) {
      logger.error('Failed to export conversation', error, { sessionId, userId, format });
      throw error;
    }
  }

  /**
   * Get or create session
   */
  private async getOrCreateSession(
    sessionId: string | undefined,
    municipalityId: string,
    userId: string
  ): Promise<ChatSession> {
    if (sessionId) {
      try {
        return await this.getSession(sessionId, userId);
      } catch (error) {
        // If session not found or invalid, create new one
        logger.warn('Invalid session, creating new one', { sessionId, userId });
      }
    }

    return await this.createSession(municipalityId, userId);
  }

  /**
   * Save chat message
   */
  private async saveMessage(data: {
    sessionId: string;
    municipalityId: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
    sources?: DocumentSource[];
  }): Promise<ChatMessage> {
    const message: ChatMessage = {
      id: generateId(),
      sessionId: data.sessionId,
      municipalityId: data.municipalityId,
      role: data.role,
      content: data.content,
      timestamp: new Date(),
      sources: data.sources,
      metadata: {}
    };

    const { resource } = await this.messagesContainer.items.create(message);
    return resource!;
  }

  /**
   * Get recent messages for context
   */
  private async getRecentMessages(
    sessionId: string,
    limit: number = 10
  ): Promise<ChatMessage[]> {
    const query = `
      SELECT TOP ${limit} * FROM c 
      WHERE c.sessionId = @sessionId 
      ORDER BY c.timestamp DESC
    `;

    const { resources } = await this.messagesContainer.items.query({
      query,
      parameters: [{ name: '@sessionId', value: sessionId }]
    }).fetchAll();

    return (resources as ChatMessage[]).reverse(); // Return in chronological order
  }

  /**
   * Generate assistant response using OpenAI
   */
  private async generateAssistantResponse(
    municipality: Municipality,
    userMessage: string,
    sources: DocumentSource[],
    conversationHistory: ChatMessage[]
  ): Promise<string> {
    try {
      // Create context from sources
      const contextText = sources.length > 0 
        ? sources.map(source => 
            `[${source.filename}${source.pageNumber ? `, page ${source.pageNumber}` : ''}]: ${source.snippet}`
          ).join('\n\n')
        : '';

      // Build conversation context
      const historyText = conversationHistory.length > 0
        ? conversationHistory.map(msg => `${msg.role}: ${msg.content}`).join('\n')
        : '';

      // Create thread for this conversation
      const thread = await this.assistantService.createThread({
        municipalityId: municipality.id,
        municipalityName: municipality.name
      });

      // Add context message if we have sources
      if (contextText) {
        await this.assistantService.addMessage(
          thread.id,
          `Context from ${municipality.name} documents:\n\n${contextText}`,
          'assistant'
        );
      }

      // Add conversation history
      if (historyText) {
        await this.assistantService.addMessage(
          thread.id,
          `Previous conversation:\n${historyText}`,
          'assistant'
        );
      }

      // Add user message
      await this.assistantService.addMessage(thread.id, userMessage, 'user');

      // Run assistant
      const run = await this.assistantService.runAssistant(
        thread.id,
        municipality.assistantId!,
        municipality.ragConfig.systemPrompt
      );

      // Wait for completion
      const completedRun = await this.assistantService.waitForRunCompletion(thread.id, run.id);

      if (completedRun.status !== 'completed') {
        throw new OpenAIError(`Assistant run failed with status: ${completedRun.status}`);
      }

      // Get response messages
      const responseMessages = await this.assistantService.getMessages(thread.id, 1, 'desc');
      
      // Cleanup thread
      await this.assistantService.deleteThread(thread.id);

      if (responseMessages.length === 0) {
        throw new OpenAIError('No response from assistant');
      }

      const content = responseMessages[0].content;
      if (Array.isArray(content) && content[0]?.type === 'text') {
        return content[0].text.value;
      }

      throw new OpenAIError('Invalid response format from assistant');

    } catch (error) {
      logger.error('Failed to generate assistant response', error, {
        municipalityId: municipality.id,
        assistantId: municipality.assistantId
      });
      
      // Fallback response
      return `I apologize, but I'm experiencing technical difficulties. Please try again later or contact support if the issue persists.`;
    }
  }

  /**
   * Delete all messages in session
   */
  private async deleteSessionMessages(sessionId: string): Promise<void> {
    const query = 'SELECT c.id FROM c WHERE c.sessionId = @sessionId';
    const { resources } = await this.messagesContainer.items.query({
      query,
      parameters: [{ name: '@sessionId', value: sessionId }]
    }).fetchAll();

    const deletePromises = resources.map(msg => 
      this.messagesContainer.item(msg.id, msg.id).delete()
    );

    await Promise.all(deletePromises);
  }

  /**
   * Get municipality
   */
  private async getMunicipality(municipalityId: string): Promise<Municipality> {
    const { resource } = await this.municipalitiesContainer
      .item(municipalityId, municipalityId)
      .read<Municipality>();
    
    if (!resource) {
      throw new NotFoundError('Municipality');
    }

    return resource;
  }

  /**
   * Validate chat request
   */
  private validateChatRequest(request: ChatRequest): void {
    if (!request.message || request.message.trim().length === 0) {
      throw new ValidationError('Message cannot be empty');
    }

    if (request.message.length > 2000) {
      throw new ValidationError('Message is too long (maximum 2000 characters)');
    }

    if (!request.municipalityId) {
      throw new ValidationError('Municipality ID is required');
    }
  }

  /**
   * Extract topics from conversation (simple implementation)
   */
  private extractTopics(text: string): string[] {
    const commonWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
      'is', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had', 'do', 'does', 'did',
      'will', 'would', 'could', 'should', 'may', 'might', 'can', 'cannot', 'i', 'you', 'he',
      'she', 'it', 'we', 'they', 'this', 'that', 'these', 'those', 'what', 'where', 'when',
      'why', 'how', 'about', 'regarding', 'concerning'
    ]);

    const words = text.toLowerCase()
      .replace(/[^\w\s]/g, '')
      .split(/\s+/)
      .filter(word => word.length > 3 && !commonWords.has(word));

    const wordCount = new Map<string, number>();
    words.forEach(word => {
      wordCount.set(word, (wordCount.get(word) || 0) + 1);
    });

    return Array.from(wordCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([word]) => word);
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.sessionCache.clear();
  }
}