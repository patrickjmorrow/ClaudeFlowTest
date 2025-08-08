import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';
import { config } from '@/config';
import { logger } from '@/utils/logger';

// Custom key generator that considers user ID if available
const keyGenerator = (req: Request): string => {
  if (req.user?.id) {
    return `user:${req.user.id}`;
  }
  return req.ip || 'unknown';
};

// Custom handler for rate limit exceeded
const rateLimitHandler = (req: Request, res: Response): void => {
  logger.warn('Rate limit exceeded', {
    ip: req.ip,
    userId: req.user?.id,
    path: req.path,
    method: req.method,
    userAgent: req.get('User-Agent')
  });

  res.status(429).json({
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests. Please try again later.',
      retryAfter: Math.ceil(config.rateLimit.windowMs / 1000)
    },
    metadata: {
      timestamp: new Date().toISOString(),
      path: req.path,
      method: req.method
    }
  });
};

// General rate limiting
export const generalRateLimit = rateLimit({
  windowMs: config.rateLimit.windowMs, // 15 minutes
  max: config.rateLimit.max, // 100 requests per window
  message: 'Too many requests from this IP',
  keyGenerator,
  handler: rateLimitHandler,
  standardHeaders: true,
  legacyHeaders: false
});

// Strict rate limiting for authentication endpoints
export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 attempts per window
  message: 'Too many authentication attempts',
  keyGenerator: (req: Request) => {
    // Use IP + email for login attempts
    const email = req.body?.email || '';
    return `auth:${req.ip}:${email}`;
  },
  handler: (req: Request, res: Response) => {
    logger.warn('Auth rate limit exceeded', {
      ip: req.ip,
      email: req.body?.email,
      path: req.path,
      userAgent: req.get('User-Agent')
    });

    res.status(429).json({
      success: false,
      error: {
        code: 'AUTH_RATE_LIMIT_EXCEEDED',
        message: 'Too many authentication attempts. Please try again in 15 minutes.',
        retryAfter: 900 // 15 minutes in seconds
      }
    });
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Rate limiting for file uploads
export const uploadRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20, // 20 uploads per hour
  message: 'Too many file uploads',
  keyGenerator,
  handler: (req: Request, res: Response) => {
    logger.warn('Upload rate limit exceeded', {
      ip: req.ip,
      userId: req.user?.id,
      filename: req.file?.originalname,
      userAgent: req.get('User-Agent')
    });

    res.status(429).json({
      success: false,
      error: {
        code: 'UPLOAD_RATE_LIMIT_EXCEEDED',
        message: 'Too many file uploads. Please try again later.',
        retryAfter: 3600 // 1 hour in seconds
      }
    });
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Rate limiting for search endpoints
export const searchRateLimit = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 50, // 50 searches per 5 minutes
  message: 'Too many search requests',
  keyGenerator,
  handler: (req: Request, res: Response) => {
    logger.warn('Search rate limit exceeded', {
      ip: req.ip,
      userId: req.user?.id,
      query: req.body?.query?.substring(0, 100), // Log first 100 chars of query
      userAgent: req.get('User-Agent')
    });

    res.status(429).json({
      success: false,
      error: {
        code: 'SEARCH_RATE_LIMIT_EXCEEDED',
        message: 'Too many search requests. Please slow down.',
        retryAfter: 300 // 5 minutes in seconds
      }
    });
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Rate limiting for chat endpoints
export const chatRateLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 10, // 10 messages per minute
  message: 'Too many chat messages',
  keyGenerator,
  handler: (req: Request, res: Response) => {
    logger.warn('Chat rate limit exceeded', {
      ip: req.ip,
      userId: req.user?.id,
      sessionId: req.body?.sessionId,
      userAgent: req.get('User-Agent')
    });

    res.status(429).json({
      success: false,
      error: {
        code: 'CHAT_RATE_LIMIT_EXCEEDED',
        message: 'Too many messages. Please wait a moment before sending another message.',
        retryAfter: 60 // 1 minute in seconds
      }
    });
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Rate limiting for admin operations
export const adminRateLimit = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 100, // 100 admin operations per 10 minutes
  message: 'Too many admin operations',
  keyGenerator: (req: Request) => `admin:${req.user?.id || req.ip}`,
  handler: (req: Request, res: Response) => {
    logger.warn('Admin rate limit exceeded', {
      ip: req.ip,
      userId: req.user?.id,
      path: req.path,
      userAgent: req.get('User-Agent')
    });

    res.status(429).json({
      success: false,
      error: {
        code: 'ADMIN_RATE_LIMIT_EXCEEDED',
        message: 'Too many admin operations. Please slow down.',
        retryAfter: 600 // 10 minutes in seconds
      }
    });
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Rate limiting for password reset requests
export const passwordResetRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 password reset attempts per hour
  message: 'Too many password reset requests',
  keyGenerator: (req: Request) => `reset:${req.ip}:${req.body?.email || ''}`,
  handler: (req: Request, res: Response) => {
    logger.warn('Password reset rate limit exceeded', {
      ip: req.ip,
      email: req.body?.email,
      userAgent: req.get('User-Agent')
    });

    res.status(429).json({
      success: false,
      error: {
        code: 'PASSWORD_RESET_RATE_LIMIT_EXCEEDED',
        message: 'Too many password reset attempts. Please try again in an hour.',
        retryAfter: 3600 // 1 hour in seconds
      }
    });
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Dynamic rate limiting based on user role
export const createDynamicRateLimit = (
  getUserLimits: (req: Request) => { windowMs: number; max: number }
) => {
  return rateLimit({
    windowMs: (req: Request) => getUserLimits(req).windowMs,
    max: (req: Request) => getUserLimits(req).max,
    keyGenerator,
    handler: rateLimitHandler,
    standardHeaders: true,
    legacyHeaders: false
  });
};

// Role-based rate limits
export const roleBasedRateLimit = createDynamicRateLimit((req: Request) => {
  const userRole = req.user?.role;
  
  switch (userRole) {
    case 'super_admin':
    case 'admin':
      return { windowMs: 15 * 60 * 1000, max: 1000 }; // 1000 requests per 15 minutes
    case 'municipality_admin':
      return { windowMs: 15 * 60 * 1000, max: 500 }; // 500 requests per 15 minutes
    case 'user':
    default:
      return { windowMs: 15 * 60 * 1000, max: 100 }; // 100 requests per 15 minutes
  }
});

// Custom middleware to skip rate limiting for certain conditions
export const createConditionalRateLimit = (
  rateLimitMiddleware: any,
  skipCondition: (req: Request) => boolean
) => {
  return (req: Request, res: Response, next: Function) => {
    if (skipCondition(req)) {
      return next();
    }
    return rateLimitMiddleware(req, res, next);
  };
};

// Skip rate limiting for health checks
export const skipHealthCheck = (req: Request): boolean => {
  return req.path === '/health' || req.path === '/ready';
};

// Skip rate limiting for super admins in development
export const skipSuperAdminInDev = (req: Request): boolean => {
  return process.env.NODE_ENV === 'development' && 
         req.user?.role === 'super_admin';
};

// Export configured middleware
export const healthCheckAwareRateLimit = createConditionalRateLimit(
  generalRateLimit,
  skipHealthCheck
);

export const devAwareRoleBasedRateLimit = createConditionalRateLimit(
  roleBasedRateLimit,
  skipSuperAdminInDev
);