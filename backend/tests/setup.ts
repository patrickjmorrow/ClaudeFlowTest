/**
 * Jest test setup file
 * This file runs before all tests
 */

import { config } from 'dotenv';
import { logger } from '../src/utils/logger';

// Load test environment variables
config({ path: '.env.test' });

// Set test environment
process.env.NODE_ENV = 'test';

// Mock logger to reduce noise during tests
jest.mock('../src/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn()
  },
  logInfo: jest.fn(),
  logWarn: jest.fn(),
  logError: jest.fn(),
  logDebug: jest.fn()
}));

// Mock external services
jest.mock('@azure/cosmos', () => ({
  CosmosClient: jest.fn().mockImplementation(() => ({
    database: jest.fn().mockReturnValue({
      container: jest.fn().mockReturnValue({
        items: {
          create: jest.fn(),
          query: jest.fn().mockReturnValue({
            fetchAll: jest.fn().mockResolvedValue({ resources: [] })
          })
        },
        item: jest.fn().mockReturnValue({
          read: jest.fn(),
          replace: jest.fn(),
          delete: jest.fn()
        })
      })
    })
  }))
}));

jest.mock('@azure/storage-blob', () => ({
  BlobServiceClient: jest.fn().mockImplementation(() => ({
    getContainerClient: jest.fn().mockReturnValue({
      createIfNotExists: jest.fn(),
      getBlockBlobClient: jest.fn().mockReturnValue({
        uploadData: jest.fn(),
        download: jest.fn(),
        deleteIfExists: jest.fn(),
        url: 'https://mock-blob-url.com/file.pdf'
      }),
      getBlobClient: jest.fn().mockReturnValue({
        download: jest.fn(),
        deleteIfExists: jest.fn()
      })
    }))
  })),
  DefaultAzureCredential: jest.fn()
}));

jest.mock('@azure/search-documents', () => ({
  SearchClient: jest.fn().mockImplementation(() => ({
    search: jest.fn().mockResolvedValue({
      results: {
        [Symbol.asyncIterator]: async function* () {
          yield { document: { id: '1', content: 'test' }, score: 0.9 };
        }
      }
    }),
    uploadDocuments: jest.fn().mockResolvedValue({
      results: [{ succeeded: true }]
    }),
    deleteDocuments: jest.fn().mockResolvedValue({
      results: [{ succeeded: true }]
    })
  })),
  AzureKeyCredential: jest.fn()
}));

jest.mock('openai', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    beta: {
      assistants: {
        create: jest.fn().mockResolvedValue({
          id: 'asst_mock_id',
          name: 'Mock Assistant'
        }),
        update: jest.fn().mockResolvedValue({
          id: 'asst_mock_id',
          name: 'Updated Mock Assistant'
        }),
        retrieve: jest.fn().mockResolvedValue({
          id: 'asst_mock_id',
          name: 'Mock Assistant'
        }),
        del: jest.fn().mockResolvedValue({}),
        list: jest.fn().mockResolvedValue({
          data: [],
          has_more: false
        })
      },
      threads: {
        create: jest.fn().mockResolvedValue({
          id: 'thread_mock_id'
        }),
        del: jest.fn().mockResolvedValue({}),
        messages: {
          create: jest.fn().mockResolvedValue({
            id: 'msg_mock_id',
            content: [{ type: 'text', text: { value: 'Mock response' } }]
          }),
          list: jest.fn().mockResolvedValue({
            data: []
          })
        },
        runs: {
          create: jest.fn().mockResolvedValue({
            id: 'run_mock_id',
            status: 'queued'
          }),
          retrieve: jest.fn().mockResolvedValue({
            id: 'run_mock_id',
            status: 'completed'
          })
        }
      }
    },
    embeddings: {
      create: jest.fn().mockResolvedValue({
        data: [{ embedding: new Array(1536).fill(0.1) }]
      })
    },
    files: {
      create: jest.fn().mockResolvedValue({
        id: 'file_mock_id',
        filename: 'test.pdf'
      }),
      del: jest.fn().mockResolvedValue({})
    }
  }))
}));

// Mock bcryptjs
jest.mock('bcryptjs', () => ({
  hash: jest.fn().mockResolvedValue('hashed_password'),
  compare: jest.fn().mockResolvedValue(true)
}));

// Mock jsonwebtoken
jest.mock('jsonwebtoken', () => ({
  sign: jest.fn().mockReturnValue('mock_jwt_token'),
  verify: jest.fn().mockReturnValue({
    userId: 'user123',
    email: 'test@example.com',
    role: 'user'
  }),
  decode: jest.fn().mockReturnValue({
    userId: 'user123',
    email: 'test@example.com'
  })
}));

// Mock PDF parsing
jest.mock('pdf-parse', () => jest.fn().mockResolvedValue({
  text: 'Mock PDF content'
}));

// Mock mammoth for Word documents
jest.mock('mammoth', () => ({
  extractRawText: jest.fn().mockResolvedValue({
    value: 'Mock Word document content'
  })
}));

// Global test timeout
jest.setTimeout(30000);

// Suppress console.error during tests unless we're specifically testing error conditions
const originalConsoleError = console.error;
beforeEach(() => {
  console.error = jest.fn();
});

afterEach(() => {
  console.error = originalConsoleError;
  jest.clearAllMocks();
});

// Global test utilities
declare global {
  namespace jest {
    interface Matchers<R> {
      toBeValidUUID(): R;
      toBeValidDate(): R;
      toBeValidEmail(): R;
    }
  }
}

// Custom Jest matchers
expect.extend({
  toBeValidUUID(received: string) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const pass = uuidRegex.test(received);

    return {
      message: () => `expected ${received} to be a valid UUID`,
      pass
    };
  },

  toBeValidDate(received: any) {
    const pass = received instanceof Date && !isNaN(received.getTime());

    return {
      message: () => `expected ${received} to be a valid Date`,
      pass
    };
  },

  toBeValidEmail(received: string) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const pass = emailRegex.test(received);

    return {
      message: () => `expected ${received} to be a valid email address`,
      pass
    };
  }
});

export {};