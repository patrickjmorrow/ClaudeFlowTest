import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { ValidationError } from '@/utils/errors';
import { logger } from '@/utils/logger';
import { 
  municipalitySchemas, 
  documentSchemas, 
  searchSchemas, 
  chatSchemas, 
  userSchemas, 
  adminSchemas,
  fileValidation 
} from '@/utils/validation';

export class ValidationMiddleware {
  /**
   * Generic validation middleware
   */
  validate = (schema: Joi.ObjectSchema, source: 'body' | 'query' | 'params' = 'body') => {
    return (req: Request, res: Response, next: NextFunction): void => {
      try {
        const data = req[source];
        const { error, value } = schema.validate(data, { 
          abortEarly: false,
          stripUnknown: true
        });

        if (error) {
          const details = error.details.map(detail => ({
            field: detail.path.join('.'),
            message: detail.message,
            value: detail.context?.value
          }));

          logger.warn('Validation failed', {
            source,
            path: req.path,
            errors: details
          });

          res.status(400).json({
            success: false,
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Validation failed',
              details
            }
          });
          return;
        }

        // Replace with validated/cleaned data
        req[source] = value;
        next();

      } catch (error) {
        logger.error('Validation middleware error', error, { path: req.path });
        res.status(500).json({
          success: false,
          error: {
            code: 'VALIDATION_MIDDLEWARE_ERROR',
            message: 'Internal validation error'
          }
        });
      }
    };
  };

  /**
   * Validate file upload
   */
  validateFileUpload = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const file = req.file;
      
      if (!file) {
        res.status(400).json({
          success: false,
          error: {
            code: 'FILE_REQUIRED',
            message: 'File is required'
          }
        });
        return;
      }

      const errors = fileValidation.validateFile(file);
      
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          error: {
            code: 'FILE_VALIDATION_ERROR',
            message: 'File validation failed',
            details: errors
          }
        });
        return;
      }

      next();

    } catch (error) {
      logger.error('File validation error', error, { path: req.path });
      res.status(500).json({
        success: false,
        error: {
          code: 'FILE_VALIDATION_ERROR',
          message: 'File validation error'
        }
      });
    }
  };

  /**
   * Validate pagination parameters
   */
  validatePagination = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;

      if (page < 1) {
        res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_PAGE',
            message: 'Page must be greater than 0'
          }
        });
        return;
      }

      if (limit < 1 || limit > 100) {
        res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_LIMIT',
            message: 'Limit must be between 1 and 100'
          }
        });
        return;
      }

      req.query.page = page.toString();
      req.query.limit = limit.toString();
      
      next();

    } catch (error) {
      logger.error('Pagination validation error', error, { path: req.path });
      res.status(500).json({
        success: false,
        error: {
          code: 'PAGINATION_VALIDATION_ERROR',
          message: 'Pagination validation error'
        }
      });
    }
  };

  /**
   * Validate UUID parameter
   */
  validateUUID = (paramName: string = 'id') => {
    return (req: Request, res: Response, next: NextFunction): void => {
      const id = req.params[paramName];
      
      if (!id) {
        res.status(400).json({
          success: false,
          error: {
            code: 'PARAMETER_REQUIRED',
            message: `Parameter '${paramName}' is required`
          }
        });
        return;
      }

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      
      if (!uuidRegex.test(id)) {
        res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_UUID',
            message: `Invalid UUID format for parameter '${paramName}'`
          }
        });
        return;
      }

      next();
    };
  };

  /**
   * Municipality validation schemas
   */
  validateCreateMunicipality = this.validate(municipalitySchemas.create);
  validateUpdateMunicipality = this.validate(municipalitySchemas.update);

  /**
   * Document validation schemas
   */
  validateDocumentUpload = this.validate(documentSchemas.upload);
  validateDocumentQuery = this.validate(documentSchemas.query, 'query');

  /**
   * Search validation schemas
   */
  validateSearchRequest = this.validate(searchSchemas.search);

  /**
   * Chat validation schemas
   */
  validateChatMessage = this.validate(chatSchemas.message);
  validateChatSession = this.validate(chatSchemas.session);

  /**
   * User validation schemas
   */
  validateCreateUser = this.validate(userSchemas.create);
  validateUpdateUser = this.validate(userSchemas.update);

  /**
   * Admin validation schemas
   */
  validateStatisticsRequest = this.validate(adminSchemas.statistics, 'query');
  validateReindexRequest = this.validate(adminSchemas.reindex);

  /**
   * Auth validation schemas
   */
  validateLogin = this.validate(
    Joi.object({
      email: Joi.string().email().required(),
      password: Joi.string().optional(),
      azureToken: Joi.string().optional()
    }).or('password', 'azureToken')
  );

  validateRegister = this.validate(
    Joi.object({
      email: Joi.string().email().required(),
      name: Joi.string().min(2).max(100).required(),
      password: Joi.string().min(8).optional(),
      role: Joi.string().valid('super_admin', 'admin', 'municipality_admin', 'user').optional()
    })
  );

  validateChangePassword = this.validate(
    Joi.object({
      currentPassword: Joi.string().required(),
      newPassword: Joi.string().min(8).required()
    })
  );

  /**
   * Common parameter validations
   */
  validateMunicipalityId = this.validateUUID('municipalityId');
  validateDocumentId = this.validateUUID('documentId');
  validateSessionId = this.validateUUID('sessionId');
  validateUserId = this.validateUUID('userId');

  /**
   * Content type validation
   */
  requireJSON = (req: Request, res: Response, next: NextFunction): void => {
    if (req.method !== 'GET' && req.method !== 'DELETE') {
      const contentType = req.get('Content-Type');
      
      if (!contentType || !contentType.includes('application/json')) {
        res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_CONTENT_TYPE',
            message: 'Content-Type must be application/json'
          }
        });
        return;
      }
    }
    
    next();
  };

  /**
   * Request size validation
   */
  validateRequestSize = (maxSizeBytes: number = 10 * 1024 * 1024) => { // 10MB default
    return (req: Request, res: Response, next: NextFunction): void => {
      const contentLength = req.get('Content-Length');
      
      if (contentLength && parseInt(contentLength) > maxSizeBytes) {
        res.status(413).json({
          success: false,
          error: {
            code: 'REQUEST_TOO_LARGE',
            message: `Request size exceeds maximum allowed size of ${maxSizeBytes} bytes`
          }
        });
        return;
      }
      
      next();
    };
  };

  /**
   * Custom validation for specific endpoints
   */
  validateSearchQuery = (req: Request, res: Response, next: NextFunction): void => {
    const { query } = req.body;
    
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_SEARCH_QUERY',
          message: 'Search query is required and must be non-empty'
        }
      });
      return;
    }

    if (query.length > 500) {
      res.status(400).json({
        success: false,
        error: {
          code: 'SEARCH_QUERY_TOO_LONG',
          message: 'Search query must be less than 500 characters'
        }
      });
      return;
    }

    // Basic SQL injection protection
    const suspiciousPatterns = [
      /('|(\\x27)|(\\x2D)|(\\x00))/i,
      /(;|\||`|\\|'|\"|<|>)/i,
      /((\%3D)|(=))[^\n]*((\%27)|(')|((\%3B)|(;)))/i,
      /((\%27)|(')).*((\%6F)|o|(\%4F))((\%72)|r|(\%52))/i
    ];

    const hasSuspiciousPattern = suspiciousPatterns.some(pattern => pattern.test(query));
    
    if (hasSuspiciousPattern) {
      logger.warn('Suspicious search query detected', {
        query,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });
      
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_SEARCH_QUERY',
          message: 'Search query contains invalid characters'
        }
      });
      return;
    }

    next();
  };

  /**
   * Sanitize input
   */
  sanitizeInput = (req: Request, res: Response, next: NextFunction): void => {
    const sanitizeString = (str: string): string => {
      if (typeof str !== 'string') return str;
      
      return str
        .trim()
        .replace(/<script[^>]*>.*?<\/script>/gi, '')
        .replace(/<[^>]+>/g, '')
        .replace(/javascript:/gi, '')
        .replace(/on\w+\s*=/gi, '');
    };

    const sanitizeObject = (obj: any): any => {
      if (typeof obj === 'string') {
        return sanitizeString(obj);
      }
      
      if (Array.isArray(obj)) {
        return obj.map(sanitizeObject);
      }
      
      if (obj && typeof obj === 'object') {
        const sanitized: any = {};
        for (const [key, value] of Object.entries(obj)) {
          sanitized[key] = sanitizeObject(value);
        }
        return sanitized;
      }
      
      return obj;
    };

    if (req.body) {
      req.body = sanitizeObject(req.body);
    }
    
    if (req.query) {
      req.query = sanitizeObject(req.query);
    }

    next();
  };
}

// Create singleton instance
const validationMiddleware = new ValidationMiddleware();

// Export individual middleware functions
export const validate = validationMiddleware.validate;
export const validateFileUpload = validationMiddleware.validateFileUpload;
export const validatePagination = validationMiddleware.validatePagination;
export const validateUUID = validationMiddleware.validateUUID;
export const requireJSON = validationMiddleware.requireJSON;
export const validateRequestSize = validationMiddleware.validateRequestSize;
export const sanitizeInput = validationMiddleware.sanitizeInput;

// Municipality validations
export const validateCreateMunicipality = validationMiddleware.validateCreateMunicipality;
export const validateUpdateMunicipality = validationMiddleware.validateUpdateMunicipality;
export const validateMunicipalityId = validationMiddleware.validateMunicipalityId;

// Document validations
export const validateDocumentUpload = validationMiddleware.validateDocumentUpload;
export const validateDocumentQuery = validationMiddleware.validateDocumentQuery;
export const validateDocumentId = validationMiddleware.validateDocumentId;

// Search validations
export const validateSearchRequest = validationMiddleware.validateSearchRequest;
export const validateSearchQuery = validationMiddleware.validateSearchQuery;

// Chat validations
export const validateChatMessage = validationMiddleware.validateChatMessage;
export const validateChatSession = validationMiddleware.validateChatSession;
export const validateSessionId = validationMiddleware.validateSessionId;

// User validations
export const validateCreateUser = validationMiddleware.validateCreateUser;
export const validateUpdateUser = validationMiddleware.validateUpdateUser;
export const validateUserId = validationMiddleware.validateUserId;

// Auth validations
export const validateLogin = validationMiddleware.validateLogin;
export const validateRegister = validationMiddleware.validateRegister;
export const validateChangePassword = validationMiddleware.validateChangePassword;

// Admin validations
export const validateStatisticsRequest = validationMiddleware.validateStatisticsRequest;
export const validateReindexRequest = validationMiddleware.validateReindexRequest;

export default validationMiddleware;