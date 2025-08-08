import { Request, Response, NextFunction } from 'express';
import { RateLimiterMemory, RateLimiterRedis } from 'rate-limiter-flexible';
import redisClient from '@/config/redis';
import { logger } from '@/utils/logger';
import { rateLimitErrorHandler } from './errorHandler';

// Rate limiter configurations
const rateLimiterConfigs = {
  // General API rate limiting
  api: {
    keyPrefix: 'api_rate_limit',
    points: 100, // requests
    duration: 60, // per 60 seconds
    blockDuration: 60, // block for 60 seconds
  },
  
  // Authentication rate limiting (more restrictive)
  auth: {
    keyPrefix: 'auth_rate_limit',
    points: 5, // requests
    duration: 60, // per 60 seconds
    blockDuration: 300, // block for 5 minutes
  },
  
  // Search rate limiting
  search: {
    keyPrefix: 'search_rate_limit',
    points: 20, // requests
    duration: 60, // per 60 seconds
    blockDuration: 30, // block for 30 seconds
  },
  
  // File upload rate limiting
  upload: {
    keyPrefix: 'upload_rate_limit',
    points: 10, // requests
    duration: 300, // per 5 minutes
    blockDuration: 600, // block for 10 minutes
  },
  
  // Password reset rate limiting
  passwordReset: {
    keyPrefix: 'password_reset_rate_limit',
    points: 3, // requests
    duration: 3600, // per hour
    blockDuration: 3600, // block for 1 hour
  }
};

// Create rate limiter instances
const createRateLimiter = (config: any) => {
  const options = {
    storeClient: redisClient.isConnectionActive() ? redisClient.getClient() : undefined,
    ...config,
  };

  // Use Redis if available, otherwise fallback to memory
  return redisClient.isConnectionActive() 
    ? new RateLimiterRedis(options)
    : new RateLimiterMemory(options);
};

// Rate limiter instances
const rateLimiters = {
  api: createRateLimiter(rateLimiterConfigs.api),
  auth: createRateLimiter(rateLimiterConfigs.auth),
  search: createRateLimiter(rateLimiterConfigs.search),
  upload: createRateLimiter(rateLimiterConfigs.upload),
  passwordReset: createRateLimiter(rateLimiterConfigs.passwordReset),
};

// Generic rate limiting middleware
const createRateLimitMiddleware = (limiterType: keyof typeof rateLimiters) => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // Generate key based on IP and optionally user ID
      const key = (req as any).user?.id 
        ? `${req.ip}_${(req as any).user.id}`
        : req.ip;

      const limiter = rateLimiters[limiterType];
      
      // Check rate limit
      const resRateLimiter = await limiter.consume(key);
      
      // Add rate limit headers
      res.set({
        'X-RateLimit-Limit': rateLimiterConfigs[limiterType].points.toString(),
        'X-RateLimit-Remaining': resRateLimiter.remainingPoints?.toString() || '0',
        'X-RateLimit-Reset': new Date(Date.now() + resRateLimiter.msBeforeNext).toISOString(),
      });
      
      next();
    } catch (rateLimiterRes) {
      // Rate limit exceeded
      const secs = Math.round((rateLimiterRes as any).msBeforeNext / 1000) || 1;
      
      res.set({
        'X-RateLimit-Limit': rateLimiterConfigs[limiterType].points.toString(),
        'X-RateLimit-Remaining': '0',
        'X-RateLimit-Reset': new Date(Date.now() + secs * 1000).toISOString(),
        'Retry-After': secs.toString(),
      });
      
      logger.warn(`Rate limit exceeded for ${limiterType}`, undefined, {
        ip: req.ip,
        userId: (req as any).user?.id,
        url: req.url,
        method: req.method,
        limiterType,
        retryAfter: secs
      });
      
      rateLimitErrorHandler(req, res);
    }
  };
};

// Exported middleware functions
export const apiRateLimit = createRateLimitMiddleware('api');
export const authRateLimit = createRateLimitMiddleware('auth');
export const searchRateLimit = createRateLimitMiddleware('search');
export const uploadRateLimit = createRateLimitMiddleware('upload');
export const passwordResetRateLimit = createRateLimitMiddleware('passwordReset');

// Advanced rate limiting with different strategies
export const adaptiveRateLimit = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = (req as any).user;
    let limiter;
    let limiterType: string;
    
    // Different limits based on user role
    if (!user) {
      // Anonymous users - most restrictive
      limiter = rateLimiters.api;
      limiterType = 'anonymous';
    } else if (user.role === 'super_admin') {
      // Super admins - very lenient
      limiter = new RateLimiterMemory({
        keyPrefix: 'super_admin_rate_limit',
        points: 1000,
        duration: 60,
      });
      limiterType = 'super_admin';
    } else if (user.role === 'municipality_admin') {
      // Municipality admins - lenient
      limiter = new RateLimiterMemory({
        keyPrefix: 'municipality_admin_rate_limit',
        points: 300,
        duration: 60,
      });
      limiterType = 'municipality_admin';
    } else {
      // Regular users - moderate
      limiter = new RateLimiterMemory({
        keyPrefix: 'user_rate_limit',
        points: 150,
        duration: 60,
      });
      limiterType = 'user';
    }
    
    const key = user?.id || req.ip;
    await limiter.consume(key);
    
    // Add custom headers
    res.set({
      'X-RateLimit-Type': limiterType,
    });
    
    next();
  } catch (rateLimiterRes) {
    logger.warn('Adaptive rate limit exceeded', undefined, {
      ip: req.ip,
      userId: (req as any).user?.id,
      url: req.url,
      method: req.method
    });
    
    rateLimitErrorHandler(req, res);
  }
};

// IP-based rate limiting for specific routes
export const ipRateLimit = (points: number, duration: number) => {
  const limiter = createRateLimiter({
    keyPrefix: 'ip_rate_limit',
    points,
    duration,
    blockDuration: duration,
  });
  
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await limiter.consume(req.ip);
      next();
    } catch (rateLimiterRes) {
      logger.warn('IP rate limit exceeded', undefined, {
        ip: req.ip,
        url: req.url,
        method: req.method,
        points,
        duration
      });
      
      rateLimitErrorHandler(req, res);
    }
  };
};

// User-based rate limiting
export const userRateLimit = (points: number, duration: number) => {
  const limiter = createRateLimiter({
    keyPrefix: 'user_rate_limit',
    points,
    duration,
    blockDuration: duration,
  });
  
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = (req as any).user;
      const key = user?.id || req.ip;
      
      await limiter.consume(key);
      next();
    } catch (rateLimiterRes) {
      logger.warn('User rate limit exceeded', undefined, {
        ip: req.ip,
        userId: (req as any).user?.id,
        url: req.url,
        method: req.method,
        points,
        duration
      });
      
      rateLimitErrorHandler(req, res);
    }
  };
};

// Reset rate limiter for a key (useful for testing or admin operations)
export const resetRateLimit = async (key: string, limiterType: keyof typeof rateLimiters): Promise<void> => {
  try {
    await rateLimiters[limiterType].delete(key);
    logger.info(`Rate limit reset for key: ${key}`, undefined, { limiterType });
  } catch (error) {
    logger.error('Failed to reset rate limit', error, { key, limiterType });
  }
};
