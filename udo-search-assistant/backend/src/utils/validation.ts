import Joi from 'joi';
import { UserRole, MunicipalityStatus } from '@/types';

// User Validation Schemas
export const userRegistrationSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'Please provide a valid email address',
    'any.required': 'Email is required'
  }),
  firstName: Joi.string().min(2).max(50).required().messages({
    'string.min': 'First name must be at least 2 characters long',
    'string.max': 'First name cannot exceed 50 characters',
    'any.required': 'First name is required'
  }),
  lastName: Joi.string().min(2).max(50).required().messages({
    'string.min': 'Last name must be at least 2 characters long',
    'string.max': 'Last name cannot exceed 50 characters',
    'any.required': 'Last name is required'
  }),
  password: Joi.string().min(8).pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]')).required().messages({
    'string.min': 'Password must be at least 8 characters long',
    'string.pattern.base': 'Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character',
    'any.required': 'Password is required'
  }),
  role: Joi.string().valid(...Object.values(UserRole)).default(UserRole.USER),
  municipalityId: Joi.string().optional()
});

export const userLoginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});

export const userUpdateSchema = Joi.object({
  firstName: Joi.string().min(2).max(50).optional(),
  lastName: Joi.string().min(2).max(50).optional(),
  role: Joi.string().valid(...Object.values(UserRole)).optional(),
  isActive: Joi.boolean().optional(),
  municipalityId: Joi.string().optional()
});

// Municipality Validation Schemas
export const municipalityCreateSchema = Joi.object({
  name: Joi.string().min(2).max(100).required().messages({
    'string.min': 'Municipality name must be at least 2 characters long',
    'string.max': 'Municipality name cannot exceed 100 characters',
    'any.required': 'Municipality name is required'
  }),
  code: Joi.string().alphanum().min(2).max(10).required().messages({
    'string.alphanum': 'Municipality code must contain only letters and numbers',
    'string.min': 'Municipality code must be at least 2 characters long',
    'string.max': 'Municipality code cannot exceed 10 characters',
    'any.required': 'Municipality code is required'
  }),
  region: Joi.string().min(2).max(50).required().messages({
    'string.min': 'Region must be at least 2 characters long',
    'string.max': 'Region cannot exceed 50 characters',
    'any.required': 'Region is required'
  }),
  population: Joi.number().integer().min(0).optional(),
  website: Joi.string().uri().optional(),
  contactEmail: Joi.string().email().optional(),
  contactPhone: Joi.string().pattern(new RegExp('^[\+]?[1-9]?[0-9]{7,15}$')).optional().messages({
    'string.pattern.base': 'Please provide a valid phone number'
  })
});

export const municipalityUpdateSchema = Joi.object({
  name: Joi.string().min(2).max(100).optional(),
  region: Joi.string().min(2).max(50).optional(),
  population: Joi.number().integer().min(0).optional(),
  website: Joi.string().uri().optional(),
  contactEmail: Joi.string().email().optional(),
  contactPhone: Joi.string().pattern(new RegExp('^[\+]?[1-9]?[0-9]{7,15}$')).optional(),
  status: Joi.string().valid(...Object.values(MunicipalityStatus)).optional()
});

// Search Validation Schemas
export const searchSchema = Joi.object({
  query: Joi.string().min(1).max(500).required().messages({
    'string.min': 'Search query cannot be empty',
    'string.max': 'Search query cannot exceed 500 characters',
    'any.required': 'Search query is required'
  }),
  municipalityIds: Joi.array().items(Joi.string()).optional(),
  filters: Joi.object({
    documentTypes: Joi.array().items(Joi.string()).optional(),
    dateRange: Joi.object({
      start: Joi.date().optional(),
      end: Joi.date().min(Joi.ref('start')).optional()
    }).optional(),
    categories: Joi.array().items(Joi.string()).optional(),
    tags: Joi.array().items(Joi.string()).optional()
  }).optional(),
  options: Joi.object({
    limit: Joi.number().integer().min(1).max(100).default(10),
    offset: Joi.number().integer().min(0).default(0),
    includeContent: Joi.boolean().default(false),
    highlightResults: Joi.boolean().default(true)
  }).optional()
});

// Document Validation Schemas
export const documentMetadataSchema = Joi.object({
  title: Joi.string().max(200).optional(),
  author: Joi.string().max(100).optional(),
  subject: Joi.string().max(200).optional(),
  keywords: Joi.array().items(Joi.string()).optional(),
  category: Joi.string().max(50).optional(),
  tags: Joi.array().items(Joi.string()).optional()
});

// Query Parameter Validation
export const paginationSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  sortBy: Joi.string().optional(),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc')
});

// ID Validation
export const mongoIdSchema = Joi.string().pattern(new RegExp('^[0-9a-fA-F]{24}$')).messages({
  'string.pattern.base': 'Invalid ID format'
});

// File Upload Validation
export const fileUploadSchema = Joi.object({
  municipalityId: mongoIdSchema.required(),
  metadata: documentMetadataSchema.optional()
});

// Utility function to validate and sanitize input
export const validateInput = <T>(schema: Joi.Schema, data: any): { error?: string; value?: T } => {
  const { error, value } = schema.validate(data, {
    abortEarly: false,
    allowUnknown: false,
    stripUnknown: true
  });

  if (error) {
    const errorMessage = error.details.map(detail => detail.message).join(', ');
    return { error: errorMessage };
  }

  return { value };
};

// Custom validation functions
export const isValidEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

export const isValidPassword = (password: string): boolean => {
  // At least 8 characters, 1 uppercase, 1 lowercase, 1 number, 1 special character
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
  return passwordRegex.test(password);
};

export const isValidMongoId = (id: string): boolean => {
  const mongoIdRegex = /^[0-9a-fA-F]{24}$/;
  return mongoIdRegex.test(id);
};

export const sanitizeString = (input: string): string => {
  return input.trim().replace(/[<>"'&]/g, '');
};

export const sanitizeSearchQuery = (query: string): string => {
  // Remove potentially harmful characters while preserving search functionality
  return query.trim().replace(/[<>"'&{}[\]\\]/g, '');
};
