import Joi from 'joi';
import { DocumentType, UserRole } from '@/models';

// Common validation schemas
export const commonSchemas = {
  id: Joi.string().uuid().required(),
  email: Joi.string().email().required(),
  url: Joi.string().uri().optional(),
  phone: Joi.string().pattern(/^\+?[\d\s\-\(\)]+$/).optional(),
  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20)
  }),
  dateRange: Joi.object({
    start: Joi.date().iso().required(),
    end: Joi.date().iso().greater(Joi.ref('start')).required()
  })
};

// Municipality validation schemas
export const municipalitySchemas = {
  create: Joi.object({
    name: Joi.string().min(2).max(100).required(),
    description: Joi.string().max(500).optional(),
    state: Joi.string().length(2).uppercase().required(),
    county: Joi.string().max(50).optional(),
    population: Joi.number().integer().min(0).optional(),
    website: commonSchemas.url,
    contactEmail: commonSchemas.email.optional(),
    contactPhone: commonSchemas.phone,
    ragConfig: Joi.object({
      vectorDimensions: Joi.number().integer().min(100).max(3072).optional(),
      similarityThreshold: Joi.number().min(0).max(1).optional(),
      maxResults: Joi.number().integer().min(1).max(50).optional(),
      chunkSize: Joi.number().integer().min(100).max(5000).optional(),
      chunkOverlap: Joi.number().integer().min(0).max(1000).optional(),
      embeddingModel: Joi.string().optional(),
      chatModel: Joi.string().optional(),
      temperature: Joi.number().min(0).max(2).optional(),
      maxTokens: Joi.number().integer().min(100).max(8000).optional(),
      systemPrompt: Joi.string().max(2000).optional()
    }).optional(),
    metadata: Joi.object().pattern(Joi.string(), Joi.any()).optional()
  }),
  
  update: Joi.object({
    name: Joi.string().min(2).max(100).optional(),
    description: Joi.string().max(500).optional(),
    state: Joi.string().length(2).uppercase().optional(),
    county: Joi.string().max(50).optional(),
    population: Joi.number().integer().min(0).optional(),
    website: commonSchemas.url,
    contactEmail: commonSchemas.email.optional(),
    contactPhone: commonSchemas.phone,
    isActive: Joi.boolean().optional(),
    ragConfig: Joi.object({
      vectorDimensions: Joi.number().integer().min(100).max(3072).optional(),
      similarityThreshold: Joi.number().min(0).max(1).optional(),
      maxResults: Joi.number().integer().min(1).max(50).optional(),
      chunkSize: Joi.number().integer().min(100).max(5000).optional(),
      chunkOverlap: Joi.number().integer().min(0).max(1000).optional(),
      embeddingModel: Joi.string().optional(),
      chatModel: Joi.string().optional(),
      temperature: Joi.number().min(0).max(2).optional(),
      maxTokens: Joi.number().integer().min(100).max(8000).optional(),
      systemPrompt: Joi.string().max(2000).optional()
    }).optional(),
    metadata: Joi.object().pattern(Joi.string(), Joi.any()).optional()
  }).min(1)
};

// Document validation schemas
export const documentSchemas = {
  upload: Joi.object({
    municipalityId: commonSchemas.id,
    documentType: Joi.string().valid(...Object.values(DocumentType)).required(),
    tags: Joi.array().items(Joi.string().max(50)).max(10).optional(),
    metadata: Joi.object().pattern(Joi.string(), Joi.any()).optional()
  }),
  
  query: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    municipalityId: commonSchemas.id.optional(),
    documentType: Joi.string().valid(...Object.values(DocumentType)).optional(),
    status: Joi.string().valid('pending', 'processing', 'completed', 'failed').optional(),
    tags: Joi.array().items(Joi.string()).optional()
  })
};

// Search validation schemas
export const searchSchemas = {
  search: Joi.object({
    query: Joi.string().min(1).max(500).required(),
    municipalityId: commonSchemas.id,
    limit: Joi.number().integer().min(1).max(50).default(10),
    offset: Joi.number().integer().min(0).default(0),
    filters: Joi.object({
      documentTypes: Joi.array().items(Joi.string().valid(...Object.values(DocumentType))).optional(),
      tags: Joi.array().items(Joi.string()).optional(),
      dateRange: commonSchemas.dateRange.optional()
    }).optional()
  })
};

// Chat validation schemas
export const chatSchemas = {
  message: Joi.object({
    message: Joi.string().min(1).max(2000).required(),
    municipalityId: commonSchemas.id,
    sessionId: commonSchemas.id.optional(),
    context: Joi.object({
      includeHistory: Joi.boolean().default(true),
      maxHistoryMessages: Joi.number().integer().min(1).max(50).default(10)
    }).optional()
  }),
  
  session: Joi.object({
    title: Joi.string().max(200).optional(),
    metadata: Joi.object().pattern(Joi.string(), Joi.any()).optional()
  })
};

// User validation schemas
export const userSchemas = {
  create: Joi.object({
    email: commonSchemas.email,
    name: Joi.string().min(2).max(100).required(),
    role: Joi.string().valid(...Object.values(UserRole)).required(),
    municipalityAccess: Joi.array().items(commonSchemas.id).default([]),
    permissions: Joi.array().items(Joi.string()).default([]),
    preferences: Joi.object({
      theme: Joi.string().valid('light', 'dark', 'auto').optional(),
      language: Joi.string().length(2).optional(),
      notifications: Joi.object({
        email: Joi.boolean().default(true),
        browser: Joi.boolean().default(true)
      }).optional(),
      searchSettings: Joi.object({
        resultsPerPage: Joi.number().integer().min(5).max(100).default(20),
        defaultMunicipality: commonSchemas.id.optional()
      }).optional()
    }).optional()
  }),
  
  update: Joi.object({
    name: Joi.string().min(2).max(100).optional(),
    role: Joi.string().valid(...Object.values(UserRole)).optional(),
    municipalityAccess: Joi.array().items(commonSchemas.id).optional(),
    permissions: Joi.array().items(Joi.string()).optional(),
    isActive: Joi.boolean().optional(),
    preferences: Joi.object({
      theme: Joi.string().valid('light', 'dark', 'auto').optional(),
      language: Joi.string().length(2).optional(),
      notifications: Joi.object({
        email: Joi.boolean().optional(),
        browser: Joi.boolean().optional()
      }).optional(),
      searchSettings: Joi.object({
        resultsPerPage: Joi.number().integer().min(5).max(100).optional(),
        defaultMunicipality: commonSchemas.id.optional()
      }).optional()
    }).optional()
  }).min(1)
};

// Admin validation schemas
export const adminSchemas = {
  statistics: Joi.object({
    timeframe: Joi.string().valid('24h', '7d', '30d', '90d').default('30d'),
    includeUsage: Joi.boolean().default(true),
    includePerformance: Joi.boolean().default(true)
  }),
  
  reindex: Joi.object({
    municipalityId: commonSchemas.id,
    force: Joi.boolean().default(false),
    documentTypes: Joi.array().items(Joi.string().valid(...Object.values(DocumentType))).optional()
  })
};

// File upload validation
export const fileValidation = {
  // Supported file types for document upload
  allowedMimeTypes: [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
    'application/msword', // .doc
    'text/plain',
    'text/html'
  ],
  
  // Maximum file size (50MB)
  maxFileSize: 50 * 1024 * 1024,
  
  // Validate file
  validateFile: (file: Express.Multer.File) => {
    const errors: string[] = [];
    
    if (!fileValidation.allowedMimeTypes.includes(file.mimetype)) {
      errors.push(`File type ${file.mimetype} is not supported. Allowed types: PDF, DOCX, DOC, TXT, HTML`);
    }
    
    if (file.size > fileValidation.maxFileSize) {
      errors.push(`File size ${(file.size / 1024 / 1024).toFixed(2)}MB exceeds maximum allowed size of ${fileValidation.maxFileSize / 1024 / 1024}MB`);
    }
    
    if (file.originalname.length > 255) {
      errors.push('Filename is too long (maximum 255 characters)');
    }
    
    return errors;
  }
};

// Validation helper functions
export const validateRequest = (schema: Joi.ObjectSchema, data: any) => {
  const { error, value } = schema.validate(data, { abortEarly: false });
  
  if (error) {
    const details = error.details.map(detail => ({
      field: detail.path.join('.'),
      message: detail.message
    }));
    
    throw new Error(`Validation failed: ${details.map(d => `${d.field}: ${d.message}`).join(', ')}`);
  }
  
  return value;
};

export const validateId = (id: string, fieldName: string = 'id') => {
  const { error } = commonSchemas.id.validate(id);
  if (error) {
    throw new Error(`Invalid ${fieldName}: ${error.message}`);
  }
};

export const validatePagination = (query: any) => {
  return validateRequest(commonSchemas.pagination, query);
};