export class AppError extends Error {
  public statusCode: number;
  public code: string;
  public isOperational: boolean;
  public details?: any;

  constructor(
    message: string,
    statusCode: number = 500,
    code: string = 'INTERNAL_ERROR',
    isOperational: boolean = true,
    details?: any
  ) {
    super(message);
    
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    this.details = details;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

// Predefined error classes
export class ValidationError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 400, 'VALIDATION_ERROR', true, details);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string = 'Resource') {
    super(`${resource} not found`, 404, 'NOT_FOUND');
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = 'Unauthorized access') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Forbidden access') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409, 'CONFLICT');
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message: string = 'Too many requests') {
    super(message, 429, 'TOO_MANY_REQUESTS');
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(service: string) {
    super(`${service} service is currently unavailable`, 503, 'SERVICE_UNAVAILABLE');
  }
}

export class ExternalServiceError extends AppError {
  constructor(service: string, originalError?: any) {
    super(
      `External service error: ${service}`,
      502,
      'EXTERNAL_SERVICE_ERROR',
      true,
      originalError
    );
  }
}

export class DocumentProcessingError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 422, 'DOCUMENT_PROCESSING_ERROR', true, details);
  }
}

export class OpenAIError extends AppError {
  constructor(message: string, details?: any) {
    super(`OpenAI API Error: ${message}`, 502, 'OPENAI_ERROR', true, details);
  }
}

export class AzureError extends AppError {
  constructor(service: string, message: string, details?: any) {
    super(`Azure ${service} Error: ${message}`, 502, 'AZURE_ERROR', true, details);
  }
}

// Error factory functions
export const createValidationError = (field: string, message: string) => {
  return new ValidationError(`Validation failed for field '${field}': ${message}`, { field, message });
};

export const createNotFoundError = (resourceType: string, identifier: string) => {
  return new NotFoundError(`${resourceType} with identifier '${identifier}' not found`);
};

export const createConflictError = (resource: string, field: string, value: string) => {
  return new ConflictError(`${resource} with ${field} '${value}' already exists`);
};

// Type guard for operational errors
export const isOperationalError = (error: any): boolean => {
  return error instanceof AppError && error.isOperational;
};