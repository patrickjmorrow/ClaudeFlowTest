/**
 * Test fixtures for AI assistants
 */

import {
  MunicipalityAssistant,
  AssistantConfig,
  AssistantType,
  AssistantPerformance,
  ConversationThread,
  ConversationContext,
  ChatMessage,
  AssistantResponse,
  DocumentSource
} from '@backend/types/assistant.types';
import { mockMunicipalitySmall } from './municipalities';

export const mockAssistantConfig: AssistantConfig = {
  municipalityId: 'test-municipality-small',
  assistantType: 'citizen' as AssistantType,
  systemPrompt: 'You are a helpful municipal assistant for Smallville.',
  tools: [
    {
      type: 'file_search'
    },
    {
      type: 'function',
      function: {
        name: 'search_documents',
        description: 'Search municipal documents',
        parameters: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Search query'
            },
            category: {
              type: 'string',
              description: 'Document category filter'
            }
          },
          required: ['query']
        }
      }
    }
  ],
  vectorStoreId: 'vs_test123',
  temperature: 0.3,
  maxTokens: 2000,
  name: 'Smallville Citizen Assistant',
  description: 'AI assistant for Smallville providing citizen-focused municipal information and guidance.',
  model: 'gpt-4-turbo-preview',
  instructions: 'Provide helpful, accurate information about municipal services and regulations.'
};

export const mockAssistantPerformance: AssistantPerformance = {
  totalConversations: 45,
  averageResponseTime: 2500,
  userSatisfactionScore: 0.87,
  tokenUsage: {
    input: 125000,
    output: 98000,
    total: 223000
  },
  errorRate: 0.03,
  lastUpdated: new Date('2024-01-25T12:00:00Z')
};

export const mockMunicipalityAssistant: MunicipalityAssistant = {
  id: 'test-municipality-small-citizen-1706177200000',
  openaiAssistantId: 'asst_test123',
  municipalityId: 'test-municipality-small',
  assistantType: 'citizen',
  config: mockAssistantConfig,
  isActive: true,
  createdAt: new Date('2024-01-25T09:00:00Z'),
  updatedAt: new Date('2024-01-25T12:00:00Z'),
  performance: mockAssistantPerformance
};

export const mockProfessionalAssistant: MunicipalityAssistant = {
  ...mockMunicipalityAssistant,
  id: 'test-municipality-small-professional-1706177200000',
  openaiAssistantId: 'asst_test456',
  assistantType: 'professional',
  config: {
    ...mockAssistantConfig,
    assistantType: 'professional',
    temperature: 0.2,
    maxTokens: 4000,
    name: 'Smallville Professional Assistant',
    systemPrompt: 'You are a professional municipal assistant for architects, engineers, and developers in Smallville.'
  }
};

export const mockConversationContext: ConversationContext = {
  userIntent: 'zoning_inquiry',
  documentReferences: ['test-document-001'],
  searchHistory: ['setback requirements', 'residential zoning'],
  sessionVariables: {
    propertyAddress: '123 Main St',
    zoneType: 'R-1'
  },
  preferredLanguage: 'en',
  userType: 'citizen'
};

export const mockConversationThread: ConversationThread = {
  id: 'thread_test123',
  openaiThreadId: 'thread_openai123',
  userId: 'user_test123',
  municipalityId: 'test-municipality-small',
  assistantId: 'test-municipality-small-citizen-1706177200000',
  assistantType: 'citizen',
  title: 'Property Setback Requirements',
  isActive: true,
  createdAt: new Date('2024-01-25T14:00:00Z'),
  updatedAt: new Date('2024-01-25T14:30:00Z'),
  lastMessageAt: new Date('2024-01-25T14:30:00Z'),
  messageCount: 6,
  context: mockConversationContext
};

export const mockDocumentSource: DocumentSource = {
  documentId: 'test-document-001',
  title: 'Zoning Ordinance 2024',
  section: 'Residential Zoning Requirements',
  page: 15,
  relevanceScore: 0.92,
  excerpt: 'Residential zones shall maintain a minimum setback of 25 feet from the front property line...',
  url: '/documents/test-document-001#page=15'
};

export const mockChatMessage: ChatMessage = {
  id: 'msg_test123',
  threadId: 'thread_test123',
  openaiMessageId: 'msg_openai123',
  role: 'user',
  content: 'What are the setback requirements for residential properties?',
  timestamp: new Date('2024-01-25T14:25:00Z'),
  tokenCount: 12
};

export const mockAssistantMessage: ChatMessage = {
  id: 'msg_test124',
  threadId: 'thread_test123',
  openaiMessageId: 'msg_openai124',
  role: 'assistant',
  content: 'According to the Zoning Ordinance, residential properties must maintain a minimum setback of 25 feet from the front property line. This requirement ensures adequate space for landscaping and maintains the character of residential neighborhoods.',
  sources: [mockDocumentSource],
  functionCalls: [{
    name: 'search_documents',
    arguments: { query: 'residential setback requirements' },
    result: { documents: [mockDocumentSource] },
    executionTime: 450
  }],
  timestamp: new Date('2024-01-25T14:26:00Z'),
  tokenCount: 48,
  responseTime: 2200
};

export const mockAssistantResponse: AssistantResponse = {
  messageId: 'msg_test124',
  content: 'According to the Zoning Ordinance, residential properties must maintain a minimum setback of 25 feet from the front property line.',
  sources: [mockDocumentSource],
  functionCalls: [{
    name: 'search_documents',
    arguments: { query: 'residential setback requirements' },
    result: { documents: [mockDocumentSource] },
    executionTime: 450
  }],
  confidence: 0.94,
  tokenUsage: {
    prompt: 120,
    completion: 48,
    total: 168
  },
  responseTime: 2200,
  needsFollowUp: false
};

export const mockAssistants: MunicipalityAssistant[] = [
  mockMunicipalityAssistant,
  mockProfessionalAssistant,
  {
    ...mockMunicipalityAssistant,
    id: 'test-municipality-small-staff-1706177200000',
    openaiAssistantId: 'asst_test789',
    assistantType: 'staff',
    config: {
      ...mockAssistantConfig,
      assistantType: 'staff',
      temperature: 0.1,
      name: 'Smallville Staff Assistant',
      systemPrompt: 'You are a municipal staff assistant for internal use in Smallville.'
    }
  }
];

export const createMockAssistant = (
  assistantType: AssistantType = 'citizen',
  overrides: Partial<MunicipalityAssistant> = {}
): MunicipalityAssistant => ({
  ...mockMunicipalityAssistant,
  ...overrides,
  id: `${mockMunicipalitySmall.id}-${assistantType}-${Date.now()}`,
  assistantType,
  config: {
    ...mockAssistantConfig,
    assistantType,
    ...overrides.config
  }
});

export const createMockConversation = (overrides: Partial<ConversationThread> = {}): ConversationThread => ({
  ...mockConversationThread,
  ...overrides,
  id: overrides.id || `thread_${Date.now()}`,
  createdAt: new Date(overrides.createdAt || Date.now())
});