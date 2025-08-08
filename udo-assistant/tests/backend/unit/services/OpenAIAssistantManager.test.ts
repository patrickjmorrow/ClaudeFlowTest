/**
 * Unit tests for OpenAIAssistantManager service
 */

import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { OpenAIAssistantManager } from '@backend/services/OpenAIAssistantManager';
import { Logger } from '@backend/utils/Logger';
import { MetricsCollector } from '@backend/utils/MetricsCollector';
import { ConfigurationService } from '@backend/config/ConfigurationService';
import { 
  mockOpenAIClient, 
  mockOpenAIAssistant, 
  resetOpenAIMocks 
} from '@shared/mocks/openai';
import { 
  mockMunicipalitySmall, 
  mockMunicipalityLarge 
} from '@shared/fixtures/municipalities';
import { 
  mockMunicipalityAssistant, 
  mockAssistantConfig,
  mockAssistantPerformance
} from '@shared/fixtures/assistants';
import { AssistantType } from '@backend/types/assistant.types';

// Mock dependencies
jest.mock('@backend/utils/Logger');
jest.mock('@backend/utils/MetricsCollector');
jest.mock('@backend/config/ConfigurationService');
jest.mock('openai');

describe('OpenAIAssistantManager', () => {
  let manager: OpenAIAssistantManager;
  let mockLogger: jest.Mocked<Logger>;
  let mockMetricsCollector: jest.Mocked<MetricsCollector>;
  let mockConfig: jest.Mocked<ConfigurationService>;

  beforeEach(() => {
    // Initialize mocked dependencies
    mockLogger = {
      info: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
      warn: jest.fn()
    } as any;

    mockMetricsCollector = {
      recordEvent: jest.fn(),
      recordMetric: jest.fn()
    } as any;

    mockConfig = {
      get: jest.fn().mockReturnValue('gpt-4-turbo-preview')
    } as any;

    // Create manager instance with mocked dependencies
    manager = new OpenAIAssistantManager(
      mockOpenAIClient as any,
      mockLogger,
      mockMetricsCollector,
      mockConfig
    );

    // Reset mocks
    resetOpenAIMocks();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createAssistant', () => {
    it('should create a new assistant successfully', async () => {
      const vectorStoreId = 'vs_test123';
      const assistantType: AssistantType = 'citizen';

      const result = await manager.createAssistant(
        mockMunicipalitySmall,
        assistantType,
        vectorStoreId
      );

      expect(mockOpenAIClient.beta.assistants.create).toHaveBeenCalledWith({
        name: 'Smallville Citizen Assistant',
        description: expect.stringContaining('AI assistant for Smallville'),
        instructions: expect.any(String),
        model: 'gpt-4-turbo-preview',
        temperature: 0.3,
        tools: expect.arrayContaining([
          { type: 'file_search' }
        ]),
        tool_resources: {
          file_search: {
            vector_store_ids: [vectorStoreId]
          }
        },
        metadata: {
          municipalityId: mockMunicipalitySmall.id,
          assistantType: assistantType,
          version: '1.0.0',
          createdBy: 'system'
        }
      });

      expect(result).toMatchObject({
        municipalityId: mockMunicipalitySmall.id,
        assistantType: assistantType,
        openaiAssistantId: mockOpenAIAssistant.id,
        isActive: true
      });

      expect(mockLogger.info).toHaveBeenCalledWith(
        'Creating assistant',
        expect.objectContaining({
          municipalityId: mockMunicipalitySmall.id,
          assistantType,
          vectorStoreId
        })
      );

      expect(mockMetricsCollector.recordEvent).toHaveBeenCalledWith(
        'assistant_created',
        expect.objectContaining({
          municipalityId: mockMunicipalitySmall.id,
          assistantType
        })
      );
    });

    it('should handle different assistant types with appropriate configurations', async () => {
      const vectorStoreId = 'vs_test123';
      const assistantTypes: AssistantType[] = ['citizen', 'professional', 'staff', 'developer'];

      for (const assistantType of assistantTypes) {
        await manager.createAssistant(
          mockMunicipalityLarge,
          assistantType,
          vectorStoreId
        );

        expect(mockOpenAIClient.beta.assistants.create).toHaveBeenCalledWith(
          expect.objectContaining({
            name: expect.stringContaining(assistantType.charAt(0).toUpperCase() + assistantType.slice(1)),
            temperature: expect.any(Number),
            metadata: expect.objectContaining({
              assistantType: assistantType
            })
          })
        );
      }
    });

    it('should handle OpenAI API errors gracefully', async () => {
      const error = new Error('OpenAI API Error');
      mockOpenAIClient.beta.assistants.create.mockRejectedValueOnce(error);

      await expect(
        manager.createAssistant(mockMunicipalitySmall, 'citizen', 'vs_test123')
      ).rejects.toThrow('Failed to create assistant: OpenAI API Error');

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Failed to create assistant',
        expect.objectContaining({
          municipalityId: mockMunicipalitySmall.id,
          error: 'OpenAI API Error'
        })
      );
    });

    it('should generate appropriate temperature for different assistant types', async () => {
      const testCases = [
        { type: 'citizen' as AssistantType, expectedTemp: 0.3 },
        { type: 'professional' as AssistantType, expectedTemp: 0.2 },
        { type: 'staff' as AssistantType, expectedTemp: 0.1 },
        { type: 'developer' as AssistantType, expectedTemp: 0.2 }
      ];

      for (const testCase of testCases) {
        await manager.createAssistant(
          mockMunicipalitySmall,
          testCase.type,
          'vs_test123'
        );

        expect(mockOpenAIClient.beta.assistants.create).toHaveBeenCalledWith(
          expect.objectContaining({
            temperature: testCase.expectedTemp
          })
        );
      }
    });
  });

  describe('updateAssistant', () => {
    const assistantId = 'test-municipality-small-citizen-1706177200000';
    
    beforeEach(() => {
      // Mock getAssistant to return a valid assistant
      jest.spyOn(manager, 'getAssistant').mockResolvedValue(mockMunicipalityAssistant);
    });

    it('should update an existing assistant successfully', async () => {
      const updates = {
        temperature: 0.4,
        maxTokens: 3000,
        instructions: 'Updated instructions'
      };

      const result = await manager.updateAssistant(
        assistantId,
        updates,
        'Performance optimization'
      );

      expect(mockOpenAIClient.beta.assistants.update).toHaveBeenCalledWith(
        mockMunicipalityAssistant.openaiAssistantId,
        expect.objectContaining({
          temperature: 0.4,
          instructions: 'Updated instructions',
          metadata: expect.objectContaining({
            lastUpdated: expect.any(String),
            updateReason: 'Performance optimization'
          })
        })
      );

      expect(result.config).toMatchObject(updates);
      expect(mockMetricsCollector.recordEvent).toHaveBeenCalledWith(
        'assistant_updated',
        expect.objectContaining({
          assistantId,
          reason: 'Performance optimization'
        })
      );
    });

    it('should throw error when assistant does not exist', async () => {
      jest.spyOn(manager, 'getAssistant').mockResolvedValueOnce(null);

      await expect(
        manager.updateAssistant(assistantId, {}, 'Test update')
      ).rejects.toThrow(`Assistant not found: ${assistantId}`);
    });

    it('should handle different update trigger types', async () => {
      const triggerTypes = ['manual_update', 'performance_optimization', 'document_update', 'scheduled_update'] as const;

      for (const triggeredBy of triggerTypes) {
        await manager.updateAssistant(
          assistantId,
          { temperature: 0.3 },
          'Test update',
          triggeredBy
        );

        expect(mockMetricsCollector.recordEvent).toHaveBeenCalledWith(
          'assistant_updated',
          expect.objectContaining({
            triggeredBy
          })
        );
      }
    });
  });

  describe('deleteAssistant', () => {
    const assistantId = 'test-municipality-small-citizen-1706177200000';

    beforeEach(() => {
      jest.spyOn(manager, 'getAssistant').mockResolvedValue(mockMunicipalityAssistant);
      jest.spyOn(manager as any, 'deactivateAssistant').mockResolvedValue(undefined);
    });

    it('should delete an assistant successfully', async () => {
      await manager.deleteAssistant(assistantId, 'No longer needed');

      expect(mockOpenAIClient.beta.assistants.del).toHaveBeenCalledWith(
        mockMunicipalityAssistant.openaiAssistantId
      );

      expect(mockLogger.info).toHaveBeenCalledWith(
        'Assistant deleted successfully',
        { assistantId }
      );

      expect(mockMetricsCollector.recordEvent).toHaveBeenCalledWith(
        'assistant_deleted',
        expect.objectContaining({
          assistantId,
          reason: 'No longer needed'
        })
      );
    });

    it('should throw error when assistant does not exist', async () => {
      jest.spyOn(manager, 'getAssistant').mockResolvedValueOnce(null);

      await expect(
        manager.deleteAssistant(assistantId)
      ).rejects.toThrow(`Assistant not found: ${assistantId}`);
    });
  });

  describe('updatePerformanceMetrics', () => {
    const assistantId = 'test-municipality-small-citizen-1706177200000';

    beforeEach(() => {
      jest.spyOn(manager, 'getAssistant').mockResolvedValue(mockMunicipalityAssistant);
      jest.spyOn(manager as any, 'storeAssistantRecord').mockResolvedValue(undefined);
    });

    it('should update performance metrics successfully', async () => {
      const newMetrics = {
        totalConversations: 50,
        averageResponseTime: 2000,
        userSatisfactionScore: 0.9
      };

      await manager.updatePerformanceMetrics(assistantId, newMetrics);

      expect(mockMetricsCollector.recordMetric).toHaveBeenCalledWith(
        'assistant_performance_updated',
        expect.objectContaining({
          assistantId,
          metrics: newMetrics
        })
      );
    });

    it('should handle missing assistant gracefully', async () => {
      jest.spyOn(manager, 'getAssistant').mockResolvedValueOnce(null);

      await expect(
        manager.updatePerformanceMetrics(assistantId, {})
      ).rejects.toThrow(`Assistant not found: ${assistantId}`);
    });
  });

  describe('optimizeAssistant', () => {
    const assistantId = 'test-municipality-small-citizen-1706177200000';

    beforeEach(() => {
      jest.spyOn(manager, 'updateAssistant').mockResolvedValue(mockMunicipalityAssistant);
    });

    it('should optimize assistant based on low user satisfaction', async () => {
      const lowSatisfactionAssistant = {
        ...mockMunicipalityAssistant,
        performance: {
          ...mockAssistantPerformance,
          userSatisfactionScore: 0.6,
          averageResponseTime: 3000
        }
      };

      jest.spyOn(manager, 'getAssistant').mockResolvedValue(lowSatisfactionAssistant);

      await manager.optimizeAssistant(assistantId);

      expect(manager.updateAssistant).toHaveBeenCalledWith(
        assistantId,
        expect.objectContaining({
          temperature: expect.any(Number)
        }),
        'Automated performance optimization',
        'performance_optimization'
      );
    });

    it('should optimize assistant based on high response time', async () => {
      const slowAssistant = {
        ...mockMunicipalityAssistant,
        performance: {
          ...mockAssistantPerformance,
          averageResponseTime: 12000 // Over 10 seconds
        }
      };

      jest.spyOn(manager, 'getAssistant').mockResolvedValue(slowAssistant);

      await manager.optimizeAssistant(assistantId);

      expect(manager.updateAssistant).toHaveBeenCalledWith(
        assistantId,
        expect.objectContaining({
          maxTokens: expect.any(Number)
        }),
        'Automated performance optimization',
        'performance_optimization'
      );
    });

    it('should not optimize when performance is good', async () => {
      const goodPerformanceAssistant = {
        ...mockMunicipalityAssistant,
        performance: {
          ...mockAssistantPerformance,
          userSatisfactionScore: 0.95,
          averageResponseTime: 2000
        }
      };

      jest.spyOn(manager, 'getAssistant').mockResolvedValue(goodPerformanceAssistant);

      await manager.optimizeAssistant(assistantId);

      expect(manager.updateAssistant).not.toHaveBeenCalled();
    });
  });

  describe('getAssistantByType', () => {
    it('should return assistant of specified type', async () => {
      const municipalityId = 'test-municipality-small';
      const assistantType: AssistantType = 'citizen';

      jest.spyOn(manager, 'listAssistantsByMunicipality').mockResolvedValue([
        mockMunicipalityAssistant,
        { ...mockMunicipalityAssistant, assistantType: 'professional', isActive: false }
      ]);

      const result = await manager.getAssistantByType(municipalityId, assistantType);

      expect(result).toEqual(mockMunicipalityAssistant);
    });

    it('should return null when no active assistant of type exists', async () => {
      const municipalityId = 'test-municipality-small';
      const assistantType: AssistantType = 'developer';

      jest.spyOn(manager, 'listAssistantsByMunicipality').mockResolvedValue([
        { ...mockMunicipalityAssistant, assistantType: 'citizen' }
      ]);

      const result = await manager.getAssistantByType(municipalityId, assistantType);

      expect(result).toBeNull();
    });
  });
});