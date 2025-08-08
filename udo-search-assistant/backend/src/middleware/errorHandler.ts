import { Request, Response, NextFunction } from 'express';
import { AppError } from '@/types';
import { logger } from '@/utils/logger';

// Global error handling middleware
export const errorHandler = (
  error: Error | AppError,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  let statusCode = 500;
  let message = 'Internal server error';
  let errors: string[] = [];
  let stack: string | undefined;

  // Log the error
  logger.error('Request error', error, {
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: (req as any).user?.id,
    requestId: req.header('x-request-id')
  });

  // Handle different error types
  if (error instanceof AppError) {
    // Custom application errors
    statusCode = error.statusCode;
    message = error.message;
    if (process.env.NODE_ENV === 'development') {
      stack = error.stack;
    }
  } else if (error.name === 'ValidationError') {
    // Mongoose validation errors
    statusCode = 400;
    message = 'Validation error';
    errors = Object.values((error as any).errors).map((err: any) => err.message);
  } else if (error.name === 'CastError') {
    // Mongoose cast errors (invalid ObjectId)
    statusCode = 400;
    message = 'Invalid ID format';
  } else if (error.name === 'MongoError' || error.name === 'MongoServerError') {
    // MongoDB errors
    const mongoError = error as any;
    if (mongoError.code === 11000) {
      // Duplicate key error
      statusCode = 409;
      message = 'Resource already exists';
      const field = Object.keys(mongoError.keyValue)[0];
      errors = [`${field} already exists`];
    } else {
      statusCode = 500;
      message = 'Database error';
    }
  } else if (error.name === 'JsonWebTokenError') {
    // JWT errors
    statusCode = 401;
    message = 'Invalid token';
  } else if (error.name === 'TokenExpiredError') {
    // JWT expiration
    statusCode = 401;
    message = 'Token expired';
  } else if (error.name === 'MulterError') {
    // File upload errors
    const multerError = error as any;
    statusCode = 400;
    switch (multerError.code) {
      case 'LIMIT_FILE_SIZE':
        message = 'File size too large';
        break;
      case 'LIMIT_FILE_COUNT':
        message = 'Too many files';
        break;
      case 'LIMIT_UNEXPECTED_FILE':
        message = 'Unexpected file field';
        break;
      default:
        message = 'File upload error';
    }
  } else if (error.name === 'SyntaxError' && 'body' in error) {
    // JSON parsing errors
    statusCode = 400;
    message = 'Invalid JSON format';
  } else {
    // Generic server errors
    statusCode = 500;
    message = process.env.NODE_ENV === 'production' ? 'Internal server error' : error.message;
    if (process.env.NODE_ENV === 'development') {
      stack = error.stack;
    }
  }

  // Prepare error response
  const errorResponse: any = {
    success: false,
    message,
    ...(errors.length > 0 && { errors }),
    ...(process.env.NODE_ENV === 'development' && { stack }),
    timestamp: new Date().toISOString(),
    path: req.url,
    method: req.method
  };

  // Add request ID if available
  const requestId = req.header('x-request-id');
  if (requestId) {
    errorResponse.requestId = requestId;
  }

  // Send error response
  res.status(statusCode).json(errorResponse);
};

// 404 Not Found middleware
export const notFoundHandler = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const error = new AppError(`Route ${req.method} ${req.url} not found`, 404);
  next(error);
};

// Async error wrapper
export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Rate limit error handler
export const rateLimitErrorHandler = (
  req: Request,
  res: Response
): void => {
  logger.warn('Rate limit exceeded', undefined, {
    ip: req.ip,
    url: req.url,
    method: req.method,
    userAgent: req.get('User-Agent')
  });

  res.status(429).json({
    success: false,
    message: 'Too many requests, please try again later',
    retryAfter: '1 minute'
  });
};
