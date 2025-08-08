/**
 * OpenAI API Mocks
 * Mock implementations of OpenAI client for testing
 */

import { jest } from '@jest/globals';
import OpenAI from 'openai';
import { mockAssistantResponse, mockMunicipalityAssistant, mockChatMessage } from '../fixtures/assistants';

// Mock OpenAI Assistant
export const mockOpenAIAssistant = {
  id: 'asst_test123',
  object: 'assistant',
  created_at: 1706177200,
  name: 'Smallville Citizen Assistant',
  description: 'AI assistant for Smallville providing citizen-focused municipal information and guidance.',
  model: 'gpt-4-turbo-preview',
  instructions: 'Provide helpful, accurate information about municipal services and regulations.',
  tools: [
    { type: 'file_search' },
    {
      type: 'function',
      function: {
        name: 'search_documents',
        description: 'Search municipal documents',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Search query' }
          },
          required: ['query']
        }
      }
    }
  ],
  tool_resources: {
    file_search: {
      vector_store_ids: ['vs_test123']
    }
  },
  metadata: {
    municipalityId: 'test-municipality-small',
    assistantType: 'citizen'
  },
  temperature: 0.3,
  top_p: 1,
  response_format: 'auto'
};

// Mock OpenAI Thread
export const mockOpenAIThread = {
  id: 'thread_test123',
  object: 'thread',
  created_at: 1706184000,
  metadata: {
    userId: 'user_test123',
    municipalityId: 'test-municipality-small'
  },
  tool_resources: {}
};

// Mock OpenAI Message
export const mockOpenAIMessage = {
  id: 'msg_test123',
  object: 'thread.message',
  created_at: 1706184100,
  assistant_id: 'asst_test123',
  thread_id: 'thread_test123',
  run_id: 'run_test123',
  role: 'assistant' as const,
  content: [
    {
      type: 'text' as const,
      text: {
        value: mockAssistantResponse.content,
        annotations: []
      }
    }
  ],
  attachments: [],
  metadata: {}
};

// Mock OpenAI Run
export const mockOpenAIRun = {
  id: 'run_test123',
  object: 'thread.run',
  created_at: 1706184100,
  assistant_id: 'asst_test123',
  thread_id: 'thread_test123',
  status: 'completed' as const,
  started_at: 1706184100,
  expires_at: 1706187700,
  cancelled_at: null,
  failed_at: null,
  completed_at: 1706184105,
  last_error: null,
  model: 'gpt-4-turbo-preview',
  instructions: 'Provide helpful, accurate information about municipal services and regulations.',
  tools: [
    { type: 'file_search' }
  ],
  metadata: {},
  incomplete_details: null,
  usage: {
    prompt_tokens: 120,
    completion_tokens: 48,
    total_tokens: 168
  },
  temperature: 0.3,
  top_p: 1,
  max_prompt_tokens: 4000,
  max_completion_tokens: 2000,
  truncation_strategy: {
    type: 'auto',
    last_messages: null
  },
  tool_choice: 'auto',
  response_format: 'auto'
};

// Mock vector store
export const mockVectorStore = {
  id: 'vs_test123',
  object: 'vector_store',
  created_at: 1706177200,
  name: 'Smallville Documents',
  usage_bytes: 5242880, // 5MB
  file_counts: {
    in_progress: 0,
    completed: 3,
    failed: 0,
    cancelled: 0,
    total: 3
  },
  status: 'completed' as const,
  expires_after: null,
  expires_at: null,
  last_active_at: 1706184105,
  metadata: {
    municipalityId: 'test-municipality-small'
  }
};

// Mock OpenAI client
export const mockOpenAIClient = {
  beta: {
    assistants: {
      create: jest.fn().mockResolvedValue(mockOpenAIAssistant),
      retrieve: jest.fn().mockResolvedValue(mockOpenAIAssistant),
      update: jest.fn().mockResolvedValue(mockOpenAIAssistant),
      del: jest.fn().mockResolvedValue({ id: 'asst_test123', object: 'assistant.deleted', deleted: true }),
      list: jest.fn().mockResolvedValue({
        object: 'list',
        data: [mockOpenAIAssistant],
        first_id: 'asst_test123',
        last_id: 'asst_test123',
        has_more: false
      })
    },
    threads: {
      create: jest.fn().mockResolvedValue(mockOpenAIThread),
      retrieve: jest.fn().mockResolvedValue(mockOpenAIThread),
      update: jest.fn().mockResolvedValue(mockOpenAIThread),
      del: jest.fn().mockResolvedValue({ id: 'thread_test123', object: 'thread.deleted', deleted: true }),
      messages: {
        create: jest.fn().mockResolvedValue(mockOpenAIMessage),
        list: jest.fn().mockResolvedValue({
          object: 'list',
          data: [mockOpenAIMessage],
          first_id: 'msg_test123',
          last_id: 'msg_test123',
          has_more: false
        }),
        retrieve: jest.fn().mockResolvedValue(mockOpenAIMessage),
        update: jest.fn().mockResolvedValue(mockOpenAIMessage)
      },
      runs: {
        create: jest.fn().mockResolvedValue(mockOpenAIRun),
        retrieve: jest.fn().mockResolvedValue(mockOpenAIRun),
        update: jest.fn().mockResolvedValue(mockOpenAIRun),
        list: jest.fn().mockResolvedValue({
          object: 'list',
          data: [mockOpenAIRun],
          first_id: 'run_test123',
          last_id: 'run_test123',
          has_more: false
        }),
        cancel: jest.fn().mockResolvedValue({ ...mockOpenAIRun, status: 'cancelled' }),
        submitToolOutputs: jest.fn().mockResolvedValue(mockOpenAIRun),
        steps: {
          list: jest.fn().mockResolvedValue({
            object: 'list',
            data: [{
              id: 'step_test123',
              object: 'thread.run.step',
              created_at: 1706184100,
              assistant_id: 'asst_test123',
              thread_id: 'thread_test123',
              run_id: 'run_test123',
              type: 'message_creation',
              status: 'completed',
              step_details: {
                type: 'message_creation',
                message_creation: {
                  message_id: 'msg_test123'
                }
              },
              last_error: null,
              expired_at: null,
              cancelled_at: null,
              failed_at: null,
              completed_at: 1706184105,
              metadata: {},
              usage: {
                prompt_tokens: 120,
                completion_tokens: 48,
                total_tokens: 168
              }
            }],
            first_id: 'step_test123',
            last_id: 'step_test123',
            has_more: false
          })
        }
      }
    },
    vectorStores: {
      create: jest.fn().mockResolvedValue(mockVectorStore),
      retrieve: jest.fn().mockResolvedValue(mockVectorStore),
      update: jest.fn().mockResolvedValue(mockVectorStore),
      del: jest.fn().mockResolvedValue({ id: 'vs_test123', object: 'vector_store.deleted', deleted: true }),
      list: jest.fn().mockResolvedValue({
        object: 'list',
        data: [mockVectorStore],
        first_id: 'vs_test123',
        last_id: 'vs_test123',
        has_more: false
      }),
      files: {
        create: jest.fn().mockResolvedValue({
          id: 'file_test123',
          object: 'vector_store.file',
          created_at: 1706177200,
          vector_store_id: 'vs_test123',
          status: 'completed',
          last_error: null,
          usage_bytes: 1024000,
          chunking_strategy: {
            type: 'static',
            static: {
              max_chunk_size_tokens: 800,
              chunk_overlap_tokens: 400
            }
          }
        }),
        list: jest.fn().mockResolvedValue({
          object: 'list',
          data: [],
          first_id: null,
          last_id: null,
          has_more: false
        }),
        retrieve: jest.fn().mockResolvedValue({
          id: 'file_test123',
          object: 'vector_store.file',
          created_at: 1706177200,
          vector_store_id: 'vs_test123',
          status: 'completed'
        }),
        del: jest.fn().mockResolvedValue({
          id: 'file_test123',
          object: 'vector_store.file.deleted',
          deleted: true
        })
      }
    }
  },
  files: {
    create: jest.fn().mockResolvedValue({
      id: 'file_test123',
      object: 'file',
      bytes: 1024000,
      created_at: 1706177200,
      filename: 'test-document.pdf',
      purpose: 'assistants'
    }),
    retrieve: jest.fn().mockResolvedValue({
      id: 'file_test123',
      object: 'file',
      bytes: 1024000,
      created_at: 1706177200,
      filename: 'test-document.pdf',
      purpose: 'assistants'
    }),
    del: jest.fn().mockResolvedValue({
      id: 'file_test123',
      object: 'file',
      deleted: true
    })
  }
} as jest.Mocked<OpenAI>;

// Helper function to reset all OpenAI mocks
export const resetOpenAIMocks = () => {
  // Reset assistant mocks
  mockOpenAIClient.beta.assistants.create.mockClear();
  mockOpenAIClient.beta.assistants.retrieve.mockClear();
  mockOpenAIClient.beta.assistants.update.mockClear();
  mockOpenAIClient.beta.assistants.del.mockClear();
  
  // Reset thread mocks
  mockOpenAIClient.beta.threads.create.mockClear();
  mockOpenAIClient.beta.threads.retrieve.mockClear();
  mockOpenAIClient.beta.threads.del.mockClear();
  
  // Reset message mocks
  mockOpenAIClient.beta.threads.messages.create.mockClear();
  mockOpenAIClient.beta.threads.messages.list.mockClear();
  
  // Reset run mocks
  mockOpenAIClient.beta.threads.runs.create.mockClear();
  mockOpenAIClient.beta.threads.runs.retrieve.mockClear();
  
  // Reset vector store mocks
  mockOpenAIClient.beta.vectorStores.create.mockClear();
  mockOpenAIClient.beta.vectorStores.retrieve.mockClear();
  
  // Reset file mocks
  mockOpenAIClient.files.create.mockClear();
  mockOpenAIClient.files.retrieve.mockClear();
};

// Mock factory function
export const createMockOpenAIClient = () => mockOpenAIClient;