import { Router } from 'express';
import {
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
} from '@/controllers/ChatController';
import {
  authenticate,
  requirePermission,
  requireMunicipalityAccess,
  adminOnly
} from '@/middleware/auth';
import {
  validateChatMessage,
  validateChatSession,
  validateMunicipalityId,
  validateSessionId,
  validatePagination,
  sanitizeInput,
  requireJSON
} from '@/middleware/validation';
import { 
  generalRateLimit, 
  chatRateLimit, 
  adminRateLimit 
} from '@/middleware/rateLimit';

const router = Router();

/**
 * Chat Message Operations
 */

// POST /api/chat/:municipalityId - Send chat message
router.post(
  '/:municipalityId',
  chatRateLimit,
  authenticate,
  validateMunicipalityId,
  requirePermission('chat.write'),
  requireMunicipalityAccess(),
  requireJSON,
  validateChatMessage,
  sanitizeInput,
  sendMessage
);

/**
 * Session Management
 */

// POST /api/chat/sessions - Create new chat session
router.post(
  '/sessions',
  generalRateLimit,
  authenticate,
  requirePermission('chat.write'),
  requireJSON,
  validateChatSession,
  sanitizeInput,
  createSession
);

// GET /api/chat/sessions - List user's chat sessions
router.get(
  '/sessions',
  generalRateLimit,
  authenticate,
  requirePermission('chat.read'),
  validatePagination,
  sanitizeInput,
  listSessions
);

// GET /api/chat/sessions/:sessionId - Get session details
router.get(
  '/sessions/:sessionId',
  generalRateLimit,
  authenticate,
  validateSessionId,
  requirePermission('chat.read'),
  getSession
);

// PUT /api/chat/sessions/:sessionId - Update session
router.put(
  '/sessions/:sessionId',
  generalRateLimit,
  authenticate,
  validateSessionId,
  requirePermission('chat.write'),
  requireJSON,
  sanitizeInput,
  updateSession
);

// DELETE /api/chat/sessions/:sessionId - Delete session
router.delete(
  '/sessions/:sessionId',
  generalRateLimit,
  authenticate,
  validateSessionId,
  requirePermission('chat.write'),
  deleteSession
);

/**
 * Message Operations
 */

// GET /api/chat/sessions/:sessionId/messages - Get session messages
router.get(
  '/sessions/:sessionId/messages',
  generalRateLimit,
  authenticate,
  validateSessionId,
  requirePermission('chat.read'),
  validatePagination,
  getMessages
);

// GET /api/chat/sessions/:sessionId/history - Get conversation history (alias)
router.get(
  '/sessions/:sessionId/history',
  generalRateLimit,
  authenticate,
  validateSessionId,
  requirePermission('chat.read'),
  validatePagination,
  getHistory
);

// POST /api/chat/sessions/:sessionId/search - Search messages in session
router.post(
  '/sessions/:sessionId/search',
  generalRateLimit,
  authenticate,
  validateSessionId,
  requirePermission('chat.read'),
  requireJSON,
  sanitizeInput,
  searchMessages
);

/**
 * Conversation Analysis
 */

// GET /api/chat/sessions/:sessionId/summary - Get conversation summary
router.get(
  '/sessions/:sessionId/summary',
  generalRateLimit,
  authenticate,
  validateSessionId,
  requirePermission('chat.read'),
  getConversationSummary
);

// GET /api/chat/sessions/:sessionId/export - Export conversation
router.get(
  '/sessions/:sessionId/export',
  generalRateLimit,
  authenticate,
  validateSessionId,
  requirePermission('chat.read'),
  sanitizeInput,
  exportConversation
);

/**
 * Feedback and Improvement
 */

// POST /api/chat/feedback - Submit feedback on AI responses
router.post(
  '/feedback',
  generalRateLimit,
  authenticate,
  requirePermission('chat.write'),
  requireJSON,
  sanitizeInput,
  submitFeedback
);

/**
 * Administrative Operations
 */

// DELETE /api/chat/cache - Clear chat cache (admin only)
router.delete(
  '/cache',
  adminRateLimit,
  authenticate,
  adminOnly,
  requirePermission('chat.write'),
  clearCache
);

/**
 * Health and Status
 */

// GET /api/chat/health - Chat service health check
router.get(
  '/health',
  generalRateLimit,
  getHealth
);

/**
 * Utility Routes
 */

// GET /api/chat/models - Get available chat models (informational)
router.get(
  '/models',
  generalRateLimit,
  authenticate,
  requirePermission('chat.read'),
  (req, res) => {
    res.json({
      success: true,
      data: {
        models: [
          {
            id: 'gpt-4-turbo-preview',
            name: 'GPT-4 Turbo',
            description: 'Latest GPT-4 model with improved performance',
            maxTokens: 4096,
            supportsFunctions: true,
            supportsRetrieval: true
          },
          {
            id: 'gpt-3.5-turbo',
            name: 'GPT-3.5 Turbo',
            description: 'Fast and efficient model for most conversations',
            maxTokens: 4096,
            supportsFunctions: true,
            supportsRetrieval: false
          }
        ],
        embeddings: [
          {
            id: 'text-embedding-3-small',
            name: 'Text Embedding 3 Small',
            dimensions: 1536,
            description: 'High-quality embeddings for semantic search'
          },
          {
            id: 'text-embedding-3-large',
            name: 'Text Embedding 3 Large',
            dimensions: 3072,
            description: 'Highest quality embeddings with larger dimensions'
          }
        ]
      }
    });
  }
);

// GET /api/chat/limits - Get chat usage limits for current user
router.get(
  '/limits',
  generalRateLimit,
  authenticate,
  requirePermission('chat.read'),
  (req, res) => {
    // In a real implementation, this would check user's actual limits
    const limits = {
      messagesPerMinute: 10,
      messagesPerHour: 100,
      messagesPerDay: 500,
      maxSessionsPerUser: 50,
      maxMessagesPerSession: 1000,
      sessionRetentionDays: 90
    };

    // Adjust limits based on user role
    if (req.user?.role === 'super_admin' || req.user?.role === 'admin') {
      limits.messagesPerMinute = 50;
      limits.messagesPerHour = 500;
      limits.messagesPerDay = 2000;
      limits.maxSessionsPerUser = 200;
    } else if (req.user?.role === 'municipality_admin') {
      limits.messagesPerMinute = 20;
      limits.messagesPerHour = 200;
      limits.messagesPerDay = 1000;
      limits.maxSessionsPerUser = 100;
    }

    res.json({
      success: true,
      data: {
        userId: req.user?.id,
        role: req.user?.role,
        limits,
        note: 'Limits are enforced through rate limiting middleware'
      }
    });
  }
);

export default router;