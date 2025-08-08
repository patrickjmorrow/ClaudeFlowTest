/**
 * Assistant Configuration Service - Dynamic configuration management
 */

import { 
  AssistantConfig,
  Municipality,
  AssistantType,
  AssistantUpdate,
  MunicipalitySettings,
  ErrorContext
} from '../types/assistant.types';
import { AssistantPrompts } from '../ai/AssistantPrompts';
import { FunctionDefinitions } from '../ai/FunctionDefinitions';
import { Logger } from '../utils/Logger';
import { MetricsCollector } from '../utils/MetricsCollector';
import { OpenAIAssistantManager } from './OpenAIAssistantManager';

export class AssistantConfigurationService {
  private logger: Logger;
  private metricsCollector: MetricsCollector;
  private assistantManager: OpenAIAssistantManager;

  constructor(
    logger: Logger,
    metricsCollector: MetricsCollector,
    assistantManager: OpenAIAssistantManager
  ) {
    this.logger = logger;
    this.metricsCollector = metricsCollector;
    this.assistantManager = assistantManager;
  }

  /**
   * Generate optimized configuration for new assistant
   */
  async generateOptimalConfiguration(
    municipality: Municipality,
    assistantType: AssistantType,
    vectorStoreId: string,
    performanceTargets?: any
  ): Promise<AssistantConfig> {
    try {
      this.logger.info('Generating optimal configuration', {
        municipalityId: municipality.id,
        assistantType,
        vectorStoreId
      });

      // Base configuration
      const baseConfig = this.createBaseConfiguration(municipality, assistantType, vectorStoreId);

      // Apply municipality-specific customizations
      const customizedConfig = this.applyMunicipalityCustomizations(baseConfig, municipality);

      // Apply performance optimizations
      const optimizedConfig = this.applyPerformanceOptimizations(
        customizedConfig,
        assistantType,
        performanceTargets
      );

      // Validate configuration
      await this.validateConfiguration(optimizedConfig);

      this.logger.info('Optimal configuration generated', {
        municipalityId: municipality.id,
        assistantType,
        configVersion: '1.0.0'
      });

      this.metricsCollector.recordEvent('configuration_generated', {
        municipalityId: municipality.id,
        assistantType
      });

      return optimizedConfig;

    } catch (error) {
      this.logger.error('Failed to generate optimal configuration', {
        municipalityId: municipality.id,
        assistantType,
        error: error.message
      });

      await this.recordError({
        municipalityId: municipality.id,
        operation: 'generate_configuration',
        errorType: 'configuration_generation_failed',
        errorMessage: error.message,
        timestamp: new Date()
      });

      throw error;
    }
  }

  /**
   * Update configuration based on performance feedback
   */
  async updateConfigurationFromFeedback(
    assistantId: string,
    performanceMetrics: any,
    userFeedback?: any
  ): Promise<AssistantUpdate[]> {
    try {
      this.logger.info('Updating configuration from feedback', {
        assistantId,
        performanceMetrics
      });

      const assistant = await this.assistantManager.getAssistant(assistantId);
      if (!assistant) {
        throw new Error(`Assistant not found: ${assistantId}`);
      }

      const updates: AssistantUpdate[] = [];
      const configUpdates: Partial<AssistantConfig> = {};

      // Analyze response time performance
      if (performanceMetrics.averageResponseTime > 15000) { // 15 seconds
        configUpdates.maxTokens = Math.max(1000, assistant.config.maxTokens - 500);
        updates.push({
          assistantId,
          updates: { maxTokens: configUpdates.maxTokens },
          reason: 'Reducing max tokens to improve response time',
          triggeredBy: 'performance_optimization',
          appliedAt: new Date()
        });
      }

      // Analyze user satisfaction
      if (performanceMetrics.userSatisfactionScore < 0.7) {
        if (assistant.config.temperature > 0.1) {
          configUpdates.temperature = Math.max(0.1, assistant.config.temperature - 0.1);
          updates.push({
            assistantId,
            updates: { temperature: configUpdates.temperature },
            reason: 'Reducing temperature for more consistent responses',
            triggeredBy: 'performance_optimization',
            appliedAt: new Date()
          });
        }
      }

      // Analyze error rate
      if (performanceMetrics.errorRate > 0.1) { // 10% error rate
        // Simplify function tools if error rate is high
        const simplifiedTools = this.getSimplifiedTools(assistant.config.assistantType);
        if (simplifiedTools.length < assistant.config.tools.length) {
          configUpdates.tools = simplifiedTools;
          updates.push({
            assistantId,
            updates: { tools: simplifiedTools },
            reason: 'Simplifying function tools to reduce error rate',
            triggeredBy: 'performance_optimization',
            appliedAt: new Date()
          });
        }
      }

      // Apply updates if any
      if (Object.keys(configUpdates).length > 0) {
        await this.assistantManager.updateAssistant(
          assistantId,
          configUpdates,
          'Performance-based optimization',
          'performance_optimization'
        );
      }

      this.logger.info('Configuration updated from feedback', {
        assistantId,
        updatesCount: updates.length
      });

      this.metricsCollector.recordEvent('configuration_updated_from_feedback', {
        assistantId,
        updatesCount: updates.length
      });

      return updates;

    } catch (error) {
      this.logger.error('Failed to update configuration from feedback', {
        assistantId,
        error: error.message
      });

      await this.recordError({
        assistantId,
        operation: 'update_configuration_from_feedback',
        errorType: 'configuration_update_failed',
        errorMessage: error.message,
        timestamp: new Date()
      });

      return [];
    }
  }

  /**
   * Update configuration when documents are added/modified
   */
  async updateConfigurationForDocumentChanges(
    municipalityId: string,
    documentChanges: any
  ): Promise<AssistantUpdate[]> {
    try {
      this.logger.info('Updating configuration for document changes', {
        municipalityId,
        documentChanges: documentChanges.summary
      });

      const assistants = await this.assistantManager.listAssistantsByMunicipality(municipalityId);
      const updates: AssistantUpdate[] = [];

      for (const assistant of assistants) {
        if (!assistant.isActive) continue;

        const configUpdates: Partial<AssistantConfig> = {};
        let updateNeeded = false;

        // Check if new document types require additional functions
        if (documentChanges.newDocumentTypes?.length > 0) {
          const updatedTools = this.getToolsForDocumentTypes(
            assistant.config.assistantType,
            documentChanges.newDocumentTypes
          );

          if (updatedTools.length > assistant.config.tools.length) {
            configUpdates.tools = updatedTools;
            updateNeeded = true;
          }
        }

        // Update system prompt if significant content changes
        if (documentChanges.significantChanges) {
          const municipality = await this.getMunicipality(municipalityId);
          if (municipality) {
            configUpdates.systemPrompt = AssistantPrompts.generateSystemPrompt(
              assistant.config.assistantType,
              municipality
            );
            configUpdates.instructions = AssistantPrompts.generateInstructions(
              assistant.config.assistantType,
              municipality
            );
            updateNeeded = true;
          }
        }

        if (updateNeeded) {
          await this.assistantManager.updateAssistant(
            assistant.id,
            configUpdates,
            'Document changes require configuration update',
            'document_update'
          );

          updates.push({
            assistantId: assistant.id,
            updates: configUpdates,
            reason: 'Document changes require configuration update',
            triggeredBy: 'document_update',
            appliedAt: new Date()
          });
        }
      }

      this.logger.info('Configuration updated for document changes', {
        municipalityId,
        assistantsUpdated: updates.length
      });

      return updates;

    } catch (error) {
      this.logger.error('Failed to update configuration for document changes', {
        municipalityId,
        error: error.message
      });

      return [];
    }
  }

  /**
   * A/B test configuration variants
   */
  async createConfigurationVariant(
    baseAssistantId: string,
    variantName: string,
    modifications: Partial<AssistantConfig>
  ): Promise<string> {
    try {
      this.logger.info('Creating configuration variant', {
        baseAssistantId,
        variantName,
        modifications
      });

      const baseAssistant = await this.assistantManager.getAssistant(baseAssistantId);
      if (!baseAssistant) {
        throw new Error(`Base assistant not found: ${baseAssistantId}`);
      }

      // Create variant configuration
      const variantConfig: AssistantConfig = {
        ...baseAssistant.config,
        ...modifications,
        name: `${baseAssistant.config.name} - ${variantName}`,
        description: `${baseAssistant.config.description} (Variant: ${variantName})`
      };

      // Store variant for A/B testing
      const variantId = await this.storeConfigurationVariant(
        baseAssistantId,
        variantName,
        variantConfig
      );

      this.logger.info('Configuration variant created', {
        baseAssistantId,
        variantId,
        variantName
      });

      return variantId;

    } catch (error) {
      this.logger.error('Failed to create configuration variant', {
        baseAssistantId,
        variantName,
        error: error.message
      });

      throw error;
    }
  }

  /**
   * Get configuration recommendations based on municipality profile
   */
  async getConfigurationRecommendations(
    municipality: Municipality,
    assistantType: AssistantType
  ): Promise<any> {
    try {
      this.logger.info('Getting configuration recommendations', {
        municipalityId: municipality.id,
        assistantType
      });

      const recommendations = {
        temperature: this.recommendTemperature(municipality, assistantType),
        maxTokens: this.recommendMaxTokens(municipality, assistantType),
        tools: this.recommendTools(municipality, assistantType),
        specializations: this.recommendSpecializations(municipality, assistantType),
        language: this.recommendLanguageSettings(municipality),
        performance: this.recommendPerformanceSettings(municipality)
      };

      this.logger.info('Configuration recommendations generated', {
        municipalityId: municipality.id,
        assistantType
      });

      return recommendations;

    } catch (error) {
      this.logger.error('Failed to get configuration recommendations', {
        municipalityId: municipality.id,
        assistantType,
        error: error.message
      });

      return null;
    }
  }

  /**
   * Validate configuration before applying
   */
  async validateConfiguration(config: AssistantConfig): Promise<boolean> {
    try {
      // Validate temperature
      if (config.temperature < 0 || config.temperature > 2) {
        throw new Error('Temperature must be between 0 and 2');
      }

      // Validate max tokens
      if (config.maxTokens < 100 || config.maxTokens > 32000) {
        throw new Error('Max tokens must be between 100 and 32000');
      }

      // Validate tools
      if (!config.tools || config.tools.length === 0) {
        throw new Error('At least one tool must be configured');
      }

      // Validate system prompt length
      if (!config.systemPrompt || config.systemPrompt.length < 50) {
        throw new Error('System prompt must be at least 50 characters');
      }

      // Validate instructions
      if (!config.instructions || config.instructions.length < 50) {
        throw new Error('Instructions must be at least 50 characters');
      }

      // Validate municipality ID
      if (!config.municipalityId) {
        throw new Error('Municipality ID is required');
      }

      // Validate vector store ID
      if (!config.vectorStoreId) {
        throw new Error('Vector store ID is required');
      }

      return true;

    } catch (error) {
      this.logger.error('Configuration validation failed', {
        error: error.message,
        config: { municipalityId: config.municipalityId, assistantType: config.assistantType }
      });

      throw error;
    }
  }

  /**
   * Create base configuration
   */
  private createBaseConfiguration(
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
      assistantType,
      systemPrompt,
      tools,
      vectorStoreId,
      temperature: this.getDefaultTemperature(assistantType),
      maxTokens: this.getDefaultMaxTokens(assistantType),
      name: `${municipality.name} ${assistantType.charAt(0).toUpperCase() + assistantType.slice(1)} Assistant`,
      description: `AI assistant for ${municipality.name} providing ${assistantType}-focused municipal information and guidance.`,
      model: 'gpt-4-turbo-preview',
      instructions
    };
  }

  /**
   * Apply municipality-specific customizations
   */
  private applyMunicipalityCustomizations(
    config: AssistantConfig,
    municipality: Municipality
  ): AssistantConfig {
    const customized = { ...config };

    // Apply custom prompts if configured
    if (municipality.settings.customPrompts?.[config.assistantType]) {
      customized.systemPrompt += '\n\n' + municipality.settings.customPrompts[config.assistantType];
    }

    // Apply response settings
    if (municipality.settings.responseSettings) {
      const settings = municipality.settings.responseSettings;
      
      if (settings.maxLength && settings.maxLength < customized.maxTokens) {
        customized.maxTokens = settings.maxLength;
      }

      if (settings.simplifyLanguage && config.assistantType === 'citizen') {
        customized.temperature = Math.max(0.1, customized.temperature - 0.1);
      }
    }

    // Add specialization context
    if (municipality.specializations.length > 0) {
      customized.systemPrompt += `\n\nMUNICIPALITY SPECIALIZATIONS:\n${municipality.specializations.join(', ')}`;
    }

    return customized;
  }

  /**
   * Apply performance optimizations
   */
  private applyPerformanceOptimizations(
    config: AssistantConfig,
    assistantType: AssistantType,
    performanceTargets?: any
  ): AssistantConfig {
    const optimized = { ...config };

    if (performanceTargets) {
      // Optimize for response time
      if (performanceTargets.maxResponseTime && performanceTargets.maxResponseTime < 10000) {
        optimized.maxTokens = Math.min(optimized.maxTokens, 2000);
      }

      // Optimize for accuracy
      if (performanceTargets.minAccuracy && performanceTargets.minAccuracy > 0.9) {
        optimized.temperature = Math.max(0.1, optimized.temperature - 0.1);
      }
    }

    return optimized;
  }

  /**
   * Get simplified tools for error reduction
   */
  private getSimplifiedTools(assistantType: AssistantType): any[] {
    const basicFunctions = [
      FunctionDefinitions.searchDocuments(),
      FunctionDefinitions.getContactInfo()
    ];

    return [
      ...basicFunctions.map(func => ({ type: 'function' as const, function: func })),
      { type: 'file_search' }
    ];
  }

  /**
   * Get tools for specific document types
   */
  private getToolsForDocumentTypes(assistantType: AssistantType, documentTypes: string[]): any[] {
    let functions = FunctionDefinitions.getFunctionsByType(assistantType);

    // Add specialized functions based on document types
    if (documentTypes.includes('zoning')) {
      functions.push(FunctionDefinitions.searchZoning());
    }

    if (documentTypes.includes('meeting')) {
      functions.push(FunctionDefinitions.getMeetingInfo());
    }

    if (documentTypes.includes('ordinance')) {
      functions.push(FunctionDefinitions.searchOrdinances());
    }

    const tools = functions.map(func => ({ type: 'function' as const, function: func }));
    tools.push({ type: 'file_search' });

    return tools;
  }

  /**
   * Recommend temperature based on municipality and type
   */
  private recommendTemperature(municipality: Municipality, assistantType: AssistantType): number {
    let baseTemp = this.getDefaultTemperature(assistantType);

    // Adjust for municipality size
    if (municipality.size === 'small') {
      baseTemp -= 0.05; // More consistent for smaller municipalities
    } else if (municipality.size === 'large') {
      baseTemp += 0.05; // Slightly more flexible for complex cases
    }

    return Math.max(0.1, Math.min(1.0, baseTemp));
  }

  /**
   * Recommend max tokens based on municipality and type
   */
  private recommendMaxTokens(municipality: Municipality, assistantType: AssistantType): number {
    let baseTokens = this.getDefaultMaxTokens(assistantType);

    // Adjust for municipality complexity
    if (municipality.specializations.length > 3) {
      baseTokens += 1000; // More tokens for complex municipalities
    }

    if (municipality.size === 'large') {
      baseTokens += 500; // More tokens for large municipalities
    }

    return Math.min(4000, baseTokens);
  }

  /**
   * Recommend tools based on municipality profile
   */
  private recommendTools(municipality: Municipality, assistantType: AssistantType): string[] {
    const tools = ['search_documents', 'get_contact_info'];

    if (municipality.specializations.includes('development')) {
      tools.push('search_zoning', 'get_permit_requirements');
    }

    if (municipality.specializations.includes('planning')) {
      tools.push('get_meeting_info', 'find_cross_references');
    }

    return tools;
  }

  /**
   * Recommend specializations
   */
  private recommendSpecializations(municipality: Municipality, assistantType: AssistantType): string[] {
    return municipality.specializations.filter(spec => {
      // Filter specializations relevant to assistant type
      switch (assistantType) {
        case 'citizen':
          return ['permits', 'services', 'utilities'].includes(spec);
        case 'professional':
          return ['zoning', 'development', 'building'].includes(spec);
        case 'developer':
          return ['zoning', 'development', 'planning'].includes(spec);
        default:
          return true;
      }
    });
  }

  /**
   * Recommend language settings
   */
  private recommendLanguageSettings(municipality: Municipality): any {
    return {
      primaryLanguage: municipality.languages[0] || 'en',
      supportedLanguages: municipality.languages,
      simplifyLanguage: municipality.size === 'small'
    };
  }

  /**
   * Recommend performance settings
   */
  private recommendPerformanceSettings(municipality: Municipality): any {
    return {
      maxResponseTime: municipality.size === 'large' ? 15000 : 10000,
      cacheResponses: municipality.size === 'small',
      enableParallelProcessing: municipality.size === 'large'
    };
  }

  private getDefaultTemperature(assistantType: AssistantType): number {
    const temperatures = {
      'citizen': 0.3,
      'professional': 0.2,
      'staff': 0.1,
      'developer': 0.2
    };
    return temperatures[assistantType] || 0.2;
  }

  private getDefaultMaxTokens(assistantType: AssistantType): number {
    const maxTokens = {
      'citizen': 2000,
      'professional': 4000,
      'staff': 3000,
      'developer': 4000
    };
    return maxTokens[assistantType] || 2000;
  }

  // Database operations (to be implemented)
  private async getMunicipality(municipalityId: string): Promise<Municipality | null> {
    // Implementation would retrieve from database
    return null;
  }

  private async storeConfigurationVariant(
    baseAssistantId: string,
    variantName: string,
    config: AssistantConfig
  ): Promise<string> {
    // Implementation would store variant configuration
    return `variant-${baseAssistantId}-${variantName}-${Date.now()}`;
  }

  private async recordError(error: ErrorContext): Promise<void> {
    this.logger.error('Configuration service error', error);
  }
}