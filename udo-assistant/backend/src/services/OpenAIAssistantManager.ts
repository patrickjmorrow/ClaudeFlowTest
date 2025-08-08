/**
 * OpenAI Assistant Manager - Complete assistant lifecycle management
 */

import OpenAI from 'openai';
import { 
  AssistantConfig, 
  MunicipalityAssistant, 
  AssistantType, 
  Municipality, 
  AssistantUpdate,
  AssistantPerformance,
  ErrorContext
} from '../types/assistant.types';
import { AssistantPrompts } from '../ai/AssistantPrompts';
import { FunctionDefinitions } from '../ai/FunctionDefinitions';
import { Logger } from '../utils/Logger';
import { MetricsCollector } from '../utils/MetricsCollector';
import { ConfigurationService } from '../config/ConfigurationService';

export class OpenAIAssistantManager {
  private openai: OpenAI;
  private logger: Logger;
  private metricsCollector: MetricsCollector;
  private config: ConfigurationService;

  constructor(
    openai: OpenAI,
    logger: Logger,
    metricsCollector: MetricsCollector,
    config: ConfigurationService
  ) {
    this.openai = openai;
    this.logger = logger;
    this.metricsCollector = metricsCollector;
    this.config = config;
  }

  /**
   * Create a new assistant for a municipality
   */
  async createAssistant(
    municipality: Municipality,
    assistantType: AssistantType,
    vectorStoreId: string
  ): Promise<MunicipalityAssistant> {
    try {
      this.logger.info('Creating assistant', {
        municipalityId: municipality.id,
        assistantType,
        vectorStoreId
      });

      const config = this.generateAssistantConfig(municipality, assistantType, vectorStoreId);
      
      // Create OpenAI assistant
      const assistant = await this.openai.beta.assistants.create({
        name: config.name,
        description: config.description,
        instructions: config.instructions,
        model: config.model,
        temperature: config.temperature,
        tools: this.convertToolsForOpenAI(config.tools),
        tool_resources: {
          file_search: {
            vector_store_ids: [vectorStoreId]
          }
        },
        metadata: {
          municipalityId: municipality.id,
          assistantType: assistantType,
          version: '1.0.0',
          createdBy: 'system'
        }
      });

      // Create municipality assistant record
      const municipalityAssistant: MunicipalityAssistant = {
        id: this.generateAssistantId(municipality.id, assistantType),
        openaiAssistantId: assistant.id,
        municipalityId: municipality.id,
        assistantType: assistantType,
        config: config,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        performance: this.initializePerformance()
      };

      // Store assistant record
      await this.storeAssistantRecord(municipalityAssistant);

      this.logger.info('Assistant created successfully', {
        assistantId: municipalityAssistant.id,
        openaiAssistantId: assistant.id
      });

      this.metricsCollector.recordEvent('assistant_created', {
        municipalityId: municipality.id,
        assistantType: assistantType
      });

      return municipalityAssistant;

    } catch (error) {
      this.logger.error('Failed to create assistant', {
        municipalityId: municipality.id,
        assistantType,
        error: error.message
      });

      await this.recordError({
        municipalityId: municipality.id,
        operation: 'create_assistant',
        errorType: 'creation_failed',
        errorMessage: error.message,
        timestamp: new Date()
      });

      throw new Error(`Failed to create assistant: ${error.message}`);
    }
  }

  /**
   * Update an existing assistant
   */
  async updateAssistant(
    assistantId: string,
    updates: Partial<AssistantConfig>,
    reason: string,
    triggeredBy: AssistantUpdate['triggeredBy'] = 'manual_update'
  ): Promise<MunicipalityAssistant> {
    try {
      this.logger.info('Updating assistant', { assistantId, reason, triggeredBy });

      const assistant = await this.getAssistant(assistantId);
      if (!assistant) {
        throw new Error(`Assistant not found: ${assistantId}`);
      }

      // Merge configurations
      const updatedConfig = { ...assistant.config, ...updates };

      // Update OpenAI assistant
      await this.openai.beta.assistants.update(assistant.openaiAssistantId, {
        name: updatedConfig.name,
        description: updatedConfig.description,
        instructions: updatedConfig.instructions,
        model: updatedConfig.model,
        temperature: updatedConfig.temperature,
        tools: this.convertToolsForOpenAI(updatedConfig.tools),
        metadata: {
          ...assistant.config,
          lastUpdated: new Date().toISOString(),
          updateReason: reason
        }
      });

      // Update local record
      const updatedAssistant: MunicipalityAssistant = {
        ...assistant,
        config: updatedConfig,
        updatedAt: new Date()
      };

      await this.storeAssistantRecord(updatedAssistant);

      // Record the update
      await this.recordAssistantUpdate({
        assistantId,
        updates,
        reason,
        triggeredBy,
        appliedAt: new Date()
      });

      this.logger.info('Assistant updated successfully', { assistantId });

      this.metricsCollector.recordEvent('assistant_updated', {
        assistantId,
        reason,
        triggeredBy
      });

      return updatedAssistant;

    } catch (error) {
      this.logger.error('Failed to update assistant', {
        assistantId,
        error: error.message
      });

      await this.recordError({
        assistantId,
        operation: 'update_assistant',
        errorType: 'update_failed',
        errorMessage: error.message,
        timestamp: new Date()
      });

      throw new Error(`Failed to update assistant: ${error.message}`);
    }
  }

  /**
   * Delete an assistant
   */
  async deleteAssistant(assistantId: string, reason: string = 'Manual deletion'): Promise<void> {
    try {
      this.logger.info('Deleting assistant', { assistantId, reason });

      const assistant = await this.getAssistant(assistantId);
      if (!assistant) {
        throw new Error(`Assistant not found: ${assistantId}`);
      }

      // Delete from OpenAI
      await this.openai.beta.assistants.del(assistant.openaiAssistantId);

      // Mark as inactive in local database
      await this.deactivateAssistant(assistantId);

      this.logger.info('Assistant deleted successfully', { assistantId });

      this.metricsCollector.recordEvent('assistant_deleted', {
        assistantId,
        reason
      });

    } catch (error) {
      this.logger.error('Failed to delete assistant', {
        assistantId,
        error: error.message
      });

      await this.recordError({
        assistantId,
        operation: 'delete_assistant',
        errorType: 'deletion_failed',
        errorMessage: error.message,
        timestamp: new Date()
      });

      throw new Error(`Failed to delete assistant: ${error.message}`);
    }
  }

  /**
   * Get assistant by ID
   */
  async getAssistant(assistantId: string): Promise<MunicipalityAssistant | null> {
    try {
      // This would typically query your database
      // For now, returning a placeholder implementation
      return await this.retrieveAssistantRecord(assistantId);
    } catch (error) {
      this.logger.error('Failed to retrieve assistant', {
        assistantId,
        error: error.message
      });
      return null;
    }
  }

  /**
   * List assistants for a municipality
   */
  async listAssistantsByMunicipality(municipalityId: string): Promise<MunicipalityAssistant[]> {
    try {
      return await this.retrieveAssistantsByMunicipality(municipalityId);
    } catch (error) {
      this.logger.error('Failed to list assistants for municipality', {
        municipalityId,
        error: error.message
      });
      return [];
    }
  }

  /**
   * Get assistant by municipality and type
   */
  async getAssistantByType(
    municipalityId: string, 
    assistantType: AssistantType
  ): Promise<MunicipalityAssistant | null> {
    try {
      const assistants = await this.listAssistantsByMunicipality(municipalityId);
      return assistants.find(a => a.assistantType === assistantType && a.isActive) || null;
    } catch (error) {
      this.logger.error('Failed to get assistant by type', {
        municipalityId,
        assistantType,
        error: error.message
      });
      return null;
    }
  }

  /**
   * Update assistant performance metrics
   */
  async updatePerformanceMetrics(
    assistantId: string,
    metrics: Partial<AssistantPerformance>
  ): Promise<void> {
    try {
      const assistant = await this.getAssistant(assistantId);
      if (!assistant) {
        throw new Error(`Assistant not found: ${assistantId}`);
      }

      const updatedPerformance: AssistantPerformance = {
        ...assistant.performance,
        ...metrics,
        lastUpdated: new Date()
      };

      const updatedAssistant = {
        ...assistant,
        performance: updatedPerformance,
        updatedAt: new Date()
      };

      await this.storeAssistantRecord(updatedAssistant);

      this.metricsCollector.recordMetric('assistant_performance_updated', {
        assistantId,
        metrics
      });

    } catch (error) {
      this.logger.error('Failed to update performance metrics', {
        assistantId,
        error: error.message
      });
    }
  }

  /**
   * Trigger assistant optimization based on performance
   */
  async optimizeAssistant(assistantId: string): Promise<void> {
    try {
      this.logger.info('Optimizing assistant', { assistantId });

      const assistant = await this.getAssistant(assistantId);
      if (!assistant) {
        throw new Error(`Assistant not found: ${assistantId}`);
      }

      const performance = assistant.performance;
      const optimizations: Partial<AssistantConfig> = {};

      // Adjust temperature based on user satisfaction
      if (performance.userSatisfactionScore < 0.7) {
        optimizations.temperature = Math.max(0.1, assistant.config.temperature - 0.1);
      } else if (performance.userSatisfactionScore > 0.9) {
        optimizations.temperature = Math.min(1.0, assistant.config.temperature + 0.05);
      }

      // Adjust max tokens based on average response time
      if (performance.averageResponseTime > 10000) { // 10 seconds
        optimizations.maxTokens = Math.max(1000, assistant.config.maxTokens - 500);
      }

      if (Object.keys(optimizations).length > 0) {
        await this.updateAssistant(
          assistantId,
          optimizations,
          'Automated performance optimization',
          'performance_optimization'
        );

        this.logger.info('Assistant optimized', { assistantId, optimizations });
      }

    } catch (error) {
      this.logger.error('Failed to optimize assistant', {
        assistantId,
        error: error.message
      });
    }
  }

  /**
   * Generate assistant configuration
   */
  private generateAssistantConfig(
    municipality: Municipality,
    assistantType: AssistantType,
    vectorStoreId: string
  ): AssistantConfig {
    const systemPrompt = AssistantPrompts.generateSystemPrompt(assistantType, municipality);
    const instructions = AssistantPrompts.generateInstructions(assistantType, municipality);
    const tools = FunctionDefinitions.getFunctionsByType(assistantType).map(func => ({
      type: 'function' as const,
      function: func
    }));

    // Add file search tool
    tools.push({ type: 'file_search' });

    return {
      municipalityId: municipality.id,
      assistantType: assistantType,
      systemPrompt: systemPrompt,
      tools: tools,
      vectorStoreId: vectorStoreId,
      temperature: this.getDefaultTemperature(assistantType),
      maxTokens: this.getDefaultMaxTokens(assistantType),
      name: `${municipality.name} ${assistantType.charAt(0).toUpperCase() + assistantType.slice(1)} Assistant`,
      description: `AI assistant for ${municipality.name} providing ${assistantType}-focused municipal information and guidance.`,
      model: this.config.get('openai.model', 'gpt-4-turbo-preview'),
      instructions: instructions
    };
  }

  /**
   * Convert tools for OpenAI API format
   */
  private convertToolsForOpenAI(tools: any[]): any[] {
    return tools.map(tool => {
      if (tool.type === 'function') {
        return {
          type: 'function',
          function: {
            name: tool.function.name,
            description: tool.function.description,
            parameters: tool.function.parameters
          }
        };
      }
      return tool;
    });
  }

  /**
   * Get default temperature for assistant type
   */
  private getDefaultTemperature(assistantType: AssistantType): number {
    const temperatures = {
      'citizen': 0.3,      // More consistent for citizen queries
      'professional': 0.2,  // Very consistent for professional use
      'staff': 0.1,        // Most consistent for internal use
      'developer': 0.2     // Consistent for development queries
    };
    return temperatures[assistantType] || 0.2;
  }

  /**
   * Get default max tokens for assistant type
   */
  private getDefaultMaxTokens(assistantType: AssistantType): number {
    const maxTokens = {
      'citizen': 2000,      // Concise responses for citizens
      'professional': 4000, // Detailed responses for professionals
      'staff': 3000,        // Moderate detail for staff
      'developer': 4000     // Detailed responses for developers
    };
    return maxTokens[assistantType] || 2000;
  }

  /**
   * Generate assistant ID
   */
  private generateAssistantId(municipalityId: string, assistantType: AssistantType): string {
    return `${municipalityId}-${assistantType}-${Date.now()}`;
  }

  /**
   * Initialize performance metrics
   */
  private initializePerformance(): AssistantPerformance {
    return {
      totalConversations: 0,
      averageResponseTime: 0,
      userSatisfactionScore: 0,
      tokenUsage: {
        input: 0,
        output: 0,
        total: 0
      },
      errorRate: 0,
      lastUpdated: new Date()
    };
  }

  // Database operations (these would be implemented with your actual database)
  private async storeAssistantRecord(assistant: MunicipalityAssistant): Promise<void> {
    // Implementation would store to CosmosDB or your database
    this.logger.debug('Storing assistant record', { assistantId: assistant.id });
  }

  private async retrieveAssistantRecord(assistantId: string): Promise<MunicipalityAssistant | null> {
    // Implementation would retrieve from database
    this.logger.debug('Retrieving assistant record', { assistantId });
    return null; // Placeholder
  }

  private async retrieveAssistantsByMunicipality(municipalityId: string): Promise<MunicipalityAssistant[]> {
    // Implementation would query database
    this.logger.debug('Retrieving assistants by municipality', { municipalityId });
    return []; // Placeholder
  }

  private async deactivateAssistant(assistantId: string): Promise<void> {
    // Implementation would update database record
    this.logger.debug('Deactivating assistant', { assistantId });
  }

  private async recordAssistantUpdate(update: AssistantUpdate): Promise<void> {
    // Implementation would store update record
    this.logger.debug('Recording assistant update', { assistantId: update.assistantId });
  }

  private async recordError(error: ErrorContext): Promise<void> {
    // Implementation would store error record
    this.logger.error('Recording error', error);
  }
}