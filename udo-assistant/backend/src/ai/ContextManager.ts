/**
 * Context Manager - Context window and memory management for conversations
 */

import { 
  ConversationContext, 
  ConversationThread, 
  ChatMessage,
  DocumentSource
} from '../types/assistant.types';
import { Logger } from '../utils/Logger';
import { MetricsCollector } from '../utils/MetricsCollector';

export class ContextManager {
  private logger: Logger;
  private metricsCollector: MetricsCollector;
  private maxContextLength: number;
  private maxMemoryItems: number;

  constructor(
    logger: Logger,
    metricsCollector: MetricsCollector,
    maxContextLength: number = 8000,
    maxMemoryItems: number = 50
  ) {
    this.logger = logger;
    this.metricsCollector = metricsCollector;
    this.maxContextLength = maxContextLength;
    this.maxMemoryItems = maxMemoryItems;
  }

  /**
   * Compress conversation context to fit within token limits
   */
  async compressContext(
    thread: ConversationThread,
    messages: ChatMessage[],
    targetTokenCount: number
  ): Promise<{ compressedMessages: ChatMessage[], contextSummary: string }> {
    try {
      this.logger.info('Compressing conversation context', {
        threadId: thread.id,
        originalMessageCount: messages.length,
        targetTokenCount
      });

      let currentTokenCount = this.estimateTokenCount(messages);
      let compressedMessages = [...messages];

      if (currentTokenCount <= targetTokenCount) {
        return { compressedMessages, contextSummary: '' };
      }

      // Step 1: Remove older messages while preserving important ones
      const importantMessages = this.identifyImportantMessages(compressedMessages);
      const recentMessages = compressedMessages.slice(-10); // Keep last 10 messages
      
      // Combine important and recent messages
      const preservedMessages = [
        ...importantMessages.filter(msg => !recentMessages.includes(msg)),
        ...recentMessages
      ];

      compressedMessages = preservedMessages;
      currentTokenCount = this.estimateTokenCount(compressedMessages);

      // Step 2: Create summary of removed content
      const removedMessages = messages.filter(msg => !compressedMessages.includes(msg));
      const contextSummary = this.createContextSummary(removedMessages, thread.context);

      // Step 3: Further compression if still over limit
      if (currentTokenCount > targetTokenCount) {
        compressedMessages = await this.performAdvancedCompression(
          compressedMessages,
          targetTokenCount
        );
      }

      const finalTokenCount = this.estimateTokenCount(compressedMessages);

      this.logger.info('Context compression completed', {
        threadId: thread.id,
        originalTokenCount: this.estimateTokenCount(messages),
        finalTokenCount,
        compressionRatio: finalTokenCount / this.estimateTokenCount(messages)
      });

      this.metricsCollector.recordMetric('context_compressed', {
        threadId: thread.id,
        originalMessageCount: messages.length,
        compressedMessageCount: compressedMessages.length,
        tokenReduction: this.estimateTokenCount(messages) - finalTokenCount
      });

      return { compressedMessages, contextSummary };

    } catch (error) {
      this.logger.error('Failed to compress context', {
        threadId: thread.id,
        error: error.message
      });

      // Return original messages on error
      return { compressedMessages: messages, contextSummary: '' };
    }
  }

  /**
   * Update conversation context with new information
   */
  async updateContext(
    thread: ConversationThread,
    newMessage: ChatMessage,
    documentSources: DocumentSource[] = []
  ): Promise<ConversationContext> {
    try {
      const updatedContext: ConversationContext = { ...thread.context };

      // Update user intent based on message content
      const detectedIntent = this.detectUserIntent(newMessage.content);
      if (detectedIntent !== updatedContext.userIntent) {
        updatedContext.userIntent = detectedIntent;
      }

      // Update document references
      if (documentSources.length > 0) {
        const newDocRefs = documentSources.map(doc => doc.documentId);
        updatedContext.documentReferences = [
          ...new Set([...updatedContext.documentReferences, ...newDocRefs])
        ].slice(-this.maxMemoryItems);
      }

      // Update search history for user messages
      if (newMessage.role === 'user') {
        const searchTerms = this.extractSearchTerms(newMessage.content);
        if (searchTerms.length > 0) {
          updatedContext.searchHistory = [
            ...updatedContext.searchHistory,
            ...searchTerms
          ].slice(-this.maxMemoryItems);
        }
      }

      // Update session variables
      this.updateSessionVariables(updatedContext, newMessage);

      this.logger.debug('Context updated', {
        threadId: thread.id,
        userIntent: updatedContext.userIntent,
        documentRefsCount: updatedContext.documentReferences.length,
        searchHistoryCount: updatedContext.searchHistory.length
      });

      return updatedContext;

    } catch (error) {
      this.logger.error('Failed to update context', {
        threadId: thread.id,
        error: error.message
      });

      return thread.context;
    }
  }

  /**
   * Generate contextual prompts based on conversation history
   */
  generateContextualPrompt(
    basePrompt: string,
    context: ConversationContext,
    recentMessages: ChatMessage[]
  ): string {
    try {
      let contextualPrompt = basePrompt;

      // Add conversation context
      if (context.userIntent && context.userIntent !== 'general_inquiry') {
        contextualPrompt += `\n\nCONVERSATION CONTEXT:\nUser Intent: ${context.userIntent}`;
      }

      // Add document context if recent references exist
      if (context.documentReferences.length > 0) {
        const recentDocs = context.documentReferences.slice(-5);
        contextualPrompt += `\nRecently Referenced Documents: ${recentDocs.join(', ')}`;
      }

      // Add search context
      if (context.searchHistory.length > 0) {
        const recentSearches = context.searchHistory.slice(-3);
        contextualPrompt += `\nRecent Search Topics: ${recentSearches.join(', ')}`;
      }

      // Add user type context
      if (context.userType && context.userType !== 'citizen') {
        contextualPrompt += `\nUser Type: ${context.userType} - Adjust response detail accordingly`;
      }

      // Add language preference
      if (context.preferredLanguage && context.preferredLanguage !== 'en') {
        contextualPrompt += `\nPreferred Language: ${context.preferredLanguage}`;
      }

      // Add conversation flow context
      const conversationFlow = this.analyzeConversationFlow(recentMessages);
      if (conversationFlow.isFollowUp) {
        contextualPrompt += `\nThis appears to be a follow-up question to previous topics: ${conversationFlow.topics.join(', ')}`;
      }

      return contextualPrompt;

    } catch (error) {
      this.logger.error('Failed to generate contextual prompt', {
        error: error.message
      });

      return basePrompt;
    }
  }

  /**
   * Manage long-term memory across sessions
   */
  async manageLongTermMemory(
    userId: string,
    municipalityId: string,
    newContext: ConversationContext
  ): Promise<ConversationContext> {
    try {
      // Retrieve existing long-term memory
      const longTermMemory = await this.retrieveLongTermMemory(userId, municipalityId);
      
      if (!longTermMemory) {
        return newContext;
      }

      // Merge contexts intelligently
      const mergedContext: ConversationContext = {
        userIntent: newContext.userIntent || longTermMemory.userIntent,
        documentReferences: this.mergeLists(
          newContext.documentReferences,
          longTermMemory.documentReferences,
          this.maxMemoryItems
        ),
        searchHistory: this.mergeLists(
          newContext.searchHistory,
          longTermMemory.searchHistory,
          this.maxMemoryItems
        ),
        sessionVariables: {
          ...longTermMemory.sessionVariables,
          ...newContext.sessionVariables
        },
        preferredLanguage: newContext.preferredLanguage || longTermMemory.preferredLanguage,
        userType: newContext.userType || longTermMemory.userType
      };

      // Store updated long-term memory
      await this.storeLongTermMemory(userId, municipalityId, mergedContext);

      return mergedContext;

    } catch (error) {
      this.logger.error('Failed to manage long-term memory', {
        userId,
        municipalityId,
        error: error.message
      });

      return newContext;
    }
  }

  /**
   * Calculate context relevance score
   */
  calculateContextRelevance(
    message: ChatMessage,
    context: ConversationContext
  ): number {
    let relevanceScore = 0.5; // Base score

    // Intent matching
    const messageIntent = this.detectUserIntent(message.content);
    if (messageIntent === context.userIntent) {
      relevanceScore += 0.2;
    }

    // Document reference matching
    if (message.sources) {
      const sourceIds = message.sources.map(s => s.documentId);
      const commonDocs = sourceIds.filter(id => 
        context.documentReferences.includes(id)
      );
      relevanceScore += (commonDocs.length / sourceIds.length) * 0.2;
    }

    // Search term matching
    const messageTerms = this.extractSearchTerms(message.content);
    const commonTerms = messageTerms.filter(term =>
      context.searchHistory.some(hist => hist.toLowerCase().includes(term.toLowerCase()))
    );
    relevanceScore += (commonTerms.length / Math.max(messageTerms.length, 1)) * 0.1;

    return Math.min(1.0, relevanceScore);
  }

  /**
   * Detect user intent from message content
   */
  private detectUserIntent(content: string): string {
    const lowerContent = content.toLowerCase();

    const intentPatterns = {
      'permit_inquiry': /permit|license|approval|application/,
      'zoning_inquiry': /zon(e|ing)|land use|development/,
      'building_inquiry': /build|construct|renovat|code compliance/,
      'meeting_inquiry': /meeting|agenda|council|board/,
      'ordinance_inquiry': /ordinance|law|regulation|code/,
      'contact_inquiry': /contact|phone|email|office|hours/,
      'fee_inquiry': /fee|cost|price|payment/,
      'timeline_inquiry': /when|how long|timeline|deadline/,
      'procedure_inquiry': /how to|process|step|procedure/
    };

    for (const [intent, pattern] of Object.entries(intentPatterns)) {
      if (pattern.test(lowerContent)) {
        return intent;
      }
    }

    return 'general_inquiry';
  }

  /**
   * Extract search terms from message content
   */
  private extractSearchTerms(content: string): string[] {
    // Remove common stop words and extract meaningful terms
    const stopWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
      'of', 'with', 'by', 'about', 'is', 'are', 'was', 'were', 'be', 'been',
      'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
      'should', 'may', 'might', 'can', 'what', 'where', 'when', 'why', 'how'
    ]);

    const words = content.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(word => word.length > 2 && !stopWords.has(word));

    // Extract phrases (2-3 words) for better context
    const phrases: string[] = [];
    for (let i = 0; i < words.length - 1; i++) {
      phrases.push(words.slice(i, i + 2).join(' '));
      if (i < words.length - 2) {
        phrases.push(words.slice(i, i + 3).join(' '));
      }
    }

    return [...new Set([...words, ...phrases])].slice(0, 10);
  }

  /**
   * Identify important messages to preserve during compression
   */
  private identifyImportantMessages(messages: ChatMessage[]): ChatMessage[] {
    const important: ChatMessage[] = [];

    for (const message of messages) {
      // Assistant messages with sources are important
      if (message.role === 'assistant' && message.sources && message.sources.length > 0) {
        important.push(message);
      }

      // Messages with function calls are important
      if (message.functionCalls && message.functionCalls.length > 0) {
        important.push(message);
      }

      // User messages with specific intents are important
      const intent = this.detectUserIntent(message.content);
      if (intent !== 'general_inquiry') {
        important.push(message);
      }

      // Long, detailed messages are potentially important
      if (message.content.length > 200) {
        important.push(message);
      }
    }

    return important.slice(-20); // Keep last 20 important messages
  }

  /**
   * Create summary of removed messages
   */
  private createContextSummary(
    removedMessages: ChatMessage[],
    context: ConversationContext
  ): string {
    if (removedMessages.length === 0) return '';

    const topics = new Set<string>();
    const intents = new Set<string>();

    removedMessages.forEach(msg => {
      const intent = this.detectUserIntent(msg.content);
      intents.add(intent);

      const terms = this.extractSearchTerms(msg.content);
      terms.slice(0, 3).forEach(term => topics.add(term));
    });

    const summary = `Previous conversation covered topics: ${Array.from(topics).slice(0, 5).join(', ')}. ` +
      `User inquired about: ${Array.from(intents).filter(i => i !== 'general_inquiry').join(', ')}.`;

    return summary;
  }

  /**
   * Perform advanced compression on messages
   */
  private async performAdvancedCompression(
    messages: ChatMessage[],
    targetTokenCount: number
  ): Promise<ChatMessage[]> {
    // This could implement more sophisticated compression techniques
    // For now, we'll use simple truncation
    let currentTokens = this.estimateTokenCount(messages);
    const compressed = [...messages];

    while (currentTokens > targetTokenCount && compressed.length > 5) {
      // Remove messages from the middle, keeping first few and last few
      const middleIndex = Math.floor(compressed.length / 2);
      compressed.splice(middleIndex, 1);
      currentTokens = this.estimateTokenCount(compressed);
    }

    return compressed;
  }

  /**
   * Estimate token count for messages
   */
  private estimateTokenCount(messages: ChatMessage[]): number {
    // Rough estimation: 1 token ≈ 4 characters
    return messages.reduce((total, msg) => {
      return total + Math.ceil(msg.content.length / 4);
    }, 0);
  }

  /**
   * Update session variables based on message
   */
  private updateSessionVariables(context: ConversationContext, message: ChatMessage): void {
    // Track conversation metrics
    context.sessionVariables.messageCount = (context.sessionVariables.messageCount || 0) + 1;
    context.sessionVariables.lastMessageTime = message.timestamp.toISOString();

    // Track response quality indicators
    if (message.role === 'assistant') {
      if (message.sources && message.sources.length > 0) {
        context.sessionVariables.sourcedResponses = (context.sessionVariables.sourcedResponses || 0) + 1;
      }
      if (message.functionCalls && message.functionCalls.length > 0) {
        context.sessionVariables.functionCallResponses = (context.sessionVariables.functionCallResponses || 0) + 1;
      }
    }
  }

  /**
   * Analyze conversation flow patterns
   */
  private analyzeConversationFlow(messages: ChatMessage[]): {
    isFollowUp: boolean;
    topics: string[];
    coherenceScore: number;
  } {
    if (messages.length < 2) {
      return { isFollowUp: false, topics: [], coherenceScore: 0.5 };
    }

    const recentMessages = messages.slice(-5);
    const topics = new Set<string>();
    let coherenceScore = 0;

    recentMessages.forEach(msg => {
      const intent = this.detectUserIntent(msg.content);
      if (intent !== 'general_inquiry') {
        topics.add(intent);
      }
    });

    // Calculate coherence based on topic consistency
    if (topics.size === 1) {
      coherenceScore = 1.0; // Very coherent - single topic
    } else if (topics.size <= 3) {
      coherenceScore = 0.7; // Somewhat coherent - related topics
    } else {
      coherenceScore = 0.3; // Less coherent - many topics
    }

    const isFollowUp = topics.size > 0 && messages.length > 2;

    return {
      isFollowUp,
      topics: Array.from(topics),
      coherenceScore
    };
  }

  /**
   * Merge two lists with deduplication and size limit
   */
  private mergeLists(list1: string[], list2: string[], maxSize: number): string[] {
    const merged = [...new Set([...list1, ...list2])];
    return merged.slice(-maxSize);
  }

  // Database operations (to be implemented)
  private async retrieveLongTermMemory(
    userId: string,
    municipalityId: string
  ): Promise<ConversationContext | null> {
    // Implementation would retrieve from persistent storage
    return null;
  }

  private async storeLongTermMemory(
    userId: string,
    municipalityId: string,
    context: ConversationContext
  ): Promise<void> {
    // Implementation would store to persistent storage
    this.logger.debug('Storing long-term memory', { userId, municipalityId });
  }
}