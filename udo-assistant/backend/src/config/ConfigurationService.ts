/**
 * Configuration Service for managing application configuration
 */

import { SystemConfiguration } from '../types/assistant.types';

export class ConfigurationService {
  private config: SystemConfiguration;

  constructor(config: SystemConfiguration) {
    this.config = config;
  }

  get<T = any>(key: string, defaultValue?: T): T {
    const keys = key.split('.');
    let value: any = this.config;

    for (const k of keys) {
      value = value?.[k];
      if (value === undefined) {
        return defaultValue as T;
      }
    }

    return value as T;
  }

  getOpenAIConfig() {
    return this.config.openai;
  }

  getAzureConfig() {
    return this.config.azure;
  }

  getMonitoringConfig() {
    return this.config.monitoring;
  }

  getFeaturesConfig() {
    return this.config.features;
  }

  isFeatureEnabled(featureName: keyof SystemConfiguration['features']): boolean {
    return this.config.features[featureName] || false;
  }
}