import { Request, Response, NextFunction } from 'express';
import { ChatService } from '@/services/ChatService';
import { ChatRequest } from '@/models';
import { createSuccessResponse, createPaginatedResponse, measureTimeAsync } from '@/utils/helpers';
import { logger } from '@/utils/logger';
import { ValidationError, NotFoundError } from '@/utils/errors';

export class ChatController {
  private chatService: ChatService;

  constructor() {
    this.chatService = new ChatService();
  }

  /**
   * POST /api/chat/:municipalityId
   * Send a chat message and get AI response
   */
  sendMessage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { municipalityId } = req.params;
      const { message, sessionId, context } = req.body;
      const userId = req.user!.id;

      const chatRequest: ChatRequest = {
        message,
        municipalityId,
        sessionId,
        context
      };

      const [result, duration] = await measureTimeAsync(async () => {
        return await this.chatService.sendMessage(chatRequest, userId);
      });

      const response = createSuccessResponse(
        {
          sessionId: result.sessionId,
          userMessage: {
            id: result.message.id,
            content: result.message.content,
            timestamp: result.message.timestamp
          },
          assistantResponse: {
            id: result.response.id,
            content: result.response.content,
            timestamp: result.response.timestamp,
            sources: result.sources
          },
          sources: result.sources,
          metadata: {
            municipalityId,
            responseTime: duration,
            sourceCount: result.sources.length,
            hasContext: !!context?.includeHistory
          }
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Chat message processed successfully', {
        sessionId: result.sessionId,
        municipalityId,
        messageLength: message.length,
        sourceCount: result.sources.length,
        responseTime: duration,
        userId,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/chat/sessions
   * Create a new chat session
   */
  createSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { municipalityId, title } = req.body;
      const userId = req.user!.id;

      if (!municipalityId) {
        throw new ValidationError('Municipality ID is required');
      }

      const [session, duration] = await measureTimeAsync(async () => {
        return await this.chatService.createSession(municipalityId, userId, title);
      });

      const response = createSuccessResponse(
        session,
        req.headers['x-request-id'] as string
      );

      logger.info('Chat session created successfully', {
        sessionId: session.id,
        municipalityId,
        title: session.title,
        userId,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.status(201).json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/chat/sessions
   * List user's chat sessions
   */
  listSessions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id;
      const municipalityId = req.query.municipalityId as string;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;

      const [result, duration] = await measureTimeAsync(async () => {
        return await this.chatService.listSessions(userId, municipalityId, page, limit);
      });

      const response = createPaginatedResponse(
        result.sessions,
        result.total,
        page,
        limit,
        req.headers['x-request-id'] as string
      );

      logger.info('Chat sessions listed successfully', {
        userId,
        municipalityId,
        page,
        limit,
        total: result.total,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/chat/sessions/:sessionId
   * Get chat session details
   */
  getSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { sessionId } = req.params;
      const userId = req.user!.id;

      const [session, duration] = await measureTimeAsync(async () => {
        return await this.chatService.getSession(sessionId, userId);
      });

      const response = createSuccessResponse(
        session,
        req.headers['x-request-id'] as string
      );

      logger.info('Chat session retrieved successfully', {
        sessionId,
        municipalityId: session.municipalityId,
        messageCount: session.messageCount,
        userId,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * PUT /api/chat/sessions/:sessionId
   * Update chat session
   */
  updateSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { sessionId } = req.params;
      const { title, metadata } = req.body;
      const userId = req.user!.id;

      // Verify user owns the session
      await this.chatService.getSession(sessionId, userId);

      const [session, duration] = await measureTimeAsync(async () => {
        return await this.chatService.updateSession(sessionId, { title, metadata });
      });

      const response = createSuccessResponse(
        session,
        req.headers['x-request-id'] as string
      );

      logger.info('Chat session updated successfully', {
        sessionId,
        hasTitle: !!title,
        hasMetadata: !!metadata,
        userId,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * DELETE /api/chat/sessions/:sessionId
   * Delete chat session
   */
  deleteSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { sessionId } = req.params;
      const userId = req.user!.id;

      const [, duration] = await measureTimeAsync(async () => {
        await this.chatService.deleteSession(sessionId, userId);
      });

      const response = createSuccessResponse(
        {
          message: 'Chat session deleted successfully',
          sessionId
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Chat session deleted successfully', {
        sessionId,
        userId,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/chat/sessions/:sessionId/messages
   * Get chat messages for session
   */
  getMessages = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { sessionId } = req.params;
      const userId = req.user!.id;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;

      const [result, duration] = await measureTimeAsync(async () => {
        return await this.chatService.getMessages(sessionId, userId, page, limit);
      });

      const response = createPaginatedResponse(
        result.messages,
        result.total,
        page,
        limit,
        req.headers['x-request-id'] as string
      );

      logger.info('Chat messages retrieved successfully', {
        sessionId,
        page,
        limit,
        total: result.total,
        userId,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/chat/sessions/:sessionId/history
   * Get conversation history (alias for getMessages for backward compatibility)
   */
  getHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    return this.getMessages(req, res, next);
  };

  /**
   * POST /api/chat/sessions/:sessionId/search
   * Search messages within a session
   */
  searchMessages = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { sessionId } = req.params;
      const { query } = req.body;
      const userId = req.user!.id;
      const limit = parseInt(req.query.limit as string) || 20;

      if (!query || query.trim().length === 0) {
        throw new ValidationError('Search query is required');
      }

      const [messages, duration] = await measureTimeAsync(async () => {
        return await this.chatService.searchMessages(sessionId, userId, query, limit);
      });

      const response = createSuccessResponse(
        {
          sessionId,
          query,
          messages,
          count: messages.length
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Message search completed successfully', {
        sessionId,
        query: query.substring(0, 100),
        resultCount: messages.length,
        userId,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/chat/sessions/:sessionId/summary
   * Get conversation summary
   */
  getConversationSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { sessionId } = req.params;
      const userId = req.user!.id;

      const [summary, duration] = await measureTimeAsync(async () => {
        return await this.chatService.getConversationSummary(sessionId, userId);
      });

      const response = createSuccessResponse(
        {
          sessionId,
          summary,
          generatedAt: new Date().toISOString()
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Conversation summary generated successfully', {
        sessionId,
        summaryLength: summary.length,
        userId,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/chat/sessions/:sessionId/export
   * Export conversation
   */
  exportConversation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { sessionId } = req.params;
      const format = (req.query.format as 'json' | 'text' | 'pdf') || 'json';
      const userId = req.user!.id;

      const [exportData, duration] = await measureTimeAsync(async () => {
        return await this.chatService.exportConversation(sessionId, userId, format);
      });

      // Set appropriate headers based on format
      const contentTypes = {
        json: 'application/json',
        text: 'text/plain',
        pdf: 'application/pdf'
      };

      const fileExtensions = {
        json: 'json',
        text: 'txt',
        pdf: 'pdf'
      };

      const filename = `conversation-${sessionId}.${fileExtensions[format]}`;

      res.setHeader('Content-Type', contentTypes[format]);
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', exportData.length);

      logger.info('Conversation exported successfully', {
        sessionId,
        format,
        fileSize: exportData.length,
        userId,
        duration,
        requestId: req.headers['x-request-id']
      });

      res.send(exportData);

    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/chat/feedback
   * Submit feedback on AI response
   */
  submitFeedback = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { messageId, rating, feedback, helpful } = req.body;
      const userId = req.user!.id;

      if (!messageId) {
        throw new ValidationError('Message ID is required');
      }

      if (rating !== undefined && (rating < 1 || rating > 5)) {
        throw new ValidationError('Rating must be between 1 and 5');
      }

      // In a full implementation, this would store feedback for improving AI responses
      const feedbackData = {
        messageId,
        rating,
        feedback,
        helpful,
        userId,
        submittedAt: new Date(),
        ip: req.ip,
        userAgent: req.get('User-Agent')
      };

      const response = createSuccessResponse(
        {
          message: 'Feedback submitted successfully',
          feedbackId: `feedback_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          messageId,
          rating,
          helpful
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Chat feedback submitted successfully', {
        messageId,
        rating,
        helpful,
        hasFeedbackText: !!feedback,
        userId,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/chat/health
   * Check chat service health
   */
  getHealth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const health = {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        services: {
          chatService: 'operational',
          openaiAssistant: 'operational', // Would check actual OpenAI API status
          database: 'operational' // Would check actual database connection
        },
        version: '1.0.0'
      };

      const response = createSuccessResponse(
        health,
        req.headers['x-request-id'] as string
      );

      logger.info('Chat service health check completed', {
        status: health.status,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };

  /**
   * DELETE /api/chat/cache
   * Clear chat cache (admin only)
   */
  clearCache = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      this.chatService.clearCache();

      const response = createSuccessResponse(
        {
          message: 'Chat cache cleared successfully',
          clearedAt: new Date().toISOString()
        },
        req.headers['x-request-id'] as string
      );

      logger.info('Chat cache cleared', {
        userId: req.user?.id,
        requestId: req.headers['x-request-id']
      });

      res.json(response);

    } catch (error) {
      next(error);
    }
  };
}

// Create and export controller instance
const chatController = new ChatController();

export const {
  sendMessage,
  createSession,
  listSessions,
  getSession,
  updateSession,
  deleteSession,
  getMessages,
  getHistory,
  searchMessages,
  getConversationSummary,
  exportConversation,
  submitFeedback,
  getHealth,
  clearCache
} = chatController;