/**
 * Jest Integration Test Setup
 * Configures the testing environment for integration tests
 */

import { TextEncoder, TextDecoder } from 'util';
import { setupServer } from 'msw/node';
import { DefaultBodyType, MockedRequest, RestHandler } from 'msw';

// Polyfills
global.TextEncoder = TextEncoder;
global.TextDecoder = TextDecoder;

// MSW server for mocking external APIs
export const server = setupServer();

// Environment variables for integration testing
process.env = {
  ...process.env,
  NODE_ENV: 'test',
  OPENAI_API_KEY: 'test-openai-key',
  AZURE_COSMOS_CONNECTION_STRING: 'AccountEndpoint=https://test-cosmos.documents.azure.com:443/;AccountKey=test-key==;',
  AZURE_STORAGE_CONNECTION_STRING: 'DefaultEndpointsProtocol=https;AccountName=teststorage;AccountKey=test-key==;EndpointSuffix=core.windows.net',
  AZURE_SEARCH_ENDPOINT: 'https://test-search.search.windows.net',
  AZURE_SEARCH_API_KEY: 'test-search-key',
  REDIS_URL: 'redis://localhost:6379/1',
  PORT: '3001',
  LOG_LEVEL: 'error',
  TEST_TIMEOUT: '30000'
};

// Start server before all tests
beforeAll(() => {
  server.listen({
    onUnhandledRequest: 'error'
  });
});

// Reset handlers after each test
afterEach(() => {
  server.resetHandlers();
});

// Stop server after all tests
afterAll(() => {
  server.close();
});

// Increase timeout for integration tests
jest.setTimeout(30000);

// Mock console for cleaner output
const originalConsoleError = console.error;
beforeAll(() => {
  console.error = (...args: any[]) => {
    // Suppress known warnings that don't affect tests
    if (
      args[0]?.includes?.('Warning: ReactDOM.render') ||
      args[0]?.includes?.('Warning: An invalid form control')
    ) {
      return;
    }
    originalConsoleError.call(console, ...args);
  };
});

afterAll(() => {
  console.error = originalConsoleError;
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Clean up resources after each test
afterEach(async () => {
  jest.clearAllMocks();
  
  // Clear any test data
  await cleanupTestData();
});

async function cleanupTestData(): Promise<void> {
  // Implement cleanup logic for test data
  // This would typically involve clearing test databases, files, etc.
}

export {};