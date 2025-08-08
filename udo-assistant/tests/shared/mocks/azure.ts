/**
 * Azure Services Mocks
 * Mock implementations of Azure SDK services for testing
 */

import { jest } from '@jest/globals';
import { CosmosClient, Database, Container } from '@azure/cosmos';
import { BlobServiceClient, ContainerClient, BlobClient } from '@azure/storage-blob';
import { SearchClient, SearchIndexClient } from '@azure/search-documents';
import { mockDocuments, mockSearchResults } from '../fixtures/documents';
import { mockMunicipalities, mockMunicipalitySmall } from '../fixtures/municipalities';
import { mockMunicipalityAssistant } from '../fixtures/assistants';

// Cosmos DB Mocks
export const mockCosmosContainer = {
  items: {
    create: jest.fn().mockResolvedValue({
      resource: mockMunicipalitySmall,
      statusCode: 201
    }),
    query: jest.fn().mockReturnValue({
      fetchAll: jest.fn().mockResolvedValue({
        resources: [mockMunicipalitySmall],
        requestCharge: 2.5
      })
    }),
    read: jest.fn().mockResolvedValue({
      resource: mockMunicipalitySmall,
      statusCode: 200
    }),
    replace: jest.fn().mockResolvedValue({
      resource: mockMunicipalitySmall,
      statusCode: 200
    }),
    delete: jest.fn().mockResolvedValue({
      statusCode: 204
    }),
    readAll: jest.fn().mockReturnValue({
      fetchAll: jest.fn().mockResolvedValue({
        resources: mockMunicipalities,
        requestCharge: 3.2
      })
    })
  }
} as jest.Mocked<Container>;

export const mockCosmosDatabase = {
  container: jest.fn().mockReturnValue(mockCosmosContainer),
  containers: {
    create: jest.fn().mockResolvedValue({
      container: mockCosmosContainer,
      statusCode: 201
    }),
    createIfNotExists: jest.fn().mockResolvedValue({
      container: mockCosmosContainer,
      statusCode: 201
    })
  }
} as jest.Mocked<Database>;

export const mockCosmosClient = {
  database: jest.fn().mockReturnValue(mockCosmosDatabase),
  databases: {
    create: jest.fn().mockResolvedValue({
      database: mockCosmosDatabase,
      statusCode: 201
    }),
    createIfNotExists: jest.fn().mockResolvedValue({
      database: mockCosmosDatabase,
      statusCode: 201
    })
  }
} as jest.Mocked<CosmosClient>;

// Blob Storage Mocks
export const mockBlobClient = {
  upload: jest.fn().mockResolvedValue({
    requestId: 'test-request-id',
    date: new Date(),
    etag: 'test-etag',
    lastModified: new Date(),
    contentMD5: Buffer.from('test-md5'),
    clientRequestId: 'test-client-id',
    version: '2021-04-10'
  }),
  download: jest.fn().mockResolvedValue({
    readableStreamBody: Buffer.from('mock file content'),
    contentLength: 1024,
    contentType: 'application/pdf'
  }),
  deleteIfExists: jest.fn().mockResolvedValue({
    succeeded: true,
    errorCode: undefined
  }),
  exists: jest.fn().mockResolvedValue(true),
  getProperties: jest.fn().mockResolvedValue({
    contentLength: 1024,
    contentType: 'application/pdf',
    lastModified: new Date(),
    etag: 'test-etag'
  })
} as jest.Mocked<BlobClient>;

export const mockContainerClient = {
  getBlobClient: jest.fn().mockReturnValue(mockBlobClient),
  listBlobsFlat: jest.fn().mockReturnValue({
    [Symbol.asyncIterator]: async function* () {
      yield {
        name: 'test-document-001.pdf',
        properties: {
          contentLength: 1024,
          lastModified: new Date(),
          contentType: 'application/pdf'
        }
      };
    }
  }),
  createIfNotExists: jest.fn().mockResolvedValue({
    succeeded: true,
    errorCode: undefined
  })
} as jest.Mocked<ContainerClient>;

export const mockBlobServiceClient = {
  getContainerClient: jest.fn().mockReturnValue(mockContainerClient)
} as jest.Mocked<BlobServiceClient>;

// Azure Search Mocks
export const mockSearchClient = {
  search: jest.fn().mockResolvedValue({
    results: mockSearchResults.map(result => ({
      ...result,
      document: result.document
    })),
    count: mockSearchResults.length
  }),
  uploadDocuments: jest.fn().mockResolvedValue({
    results: [{
      key: 'test-doc-1',
      status: true,
      errorMessage: null,
      statusCode: 201
    }]
  }),
  deleteDocuments: jest.fn().mockResolvedValue({
    results: [{
      key: 'test-doc-1',
      status: true,
      errorMessage: null,
      statusCode: 200
    }]
  }),
  getDocument: jest.fn().mockResolvedValue(mockSearchResults[0].document),
  suggest: jest.fn().mockResolvedValue({
    results: [{
      text: 'zoning ordinance',
      document: mockSearchResults[0].document
    }]
  })
} as jest.Mocked<SearchClient>;

export const mockSearchIndexClient = {
  createIndex: jest.fn().mockResolvedValue({
    name: 'test-index',
    fields: []
  }),
  createOrUpdateIndex: jest.fn().mockResolvedValue({
    name: 'test-index',
    fields: []
  }),
  deleteIndex: jest.fn().mockResolvedValue(undefined),
  getIndex: jest.fn().mockResolvedValue({
    name: 'test-index',
    fields: []
  }),
  listIndexes: jest.fn().mockResolvedValue([{
    name: 'test-index',
    fields: []
  }])
} as jest.Mocked<SearchIndexClient>;

// Helper function to reset all mocks
export const resetAzureMocks = () => {
  // Reset Cosmos mocks
  mockCosmosContainer.items.create.mockClear();
  mockCosmosContainer.items.query.mockClear();
  mockCosmosContainer.items.read.mockClear();
  mockCosmosContainer.items.replace.mockClear();
  mockCosmosContainer.items.delete.mockClear();
  
  // Reset Blob Storage mocks
  mockBlobClient.upload.mockClear();
  mockBlobClient.download.mockClear();
  mockBlobClient.deleteIfExists.mockClear();
  mockBlobClient.exists.mockClear();
  
  // Reset Search mocks
  mockSearchClient.search.mockClear();
  mockSearchClient.uploadDocuments.mockClear();
  mockSearchClient.deleteDocuments.mockClear();
};

// Mock factory functions
export const createMockCosmosClient = () => mockCosmosClient;
export const createMockBlobServiceClient = () => mockBlobServiceClient;
export const createMockSearchClient = () => mockSearchClient;