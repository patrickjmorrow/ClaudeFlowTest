import { Request, Response, NextFunction } from 'express';
import { AppError, isOperationalError } from '@/utils/errors';
import { logger } from '@/utils/logger';
import { isDevelopment } from '@/utils/helpers';

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any;
    stack?: string;
  };
  metadata: {
    timestamp: string;
    requestId: string;
    path: string;
    method: string;
  };
}

export class ErrorHandlerMiddleware {
  /**
   * Global error handler
   */
  handle = (error: Error, req: Request, res: Response, next: NextFunction): void => {
    const requestId = req.headers['x-request-id'] as string || 'unknown';
    
    // Log error
    this.logError(error, req, requestId);

    // Handle different types of errors
    if (error instanceof AppError) {
      this.handleAppError(error, req, res, requestId);
    } else if (error.name === 'ValidationError') {
      this.handleValidationError(error, req, res, requestId);
    } else if (error.name === 'CastError') {
      this.handleCastError(error, req, res, requestId);
    } else if (error.name === 'JsonWebTokenError') {
      this.handleJWTError(error, req, res, requestId);
    } else if (error.name === 'MulterError') {
      this.handleMulterError(error, req, res, requestId);
    } else if (this.isCosmosError(error)) {
      this.handleCosmosError(error, req, res, requestId);
    } else if (this.isOpenAIError(error)) {
      this.handleOpenAIError(error, req, res, requestId);
    } else {
      this.handleGenericError(error, req, res, requestId);
    }
  };

  /**
   * 404 handler
   */
  notFound = (req: Request, res: Response, next: NextFunction): void => {
    const requestId = req.headers['x-request-id'] as string || 'unknown';
    
    logger.warn('Route not found', {
      requestId,
      path: req.path,
      method: req.method,
      ip: req.ip
    });

    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: `Route ${req.method} ${req.path} not found`
      },
      metadata: {
        timestamp: new Date().toISOString(),
        requestId,
        path: req.path,
        method: req.method
      }
    };

    res.status(404).json(errorResponse);
  };

  /**
   * Handle AppError instances
   */
  private handleAppError = (error: AppError, req: Request, res: Response, requestId: string): void => {
    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details
      },
      metadata: {
        timestamp: new Date().toISOString(),
        requestId,
        path: req.path,
        method: req.method
      }
    };

    // Include stack trace in development
    if (isDevelopment() && error.stack) {
      errorResponse.error.stack = error.stack;
    }

    res.status(error.statusCode).json(errorResponse);
  };

  /**
   * Handle validation errors
   */
  private handleValidationError = (error: Error, req: Request, res: Response, requestId: string): void => {
    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: error.message
      },
      metadata: {
        timestamp: new Date().toISOString(),
        requestId,
        path: req.path,
        method: req.method
      }
    };

    res.status(400).json(errorResponse);
  };

  /**
   * Handle cast errors (invalid IDs, etc.)
   */
  private handleCastError = (error: Error, req: Request, res: Response, requestId: string): void => {
    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code: 'INVALID_DATA_FORMAT',
        message: 'Invalid data format provided'
      },
      metadata: {
        timestamp: new Date().toISOString(),
        requestId,
        path: req.path,
        method: req.method
      }
    };

    res.status(400).json(errorResponse);
  };

  /**
   * Handle JWT errors
   */
  private handleJWTError = (error: Error, req: Request, res: Response, requestId: string): void => {
    let message = 'Authentication failed';
    
    if (error.message === 'jwt expired') {
      message = 'Token has expired';
    } else if (error.message === 'invalid token') {
      message = 'Invalid token provided';
    } else if (error.message === 'jwt malformed') {
      message = 'Malformed token';
    }

    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code: 'AUTHENTICATION_ERROR',
        message
      },
      metadata: {
        timestamp: new Date().toISOString(),
        requestId,
        path: req.path,
        method: req.method
      }
    };

    res.status(401).json(errorResponse);
  };

  /**
   * Handle Multer errors (file upload)
   */
  private handleMulterError = (error: any, req: Request, res: Response, requestId: string): void => {
    let message = 'File upload error';
    let statusCode = 400;

    switch (error.code) {
      case 'LIMIT_FILE_SIZE':
        message = 'File size too large';
        statusCode = 413;
        break;
      case 'LIMIT_FILE_COUNT':
        message = 'Too many files';
        break;
      case 'LIMIT_FIELD_KEY':
        message = 'Field name too long';
        break;
      case 'LIMIT_FIELD_VALUE':
        message = 'Field value too long';
        break;
      case 'LIMIT_FIELD_COUNT':
        message = 'Too many fields';
        break;
      case 'LIMIT_UNEXPECTED_FILE':
        message = 'Unexpected file field';
        break;
    }

    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code: 'FILE_UPLOAD_ERROR',
        message,
        details: error.field
      },
      metadata: {
        timestamp: new Date().toISOString(),
        requestId,
        path: req.path,
        method: req.method
      }
    };

    res.status(statusCode).json(errorResponse);
  };

  /**
   * Handle Cosmos DB errors
   */
  private handleCosmosError = (error: any, req: Request, res: Response, requestId: string): void => {
    let message = 'Database error';
    let statusCode = 500;
    let code = 'DATABASE_ERROR';

    if (error.code === 409) {
      message = 'Resource already exists';
      statusCode = 409;
      code = 'RESOURCE_CONFLICT';
    } else if (error.code === 404) {
      message = 'Resource not found';
      statusCode = 404;
      code = 'RESOURCE_NOT_FOUND';
    } else if (error.code === 429) {
      message = 'Too many requests';
      statusCode = 429;
      code = 'RATE_LIMIT_EXCEEDED';
    } else if (error.code === 400) {
      message = 'Invalid request to database';
      statusCode = 400;
      code = 'INVALID_DATABASE_REQUEST';
    }

    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code,
        message,
        details: isDevelopment() ? error.body?.message : undefined
      },
      metadata: {
        timestamp: new Date().toISOString(),
        requestId,
        path: req.path,
        method: req.method
      }
    };

    res.status(statusCode).json(errorResponse);
  };

  /**
   * Handle OpenAI API errors
   */
  private handleOpenAIError = (error: any, req: Request, res: Response, requestId: string): void => {
    let message = 'AI service error';
    let statusCode = 502;
    let code = 'AI_SERVICE_ERROR';

    if (error.status === 429) {
      message = 'AI service rate limit exceeded';
      statusCode = 429;
      code = 'AI_RATE_LIMIT';
    } else if (error.status === 401) {
      message = 'AI service authentication failed';
      statusCode = 502;
      code = 'AI_AUTH_ERROR';
    } else if (error.status === 400) {
      message = 'Invalid request to AI service';
      statusCode = 400;
      code = 'INVALID_AI_REQUEST';
    } else if (error.status >= 500) {
      message = 'AI service unavailable';
      statusCode = 503;
      code = 'AI_SERVICE_UNAVAILABLE';
    }

    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code,
        message,
        details: isDevelopment() ? error.message : undefined
      },
      metadata: {
        timestamp: new Date().toISOString(),
        requestId,
        path: req.path,
        method: req.method
      }
    };

    res.status(statusCode).json(errorResponse);
  };

  /**
   * Handle generic errors
   */
  private handleGenericError = (error: Error, req: Request, res: Response, requestId: string): void => {
    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
        details: isDevelopment() ? error.message : undefined,
        stack: isDevelopment() ? error.stack : undefined
      },
      metadata: {
        timestamp: new Date().toISOString(),
        requestId,
        path: req.path,
        method: req.method
      }
    };

    res.status(500).json(errorResponse);
  };

  /**
   * Log error with appropriate level
   */
  private logError = (error: Error, req: Request, requestId: string): void => {
    const logData = {
      requestId,
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack
      },
      request: {
        method: req.method,
        path: req.path,
        query: req.query,
        body: this.sanitizeBody(req.body),
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        userId: req.user?.id
      }
    };

    if (error instanceof AppError && error.isOperational) {
      // Operational errors are expected, log as warning
      logger.warn('Operational error occurred', logData);
    } else {
      // Programming errors or unexpected issues, log as error
      logger.error('Unexpected error occurred', logData);
    }
  };

  /**
   * Sanitize request body for logging
   */
  private sanitizeBody = (body: any): any => {
    if (!body || typeof body !== 'object') {
      return body;
    }

    const sensitiveFields = ['password', 'token', 'apiKey', 'secret', 'authorization'];
    const sanitized = { ...body };

    for (const field of sensitiveFields) {
      if (sanitized[field]) {
        sanitized[field] = '[REDACTED]';
      }
    }

    return sanitized;
  };

  /**
   * Check if error is from Cosmos DB
   */
  private isCosmosError = (error: any): boolean => {
    return error.name === 'CosmosError' || 
           error.name === 'DatabaseError' ||
           (error.code && typeof error.code === 'number' && error.body);
  };

  /**
   * Check if error is from OpenAI API
   */
  private isOpenAIError = (error: any): boolean => {
    return error.name === 'OpenAIError' ||
           (error.status && error.type === 'invalid_request_error') ||
           (error.error && error.error.type);
  };
}

// Create singleton instance
const errorHandler = new ErrorHandlerMiddleware();

// Export middleware functions
export const handleErrors = errorHandler.handle;
export const handleNotFound = errorHandler.notFound;

export default errorHandler;