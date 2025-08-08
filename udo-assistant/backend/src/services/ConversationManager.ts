/**
 * Conversation Manager - Thread and conversation handling for OpenAI Assistants
 */

import OpenAI from 'openai';
import { 
  ConversationThread, 
  ChatMessage, 
  AssistantResponse,
  ConversationContext,
  AssistantType,
  ErrorContext
} from '../types/assistant.types';
import { Logger } from '../utils/Logger';
import { MetricsCollector } from '../utils/MetricsCollector';

export class ConversationManager {
  private openai: OpenAI;
  private logger: Logger;
  private metricsCollector: MetricsCollector;

  constructor(
    openai: OpenAI,
    logger: Logger,
    metricsCollector: MetricsCollector
  ) {
    this.openai = openai;
    this.logger = logger;
    this.metricsCollector = metricsCollector;
  }

  /**
   * Create a new conversation thread
   */
  async createThread(
    userId: string,
    municipalityId: string,
    assistantId: string,
    assistantType: AssistantType,
    initialContext?: Partial<ConversationContext>
  ): Promise<ConversationThread> {
    try {
      this.logger.info('Creating new conversation thread', {
        userId,
        municipalityId,
        assistantId,
        assistantType
      });

      // Create OpenAI thread
      const thread = await this.openai.beta.threads.create({
        metadata: {
          userId,
          municipalityId,
          assistantId,
          assistantType,
          createdAt: new Date().toISOString()
        }
      });

      // Create conversation thread record
      const conversationThread: ConversationThread = {
        id: this.generateThreadId(userId, municipalityId, assistantId),
        openaiThreadId: thread.id,
        userId,
        municipalityId,
        assistantId,
        assistantType,
        title: 'New Conversation',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        lastMessageAt: new Date(),
        messageCount: 0,
        context: {
          userIntent: '',
          documentReferences: [],
          searchHistory: [],
          sessionVariables: {},
          preferredLanguage: 'en',
          userType: 'citizen',
          ...initialContext
        }
      };

      // Store thread record
      await this.storeThreadRecord(conversationThread);

      this.logger.info('Conversation thread created', {
        threadId: conversationThread.id,
        openaiThreadId: thread.id
      });

      this.metricsCollector.recordEvent('thread_created', {
        userId,
        municipalityId,
        assistantType
      });

      return conversationThread;

    } catch (error) {
      this.logger.error('Failed to create conversation thread', {
        userId,
        municipalityId,
        assistantId,
        error: error.message
      });

      await this.recordError({
        assistantId,
        operation: 'create_thread',
        errorType: 'thread_creation_failed',
        errorMessage: error.message,
        userContext: { userId, municipalityId },
        timestamp: new Date()
      });

      throw new Error(`Failed to create conversation thread: ${error.message}`);
    }
  }

  /**
   * Get existing thread or create new one
   */
  async getOrCreateThread(
    userId: string,
    municipalityId: string,
    assistantId: string,
    assistantType: AssistantType
  ): Promise<ConversationThread> {
    try {
      // Try to get existing active thread
      let thread = await this.getActiveThread(userId, municipalityId, assistantType);
      
      if (!thread) {
        // Create new thread if none exists
        thread = await this.createThread(userId, municipalityId, assistantId, assistantType);
      }

      return thread;

    } catch (error) {
      this.logger.error('Failed to get or create thread', {
        userId,
        municipalityId,
        assistantId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Send message and get response
   */
  async sendMessage(
    threadId: string,
    message: string,
    assistantId: string,
    userId: string
  ): Promise<AssistantResponse> {
    const startTime = Date.now();
    
    try {
      this.logger.info('Sending message', { threadId, userId, messageLength: message.length });

      const thread = await this.getThread(threadId);
      if (!thread) {
        throw new Error(`Thread not found: ${threadId}`);
      }

      // Add message to thread
      const userMessage = await this.openai.beta.threads.messages.create(
        thread.openaiThreadId,
        {
          role: 'user',
          content: message,
          metadata: {
            userId,
            timestamp: new Date().toISOString()
          }
        }
      );

      // Update context based on message
      await this.updateContext(thread, message);

      // Create and run the assistant
      const run = await this.openai.beta.threads.runs.create(
        thread.openaiThreadId,
        {
          assistant_id: assistantId,
          metadata: {
            userId,
            threadId,
            startTime: startTime.toString()
          }
        }
      );

      // Wait for completion and handle function calls
      const completedRun = await this.waitForRunCompletion(thread.openaiThreadId, run.id);

      // Get assistant's response
      const messages = await this.openai.beta.threads.messages.list(
        thread.openaiThreadId,
        { order: 'desc', limit: 1 }
      );

      const responseTime = Date.now() - startTime;
      
      if (messages.data.length === 0) {
        throw new Error('No response received from assistant');
      }

      const assistantMessage = messages.data[0];
      const responseContent = this.extractMessageContent(assistantMessage);

      // Create chat message records
      const userChatMessage = await this.createChatMessage(
        thread.id,
        userMessage.id,
        'user',
        message,
        [],
        [],
        new Date(),
        0
      );

      const assistantChatMessage = await this.createChatMessage(
        thread.id,
        assistantMessage.id,
        'assistant',
        responseContent,
        [], // Sources will be populated by function calls
        [], // Function calls will be populated from run details
        new Date(),
        responseTime
      );

      // Update thread
      await this.updateThread(thread.id, {
        lastMessageAt: new Date(),
        messageCount: thread.messageCount + 2,
        updatedAt: new Date()
      });

      const response: AssistantResponse = {
        messageId: assistantMessage.id,
        content: responseContent,
        sources: [], // Will be populated from function calls
        functionCalls: [], // Will be populated from run details
        confidence: this.calculateConfidence(completedRun),
        tokenUsage: completedRun.usage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
        responseTime,
        needsFollowUp: this.determineFollowUpNeeds(responseContent)
      };

      this.logger.info('Message sent and response received', {
        threadId,
        responseTime,
        tokenUsage: response.tokenUsage.total_tokens
      });

      this.metricsCollector.recordMetric('message_processed', {
        threadId,
        responseTime,
        tokenUsage: response.tokenUsage.total_tokens,
        assistantType: thread.assistantType
      });

      return response;

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      this.logger.error('Failed to send message', {
        threadId,
        userId,
        error: error.message,
        responseTime
      });

      await this.recordError({
        threadId,
        assistantId,
        operation: 'send_message',
        errorType: 'message_processing_failed',
        errorMessage: error.message,
        userContext: { userId, messageLength: message.length },
        timestamp: new Date()
      });

      throw new Error(`Failed to send message: ${error.message}`);
    }
  }

  /**
   * Get conversation history
   */
  async getConversationHistory(
    threadId: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<ChatMessage[]> {
    try {
      this.logger.debug('Getting conversation history', { threadId, limit, offset });

      const thread = await this.getThread(threadId);
      if (!thread) {
        throw new Error(`Thread not found: ${threadId}`);
      }

      // Get messages from OpenAI
      const messages = await this.openai.beta.threads.messages.list(
        thread.openaiThreadId,
        {
          order: 'desc',
          limit,
          after: offset > 0 ? this.getAfterCursor(offset) : undefined
        }
      );

      // Convert to ChatMessage format
      const chatMessages: ChatMessage[] = [];
      
      for (const message of messages.data) {
        const chatMessage: ChatMessage = {
          id: this.generateMessageId(threadId, message.id),
          threadId,
          openaiMessageId: message.id,
          role: message.role as 'user' | 'assistant',
          content: this.extractMessageContent(message),
          sources: [], // Would be populated from stored function call results
          functionCalls: [], // Would be populated from stored function call data
          timestamp: new Date(message.created_at * 1000),
          tokenCount: 0, // Would be calculated/stored
          responseTime: message.role === 'assistant' ? 0 : undefined // Would be stored
        };
        
        chatMessages.push(chatMessage);
      }

      return chatMessages.reverse(); // Return in chronological order

    } catch (error) {
      this.logger.error('Failed to get conversation history', {
        threadId,
        error: error.message
      });

      return [];
    }
  }

  /**
   * Update conversation context
   */
  async updateContext(thread: ConversationThread, newMessage: string): Promise<void> {
    try {
      const updatedContext = { ...thread.context };

      // Update search history
      if (newMessage.toLowerCase().includes('search') || newMessage.includes('?')) {
        updatedContext.searchHistory = [
          ...updatedContext.searchHistory.slice(-9), // Keep last 9
          newMessage.substring(0, 100) // Add new, truncated
        ];
      }

      // Update user intent (simple keyword analysis)
      const intent = this.extractUserIntent(newMessage);
      if (intent) {
        updatedContext.userIntent = intent;
      }

      // Update context in database
      await this.updateThreadContext(thread.id, updatedContext);

    } catch (error) {
      this.logger.error('Failed to update conversation context', {
        threadId: thread.id,
        error: error.message
      });
    }
  }

  /**
   * Archive inactive threads
   */
  async archiveInactiveThreads(inactiveDays: number = 30): Promise<number> {
    try {
      this.logger.info('Archiving inactive threads', { inactiveDays });

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - inactiveDays);

      const inactiveThreads = await this.getInactiveThreads(cutoffDate);
      
      for (const thread of inactiveThreads) {
        await this.archiveThread(thread.id);
      }

      this.logger.info(`Archived ${inactiveThreads.length} inactive threads`);
      
      return inactiveThreads.length;

    } catch (error) {
      this.logger.error('Failed to archive inactive threads', {
        error: error.message
      });
      return 0;
    }
  }

  /**
   * Get thread by ID
   */
  async getThread(threadId: string): Promise<ConversationThread | null> {
    try {
      return await this.retrieveThreadRecord(threadId);
    } catch (error) {
      this.logger.error('Failed to retrieve thread', {
        threadId,
        error: error.message
      });
      return null;
    }
  }

  /**
   * Wait for run completion with function call handling
   */
  private async waitForRunCompletion(threadId: string, runId: string): Promise<any> {
    let run = await this.openai.beta.threads.runs.retrieve(threadId, runId);
    
    while (run.status === 'queued' || run.status === 'in_progress' || run.status === 'requires_action') {
      if (run.status === 'requires_action' && run.required_action) {
        // Handle function calls
        const toolCalls = run.required_action.submit_tool_outputs?.tool_calls || [];
        const toolOutputs = [];

        for (const toolCall of toolCalls) {
          try {
            const output = await this.handleFunctionCall(toolCall);
            toolOutputs.push({
              tool_call_id: toolCall.id,
              output: JSON.stringify(output)
            });
          } catch (error) {
            this.logger.error('Function call failed', {
              functionName: toolCall.function?.name,
              error: error.message
            });
            
            toolOutputs.push({
              tool_call_id: toolCall.id,
              output: JSON.stringify({ error: error.message })
            });
          }
        }

        // Submit tool outputs
        run = await this.openai.beta.threads.runs.submitToolOutputs(
          threadId,
          runId,
          { tool_outputs: toolOutputs }
        );
      } else {
        // Wait before polling again
        await new Promise(resolve => setTimeout(resolve, 1000));
        run = await this.openai.beta.threads.runs.retrieve(threadId, runId);
      }
    }

    return run;
  }

  /**
   * Handle function calls from assistant
   */
  private async handleFunctionCall(toolCall: any): Promise<any> {
    const functionName = toolCall.function?.name;
    const args = JSON.parse(toolCall.function?.arguments || '{}');

    this.logger.debug('Handling function call', { functionName, args });

    // This would integrate with your RAGIntegrationService
    // For now, returning placeholder responses
    switch (functionName) {
      case 'search_documents':
        return { documents: [], totalCount: 0, searchQuery: args.query };
      
      case 'get_document_section':
        return { content: '', documentId: args.documentId, sectionId: args.sectionId };
      
      case 'find_cross_references':
        return { references: [], sourceDocument: args.sourceDocument };
      
      case 'get_permit_requirements':
        return { requirements: [], permitType: args.permitType };
      
      default:
        throw new Error(`Unknown function: ${functionName}`);
    }
  }

  /**
   * Extract message content from OpenAI message
   */
  private extractMessageContent(message: any): string {
    if (message.content && message.content.length > 0) {
      const textContent = message.content.find((content: any) => content.type === 'text');
      return textContent?.text?.value || '';
    }
    return '';
  }

  /**
   * Generate unique thread ID
   */
  private generateThreadId(userId: string, municipalityId: string, assistantId: string): string {
    return `thread-${userId}-${municipalityId}-${assistantId.split('-')[1]}-${Date.now()}`;
  }

  /**
   * Generate unique message ID
   */
  private generateMessageId(threadId: string, openaiMessageId: string): string {
    return `msg-${threadId}-${openaiMessageId}`;
  }

  /**
   * Extract user intent from message
   */
  private extractUserIntent(message: string): string {
    const lowerMessage = message.toLowerCase();
    
    if (lowerMessage.includes('permit') || lowerMessage.includes('license')) {
      return 'permit_inquiry';
    } else if (lowerMessage.includes('zoning') || lowerMessage.includes('zone')) {
      return 'zoning_inquiry';
    } else if (lowerMessage.includes('building') || lowerMessage.includes('construction')) {
      return 'building_inquiry';
    } else if (lowerMessage.includes('meeting') || lowerMessage.includes('agenda')) {
      return 'meeting_inquiry';
    } else if (lowerMessage.includes('ordinance') || lowerMessage.includes('law')) {
      return 'ordinance_inquiry';
    } else {
      return 'general_inquiry';
    }
  }

  /**
   * Calculate confidence score for response
   */
  private calculateConfidence(run: any): number {
    // Simple confidence calculation based on run status and completion
    if (run.status === 'completed') {
      return 0.9;
    } else if (run.status === 'failed') {
      return 0.1;
    } else {
      return 0.5;
    }
  }

  /**
   * Determine if follow-up is needed
   */
  private determineFollowUpNeeds(content: string): boolean {
    const followUpIndicators = [
      'need more information',
      'can you clarify',
      'would you like',
      'do you want',
      'should I',
      'additional details'
    ];

    return followUpIndicators.some(indicator => 
      content.toLowerCase().includes(indicator)
    );
  }

  /**
   * Get after cursor for pagination
   */
  private getAfterCursor(offset: number): string {
    // This would be implemented based on your pagination strategy
    return `cursor_${offset}`;
  }

  // Database operations (to be implemented with actual database)
  private async storeThreadRecord(thread: ConversationThread): Promise<void> {
    this.logger.debug('Storing thread record', { threadId: thread.id });
  }

  private async retrieveThreadRecord(threadId: string): Promise<ConversationThread | null> {
    this.logger.debug('Retrieving thread record', { threadId });
    return null; // Placeholder
  }

  private async updateThread(threadId: string, updates: Partial<ConversationThread>): Promise<void> {
    this.logger.debug('Updating thread', { threadId, updates });
  }

  private async updateThreadContext(threadId: string, context: ConversationContext): Promise<void> {
    this.logger.debug('Updating thread context', { threadId });
  }

  private async getActiveThread(userId: string, municipalityId: string, assistantType: string): Promise<ConversationThread | null> {
    this.logger.debug('Getting active thread', { userId, municipalityId, assistantType });
    return null; // Placeholder
  }

  private async createChatMessage(
    threadId: string,
    openaiMessageId: string,
    role: 'user' | 'assistant',
    content: string,
    sources: any[],
    functionCalls: any[],
    timestamp: Date,
    tokenCount: number,
    responseTime?: number
  ): Promise<ChatMessage> {
    const chatMessage: ChatMessage = {
      id: this.generateMessageId(threadId, openaiMessageId),
      threadId,
      openaiMessageId,
      role,
      content,
      sources,
      functionCalls,
      timestamp,
      tokenCount,
      responseTime
    };

    // Store message record
    await this.storeChatMessage(chatMessage);
    
    return chatMessage;
  }

  private async storeChatMessage(message: ChatMessage): Promise<void> {
    this.logger.debug('Storing chat message', { messageId: message.id });
  }

  private async getInactiveThreads(cutoffDate: Date): Promise<ConversationThread[]> {
    this.logger.debug('Getting inactive threads', { cutoffDate });
    return []; // Placeholder
  }

  private async archiveThread(threadId: string): Promise<void> {
    this.logger.debug('Archiving thread', { threadId });
  }

  private async recordError(error: ErrorContext): Promise<void> {
    this.logger.error('Recording conversation error', error);
  }
}