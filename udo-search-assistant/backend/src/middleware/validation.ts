import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { validateInput } from '@/utils/validation';
import { logger } from '@/utils/logger';
import { AppError } from '@/types';

export const validate = (schema: Joi.Schema, source: 'body' | 'query' | 'params' = 'body') => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      let dataToValidate: any;
      
      switch (source) {
        case 'body':
          dataToValidate = req.body;
          break;
        case 'query':
          dataToValidate = req.query;
          break;
        case 'params':
          dataToValidate = req.params;
          break;
        default:
          dataToValidate = req.body;
      }

      const { error, value } = validateInput(schema, dataToValidate);
      
      if (error) {
        logger.warn('Validation failed', undefined, {
          url: req.url,
          method: req.method,
          source,
          error,
          data: dataToValidate
        });
        
        throw new AppError(error, 400);
      }

      // Replace the source data with validated and sanitized data
      switch (source) {
        case 'body':
          req.body = value;
          break;
        case 'query':
          req.query = value;
          break;
        case 'params':
          req.params = value;
          break;
      }
      
      next();
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          success: false,
          message: error.message,
          errors: error.message.split(', ')
        });
      } else {
        res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: ['Invalid request data']
        });
      }
    }
  };
};

// Validate multiple sources at once
export const validateMultiple = (validations: Array<{ schema: Joi.Schema; source: 'body' | 'query' | 'params' }>) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const errors: string[] = [];
      
      for (const validation of validations) {
        let dataToValidate: any;
        
        switch (validation.source) {
          case 'body':
            dataToValidate = req.body;
            break;
          case 'query':
            dataToValidate = req.query;
            break;
          case 'params':
            dataToValidate = req.params;
            break;
        }

        const { error, value } = validateInput(validation.schema, dataToValidate);
        
        if (error) {
          errors.push(`${validation.source}: ${error}`);
        } else {
          // Update the source with validated data
          switch (validation.source) {
            case 'body':
              req.body = { ...req.body, ...value };
              break;
            case 'query':
              req.query = { ...req.query, ...value };
              break;
            case 'params':
              req.params = { ...req.params, ...value };
              break;
          }
        }
      }
      
      if (errors.length > 0) {
        logger.warn('Multiple validation failed', undefined, {
          url: req.url,
          method: req.method,
          errors
        });
        
        throw new AppError(errors.join('; '), 400);
      }
      
      next();
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          success: false,
          message: error.message,
          errors: error.message.split('; ')
        });
      } else {
        res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: ['Invalid request data']
        });
      }
    }
  };
};

// File validation middleware
export const validateFileUpload = (options: {
  allowedMimeTypes?: string[];
  maxSize?: number;
  required?: boolean;
}) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const file = req.file;
      const {
        allowedMimeTypes = [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'text/plain',
          'text/html'
        ],
        maxSize = 50 * 1024 * 1024, // 50MB
        required = true
      } = options;

      if (!file && required) {
        throw new AppError('File is required', 400);
      }

      if (file) {
        // Check file size
        if (file.size > maxSize) {
          throw new AppError(`File size cannot exceed ${Math.round(maxSize / (1024 * 1024))}MB`, 400);
        }

        // Check MIME type
        if (!allowedMimeTypes.includes(file.mimetype)) {
          throw new AppError(
            `File type not allowed. Allowed types: ${allowedMimeTypes.join(', ')}`,
            400
          );
        }

        // Check file extension matches MIME type
        const fileName = file.originalname.toLowerCase();
        const isValidExtension = (
          (file.mimetype === 'application/pdf' && fileName.endsWith('.pdf')) ||
          (file.mimetype === 'application/msword' && fileName.endsWith('.doc')) ||
          (file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' && fileName.endsWith('.docx')) ||
          (file.mimetype === 'text/plain' && fileName.endsWith('.txt')) ||
          (file.mimetype === 'text/html' && (fileName.endsWith('.html') || fileName.endsWith('.htm')))
        );

        if (!isValidExtension) {
          throw new AppError('File extension does not match the content type', 400);
        }

        logger.debug('File validation passed', undefined, {
          filename: file.originalname,
          mimetype: file.mimetype,
          size: file.size
        });
      }

      next();
    } catch (error) {
      logger.error('File validation failed', error, {
        url: req.url,
        method: req.method,
        filename: req.file?.originalname,
        mimetype: req.file?.mimetype,
        size: req.file?.size
      });

      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          success: false,
          message: error.message
        });
      } else {
        res.status(400).json({
          success: false,
          message: 'File validation failed'
        });
      }
    }
  };
};

// Pagination validation middleware
export const validatePagination = () => {
  const paginationSchema = Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    sortBy: Joi.string().optional(),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc')
  });

  return validate(paginationSchema, 'query');
};

// ID parameter validation
export const validateMongoId = (paramName: string = 'id') => {
  const idSchema = Joi.object({
    [paramName]: Joi.string().pattern(/^[0-9a-fA-F]{24}$/).required().messages({
      'string.pattern.base': `Invalid ${paramName} format`
    })
  });

  return validate(idSchema, 'params');
};

// Custom validation for search queries
export const validateSearchQuery = () => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { query } = req.body;
      
      if (!query || typeof query !== 'string') {
        throw new AppError('Search query is required', 400);
      }

      // Basic sanitization - remove potentially harmful characters
      const sanitizedQuery = query.trim().replace(/[<>"'&{}[\]\\]/g, '');
      
      if (sanitizedQuery.length === 0) {
        throw new AppError('Search query cannot be empty after sanitization', 400);
      }

      if (sanitizedQuery.length > 500) {
        throw new AppError('Search query is too long (max 500 characters)', 400);
      }

      // Update the request with sanitized query
      req.body.query = sanitizedQuery;
      
      next();
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          success: false,
          message: error.message
        });
      } else {
        res.status(400).json({
          success: false,
          message: 'Search query validation failed'
        });
      }
    }
  };
};
